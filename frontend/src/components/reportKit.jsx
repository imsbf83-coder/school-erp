// Shared pieces of the Reports pages. Extracted from Reports.jsx unchanged
// so the exam reports, which live in their own files, use exactly the same
// toolbar, print title and class picker as the six original reports.

import { useRef, useState } from 'react';
import client from '../api/client';
import { useSchoolInfo } from '../context/useSchoolInfo';
import { reportToText, toWhatsappNumber, whatsappLink, MAX_LINK_CHARS } from '../utils/whatsappText';

// Shared toolbar with WhatsApp + Print + CSV export, used by every report.
export function ReportToolbar({ onExportCSV, count, noun = 'record' }) {
  const ref = useRef(null);
  const school = useSchoolInfo();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [staff, setStaff] = useState(null); // loaded the first time the dialog opens
  const [person, setPerson] = useState('');
  const [typed, setTyped] = useState('');
  const [notice, setNotice] = useState('');

  function openDialog() {
    setText(reportToText(ref.current, school.name));
    setNotice('');
    setOpen(true);
    if (staff === null) {
      client
        .get('/staff')
        .then((r) =>
          setStaff(
            r.data
              .filter((m) => m.phone && m.status !== 'RESIGNED' && m.status !== 'TERMINATED')
              .map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}`.trim(), phone: m.phone }))
              .sort((a, b) => a.name.localeCompare(b.name))
          )
        )
        .catch(() => setStaff([]));
    }
  }

  const tooLong = text.length > MAX_LINK_CHARS;
  const number = toWhatsappNumber(person || typed);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      window.prompt('Copy this message:', text);
      return false;
    }
  }

  // to = null for a group (you choose it inside WhatsApp), or a phone number
  async function send(to) {
    if (tooLong) {
      await copy();
      setNotice('The report is long, so it was copied. Paste it into the WhatsApp chat that opens.');
      window.open(whatsappLink('', to), '_blank');
    } else {
      window.open(whatsappLink(text, to), '_blank');
    }
  }

  return (
    <div ref={ref} className="flex items-center justify-between mb-4 print:hidden">
      <p className="text-sm text-slate2">{count} {noun}{count === 1 ? '' : 's'}</p>
      <div className="flex flex-wrap gap-2 justify-end">
        <button onClick={openDialog} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-white">
          WhatsApp
        </button>
        <button onClick={onExportCSV} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-white">
          Export CSV
        </button>
        <button onClick={() => window.print()} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-white">
          Print
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-lg w-full max-w-lg p-5 max-h-full overflow-y-auto">
            <h3 className="font-display text-lg text-ink mb-1">Send this report on WhatsApp</h3>
            <p className="text-xs text-slate2 mb-3">
              WhatsApp opens with the message ready; press Send there. You can edit the text first.
            </p>

            {!text ? (
              <p className="text-sm text-absent mb-3">There is nothing on this report to send yet.</p>
            ) : (
              <>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={10}
                  className="w-full border border-ink/20 rounded-md px-3 py-2 text-xs font-mono bg-white mb-1"
                />
                <p className={`text-xs mb-4 ${tooLong ? 'text-late' : 'text-slate2'}`}>
                  {text.length} characters
                  {tooLong && ': too long to open directly, so it will be copied for you to paste in WhatsApp.'}
                </p>

                <div className="border border-ink/10 rounded-md p-3 mb-3">
                  <p className="text-sm font-medium mb-2">To a group</p>
                  <button onClick={() => send(null)} className="text-sm px-4 py-2 rounded-md bg-ink text-paper hover:bg-ink-light">
                    Share to WhatsApp (choose the group)
                  </button>
                </div>

                <div className="border border-ink/10 rounded-md p-3 mb-3">
                  <p className="text-sm font-medium mb-2">To one person</p>
                  <select
                    value={person}
                    onChange={(e) => { setPerson(e.target.value); setTyped(''); }}
                    className="w-full border border-ink/20 rounded-md px-2 py-2 bg-white text-sm mb-2"
                  >
                    <option value="">{staff === null ? 'Loading staff…' : 'Choose a staff member…'}</option>
                    {(staff || []).map((m) => (
                      <option key={m.id} value={m.phone}>{m.name} · {m.phone}</option>
                    ))}
                  </select>
                  <input
                    value={typed}
                    onChange={(e) => { setTyped(e.target.value); setPerson(''); }}
                    placeholder="or type a number, e.g. 0300 1234567"
                    inputMode="tel"
                    className="w-full border border-ink/20 rounded-md px-2 py-2 bg-white text-sm mb-2"
                  />
                  <button
                    onClick={() => send(number)}
                    disabled={!number}
                    className="text-sm px-4 py-2 rounded-md bg-ink text-paper hover:bg-ink-light disabled:opacity-40"
                  >
                    Send to this person
                  </button>
                </div>
              </>
            )}

            {notice && <p className="text-xs text-present mb-2">{notice}</p>}
            <div className="flex flex-wrap gap-2 justify-end">
              {text && (
                <button onClick={async () => { await copy(); setNotice('Copied.'); }} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-paper">
                  Copy text
                </button>
              )}
              <button onClick={() => setOpen(false)} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-paper">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReportTitle({ children }) {
  return <h2 className="font-display text-xl text-ink mb-1 hidden print:block">{children}</h2>;
}

// Multi-class picker — same checkbox pattern used on the Exams page.
// Lets a report combine several class/section rows (e.g. 9A + 9B + 9C)
// into one "whole class" view, since each section is its own Class row.
export function ClassPicker({ classes, classIds, onToggle, label = 'Classes' }) {
  return (
    <div>
      <label className="block text-sm text-slate2 mb-1">{label}</label>
      <div className="w-full border border-ink/20 rounded-md px-3 py-2 bg-white max-h-32 overflow-y-auto space-y-1 min-w-[180px]">
        {classes.length === 0 ? (
          <p className="text-sm text-slate2">No classes yet.</p>
        ) : (
          classes.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={classIds.includes(String(c.id))} onChange={() => onToggle(String(c.id))} />
              {c.name}
            </label>
          ))
        )}
      </div>
      <p className="text-xs text-slate2 mt-1">Tick several (e.g. 9A, 9B, 9C) to see them together as one class report.</p>
    </div>
  );
}
