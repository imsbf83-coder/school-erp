import { useEffect, useState } from 'react';
import client from '../api/client';
import PageHeader from '../components/PageHeader';
import CSVImportPanel from '../components/CSVImportPanel';

const QUESTION_TYPES = [
  { value: 'MCQ_SINGLE', label: 'MCQ (Single Correct)' },
  { value: 'MCQ_MULTIPLE', label: 'MCQ (Multiple Correct)' },
  { value: 'SHORT_ANSWER', label: 'Short Answer' },
  { value: 'LONG_ANSWER', label: 'Long Answer / Essay' },
  { value: 'TRUE_FALSE', label: 'True / False' },
  { value: 'FILL_BLANKS', label: 'Fill in the Blanks' },
  { value: 'MATCH_THE_FOLLOWING', label: 'Match the Following' },
  { value: 'CASE_STUDY', label: 'Case Study / Passage' },
];

const DIFFICULTY_OPTIONS = [
  { value: 'EASY', label: 'Easy' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HARD', label: 'Hard' },
];

const BLOOM_OPTIONS = [
  { value: 'REMEMBER', label: 'Remember' },
  { value: 'UNDERSTAND', label: 'Understand' },
  { value: 'APPLY', label: 'Apply' },
  { value: 'ANALYZE', label: 'Analyze' },
  { value: 'EVALUATE', label: 'Evaluate' },
  { value: 'CREATE', label: 'Create' },
];

const BLUEPRINT_CATEGORIES = [
  { value: 'FBISE', label: 'FBISE Board Pattern' },
  { value: 'MID_TERM', label: 'Mid Term' },
  { value: 'FINAL', label: 'Final Exam' },
  { value: 'UNIT_TEST', label: 'Unit Test' },
  { value: 'CUSTOM', label: 'Custom' },
];

const PAPER_STATUSES = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'FINALIZED', label: 'Finalized' },
  { value: 'PRINTED', label: 'Printed' },
];

function OptionEditor({ options, onChange }) {
  function set(i, k, v) {
    const next = options.map((o, idx) => (idx === i ? { ...o, [k]: v } : o));
    onChange(next);
  }
  function add() {
    onChange([...options, { id: String.fromCharCode(65 + options.length), text: '', isCorrect: false }]);
  }
  function remove(i) {
    onChange(options.filter((_, idx) => idx !== i).map((o, idx) => ({ ...o, id: String.fromCharCode(65 + idx) })));
  }
  return (
    <div>
      <label className="block text-sm text-slate2 mb-1">Options & Correct Answer</label>
      <div className="space-y-2">
        {options.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-6 text-sm font-medium">{o.id}.</span>
            <input
              value={o.text}
              onChange={(e) => set(i, 'text', e.target.value)}
              placeholder={`Option ${o.id}`}
              className="flex-1 border border-ink/20 rounded-md px-3 py-2 text-sm bg-white"
            />
            <label className="flex items-center gap-1 text-xs text-slate2 whitespace-nowrap">
              <input type="checkbox" checked={!!o.isCorrect} onChange={(e) => set(i, 'isCorrect', e.target.checked)} />
              Correct
            </label>
            <button type="button" onClick={() => remove(i)} className="text-xs text-absent hover:underline">✕</button>
          </div>
        ))}
        <button type="button" onClick={add} className="text-sm text-ink hover:underline">+ Add Option</button>
      </div>
      {options.some((o) => o.isCorrect) && (
        <p className="text-xs text-present mt-1">✓ Answer marked</p>
      )}
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', required, placeholder, rows }) {
  return (
    <div>
      <label className="block text-sm text-slate2 mb-1">{label}</label>
      {rows ? (
        <textarea
          value={value}
          required={required}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          className="w-full border border-ink/20 rounded-md px-3 py-2 bg-white"
        />
      ) : (
        <input
          type={type}
          value={value}
          required={required}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="w-full border border-ink/20 rounded-md px-3 py-2 bg-white"
        />
      )}
    </div>
  );
}

