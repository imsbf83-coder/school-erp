import { useState, useRef, useEffect } from "react";

/* ------------------------------------------------------------------ */
/* Column definitions for the Class / Section List report.            */
/* `locked: true` columns can never be hidden (you need at least      */
/* Class + one name field to make the row meaningful).                */
/* `default: false` columns are hidden on first visit.                */
/* ------------------------------------------------------------------ */
export const COLUMNS = [
  { key: "class",    label: "Class",           group: "Basics",    locked: true },
  { key: "sr",       label: "Sr.",            group: "Basics",    default: true },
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

function loadVisible() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultVisible();
    // Merge so newly added columns get their defaults, old picks survive.
    return { ...defaultVisible(), ...JSON.parse(raw) };
  } catch {
    return defaultVisible();
  }
}

export function visibleColumns(visible) {
  return COLUMNS.filter(
    (c) => c.locked || visible[c.key]
  );
}

export function ColumnsToggle() {
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(loadVisible);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onKey(e) { if (e.key === "Escape") setOpen(false); }
    function onClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  function toggle(key, checked) {
    const next = { ...visible, [key]: checked };
    setVisible(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function reset() {
    const next = defaultVisible();
    setVisible(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function quickSet(mode) {
    const next = {};
    COLUMNS.forEach((c) => {
      if (!c.locked) next[c.key] = mode === "all" || c.locked;
    });
    setVisible(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  const groups = COLUMNS.reduce((acc, c) => {
    (acc[c.group] ??= []).push(c);
    return acc;
  }, {});

  const style = {
    border: "1px solid #d4d4d4",
    borderRadius: "0.625rem",
    background: "#fff",
    fontSize: 14,
    padding: "7px 16px",
    cursor: "pointer",
  };

  return (
    <div ref={ref} style={{ position: "relative" }}>
      {/* matches the look of your WhatsApp / Export CSV / Print buttons */}
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        style={style}
        onClick={() => setOpen((o) => !o)}
      >
        Columns
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose columns to show"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 8px)",
            width: 260,
            background: "#fff",
            border: "1px solid #d4d4d4",
            borderRadius: 10,
            boxShadow: "0 8px 24px rgba(0,0,0,0.08)",
            padding: "14px 16px",
            zIndex: 20,
          }}
        >
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <button type="button" style={quickStyle} onClick={() => quickSet("all")}>All</button>
            <button type="button" style={quickStyle} onClick={() => quickSet("essential")}>Essential only</button>
            <button type="button" style={{ ...quickStyle, marginLeft: "auto" }} onClick={reset}>Reset</button>
          </div>

          {Object.entries(groups).map(([group, cols]) => (
            <div key={group} style={{ marginBottom: 10 }}>
              <div style={{
                fontSize: 11,
                letterSpacing: "0.04em",
                color: "#6b7280",
                marginBottom: 4,
              }}>
                {group}
              </div>
              {cols.map((c) => (
                <label
                  key={c.key}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "5px 2px",
                    cursor: c.locked ? "default" : "pointer",
                    opacity: c.locked ? 0.55 : 1,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={c.locked ? true : !!visible[c.key]}
                    disabled={c.locked}
                    onChange={(e) => toggle(c.key, e.target.checked)}
                    style={{ accentColor: "#1d4ed8", width: 15, height: 15 }}
                  />
                  <span>{c.label}</span>
                  {c.locked && (
                    <span style={{ fontSize: 11, color: "#9ca3af", marginLeft: "auto" }}>always shown</span>
                  )}
                </label>
              ))}
            </div>
          ))}
        </div>
      )}

      {/*
        Wiring into your report component:

          import { ColumnsToggle, ScrollableReportTable, visibleColumns, loadVisible } from "./ColumnsToggle";

          const [visible, setVisible] = useState(loadVisible);
          const cols = visibleColumns(visible);

          <ScrollableReportTable
            cols={cols}
            students={students}
            cellStyle={{ minWidth: 140 }}
          />

          // CSV export — use the same cols so the file matches the table
          const headers = cols.map(c => c.label);
      */}
    </div>
  );
}

const quickStyle = {
  border: "1px solid #d4d4d4",
  borderRadius: 8,
  background: "#fff",
  fontSize: 12,
  padding: "4px 10px",
  cursor: "pointer",
};

/* ------------------------------------------------------------------ */
/* Scrollable table wrapper with a visible horizontal slide bar.      */
/* The bar mirrors the table's scroll position — drag it (or scroll   */
/* with shift+wheel) to reveal columns that extend past the edge.     */
/* ------------------------------------------------------------------ */
export function ScrollableReportTable({ cols, students, caption = "students" }) {
  const scrollRef = useRef(null);
  const [scroll, setScroll] = useState({ ratio: 0, canScroll: false });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    function measure() {
      const max = el.scrollWidth - el.clientWidth;
      setScroll({ ratio: max > 0 ? el.scrollLeft / max : 0, canScroll: max > 0 });
    }
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [cols]);

  function slideTo(ratio) {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    el.scrollTo({ left: ratio * max, behavior: "smooth" });
  }

  const th = {
    textAlign: "left",
    fontSize: 13,
    fontWeight: 600,
    letterSpacing: "0.06em",
    color: "#111827",
    padding: "12px 16px",
    borderBottom: "1px solid #d4d4d4",
    whiteSpace: "nowrap",
    minWidth: 130,
    background: "#fff",
    position: "sticky",
    top: 0,
    textTransform: "uppercase",
  };
  const td = {
    fontSize: 14,
    color: "#1f2937",
    padding: "10px 16px",
    borderBottom: "1px solid #e5e7eb",
    whiteSpace: "nowrap",
    minWidth: 130,
  };
  const long = { whiteSpace: "normal", minWidth: 220, maxWidth: 340 };
  const isLong = (key) => key === "address" || key === "name" || key === "father";

  return (
    <div>
      <div
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label={`${caption} — scroll sideways to see all columns`}
        style={{ overflowX: "auto", overflowY: students.length > 14 ? "auto" : "visible", maxHeight: "65vh" }}
      >
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.key} style={{ ...th, ...(isLong(c.key) ? long : null) }}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {students.map((s, i) => (
              <tr key={s.id ?? i}>
                {cols.map((c) => (
                  <td key={c.key} style={{ ...td, ...(isLong(c.key) ? long : null) }}>
                    {c.key === "sr" ? i + 1 : s[c.key] ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {scroll.canScroll && (
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(scroll.ratio * 1000)}
          onChange={(e) => slideTo(Number(e.target.value) / 1000)}
          aria-label="Slide to see hidden columns"
          style={{
            width: "100%",
            marginTop: 8,
            accentColor: "#1d4ed8",
            cursor: "pointer",
          }}
        />
      )}
    </div>
  );
}

export { loadVisible };
