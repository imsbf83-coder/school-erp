import { useEffect, useRef, useState } from 'react';
import client from '../../api/client';
import printElement from '../timetable/printElement';

// Staff Detail: the school's sanctioned posts and how many are filled, like
// the staff position sheet. Vacant is worked out (sanctioned - filled). The
// dashboard's staff summary is read from what is saved here.

const GROUPS = [
  ['TEACHING', 'TEACHING'],
  ['NON_TEACHING', 'NON-TEACHING'],
];

const num = (v) => (v === '' || v === null || v === undefined ? 0 : Number(v) || 0);
const vacantOf = (p) => Math.max(0, num(p.sanctioned) - num(p.filled));

function totals(list) {
  return list.reduce(
    (t, p) => ({ sanctioned: t.sanctioned + num(p.sanctioned), filled: t.filled + num(p.filled), vacant: t.vacant + vacantOf(p) }),
    { sanctioned: 0, filled: 0, vacant: 0 }
  );
}

export default function StaffDetail() {
  const [posts, setPosts] = useState([]);
  const [saved, setSaved] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const printRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await client.get('/institute/staff-detail');
        setPosts(data.posts);
        setSaved(data.saved);
      } catch (err) {
        setError(err.response?.data?.error || 'Could not load the staff detail.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // rows keep their position in the full list so edits go to the right row
  const update = (index, patch) => setPosts((list) => list.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  const remove = (index) => setPosts((list) => list.filter((_, i) => i !== index));
  const add = (category) => setPosts((list) => [...list, { category, post: '', sanctioned: 1, filled: 0 }]);

  async function save() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await client.put('/institute/staff-detail', { posts });
      setSaved(true);
      setNotice('Staff detail saved. The dashboard now shows these figures.');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the staff detail.');
    } finally {
      setSaving(false);
    }
  }

  function handlePrint() {
    const clone = printRef.current.cloneNode(true);
    clone.classList.remove('hidden');
    printElement(clone, 'Staff detail');
  }

  if (loading) return <p className="text-slate2 text-sm">Loading…</p>;

  const all = totals(posts);
  const th = 'border border-ink/40 px-2 py-1.5';

  return (
    <div>
      {!saved && (
        <p className="text-sm bg-brass/10 border border-brass/30 rounded-md px-3 py-2 mb-4">
          These figures come from your staff position sheet. Check them and press <strong>Save staff detail</strong>.
        </p>
      )}
      {error && <p className="text-absent text-sm mb-3">{error}</p>}
      {notice && <p className="text-present text-sm mb-3">{notice}</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[34rem]">
          <thead>
            <tr className="text-left border-b border-ink/20">
              <th className="px-2 py-2">POST</th>
              <th className="px-2 py-2 w-28">SANCTIONED</th>
              <th className="px-2 py-2 w-28">FILLED</th>
              <th className="px-2 py-2 w-28">VACANT</th>
              <th className="px-2 py-2 w-12" />
            </tr>
          </thead>
          {GROUPS.map(([cat, label]) => {
            const rows = posts.map((p, index) => ({ p, index })).filter((x) => x.p.category === cat);
            const t = totals(rows.map((x) => x.p));
            return (
              <tbody key={cat}>
                <tr>
                  <td colSpan={5} className="pt-4 pb-1 px-2 font-semibold text-ink">{label}</td>
                </tr>
                {rows.map(({ p, index }) => {
                  const excess = num(p.filled) > num(p.sanctioned);
                  return (
                    <tr key={index} className="border-b border-ink/5">
                      <td className="px-2 py-1">
                        <input
                          value={p.post}
                          onChange={(e) => update(index, { post: e.target.value })}
                          className="w-full border border-ink/20 rounded-md px-2 py-1.5 bg-white uppercase"
                        />
                      </td>
                      <td className="px-2 py-1">
                        <input
                          type="number"
                          min="0"
                          value={p.sanctioned}
                          onChange={(e) => update(index, { sanctioned: e.target.value })}
                          className="w-full border border-ink/20 rounded-md px-2 py-1.5 bg-white text-center"
                        />
                      </td>
                      <td className="px-2 py-1">
                        <input
                          type="number"
                          min="0"
                          value={p.filled}
                          onChange={(e) => update(index, { filled: e.target.value })}
                          className="w-full border border-ink/20 rounded-md px-2 py-1.5 bg-white text-center"
                        />
                      </td>
                      <td className="px-2 py-1 text-center">
                        {vacantOf(p)}
                        {excess && <span className="block text-[10px] text-late">{num(p.filled) - num(p.sanctioned)} extra</span>}
                      </td>
                      <td className="px-2 py-1 text-right">
                        <button type="button" onClick={() => remove(index)} aria-label="Remove post" className="px-2 py-1 border border-ink/20 rounded-md text-absent hover:bg-paper">✕</button>
                      </td>
                    </tr>
                  );
                })}
                <tr className="font-semibold bg-paper">
                  <td className="px-2 py-2">
                    TOTAL {label}
                    <button type="button" onClick={() => add(cat)} className="ml-3 text-xs font-normal px-2 py-1 border border-ink/20 rounded-md bg-white hover:bg-paper">
                      + Add post
                    </button>
                  </td>
                  <td className="px-2 py-2 text-center">{t.sanctioned}</td>
                  <td className="px-2 py-2 text-center">{t.filled}</td>
                  <td className="px-2 py-2 text-center">{t.vacant}</td>
                  <td />
                </tr>
              </tbody>
            );
          })}
          <tfoot>
            <tr className="font-semibold" style={{ backgroundColor: '#FFF59D' }}>
              <td className="px-2 py-2.5">TOTAL STAFF</td>
              <td className="px-2 py-2.5 text-center">{all.sanctioned}</td>
              <td className="px-2 py-2.5 text-center">{all.filled}</td>
              <td className="px-2 py-2.5 text-center">{all.vacant}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="flex flex-wrap gap-3 mt-5">
        <button type="button" onClick={save} disabled={saving} className="text-sm px-5 py-2.5 rounded-md bg-ink text-paper hover:bg-ink-light disabled:opacity-50">
          {saving ? 'Saving…' : 'Save staff detail'}
        </button>
        <button type="button" onClick={handlePrint} className="text-sm px-5 py-2.5 rounded-md border border-ink/20 hover:bg-paper">
          Print
        </button>
      </div>
      <p className="text-xs text-slate2 mt-2">Vacant = sanctioned minus filled. Saved separately from the rest of the page.</p>

      {/* printable copy (hidden on screen) */}
      <div ref={printRef} className="hidden">
        <p className="font-display text-lg mb-3">STAFF DETAIL</p>
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr>
              <th className={`${th} text-left`}>POST</th>
              <th className={th}>SANCTIONED</th>
              <th className={th}>FILLED</th>
              <th className={th}>VACANT</th>
            </tr>
          </thead>
          {GROUPS.map(([cat, label]) => {
            const rows = posts.filter((p) => p.category === cat);
            const t = totals(rows);
            return (
              <tbody key={cat}>
                <tr><td colSpan={4} className={`${th} font-semibold`}>{label}</td></tr>
                {rows.map((p, i) => (
                  <tr key={i}>
                    <td className={th}>{p.post}</td>
                    <td className={`${th} text-center`}>{num(p.sanctioned)}</td>
                    <td className={`${th} text-center`}>{num(p.filled)}</td>
                    <td className={`${th} text-center`}>{vacantOf(p)}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className={th}>TOTAL {label}</td>
                  <td className={`${th} text-center`}>{t.sanctioned}</td>
                  <td className={`${th} text-center`}>{t.filled}</td>
                  <td className={`${th} text-center`}>{t.vacant}</td>
                </tr>
              </tbody>
            );
          })}
          <tfoot>
            <tr className="font-semibold">
              <td className={th}>TOTAL STAFF</td>
              <td className={`${th} text-center`}>{all.sanctioned}</td>
              <td className={`${th} text-center`}>{all.filled}</td>
              <td className={`${th} text-center`}>{all.vacant}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