function SelectField({ label, value, onChange, options, required, placeholder }) {
  return (
    <div>
      <label className="block text-sm text-slate2 mb-1">{label}</label>
      <select
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-ink/20 rounded-md px-3 py-2 bg-white"
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

function toast(message, type = 'info') {
  const existing = document.querySelector('.toast-container');
  if (existing) existing.remove();
  const container = document.createElement('div');
  container.className = 'toast-container fixed bottom-4 right-4 z-50';
  const colors = { info: 'bg-ink', success: 'bg-present', error: 'bg-absent', warning: 'bg-late' };
  container.innerHTML = `<div class="${colors[type]} text-white px-4 py-2 rounded-md shadow-lg">${message}</div>`;
  document.body.appendChild(container);
  setTimeout(() => container.remove(), 3000);
}

export default function QuestionsBank() {
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [blueprints, setBlueprints] = useState([]);
  const [papers, setPapers] = useState([]);
  const [stats, setStats] = useState(null);

  const [activeTab, setActiveTab] = useState('questions');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [filters, setFilters] = useState({
    classId: '',
    subjectId: '',
    chapterId: '',
    type: '',
    difficulty: '',
    bloomLevel: '',
    search: '',
    page: 1,
    pageSize: 20,
  });

  // Class/Subject/Chapter pickers inside the Add Question form
  const [modalSubjects, setModalSubjects] = useState([]);
  const [modalChapters, setModalChapters] = useState([]);
  // Blueprint modal pickers (independent of the filter row)
  const [bpModalSubjects, setBpModalSubjects] = useState([]);
  const [bpModalChapters, setBpModalChapters] = useState([]);
  // MCQ option editor
  const [optionEditor, setOptionEditor] = useState(false);
  // Upload a question paper and extract questions
  const [uploadModal, setUploadModal] = useState(false);
  const [uploadText, setUploadText] = useState('');
  const [uploadChapter, setUploadChapter] = useState('');
  const [uploadPreview, setUploadPreview] = useState([]);
  const [uploadClasses, setUploadClasses] = useState([]);
  const [uploadSubjects, setUploadSubjects] = useState([]);
  const [uploadChapters, setUploadChapters] = useState([]);
  const [uploadClass, setUploadClass] = useState('');
  const [uploadSubject, setUploadSubject] = useState('');

  const [questionModal, setQuestionModal] = useState(null);
  const [questionForm, setQuestionForm] = useState({
    classId: '',
    subjectId: '',
    chapterId: '',
    type: 'MCQ_SINGLE',
    text: '',
    content: '',
    options: [],
    answerKey: '',
    marks: 1,
    difficulty: 'MEDIUM',
    bloomLevel: '',
    tags: '',
    partialCredit: false,
  });

  const [blueprintModal, setBlueprintModal] = useState(null);
  const [blueprintForm, setBlueprintForm] = useState({
    classId: '',
    subjectId: '',
    name: '',
    category: 'CUSTOM',
    totalMarks: 100,
    duration: 180,
    instructions: '',
    items: [],
  });

  const [generateModal, setGenerateModal] = useState(null);
  const [generateForm, setGenerateForm] = useState({
    sets: ['A', 'B', 'C'],
    shuffle: true,
    seed: '',
  });

  const [paperView, setPaperView] = useState(null);

  async function loadClasses() {
    const { data } = await client.get('/classes');
    setClasses(data);
  }

  async function loadSubjects() {
    if (!filters.classId) { setSubjects([]); setChapters([]); return; }
    const { data } = await client.get('/questions/subjects', { params: { classId: filters.classId } });
    setSubjects(data);
    setChapters([]);
  }

  async function loadChapters() {
    if (!filters.subjectId) { setChapters([]); return; }
    const { data } = await client.get('/questions/chapters', { params: { subjectId: filters.subjectId } });
    setChapters(data);
  }

  async function loadModalSubjects(classId) {
    if (!classId) { setModalSubjects([]); setModalChapters([]); return; }
    const { data } = await client.get('/questions/subjects', { params: { classId } });
    setModalSubjects(data);
  }
  async function loadModalChapters(subjectId) {
    if (!subjectId) { setModalChapters([]); return; }
    const { data } = await client.get('/questions/chapters', { params: { subjectId } });
    setModalChapters(data);
  }
  async function loadBpSubjects(classId) {
    if (!classId) { setBpModalSubjects([]); setBpModalChapters([]); return; }
    const { data } = await client.get('/questions/subjects', { params: { classId } });
    setBpModalSubjects(data);
  }
  async function loadBpChapters(subjectId) {
    if (!subjectId) { setBpModalChapters([]); return; }
    const { data } = await client.get('/questions/chapters', { params: { subjectId } });
    setBpModalChapters(data);
  }
  async function loadUploadSubjects(classId) {
    if (!classId) { setUploadSubjects([]); setUploadChapters([]); return; }
    const { data } = await client.get('/questions/subjects', { params: { classId } });
    setUploadSubjects(data);
  }
  async function loadUploadChapters(subjectId) {
    if (!subjectId) { setUploadChapters([]); return; }
    const { data } = await client.get('/questions/chapters', { params: { subjectId } });
    setUploadChapters(data);
  }

  // Parse pasted/uploaded paper text into questions + options.
  function parsePaper(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const out = [];
    let cur = null;
    for (const line of lines) {
      const qm = line.match(/^(?:Q|Question|q)?\s*\d+[.)]\s+(.+)/);
      const om = line.match(/^([A-D])[.)]\s+(.+)/);
      if (qm && !om) {
        if (cur) out.push(cur);
        cur = { text: qm[1], type: 'SHORT_ANSWER', options: [], answerKey: '' };
      } else if (om && cur) {
        const correct = /\*|✓|✔/.test(om[2]);
        cur.options.push({ id: om[1], text: om[2].replace(/\*|✓|✔/g, '').trim(), isCorrect: correct });
        cur.type = 'MCQ_SINGLE';
      } else if (cur) {
        cur.text += ' ' + line;
      }
    }
    if (cur) out.push(cur);
    return out;
  }

  function runParse() {
    setUploadPreview(parsePaper(uploadText));
  }
  function clearUpload() {
    setUploadModal(false); setUploadText(''); setUploadPreview([]); setUploadChapter('');
    setUploadClass(''); setUploadSubject(''); setUploadSubjects([]); setUploadChapters([]);
  }
  async function importUploaded() {
    if (!uploadChapter) { toast('Pick a chapter first', 'warning'); return; }
    if (!uploadPreview.length) { toast('No questions parsed', 'warning'); return; }
    setSaving(true);
    try {
      const questions = uploadPreview.map(q => ({
        chapterId: Number(uploadChapter),
        type: q.options.length ? 'MCQ_SINGLE' : 'SHORT_ANSWER',
        text: q.text,
        content: q.options.length ? JSON.stringify(q.options) : null,
        answerKey: q.options.length ? null : (q.answerKey || null),
        marks: 1,
        difficulty: 'MEDIUM',
      }));
      const { data } = await client.post('/questions/bulk', { questions });
      toast(`Imported ${data.created}, failed ${data.failed}`, data.failed ? 'warning' : 'success');
      clearUpload();
      loadQuestions();
    } catch (err) {
      toast(err.response?.data?.error || 'Import failed', 'error');
    } finally { setSaving(false); }
  }

  async function loadQuestions() {
    setLoading(true);
    try {
      const params = { pageSize: filters.pageSize, page: filters.page };
      Object.entries(filters).forEach(([k, v]) => {
        if (v && !['page', 'pageSize'].includes(k)) params[k] = v;
      });
      const { data } = await client.get('/questions', { params });
      setQuestions(data.questions);
    } finally {
      setLoading(false);
    }
  }

  async function loadBlueprints() {
    const { data } = await client.get('/questions/blueprints', { params: { classId: filters.classId, subjectId: filters.subjectId } });
    setBlueprints(data);
  }

  async function loadPapers() {
    const { data } = await client.get('/questions/papers', { params: { blueprintId: blueprintModal?.blueprintId } });
    setPapers(data);
  }

  async function loadStats() {
    const { data } = await client.get('/questions/stats/overview', { params: { classId: filters.classId, subjectId: filters.subjectId } });
    setStats(data);
  }

  useEffect(() => { loadClasses(); }, []);
  useEffect(() => { loadSubjects(); }, [filters.classId]);
  useEffect(() => { loadChapters(); }, [filters.subjectId]);
  useEffect(() => { loadQuestions(); }, [filters]);
  useEffect(() => { loadBlueprints(); }, [filters.classId, filters.subjectId]);
  useEffect(() => { if (activeTab === 'papers') loadPapers(); }, [activeTab, blueprintModal]);
  useEffect(() => { if (activeTab === 'stats') loadStats(); }, [activeTab, filters.classId, filters.subjectId]);

  function updateFilter(key, value) {
    setFilters(f => { const n = { ...f, [key]: value }; if (key !== 'page') n.page = 1; return n; });
  }

  function clearFilters() {
    setFilters({ classId: '', subjectId: '', chapterId: '', type: '', difficulty: '', bloomLevel: '', search: '', page: 1, pageSize: 20 });
  }

  function openQuestionModal(mode, q = null) {
    if (mode === 'create') {
      setQuestionForm({ classId: filters.classId || '', subjectId: filters.subjectId || '', chapterId: filters.chapterId || '', type: 'MCQ_SINGLE', text: '', content: '', options: [], answerKey: '', marks: 1, difficulty: 'MEDIUM', bloomLevel: '', tags: '', partialCredit: false });
      loadModalSubjects(filters.classId);
      loadModalChapters(filters.subjectId);
    } else {
      let opts = [];
      if (['MCQ_SINGLE', 'MCQ_MULTIPLE'].includes(q.type) && q.content) {
        try { const arr = JSON.parse(q.content); if (Array.isArray(arr)) opts = arr; } catch {}
      }
      setQuestionForm({
        classId: q.chapter?.subject?.classId || '',
        subjectId: q.chapter?.subjectId || '',
        chapterId: q.chapterId,
        type: q.type,
        text: q.text,
        content: q.content || '',
        options: opts,
        answerKey: q.answerKey || '',
        marks: q.marks,
        difficulty: q.difficulty,
        bloomLevel: q.bloomLevel || '',
        tags: q.tags || '',
        partialCredit: q.partialCredit || false,
      });
      loadModalSubjects(q.chapter?.subject?.classId || '');
      loadModalChapters(q.chapter?.subjectId || '');
    }
    setQuestionModal({ mode, question: q });
  }

  async function submitQuestion(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...questionForm };
      if (['MCQ_SINGLE', 'MCQ_MULTIPLE'].includes(questionForm.type)) {
        if (questionForm.options.length) {
          payload.content = JSON.stringify(questionForm.options);
        }
      }
      if (questionModal.mode === 'create') {
        await client.post('/questions', payload);
        toast('Question created', 'success');
      } else {
        await client.put(`/questions/${questionModal.question.id}`, payload);
        toast('Question updated', 'success');
      }
      setQuestionModal(null);
      loadQuestions();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to save question', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function deleteQuestion(id) {
    if (!window.confirm('Delete this question?')) return;
    try {
      await client.delete(`/questions/${id}`);
      toast('Question deleted', 'success');
      loadQuestions();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to delete', 'error');
    }
  }

  function openBlueprintModal(mode, bp = null) {
    if (mode === 'create') {
      setBlueprintForm({ classId: filters.classId || '', subjectId: filters.subjectId || '', name: '', category: 'CUSTOM', totalMarks: 100, duration: 180, instructions: '', items: [] });
      loadBpSubjects(filters.classId);
      loadBpChapters(filters.subjectId);
    } else {
      setBlueprintForm({
        classId: bp.classId,
        subjectId: bp.subjectId,
        name: bp.name,
        category: bp.category,
        totalMarks: bp.totalMarks,
        duration: bp.duration,
        instructions: bp.instructions || '',
        items: bp.items.map(i => ({ chapterId: i.chapterId, questionType: i.questionType, difficulty: i.difficulty, marks: i.marks, count: i.count })),
      });
    }
    loadBpSubjects(bp.classId);
    loadBpChapters(bp.subjectId);
    setBlueprintModal({ mode, blueprint: bp });
  }

  async function submitBlueprint(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (blueprintModal.mode === 'create') {
        await client.post('/questions/blueprints', blueprintForm);
        toast('Blueprint created', 'success');
      } else {
        await client.put(`/questions/blueprints/${blueprintModal.blueprint.id}`, blueprintForm);
        toast('Blueprint updated', 'success');
      }
      setBlueprintModal(null);
      loadBlueprints();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to save blueprint', 'error');
    } finally {
      setSaving(false);
    }
  }

  function addBlueprintItem() {
    setBlueprintForm(f => ({ ...f, items: [...f.items, { chapterId: '', questionType: '', difficulty: '', marks: '', count: 1 }] }));
  }

  function updateBlueprintItem(idx, key, value) {
    setBlueprintForm(f => {
      const items = [...f.items];
      items[idx] = { ...items[idx], [key]: value };
      return { ...f, items };
    });
  }

  function removeBlueprintItem(idx) {
    setBlueprintForm(f => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
  }

  async function deleteBlueprint(id) {
    if (!window.confirm('Delete this blueprint?')) return;
    try {
      await client.delete(`/questions/blueprints/${id}`);
      toast('Blueprint deleted', 'success');
      loadBlueprints();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to delete', 'error');
    }
  }

  function openGenerateModal(bp) {
    setGenerateModal({ blueprintId: bp.id, blueprintName: bp.name });
    setGenerateForm({ sets: ['A', 'B', 'C'], shuffle: true, seed: '' });
  }

  async function submitGenerate(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await client.post(`/questions/blueprints/${generateModal.blueprintId}/generate`, generateForm);
      toast(`Generated ${data.papers.filter(p => !p.error).length} set(s)`, 'success');
      setGenerateModal(null);
      if (blueprintModal?.blueprintId === generateModal.blueprintId) loadPapers();
      loadBlueprints();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to generate', 'error');
    } finally {
      setSaving(false);
    }
  }

  function addGenerateSet() {
    const nextLetter = String.fromCharCode(65 + generateForm.sets.length);
    setGenerateForm(f => ({ ...f, sets: [...f.sets, nextLetter] }));
  }

  function removeGenerateSet(idx) {
    setGenerateForm(f => ({ ...f, sets: f.sets.filter((_, i) => i !== idx) }));
  }

  function openPaperView(paper) {
    client.get(`/questions/papers/${paper.id}`).then(({ data }) => setPaperView(data));
  }

  async function updatePaperStatus(paperId, status) {
    try {
      await client.put(`/questions/papers/${paperId}`, { status });
      toast(`Paper marked ${status}`, 'success');
      loadPapers();
      if (paperView?.id === paperId) openPaperView({ ...paperView, status });
    } catch (err) {
      toast(err.response?.data?.error || 'Failed', 'error');
    }
  }

  async function deletePaper(id) {
    if (!window.confirm('Delete this generated paper?')) return;
    try {
      await client.delete(`/questions/papers/${id}`);
      toast('Paper deleted', 'success');
      loadPapers();
      loadBlueprints();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed', 'error');
    }
  }

  const classOptions = classes.map(c => ({ value: c.id, label: c.name }));
  const subjectOptions = subjects.map(s => ({ value: s.id, label: s.name }));
  const chapterOptions = chapters.map(c => ({ value: c.id, label: c.name }));

  return (
    <div>
      <PageHeader
        eyebrow="Module"
        title="Questions Bank"
        action={
          <div className="flex gap-2">
            {activeTab === 'questions' && (
              <>
                <button
                  onClick={() => { setUploadModal(true); setUploadClasses(classes); }}
                  className="text-sm px-4 py-2 rounded-md border border-ink/20 text-ink hover:bg-white"
                >
                  Upload Paper
                </button>
                <button
                  onClick={() => openQuestionModal('create')}
                  className="text-sm px-4 py-2 rounded-md bg-ink text-white hover:bg-ink-light"
                >
                  + Add Question
                </button>
              </>
            )}
            {activeTab === 'blueprints' && (
              <button
                onClick={() => openBlueprintModal('create')}
                className="text-sm px-4 py-2 rounded-md bg-ink text-white hover:bg-ink-light"
              >
                + New Blueprint
              </button>
            )}
          </div>
        }
      />

      <div className="mb-4 border-b border-ink/10">
        <nav className="flex gap-6" aria-label="Questions Bank tabs">
          {[
            { id: 'questions', label: 'Questions', icon: '📝' },
            { id: 'blueprints', label: 'Blueprints', icon: '📐' },
            { id: 'papers', label: 'Generated Papers', icon: '📄' },
            { id: 'stats', label: 'Statistics', icon: '📊' },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => { setActiveTab(t.id); setFilters(f => ({ ...f, page: 1 })); }}
              className={`pb-3 text-sm font-medium border-b-2 transition ${activeTab === t.id ? 'border-ink text-ink' : 'border-transparent text-slate2 hover:text-ink'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {(activeTab === 'questions' || activeTab === 'blueprints') && (
        <form onSubmit={e => e.preventDefault()} className="mb-5 bg-white border border-ink/10 rounded-lg p-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs text-slate2 mb-1">Class</label>
              <select value={filters.classId} onChange={e => updateFilter('classId', e.target.value)} className="w-full border border-ink/20 rounded-md px-2 py-2 text-sm bg-white">
                <option value="">All Classes</option>
                {classOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate2 mb-1">Subject</label>
              <select value={filters.subjectId} onChange={e => updateFilter('subjectId', e.target.value)} className="w-full border border-ink/20 rounded-md px-2 py-2 text-sm bg-white">
                <option value="">All Subjects</option>
                {subjectOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate2 mb-1">Chapter</label>
              <select value={filters.chapterId} onChange={e => updateFilter('chapterId', e.target.value)} className="w-full border border-ink/20 rounded-md px-2 py-2 text-sm bg-white">
                <option value="">All Chapters</option>
                {chapterOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            {activeTab === 'questions' && (
              <>
                <div>
                  <label className="block text-xs text-slate2 mb-1">Type</label>
                  <select value={filters.type} onChange={e => updateFilter('type', e.target.value)} className="w-full border border-ink/20 rounded-md px-2 py-2 text-sm bg-white">
                    <option value="">All Types</option>
                    {QUESTION_TYPES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate2 mb-1">Difficulty</label>
                  <select value={filters.difficulty} onChange={e => updateFilter('difficulty', e.target.value)} className="w-full border border-ink/20 rounded-md px-2 py-2 text-sm bg-white">
                    <option value="">All</option>
                    {DIFFICULTY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate2 mb-1">Bloom's</label>
                  <select value={filters.bloomLevel} onChange={e => updateFilter('bloomLevel', e.target.value)} className="w-full border border-ink/20 rounded-md px-2 py-2 text-sm bg-white">
                    <option value="">All</option>
                    {BLOOM_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
              </>
            )}
            <div>
              <label className="block text-xs text-slate2 mb-1">Search</label>
              <input value={filters.search} onChange={e => updateFilter('search', e.target.value)} placeholder="Question text..." className="w-full border border-ink/20 rounded-md px-2 py-2 text-sm bg-white" />
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <button type="button" onClick={clearFilters} className="text-sm px-4 py-2 rounded-md text-slate2 hover:underline">Clear filters</button>
          </div>
        </form>
      )}

      {activeTab === 'questions' && (
        <div>
          {loading ? <p className="text-slate2">Loading…</p> : (
            <div className="bg-white border border-ink/10 rounded-lg overflow-x-auto">
              <table className="w-full text-sm min-w-[1000px]">
                <thead>
                  <tr className="border-b border-ink/10 text-left">
                    <th className="px-4 py-3">Question</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Chapter</th>
                    <th className="px-4 py-3">Marks</th>
                    <th className="px-4 py-3">Difficulty</th>
                    <th className="px-4 py-3">Bloom</th>
                    <th className="px-4 py-3">Used</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {questions.length === 0 ? (
                    <tr><td className="px-4 py-6 text-slate2" colSpan={8}>No questions found. Click + Add Question to create one.</td></tr>
                  ) : (
                    questions.map(q => (
                      <tr key={q.id} className="border-b border-ink/5 last:border-0">
                        <td className="px-4 py-3 max-w-xs truncate" title={q.text}>{q.text}</td>
                        <td className="px-4 py-3"><span className="text-xs px-2 py-1 rounded bg-slate2/10">{q.type}</span></td>
                        <td className="px-4 py-3 text-slate2">{q.chapter?.name} / {q.chapter?.subject?.name}</td>
                        <td className="px-4 py-3 text-center">{q.marks}</td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-1 rounded ${q.difficulty === 'EASY' ? 'bg-present/10 text-present' : q.difficulty === 'HARD' ? 'bg-absent/10 text-absent' : 'bg-late/10 text-late'}`}>
                            {q.difficulty}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate2 text-xs">{q.bloomLevel || '—'}</td>
                        <td className="px-4 py-3 text-center text-slate2">{q._count?.paperQuestions || 0}</td>
                        <td className="px-4 py-3 space-x-2">
                          <button onClick={() => openQuestionModal('edit', q)} className="text-xs text-ink hover:underline">Edit</button>
                          <button onClick={() => deleteQuestion(q.id)} className="text-xs text-absent hover:underline">Delete</button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'blueprints' && (
        <div>
          <div className="bg-white border border-ink/10 rounded-lg overflow-x-auto">
            <table className="w-full text-sm min-w-[1000px]">
              <thead>
                <tr className="border-b border-ink/10 text-left">
                  <th className="px-4 py-3">Blueprint</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Class / Subject</th>
                  <th className="px-4 py-3">Total Marks</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Papers</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {blueprints.length === 0 ? (
                  <tr><td className="px-4 py-6 text-slate2" colSpan={8}>No blueprints. Click + New Blueprint to create one.</td></tr>
                ) : (
                  blueprints.map(bp => (
                    <tr key={bp.id} className="border-b border-ink/5 last:border-0">
                      <td className="px-4 py-3 font-medium">{bp.name}</td>
                      <td className="px-4 py-3"><span className="text-xs px-2 py-1 rounded bg-brass/10 text-brass-dark">{bp.category}</span></td>
                      <td className="px-4 py-3 text-slate2">{bp.class?.name} / {bp.subject?.name}</td>
                      <td className="px-4 py-3 text-center">{bp.totalMarks}</td>
                      <td className="px-4 py-3 text-center text-slate2">{bp.duration} min</td>
                      <td className="px-4 py-3 text-center text-slate2">{bp.items?.length || 0}</td>
                      <td className="px-4 py-3 text-center text-slate2">{bp._count?.papers || 0}</td>
                      <td className="px-4 py-3 space-x-2">
                        <button onClick={() => openBlueprintModal('edit', bp)} className="text-xs text-ink hover:underline">Edit</button>
                        <button onClick={() => openGenerateModal(bp)} className="text-xs text-present hover:underline">Generate</button>
                        <button onClick={() => deleteBlueprint(bp.id)} className="text-xs text-absent hover:underline">Delete</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'papers' && (
        <div>
          <p className="text-sm text-slate2 mb-4">Select a blueprint from the list to view its generated papers.</p>
          {papers.length === 0 ? (
            <p className="text-slate2">No papers generated yet. Use "Generate" on a blueprint.</p>
          ) : (
            <div className="bg-white border border-ink/10 rounded-lg overflow-x-auto">
              <table className="w-full text-sm min-w-[1000px]">
                <thead>
                  <tr className="border-b border-ink/10 text-left">
                    <th className="px-4 py-3">Paper</th>
                    <th className="px-4 py-3">Set</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Questions</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {papers.map(p => (
                    <tr key={p.id} className="border-b border-ink/5 last:border-0">
                      <td className="px-4 py-3 font-medium">{p.title}</td>
                      <td className="px-4 py-3 text-center">{p.setLabel}</td>
                      <td className="px-4 py-3">
                        <select
                          value={p.status}
                          onChange={e => updatePaperStatus(p.id, e.target.value)}
                          className={`text-xs px-2 py-1 rounded-full font-medium border-0 ${PAPER_STATUSES.find(s => s.value === p.status)?.label}`}
                        >
                          {PAPER_STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-center text-slate2">{p._count?.questions || 0}</td>
                      <td className="px-4 py-3 text-slate2 text-xs">{new Date(p.createdAt).toLocaleDateString()}</td>
                      <td className="px-4 py-3 space-x-2">
                        <button onClick={() => openPaperView(p)} className="text-xs text-ink hover:underline">View</button>
                        <button onClick={() => deletePaper(p.id)} className="text-xs text-absent hover:underline">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'stats' && stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white border border-ink/10 rounded-lg p-6 text-center">
            <p className="text-3xl font-bold text-ink">{stats.total}</p>
            <p className="text-sm text-slate2">Total Questions</p>
          </div>
          <div className="bg-white border border-ink/10 rounded-lg p-6">
            <h4 className="text-sm font-medium text-ink mb-3">By Type</h4>
            <div className="space-y-2">
              {stats.byType.map(t => (
                <div key={t.type} className="flex justify-between text-sm">
                  <span className="text-slate2">{t.type}</span>
                  <span className="font-medium">{t.count}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-white border border-ink/10 rounded-lg p-6">
            <h4 className="text-sm font-medium text-ink mb-3">By Difficulty</h4>
            <div className="space-y-2">
              {stats.byDifficulty.map(d => (
                <div key={d.difficulty} className="flex justify-between text-sm">
                  <span className="text-slate2">{d.difficulty}</span>
                  <span className="font-medium">{d.count}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-white border border-ink/10 rounded-lg p-6">
            <h4 className="text-sm font-medium text-ink mb-3">By Bloom's</h4>
            <div className="space-y-2">
              {stats.byBloom.map(b => (
                <div key={b.bloomLevel} className="flex justify-between text-sm">
                  <span className="text-slate2">{b.bloomLevel}</span>
                  <span className="font-medium">{b.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {uploadModal && (
        <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white border border-ink/10 rounded-lg p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-sm font-medium text-ink mb-4">Upload Question Paper</h3>
            <p className="text-xs text-slate2 mb-3">Paste the paper text below (or pick a .txt file). Questions auto-detect as lines like "1. ..." / "Q1) ..." with options A, B, C, D marked correct by * or ✓.</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-3">
              <SelectField label="Class*" value={uploadClass}
                onChange={v => { setUploadClass(v); setUploadSubject(''); setUploadChapter(''); loadUploadSubjects(v); }}
                options={uploadClasses.map(c => ({ value: c.id, label: c.name }))} required />
              <SelectField label="Subject*" value={uploadSubject}
                onChange={v => { setUploadSubject(v); setUploadChapter(''); loadUploadChapters(v); }}
                options={uploadSubjects.map(x => ({ value: x.id, label: x.name }))} required placeholder="Select subject" />
              <SelectField label="Chapter*" value={uploadChapter} onChange={v => setUploadChapter(v)}
                options={uploadChapters.map(x => ({ value: x.id, label: x.name }))} required placeholder="Select chapter" />
            </div>

            <textarea
              value={uploadText}
              onChange={e => setUploadText(e.target.value)}
              rows={10}
              placeholder={"1. What is the capital of Pakistan?\\nA) Karachi\\nB) Islamabad *\\nC) Lahore\\nD) Peshawar\\n\\n2. Explain photosynthesis."}
              className="w-full border border-ink/20 rounded-md px-3 py-2 bg-white font-mono text-xs mb-3"
            />

            <div className="flex gap-2 mb-3">
              <button type="button" onClick={runParse} className="text-sm px-4 py-2 rounded-md bg-ink text-white hover:bg-ink-light">Parse</button>
              <label className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-white cursor-pointer">
                Upload .txt
                <input type="file" accept=".txt" className="hidden"
                  onChange={e => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => { setUploadText(String(r.result)); runParse(); };
                    r.readAsText(f);
                  }} />
              </label>
              <button type="button" onClick={clearUpload} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-white ml-auto">Cancel</button>
            </div>

            {uploadPreview.length > 0 && (
              <div className="border border-ink/10 rounded-lg p-3 mb-3 max-h-64 overflow-y-auto">
                <p className="text-xs text-slate2 mb-2">Preview — {uploadPreview.length} question(s) found:</p>
                {uploadPreview.map((q, i) => (
                  <div key={i} className="text-sm border-b border-ink/5 py-2 last:border-0">
                    <div className="font-medium">Q{i + 1}. {q.text}</div>
                    {q.options.length > 0 && (
                      <div className="text-xs text-slate2 ml-4 mt-1">
                        {q.options.map(o => <div key={o.id} className={o.isCorrect ? 'text-present font-medium' : ''}>{o.id}. {o.text}{o.isCorrect ? ' ✓' : ''}</div>)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2 justify-end">
              <button type="button" onClick={clearUpload} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-white">Cancel</button>
              <button type="button" onClick={importUploaded} disabled={saving || !uploadPreview.length} className="text-sm px-4 py-2 rounded-md bg-present text-white hover:opacity-90 disabled:opacity-50">
                {saving ? 'Importing…' : `Import ${uploadPreview.length} question(s)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {questionModal && (
        <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <form onSubmit={submitQuestion} className="bg-white border border-ink/10 rounded-lg p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-sm font-medium text-ink mb-4">{questionModal.mode === 'create' ? 'Add Question' : 'Edit Question'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <SelectField label="Class*" value={questionForm.classId}
                onChange={v => { setQuestionForm({ ...questionForm, classId: v, subjectId: '', chapterId: '' }); loadModalSubjects(v); }}
                options={classOptions} required />
              <SelectField label="Subject*" value={questionForm.subjectId}
                onChange={v => { setQuestionForm({ ...questionForm, subjectId: v, chapterId: '' }); loadModalChapters(v); }}
                options={modalSubjects.map(x => ({ value: x.id, label: x.name }))} required placeholder="Select subject" />
              <SelectField label="Chapter*" value={questionForm.chapterId} onChange={v => setQuestionForm({ ...questionForm, chapterId: v })}
                options={modalChapters.map(x => ({ value: x.id, label: x.name }))} required placeholder="Select chapter" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <SelectField label="Type*" value={questionForm.type} onChange={v => setQuestionForm({ ...questionForm, type: v })} options={QUESTION_TYPES} required />
              <Field label="Marks*" type="number" value={questionForm.marks} onChange={v => setQuestionForm({ ...questionForm, marks: Number(v) || 1 })} required />
              <SelectField label="Difficulty*" value={questionForm.difficulty} onChange={v => setQuestionForm({ ...questionForm, difficulty: v })} options={DIFFICULTY_OPTIONS} required />
              <SelectField label="Bloom's Level" value={questionForm.bloomLevel} onChange={v => setQuestionForm({ ...questionForm, bloomLevel: v })} options={BLOOM_OPTIONS} placeholder="Optional" />
              <Field label="Tags (comma-separated)" value={questionForm.tags} onChange={v => setQuestionForm({ ...questionForm, tags: v })} placeholder="algebra,quadratic,board-exam" />
            </div>
            <Field label="Question Text*" value={questionForm.text} onChange={v => setQuestionForm({ ...questionForm, text: v })} required rows={3} />
            {['MCQ_SINGLE', 'MCQ_MULTIPLE'].includes(questionForm.type) && (
              <OptionEditor
                options={questionForm.options}
                onChange={(opts) => setQuestionForm({ ...questionForm, options: opts })}
              />
            )}
            {questionForm.type === 'MATCH_THE_FOLLOWING' && (
              <Field label="Match Pairs (JSON)*" value={questionForm.content} onChange={v => setQuestionForm({ ...questionForm, content: v })} placeholder='[{"left":"Item 1","right":"Item A"},{"left":"Item 2","right":"Item B"}]' rows={4} />
            )}
            {questionForm.type === 'CASE_STUDY' && (
              <Field label="Passage / Case Study Text*" value={questionForm.content} onChange={v => setQuestionForm({ ...questionForm, content: v })} rows={5} />
            )}
            {['SHORT_ANSWER', 'LONG_ANSWER', 'TRUE_FALSE', 'FILL_BLANKS'].includes(questionForm.type) && (
              <Field label="Answer Key / Marking Guide" value={questionForm.answerKey} onChange={v => setQuestionForm({ ...questionForm, answerKey: v })} rows={3} />
            )}
            {questionForm.type === 'MCQ_MULTIPLE' && (
              <label className="flex items-center gap-2 text-sm text-slate2 mt-2">
                <input type="checkbox" checked={questionForm.partialCredit} onChange={e => setQuestionForm({ ...questionForm, partialCredit: e.target.checked })} />
                Partial credit for partially correct answers
              </label>
            )}
            <div className="flex gap-2 justify-end mt-5">
              <button type="button" onClick={() => setQuestionModal(null)} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-white">Cancel</button>
              <button type="submit" disabled={saving} className="text-sm px-4 py-2 rounded-md bg-ink text-white hover:bg-ink-light disabled:opacity-50">
                {saving ? 'Saving…' : questionModal.mode === 'create' ? 'Create Question' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {blueprintModal && (
        <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <form onSubmit={submitBlueprint} className="bg-white border border-ink/10 rounded-lg p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-sm font-medium text-ink mb-4">{blueprintModal.mode === 'create' ? 'New Blueprint' : 'Edit Blueprint'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <SelectField label="Class*" value={blueprintForm.classId}
                onChange={v => { setBlueprintForm({ ...blueprintForm, classId: v, subjectId: '', items: [] }); loadBpSubjects(v); }}
                options={classOptions} required />
              <SelectField label="Subject*" value={blueprintForm.subjectId}
                onChange={v => { setBlueprintForm({ ...blueprintForm, subjectId: v, items: [] }); loadBpChapters(v); }}
                options={bpModalSubjects.map(x => ({ value: x.id, label: x.name }))} required placeholder="Select subject" />
              <Field label="Name*" value={blueprintForm.name} onChange={v => setBlueprintForm({ ...blueprintForm, name: v })} required placeholder="e.g., FBISE Class 9 Mathematics - Annual" />
              <SelectField label="Category*" value={blueprintForm.category} onChange={v => setBlueprintForm({ ...blueprintForm, category: v })} options={BLUEPRINT_CATEGORIES} required />
              <Field label="Total Marks*" type="number" value={blueprintForm.totalMarks} onChange={v => setBlueprintForm({ ...blueprintForm, totalMarks: Number(v) || 100 })} required />
              <Field label="Duration (min)*" type="number" value={blueprintForm.duration} onChange={v => setBlueprintForm({ ...blueprintForm, duration: Number(v) || 180 })} required />
            </div>
            <Field label="Instructions (printed on paper)" value={blueprintForm.instructions} onChange={v => setBlueprintForm({ ...blueprintForm, instructions: v })} rows={2} />

            <h4 className="text-sm font-medium text-ink mb-3">Blueprint Items</h4>
            {blueprintForm.items.length === 0 ? (
              <p className="text-sm text-slate2 mb-3">No items added. Click "Add Item" to define question distribution.</p>
            ) : (
              <div className="space-y-3 mb-4 max-h-60 overflow-y-auto">
                {blueprintForm.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-3 bg-slate2/5 rounded border border-ink/10">
                    <SelectField label="Chapter*" value={item.chapterId} onChange={v => updateBlueprintItem(idx, 'chapterId', v)} options={bpModalChapters.map(x => ({ value: x.id, label: x.name }))} required placeholder="Chapter" />
                    <SelectField label="Type" value={item.questionType} onChange={v => updateBlueprintItem(idx, 'questionType', v)} options={QUESTION_TYPES} placeholder="Any type" />
                    <SelectField label="Difficulty" value={item.difficulty} onChange={v => updateBlueprintItem(idx, 'difficulty', v)} options={DIFFICULTY_OPTIONS} placeholder="Any" />
                    <Field label="Marks" type="number" value={item.marks} onChange={v => updateBlueprintItem(idx, 'marks', v ? Number(v) : '')} placeholder="Any" />
                    <Field label="Count*" type="number" value={item.count} onChange={v => updateBlueprintItem(idx, 'count', Number(v) || 1)} required />
                    <button type="button" onClick={() => removeBlueprintItem(idx)} className="self-end text-absent hover:underline text-sm">Remove</button>
                  </div>
                ))}
              </div>
            )}
            <button type="button" onClick={addBlueprintItem} className="text-sm text-ink hover:underline mb-4">+ Add Item</button>

            <div className="flex gap-2 justify-end mt-5">
              <button type="button" onClick={() => setBlueprintModal(null)} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-white">Cancel</button>
              <button type="submit" disabled={saving} className="text-sm px-4 py-2 rounded-md bg-ink text-white hover:bg-ink-light disabled:opacity-50">
                {saving ? 'Saving…' : blueprintModal.mode === 'create' ? 'Create Blueprint' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {generateModal && (
        <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
          <form onSubmit={submitGenerate} className="bg-white border border-ink/10 rounded-lg p-6 w-full max-w-md">
            <h3 className="text-sm font-medium text-ink mb-4">Generate Papers: {generateModal.blueprintName}</h3>
            <div className="mb-4">
              <label className="block text-sm text-slate2 mb-2">Sets to Generate</label>
              <div className="space-y-2">
                {generateForm.sets.map((set, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input value={set} readOnly className="w-10 text-center border border-ink/20 rounded px-2 py-1 bg-white" />
                    <span className="text-sm text-slate2">Set {set}</span>
                    {generateForm.sets.length > 1 && <button type="button" onClick={() => removeGenerateSet(idx)} className="text-absent hover:underline text-sm">Remove</button>}
                  </div>
                ))}
                {generateForm.sets.length < 10 && (
                  <button type="button" onClick={addGenerateSet} className="text-sm text-ink hover:underline">+ Add Another Set</button>
                )}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate2 mb-2">
              <input type="checkbox" checked={generateForm.shuffle} onChange={e => setGenerateForm({ ...generateForm, shuffle: e.target.checked })} />
              Shuffle question order & MCQ options
            </label>
            <Field label="Random Seed (optional)" type="number" value={generateForm.seed} onChange={v => setGenerateForm({ ...generateForm, seed: v })} placeholder="For reproducible shuffling" />
            <p className="text-xs text-slate2 mt-2">Uses blueprint item criteria to randomly select questions. Shuffling creates unique variants (Set A, B, C).</p>
            <div className="flex gap-2 justify-end mt-5">
              <button type="button" onClick={() => setGenerateModal(null)} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-white">Cancel</button>
              <button type="submit" disabled={saving} className="text-sm px-4 py-2 rounded-md bg-present text-white hover:opacity-90 disabled:opacity-50">
                {saving ? 'Generating…' : 'Generate Papers'}
              </button>
            </div>
          </form>
        </div>
      )}

      {paperView && (
        <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white border border-ink/10 rounded-lg p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-lg font-medium text-ink">{paperView.title}</h3>
                <p className="text-sm text-slate2">Set {paperView.setLabel} · {paperView.blueprint?.name}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setPaperView(null)} className="text-sm px-4 py-2 rounded-md border border-ink/20 hover:bg-white">Close</button>
                <button onClick={() => updatePaperStatus(paperView.id, 'FINALIZED')} disabled={paperView.status === 'FINALIZED'} className="text-sm px-4 py-2 rounded-md bg-present text-white hover:opacity-90 disabled:opacity-50">Finalize</button>
                <button onClick={() => updatePaperStatus(paperView.id, 'PRINTED')} disabled={paperView.status === 'PRINTED'} className="text-sm px-4 py-2 rounded-md bg-ink text-white hover:bg-ink-light disabled:opacity-50">Mark Printed</button>
              </div>
            </div>

            <div className="border-t border-ink/10 pt-4">
              <h4 className="text-sm font-medium text-ink mb-3">Questions ({paperView.questions?.length || 0})</h4>
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {paperView.questions?.map((pq, idx) => {
                  const q = pq.question;
                  return (
                    <div key={pq.id} className="p-3 border border-ink/10 rounded bg-slate2/5">
                      <div className="flex justify-between mb-2">
                        <span className="font-medium">Q{idx + 1} ({pq.allocatedMarks} marks)</span>
                        <span className="text-xs text-slate2">{q.type} · {q.difficulty}</span>
                      </div>
                      <p className="text-sm mb-2">{q.text}</p>
                      {['MCQ_SINGLE', 'MCQ_MULTIPLE'].includes(q.type) && q.content && (
                        <div className="text-sm text-slate2 ml-4 space-y-1">
                          {(() => {
                            try {
                              const opts = JSON.parse(q.content);
                              return opts.map(o => (
                                <div key={o.id} className={o.isCorrect ? 'text-present font-medium' : ''}>
                                  {o.id}. {o.text}{o.isCorrect ? ' ✓' : ''}
                                </div>
                              ));
                            } catch { return <span>Invalid options JSON</span>; }
                          })()}
                        </div>
                      )}
                      {q.type === 'MATCH_THE_FOLLOWING' && q.content && (
                        <div className="text-sm text-slate2 ml-4">
                          {(() => {
                            try {
                              const pairs = JSON.parse(q.content);
                              return pairs.map((p, i) => <div key={i}>{i + 1}. {p.left} → {p.right}</div>);
                            } catch { return <span>Invalid pairs JSON</span>; }
                          })()}
                        </div>
                      )}
                      {q.answerKey && ['SHORT_ANSWER', 'LONG_ANSWER', 'TRUE_FALSE', 'FILL_BLANKS'].includes(q.type) && (
                        <div className="text-sm text-slate2 ml-4 mt-2">
                          <strong>Answer Key:</strong> {q.answerKey}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
