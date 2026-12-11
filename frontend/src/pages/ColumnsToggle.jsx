import { useState, useRef, useEffect, useCallback } from "react";

/* Columns for Class / Section List report */
export const COLUMNS = [
  { key: "class",    label: "Class",           group: "Basics",    locked: true },
  { key: "sr",       label: "Sr.",             group: "Basics",    default: true },
  { key: "name",     label: "Student Name",    group: "Identity",  locked: true },
  { key: "father",   label: "Father Name",     group: "Identity",  default: true },
  { key: "rollNo",   label: "Roll No.",        group: "Identity",  default: true },
  { key: "admNo",    label: "Admission No.",   group: "Identity",  default: true },
  { key: "bForm",    label: "B-Form No.",      group: "Documents", default: false },
  { key: "cnic",     label: "Father CNIC",     group: "Documents", default: false },
  { key: "dob",      label: "Date of Birth",   group: "Personal",  default: true },
  { key: "contact",  label: "Contact No.",     group: "Personal",  default: true },
  { key: "address",  label: "Address",         group: "Personal",  default: false },
  { key: "religion", label: "Religion",        group: "Personal",  default: false },
  { key: "group",    label: "Group",           group: "Status",    default: true },
  { key: "orphan",   label: "Orphan Status",   group: "Status",    default: false },
];

const STORAGE_KEY = "report.classlist.columns.v1";

function defaultVisible() {
  return COLUMNS.reduce((acc, c) => {
    if (!c.locked) acc[c.key] = c.default !== false;
    return acc;
  }, {});
}

export function loadVisible() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultVisible();
    return { ...defaultVisible(), ...JSON.parse(raw) };
  } catch { return defaultVisible(); }
}

