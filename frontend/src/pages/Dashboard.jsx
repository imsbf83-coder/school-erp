import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../api/client';
import PageHeader from '../components/PageHeader';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState({ students: 0, teaching: 0, nonTeaching: 0, classes: 0 });
  const [loading, setLoading] = useState(true);
  const [position, setPosition] = useState(null); // sanctioned / filled / vacant posts

  useEffect(() => {
    async function load() {
      try {
        const [studentsRes, staffRes, classesRes] = await Promise.all([
          // only students currently on the roll: Struck Off, SLC, Passout (and Suspended) are not "active"
          client.get('/students', { params: { status: 'REGULAR', pageSize: 1 } }),
          client.get('/staff'),
          client.get('/classes'),
        ]);
        // Current staff only: people who have resigned or been terminated are
        // not counted. Staff on leave still work here, so they are counted.
        const current = staffRes.data.filter((m) => m.status !== 'RESIGNED' && m.status !== 'TERMINATED');
        const teaching = current.filter((m) => m.category === 'TEACHING').length;
        setStats({
          students: studentsRes.data.total,
          teaching,
          nonTeaching: current.length - teaching,
          classes: classesRes.data.length,
        });
      } catch (e) {
        // dashboard is best-effort; individual pages surface real errors
      } finally {
        setLoading(false);
      }
    }
    load();

    // staff position comes from Institute Data > Staff Detail
    client
      .get('/institute/staff-summary')
      .then((r) => setPosition(r.data))
      .catch(() => {});
  }, []);

  const schoolCards = [
    { label: 'Active Students', value: stats.students, to: '/students', accent: '#2F7D5A' },
    { label: 'Classes', value: stats.classes, to: '/students', accent: '#B4903D' },
  ];
  const staffCards = [
    { label: 'Teaching Staff', value: stats.teaching, to: '/staff', accent: '#2E6E8E' },
    { label: 'Non-Teaching Staff', value: stats.nonTeaching, to: '/staff', accent: '#6B5B95' },
    { label: 'Total Staff', value: stats.teaching + stats.nonTeaching, to: '/staff', accent: '#1F2A44' },
  ];

  const renderCard = (c) => (
    <Link
      key={c.label}
      to={c.to}
      className="bg-white border border-ink/10 rounded-lg p-6 hover:shadow-md transition-shadow"
    >
      <div className="w-2 h-8 rounded-full mb-4" style={{ backgroundColor: c.accent }} />
      <p className="font-display text-4xl text-ink">{loading ? '—' : c.value}</p>
      <p className="text-sm text-slate2 mt-1">{c.label}</p>
    </Link>
  );

  return (
    <div>
      <PageHeader eyebrow="Overview" title={`Welcome back, ${user?.name?.split(' ')[0] || ''}`} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-5">{schoolCards.map(renderCard)}</div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-10">{staffCards.map(renderCard)}</div>

      {position && (
        <div className="bg-white border border-ink/10 rounded-lg p-6 mb-10 overflow-x-auto">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <h3 className="font-display text-lg text-ink">Staff position</h3>
            <Link to="/institute" className="text-xs text-slate2 underline">
              Edit in Institute Data
            </Link>
          </div>
          <table className="w-full max-w-xl text-sm border-collapse">
            <thead>
              <tr>
                {['POST', 'SANCTIONED', 'FILLED', 'VACANT'].map((h, i) => (
                  <th key={h} className={`border border-ink/40 px-3 py-2 ${i === 0 ? 'text-left' : 'text-center'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[['TEACHING', position.teaching], ['NON-TEACHING', position.nonTeaching]].map(([label, r]) => (
                <tr key={label} className="font-semibold">
                  <td className="border border-ink/40 px-3 py-2">{label}</td>
                  <td className="border border-ink/40 px-3 py-2 text-center">{r.sanctioned}</td>
                  <td className="border border-ink/40 px-3 py-2 text-center">{r.filled}</td>
                  <td className="border border-ink/40 px-3 py-2 text-center">{r.vacant}</td>
                </tr>
              ))}
              <tr className="font-semibold" style={{ backgroundColor: '#FFF59D' }}>
                <td className="border border-ink/40 px-3 py-2">TOTAL POSTS</td>
                <td className="border border-ink/40 px-3 py-2 text-center">{position.total.sanctioned}</td>
                <td className="border border-ink/40 px-3 py-2 text-center">{position.total.filled}</td>
                <td className="border border-ink/40 px-3 py-2 text-center">{position.total.vacant}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="bg-white border border-ink/10 rounded-lg p-6">
        <h3 className="font-display text-lg text-ink mb-3">Quick actions</h3>
        <div className="flex flex-wrap gap-3">
          <Link to="/students" className="text-sm px-4 py-2 rounded-md bg-ink text-paper hover:bg-ink-light">
            Add a student
          </Link>
          <Link to="/attendance" className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-paper">
            Mark today's attendance
          </Link>
          <Link to="/exams" className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-paper">
            Enter exam marks
          </Link>
          <Link to="/admissions" className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-paper">
            Process admission / withdrawal
          </Link>
        </div>
      </div>
    </div>
  );
}
