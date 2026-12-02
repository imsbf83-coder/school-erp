// Turns a report on screen into WhatsApp text: the school name, the report
// title and period lines, and every table as one line per row with the cells
// separated by " | ". *Stars* make text bold in WhatsApp.

const SKIP = new Set(['SCRIPT', 'STYLE', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SVG', 'LABEL']);
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function isHeading(el) {
  return /^H[1-4]$/.test(el.tagName) || String(el.className || '').includes('font-display');
}

function tableToLines(table, lines) {
  for (const tr of table.querySelectorAll('tr')) {
    const cells = Array.from(tr.children).map((c) => clean(c.textContent));
    if (!cells.some(Boolean)) continue;
    if (cells.length === 1 && /^loading/i.test(cells[0])) continue;
    const row = cells.join(' | ');
    lines.push(tr.closest('thead') ? `*${row}*` : row);
  }
}

function visit(el, lines) {
  if (SKIP.has(el.tagName.toUpperCase())) return;
  if (el.tagName === 'TABLE') {
    tableToLines(el, lines);
    return;
  }
  if (el.querySelector('table')) {
    for (const c of el.children) visit(c, lines);
    return;
  }
  const text = clean(el.textContent);
  if (text) lines.push(isHeading(el) ? `*${text}*` : text);
}

// startEl: any element inside the report (the toolbar). The report is the
// nearest ancestor that holds both a table and the report title.
export function reportToText(startEl, schoolName) {
  let scope = startEl?.parentElement;
  while (scope && !scope.querySelector('table')) scope = scope.parentElement;
  let withTitle = scope;
  for (let i = 0; i < 4 && withTitle && !withTitle.querySelector('h2[class*="print:block"]'); i += 1) {
    withTitle = withTitle.parentElement;
  }
  if (withTitle && withTitle.querySelector('table')) scope = withTitle;
  if (!scope) return '';

  const clone = scope.cloneNode(true);
  // anything hidden when printing (filters, buttons, counts) is not part of the report
  clone.querySelectorAll('[class*="print:hidden"]').forEach((n) => n.remove());

  const lines = [];
  for (const child of clone.children) visit(child, lines);
  if (!lines.length) return '';
  return [`*${schoolName}*`, '', ...lines].join('\n');
}

// "0300 1234567" -> "923001234567"; null when it is not a usable number
export function toWhatsappNumber(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = `92${d.slice(1)}`;
  return d.length >= 10 && d.length <= 15 ? d : null;
}

// Above this many characters a link to WhatsApp becomes unreliable, so the
// text is copied instead and pasted into the chat.
export const MAX_LINK_CHARS = 3000;

export const whatsappLink = (text, number) => `https://wa.me/${number || ''}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