/* FIX 2: use this hook in parent — filter now actually controls table */
export function useColumnVisibility() {
  const [visible, setVisibleState] = useState(loadVisible);
  const setVisible = useCallback((next) => {
    setVisibleState(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
  }, []);
  return [visible, setVisible];
}

export function visibleColumns(visible) {
  return COLUMNS.filter((c) => c.locked || visible?.[c.key]);
}

/* FIX 3: Print CSS — add <PrintStyles /> once in Reports page.
   Fit whole table to A4 landscape print area, hide buttons/filters. */
export function PrintStyles() {
  return (
    <style>{`
      @media print {
        @page { size: A landscape; margin: 10mm; }
        body { background:#fff !important; }
        .no-print { display:none !important; }
        .report-scroll {
          overflow: visible !important;
          max-height: none !important;
          width: 100% !important;
        }
        .report-table {
          width: 100% !important;
          min-width: 0 !important;
          table-layout: fixed !important;
          font-size: 10px !important;
        }
        .report-table th, .report-table td {
          padding: 4px 6px !important;
          font-size: 10px !important;
          white-space: normal !important;
          word-break: break-word !important;
          min-width: 0 !important;
          max-width: none !important;
        }
        .slide-bar { display:none !important; }
      }
      /* FIX 1: always-visible thick scrollbar on screen */
      .report-scroll { scrollbar-width: thin; scrollbar-color:#9ca3af #e5e7eb; }
      .report-scroll::-webkit-scrollbar { height:14px; width:12px; }
      .report-scroll::-webkit-scrollbar-track { background:#e5e7eb; }
      .report-scroll::-webkit-scrollbar-thumb { background:#9ca3af; border-radius:8px; border:2px solid #e5e7eb; }
      .report-scroll::-webkit-scrollbar-thumb:hover { background:#6b7280; }
    `}</style>
  );
}

/* Columns button — controlled by parent via visible/onChange */
export function ColumnsToggle({ visible: visibleProp, onChange }) {
  const [internalVisible, internalSet] = useState(loadVisible);
  const visible = visibleProp ?? internalVisible;
  const setVisible = onChange ?? internalSet;

  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, [open]);

  function persist(next) {
    setVisible(next);
    if (!onChange) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {} }
  }
  const toggle = (key, checked) => persist({ ...visible, [key]: checked });
  const reset = () => persist(defaultVisible());
  const quickSet = (all) => {
    const next = {};
    COLUMNS.forEach((c) => { if (!c.locked) next[c.key] = all; });
    persist(next);
  };

  const groups = COLUMNS.reduce((acc, c) => { (acc[c.group] ??= []).push(c); return acc; }, {});

  return (
    <div ref={ref} className="no-print" style={{ position: "relative" }}>
      <button type="button" aria-haspopup="true" aria-expanded={open}
        style={{ border:"1px solid #d4d4d4", borderRadius:"0.625rem", background:"#fff", fontSize:14, padding:"7px 16px", cursor:"pointer" }}
        onClick={() => setOpen((o) => !o)}>
        Columns ▾
      </button>
      {open && (
        <div role="dialog" aria-label="Choose columns"
          style={{ position:"absolute", right:0, top:"calc(100% + 8px)", width:260, background:"#fff", border:"1px solid #d4d4d4", borderRadius:10, boxShadow:"0 8px 24px rgba(0,0,0,.08)", padding:"14px 16px", zIndex:50 }}>
          <div style={{ display:"flex", gap:8, marginBottom:10 }}>
            <button type="button" style={quickStyle} onClick={() => quickSet(true)}>All</button>
            <button type="button" style={quickStyle} onClick={() => quickSet(false)}>Essential only</button>
            <button type="button" style={{...quickStyle, marginLeft:"auto"}} onClick={reset}>Reset</button>
          </div>
          {Object.entries(groups).map(([group, cols]) => (
            <div key={group} style={{ marginBottom:10 }}>
              <div style={{ fontSize:11, letterSpacing:".04em", color:"#6b7280", marginBottom:4 }}>{group}</div>
              {cols.map((c) => (
                <label key={c.key} style={{ display:"flex", alignItems:"center", gap:8, padding:"5px 2px", cursor:c.locked?"default":"pointer", opacity:c.locked?0.55:1 }}>
                  <input type="checkbox" checked={c.locked ? true : !!visible[c.key]} disabled={c.locked}
                    onChange={(e) => toggle(c.key, e.target.checked)} style={{ accentColor:"#1d4ed8", width:15, height:15 }} />
                  <span>{c.label}</span>
                  {c.locked && <span style={{ fontSize:11, color:"#9ca3af", marginLeft:"auto" }}>always shown</span>}
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ALL-IN-ONE: button + table + scrollbar + print in one component.
   Replace your <ColumnsToggle/>, <table> and <PrintStyles/> with:

   <ClassSectionReport students={students} />

   Optional: pass onPrintClick={handlePrint} to also render a Print button. */
export function ClassSectionReport({ students = [], onPrintClick }) {
  const [visible, setVisible] = useColumnVisibility();
  const cols = visibleColumns(visible);
  return (
    <div>
      <PrintStyles />
      <div className="no-print" style={{ display:"flex", justifyContent:"flex-end", gap:8, marginBottom:10 }}>
        <ColumnsToggle visible={visible} onChange={setVisible} />
        {onPrintClick && (
          <button type="button" onClick={onPrintClick}
            style={{ border:"1px solid #d4d4d4", borderRadius:"0.625rem", background:"#fff", fontSize:14, padding:"7px 16px", cursor:"pointer" }}>
            Print
          </button>
        )}
      </div>
      <ScrollableReportTable cols={cols} students={students} />
    </div>
  );
}

const quickStyle = { border:"1px solid #d4d4d4", borderRadius:8, background:"#fff", fontSize:12, padding:"4px 10px", cursor:"pointer" };

/* Table with visible scrollbar + slider below (hidden in print) */
export function ScrollableReportTable({ cols, students = [] }) {
  const scrollRef = useRef(null);
  const [ratio, setRatio] = useState(0);
  const [canScroll, setCanScroll] = useState(false);

  const measure = useCallback(() => {
    const el = scrollRef.current; if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setCanScroll(max > 0);
    setRatio(max > 0 ? el.scrollLeft / max : 0);
  }, []);

  useEffect(() => {
    measure();
    const t = setTimeout(measure, 50);
    const el = scrollRef.current; if (!el) return;
    const ro = new ResizeObserver(measure); ro.observe(el);
    el.addEventListener("scroll", measure, { passive:true });
    window.addEventListener("resize", measure);
    return () => { clearTimeout(t); ro.disconnect(); el.removeEventListener("scroll", measure); window.removeEventListener("resize", measure); };
  }, [cols, students, measure]);

  const slideTo = (r) => { const el = scrollRef.current; if (el) el.scrollTo({ left: r * (el.scrollWidth - el.clientWidth), behavior:"smooth" }); };

  const th = { textAlign:"left", fontSize:13, fontWeight:600, letterSpacing:".06em", padding:"12px 16px", borderBottom:"1px solid #d4d4d4", whiteSpace:"nowrap", minWidth:130, background:"#fff", position:"sticky", top:0, textTransform:"uppercase" };
  const td = { fontSize:14, color:"#1f2937", padding:"10px 16px", borderBottom:"1px solid #e5e7eb", whiteSpace:"nowrap", minWidth:130 };
  const long = { whiteSpace:"normal", minWidth:220, maxWidth:340 };
  const isLong = (k) => k === "address" || k === "name" || k === "father";
  const minW = Math.max(900, cols.length * 150);

  return (
    <div>
      {/* overflowX:"scroll" = bar always shown, not auto-hidden */}
      <div ref={scrollRef} tabIndex={0} className="report-scroll" role="region" aria-label="Report table, scroll sideways"
        style={{ overflowX:"scroll", overflowY:"auto", maxHeight:"65vh", border:"1px solid #e5e7eb", borderRadius:8 }}>
        <table className="report-table" style={{ borderCollapse:"collapse", width:"100%", minWidth:minW }}>
          <thead><tr>{cols.map((c) => <th key={c.key} style={{...th, ...(isLong(c.key)?long:null)}}>{c.label}</th>)}</tr></thead>
          <tbody>
            {students.map((s,i) => (
              <tr key={s.id ?? i}>{cols.map((c) => <td key={c.key} style={{...td, ...(isLong(c.key)?long:null)}}>{c.key==="sr" ? i+1 : s[c.key] ?? "—"}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {canScroll && (
        <input className="slide-bar no-print" type="range" min={0} max={1000} value={Math.round(ratio*1000)}
          onChange={(e) => slideTo(Number(e.target.value)/1000)} aria-label="Slide to see hidden columns"
          style={{ width:"100%", marginTop:8, accentColor:"#1d4ed8", cursor:"pointer" }} />
      )}
    </div>
  );
}
