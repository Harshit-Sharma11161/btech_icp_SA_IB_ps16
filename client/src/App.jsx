import { useEffect, useMemo, useState } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, hasEndpoint, setAccessToken } from './services/api';
import { connectRealtime, joinCandidateRoom, joinProctorRoom } from './services/socket';

const demo = import.meta.env.VITE_DEMO_MODE === 'true';
const initials = name => name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase();
const examsSeed = [
  { id: 'ex-104', title: 'Principles of Economics', course: 'ECONOMICS · ECO 204', date: 'Today, 10:30 AM', duration: 90, questions: 5, status: 'Ready', color: 'violet' },
  { id: 'ex-105', title: 'Business Statistics', course: 'MATHEMATICS · BUS 118', date: 'Dec 5, 2:00 PM', duration: 60, questions: 25, status: 'Upcoming', color: 'blue' },
  { id: 'ex-106', title: 'Foundations of Marketing', course: 'BUSINESS · MKT 101', date: 'Dec 9, 11:00 AM', duration: 75, questions: 30, status: 'Upcoming', color: 'orange' },
];
const candidatesSeed = [
  { id: 'CV-2041', name: 'Aarav Mehta', email: 'aarav.mehta@campus.edu', state: 'active', session: 'In progress', flags: 0, last: 'Just now', start: '10:32 AM', avatar: 'AM' },
  { id: 'CV-2042', name: 'Diya Sharma', email: 'diya.sharma@campus.edu', state: 'flagged', session: 'In progress', flags: 2, last: '1 min ago', start: '10:31 AM', avatar: 'DS' },
  { id: 'CV-2043', name: 'Kabir Rao', email: 'kabir.rao@campus.edu', state: 'active', session: 'In progress', flags: 0, last: '2 min ago', start: '10:29 AM', avatar: 'KR' },
  { id: 'CV-2044', name: 'Mira Patel', email: 'mira.patel@campus.edu', state: 'inactive', session: 'Connection lost', flags: 1, last: '4 min ago', start: '10:28 AM', avatar: 'MP' },
  { id: 'CV-2045', name: 'Ishaan Kapoor', email: 'ishaan.k@campus.edu', state: 'completed', session: 'Submitted', flags: 0, last: '12 min ago', start: '10:30 AM', avatar: 'IK' },
  { id: 'CV-2046', name: 'Ananya Iyer', email: 'ananya.iyer@campus.edu', state: 'active', session: 'In progress', flags: 0, last: 'Just now', start: '10:34 AM', avatar: 'AI' },
];
const flagsSeed = [
  { id: 'fl-301', name: 'Diya Sharma', candidate: 'CV-2042', type: 'Tab visibility changed', severity: 'medium', time: '10:46:21 AM', score: 42, status: 'Needs review' },
  { id: 'fl-300', name: 'Diya Sharma', candidate: 'CV-2042', type: 'Window focus lost', severity: 'low', time: '10:43:08 AM', score: 24, status: 'Needs review' },
  { id: 'fl-299', name: 'Mira Patel', candidate: 'CV-2044', type: 'Connection interrupted', severity: 'low', time: '10:40:52 AM', score: 18, status: 'Reviewed' },
];
const timelineSeed = [
  ['10:31:04 AM', 'Exam started', 'Candidate session established', 'purple'],
  ['10:38:12 AM', 'Window focus lost', 'Focus changed while exam was active', 'amber'],
  ['10:38:16 AM', 'Window focus restored', 'Candidate returned to exam window', 'green'],
  ['10:43:08 AM', 'Flag generated', 'Window focus signal · low severity', 'red'],
  ['10:46:21 AM', 'Tab visibility changed', 'Browser tab became hidden briefly', 'amber'],
];

function Icon({ name, size = 18 }) {
  const paths = { grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>, book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h7"/></>, users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>, flag: <><path d="M4 22V5"/><path d="M4 5c7-5 10 5 17 0v12c-7 5-10-5-17 0"/></>, chart: <><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-5 5"/></>, settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.2 1-1.2 2.1-1.5-.5a8 8 0 0 1-1.7 1l-.3 1.6h-2.4l-.3-1.6a8 8 0 0 1-1.7-1l-1.5.5-1.2-2.1 1.2-1a8 8 0 0 1 0-2l-1.2-1 1.2-2.1 1.5.5a8 8 0 0 1 1.7-1l.3-1.6h2.4l.3 1.6a8 8 0 0 1 1.7 1l1.5-.5 1.2 2.1-1.2 1a8 8 0 0 1 0 2Z"/></>, search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>, clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>, check: <path d="m5 12 4 4L19 6"/>, chevron: <path d="m9 18 6-6-6-6"/>, bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></>, more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>, arrow: <><path d="M7 17 17 7M7 7h10v10"/></>, shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11"/><path d="m9 12 2 2 4-4"/></>, warning: <><path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01"/></>, plus: <path d="M12 5v14m-7-7h14"/>, close: <path d="m18 6-12 12M6 6l12 12"/> };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.grid}</svg>;
}
function Pill({ children, tone = 'neutral' }) { return <span className={`pill ${tone}`}><i />{children}</span>; }
function Avatar({ name, tone = '' }) { return <span className={`avatar ${tone}`}>{initials(name)}</span>; }
function Empty({ title, detail }) { return <div className="empty"><span className="empty-icon"><Icon name="search" size={21}/></span><strong>{title}</strong><p>{detail}</p></div>; }
function Notice({ message, close }) { if (!message) return null; return <div className="toast"><span className="toast-check"><Icon name="check" size={15}/></span>{message}<button onClick={close} aria-label="Dismiss"><Icon name="close" size={16}/></button></div>; }

export default function App() {
  const [role, setRole] = useState(sessionStorage.getItem('role') || 'proctor');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [realtimeStatus, setRealtimeStatus] = useState('off');
  const [candidateRealtimeStatus, setCandidateRealtimeStatus] = useState('off');
  const [candidateWarning, setCandidateWarning] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [authenticated, setAuthenticated] = useState(demo);
  const [checkingAuth, setCheckingAuth] = useState(!demo);
  const [examList, setExamList] = useState(demo ? examsSeed : []);
  const [candidates, setCandidates] = useState(demo ? candidatesSeed : []);
  const [flags, setFlags] = useState(demo ? flagsSeed : []);
  const [events, setEvents] = useState(demo ? timelineSeed.map(([time, title, detail, tone], i) => ({ id: `tl-${i}`, time, title, detail, tone })) : []);
  const [selected, setSelected] = useState(demo ? 'CV-2042' : '');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('recent');
  const [reviewFlag, setReviewFlag] = useState(null);
  const [note, setNote] = useState('');
  const [reviewState, setReviewState] = useState('Reviewed');
  const [exam, setExam] = useState(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [examState, setExamState] = useState('dashboard');
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [reviewNotes, setReviewNotes] = useState({});
  const [sortMenu, setSortMenu] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (demo) return;
    if (!sessionStorage.getItem('accessToken')) { setCheckingAuth(false); return; }
    api('me').then(user => { setRole(String(user?.role).toLowerCase() === 'candidate' ? 'candidate' : 'proctor'); setAuthenticated(true); }).catch(() => { setAccessToken(''); setAuthenticated(false); }).finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (demo) { setLoaded(true); return; }
    if (!authenticated) return;
    Promise.allSettled([api('exams'), api('candidates')]).then(([ex, ca]) => {
      if (ex.status === 'fulfilled') setExamList(Array.isArray(ex.value) ? ex.value : ex.value?.items || []);
      else setError(ex.reason.message);
      if (ca.status === 'fulfilled') { const list = Array.isArray(ca.value) ? ca.value : ca.value?.items || []; setCandidates(list); if (list[0]) setSelected(list[0].id); }
      setLoaded(true);
    });
  }, [authenticated]);
  useEffect(() => {
    if (demo || !authenticated || !examList[0]?.id || !hasEndpoint('flags')) return;
    api('flags', { params: { examId: examList[0].id } }).then(result => setFlags(Array.isArray(result) ? result : result?.items || [])).catch(e => setError(e.message));
  }, [authenticated, examList]);
  useEffect(() => {
    if (demo || !authenticated || !selected || !hasEndpoint('events')) return;
    api('events', { params: { candidateId: selected } }).then(result => setEvents(Array.isArray(result) ? result : result?.items || [])).catch(e => setError(e.message));
  }, [authenticated, selected]);
  useEffect(() => {
    if (demo || !authenticated || !reviewFlag || !hasEndpoint('reviewNotes')) return;
    api('reviewNotes', { params: { id: reviewFlag.id, flagId: reviewFlag.id } }).then(result => setReviewNotes(current => ({ ...current, [reviewFlag.id]: Array.isArray(result) ? result : result?.items || [] }))).catch(e => setError(e.message));
  }, [authenticated, reviewFlag]);
  useEffect(() => { if (reviewFlag?.candidate && selected !== reviewFlag.candidate) setSelected(reviewFlag.candidate); }, [reviewFlag]);
  useEffect(() => {
    if (role !== 'proctor' || !authenticated) return;
    const cleanup = connectRealtime({ token: sessionStorage.getItem('accessToken') || undefined,
      onStatus: state => setRealtimeStatus(state),
      onFlag: flag => setFlags(current => current.some(x => x.id === flag.id) ? current : [flag, ...current]),
      onActivity: event => setEvents(current => current.some(x => x.id === event.id) ? current : [{ ...event, tone: 'purple' }, ...current]),
      onSession: update => setCandidates(current => current.map(c => c.id === update.candidateId ? { ...c, ...update } : c)) });
    joinProctorRoom(examList[0]?.id);
    return cleanup;
  }, [role, examList, authenticated]);
  useEffect(() => {
    if (demo || role !== 'candidate' || !authenticated || examState !== 'active' || !exam?.id) return;
    const cleanup = connectRealtime({ role: 'candidate', examId: exam.id, sessionId: exam.sessionId, token: sessionStorage.getItem('accessToken') || undefined,
      onStatus: setCandidateRealtimeStatus,
      onWarning: warning => setCandidateWarning(warning),
      onSession: update => { if (update?.monitoringWarning) setCandidateWarning(update.monitoringWarning); } });
    joinCandidateRoom(exam.id, exam.sessionId);
    return cleanup;
  }, [role, authenticated, examState, exam]);
  useEffect(() => {
    const handler = () => { setAccessToken(''); setNotice('Your session expired. Please sign in again.'); };
    window.addEventListener('session:expired', handler); return () => window.removeEventListener('session:expired', handler);
  }, []);
  useEffect(() => {
    if (examState !== 'active' || secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft(s => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [examState, secondsLeft]);
  useEffect(() => { if (examState === 'active' && secondsLeft === 0) finishExam(true); }, [secondsLeft, examState]);
  useEffect(() => { const expected = role === 'candidate' ? '/candidate' : '/proctor'; if (!location.pathname.startsWith(expected)) navigate(expected, { replace: true }); }, [role, location.pathname]);

  function show(message) { setNotice(message); window.setTimeout(() => setNotice(''), 3200); }
  async function openExam(item) {
    setError('');
    if (!demo) {
      try { const detail = await api('exam', { params: { id: item.id } }); let questionsList = Array.isArray(detail?.questionsList) ? detail.questionsList : Array.isArray(detail?.questions) ? detail.questions : undefined; if (!questionsList && hasEndpoint('questions')) { const response = await api('questions', { params: { id: item.id, examId: item.id } }); questionsList = Array.isArray(response) ? response : response?.items || response?.questions || []; } setExam({ ...item, ...detail, ...(questionsList ? { questionsList } : {}) }); }
      catch (e) { setError(e.message); return; }
    } else setExam(item);
    setExamState('instructions');
  }
  async function startExam() {
    if (!demo) {
      try { const session = await api('startSession', { method: 'POST', body: { examId: exam.id } }); setExam(s => ({ ...s, ...session })); }
      catch (e) { setError(e.message); return; }
    }
    setSecondsLeft((exam?.duration || 90) * 60); setExamState('active');
  }
  async function saveAnswer(questionId, option) {
    setAnswers(a => ({ ...a, [questionId]: option }));
    if (!demo) { try { await api('answer', { method: 'PATCH', body: { questionId, answer: option, sessionId: exam?.sessionId } }); } catch (e) { setError(e.message); } }
  }
  async function finishExam(expired = false) {
    if (!demo) { try { await api('submit', { method: 'POST', body: { sessionId: exam?.sessionId, answers } }); } catch (e) { setError(e.message); return; } }
    setConfirmSubmit(false); setExamState('submitted'); if (expired) show('Time is up. Your exam was submitted.');
  }
  async function saveReview() {
    if (!demo) { try { await api('review', { method: 'PATCH', body: { flagId: reviewFlag.id, note, status: reviewState } }); } catch (e) { setError(e.message); return; } }
    setReviewNotes(n => ({ ...n, [reviewFlag.id]: [...(n[reviewFlag.id] || []), { note, status: reviewState, author: 'Kunal Sharma', time: 'Just now' }] }));
    setFlags(fs => fs.map(f => f.id === reviewFlag.id ? { ...f, status: reviewState } : f)); setReviewFlag(null); setNote(''); show('Review saved');
  }
  const activeExam = exam || examList[0] || examsSeed[0];
  const questions = useMemo(() => Array.isArray(exam?.questionsList) ? exam.questionsList : Array.isArray(exam?.questions) ? exam.questions : (demo ? [
    { id: 'q1', text: 'Which of the following best describes the concept of opportunity cost?', options: ['The total monetary cost of producing a good', 'The value of the next best alternative that is given up', 'The difference between fixed and variable costs', 'The additional cost of producing one more unit'] },
    { id: 'q2', text: 'When demand increases while supply remains constant, what typically happens to the equilibrium price?', options: ['It decreases', 'It remains unchanged', 'It increases', 'It becomes zero'] },
    { id: 'q3', text: 'Which market structure has a single seller with no close substitutes?', options: ['Perfect competition', 'Monopolistic competition', 'Oligopoly', 'Monopoly'] },
    { id: 'q4', text: 'A production possibility frontier illustrates which economic concept?', options: ['Consumer preferences', 'Scarcity and trade-offs', 'Price elasticity', 'Market equilibrium'] },
    { id: 'q5', text: 'What does a positive cross-price elasticity usually indicate?', options: ['The goods are complements', 'The goods are substitutes', 'The goods are unrelated', 'Demand is perfectly inelastic'] },
  ] : []), [exam, demo]);
  const currentQuestion = questions[questionIndex] || { id: `question-${questionIndex + 1}`, text: `Question ${questionIndex + 1}`, options: [] };
  const filteredCandidates = candidates.filter(c => `${c.name} ${c.id}`.toLowerCase().includes(search.toLowerCase()) && (filter === 'all' || c.state === filter)).sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'flags' ? b.flags - a.flags : candidates.indexOf(a) - candidates.indexOf(b));
  const candidate = candidates.find(c => c.id === selected) || candidates[0];

  function switchRole(next) { setRole(next); sessionStorage.setItem('role', next); setExamState('dashboard'); setError(''); }

  if (!demo && (checkingAuth || !authenticated)) return <LoginGate checking={checkingAuth} onLogin={async (email, password) => {
    const result = await api('login', { method: 'POST', body: { email, password } });
    if (result?.accessToken) setAccessToken(result.accessToken);
    else if (result?.token) setAccessToken(result.token);
    const user = result?.user || await api('me');
    setRole(String(user?.role).toLowerCase() === 'candidate' ? 'candidate' : 'proctor'); setAuthenticated(true); setLoaded(false);
  }} />;

  if (role === 'candidate' && examState === 'active') {
    const mins = Math.floor(secondsLeft / 60), secs = secondsLeft % 60;
    return <main className="exam-shell"><header className="exam-head"><div className="brand-mark"><span className="brand-logo"><Icon name="shield" size={18}/></span><span>Clearview</span></div><div className="exam-heading"><small>{activeExam.course || 'ONLINE EXAMINATION'}</small><strong>{activeExam.title}</strong></div><div className="exam-right"><span className={`connection-dot ${candidateRealtimeStatus}`}/>{candidateRealtimeStatus === 'connected' ? 'Monitoring connected' : candidateRealtimeStatus === 'reconnecting' ? 'Reconnecting' : 'Monitoring notice'} <span className="timer"><Icon name="clock" size={16}/>{String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}</span><Avatar name="Kunal Sharma"/></div></header>
      <div className="monitor-banner"><Icon name="shield" size={17}/><div><strong>Proctoring notice</strong><span>Browser activity and focus changes may be monitored during this examination.</span></div><Pill tone={candidateRealtimeStatus === 'connected' ? 'green' : 'neutral'}>{candidateRealtimeStatus === 'connected' ? 'Connected' : candidateRealtimeStatus === 'reconnecting' ? 'Reconnecting' : 'Notice active'}</Pill></div>{candidateWarning && <div className="monitor-warning"><Icon name="warning" size={16}/><span>{candidateWarning.message || candidateWarning.detail || candidateWarning.type || 'A monitoring signal was received. Your proctor may review session activity.'}</span><button onClick={() => setCandidateWarning(null)} aria-label="Dismiss warning"><Icon name="close" size={15}/></button></div>}
      <section className="exam-content"><div className="question-area"><div className="question-meta"><span>QUESTION {questionIndex + 1} <span className="muted">OF {questions.length || activeExam.questions || 0}</span></span><span className="question-chip">Multiple choice</span></div><div className="progress"><span style={{ width: `${((questionIndex + 1) / Math.max(questions.length, 1)) * 100}%` }}/></div><h1>{currentQuestion.text}</h1><p className="select-hint">Select one answer.</p><div className="answer-list">{(currentQuestion.options || []).map((option, i) => <button className={`answer ${answers[currentQuestion.id] === option ? 'chosen' : ''}`} key={option} onClick={() => saveAnswer(currentQuestion.id, option)}><span className="option-letter">{String.fromCharCode(65 + i)}</span><span>{option}</span>{answers[currentQuestion.id] === option && <span className="selected-check"><Icon name="check" size={16}/></span>}</button>)}</div><div className="question-footer"><span><span className="save-dot"/> Answer saved automatically</span><div className="exam-actions"><button className="btn outline" disabled={questionIndex === 0} onClick={() => setQuestionIndex(i => Math.max(i - 1, 0))}>Previous</button>{questionIndex < (questions.length - 1) ? <button className="btn primary" onClick={() => setQuestionIndex(i => i + 1)}>Next question <Icon name="chevron" size={16}/></button> : <button className="btn primary" onClick={() => setConfirmSubmit(true)}>Review & submit</button>}</div></div></div>
        <aside className="question-nav"><h3>Questions</h3><p>{Object.keys(answers).length} of {questions.length} answered</p><div className="question-palette">{questions.map((q, i) => <button key={q.id} className={`${i === questionIndex ? 'current' : ''} ${answers[q.id] ? 'answered' : ''}`} onClick={() => setQuestionIndex(i)}>{i + 1}</button>)}</div><div className="palette-legend"><span><i className="legend-current"/>Current</span><span><i className="legend-answered"/>Answered</span><span><i className="legend-empty"/>Unanswered</span></div><div className="palette-note"><Icon name="clock" size={16}/><span><strong>Keep an eye on your time</strong><br/>Your exam submits automatically when the timer ends.</span></div><button className="text-btn submit-link" onClick={() => setConfirmSubmit(true)}>Submit examination <Icon name="chevron" size={15}/></button></aside></section>
      {confirmSubmit && <div className="overlay"><div className="dialog"><span className="dialog-icon"><Icon name="check"/></span><h2>Submit your exam?</h2><p>You’ve answered {Object.keys(answers).length} of {questions.length} questions. You won’t be able to make changes after submitting.</p><div className="dialog-actions"><button className="btn outline" onClick={() => setConfirmSubmit(false)}>Keep working</button><button className="btn primary" onClick={() => finishExam()}>Submit exam</button></div></div></div>}{error && <div className="error-strip">{error}<button onClick={() => setError('')}>Dismiss</button></div>}<Notice message={notice} close={() => setNotice('')}/></main>;
  }
  if (role === 'candidate' && examState === 'instructions') return <main className="candidate-setup"><header className="candidate-setup-head"><button className="text-btn" onClick={() => setExamState('dashboard')}>← Back to exams</button><div className="brand-mark"><span className="brand-logo"><Icon name="shield" size={18}/></span>Clearview</div><Avatar name="Kunal Sharma"/></header><section className="instructions-card"><div className="course-chip">{activeExam.course}</div><h1>{activeExam.title}</h1><p className="instructions-sub">Take a moment to review the details before you begin.</p><div className="exam-facts"><div><Icon name="clock"/><span><strong>{activeExam.duration} minutes</strong><small>Time limit</small></span></div><div><Icon name="book"/><span><strong>{activeExam.questions} questions</strong><small>Multiple choice</small></span></div><div><Icon name="check"/><span><strong>One attempt</strong><small>Timed examination</small></span></div></div><div className="notice-card"><Icon name="shield" size={20}/><div><strong>Monitoring notice</strong><p>This examination monitors browser activity, including tab visibility and window focus, to support exam integrity. Signals are reviewed by a proctor and are not automatic findings of misconduct.</p><Pill tone="neutral">Notice ready</Pill></div></div><h3>Before you begin</h3><ul className="instruction-list"><li>Find a quiet place and close any other tabs or applications.</li><li>Keep this exam window open for the duration of your attempt.</li><li>Your answers save automatically as you move through the exam.</li><li>You can move between questions and review them before submitting.</li></ul><button className="btn primary start-btn" disabled={!['ready', 'in progress', 'active'].includes(String(activeExam.status).toLowerCase())} onClick={startExam}>{['ready', 'in progress', 'active'].includes(String(activeExam.status).toLowerCase()) ? 'Start examination' : 'Exam not open yet'} <Icon name="chevron" size={16}/></button>{error && <p className="error-text">{error}</p>}</section><Notice message={notice} close={() => setNotice('')}/></main>;
  if (role === 'candidate' && examState === 'submitted') return <main className="candidate-setup submitted-page"><header className="candidate-setup-head"><div className="brand-mark"><span className="brand-logo"><Icon name="shield" size={18}/></span>Clearview</div><Avatar name="Kunal Sharma"/></header><div className="submitted-card"><span className="success-orbit"><Icon name="check" size={30}/></span><Pill tone="green">Submission complete</Pill><h1>Your exam has been submitted.</h1><p>Your responses have been saved successfully. You can safely close this window.</p><div className="submitted-summary"><div><span>Examination</span><strong>{activeExam.title}</strong></div><div><span>Questions answered</span><strong>{Object.keys(answers).length} of {questions.length}</strong></div><div><span>Status</span><Pill tone="green">Submitted</Pill></div></div><button className="text-btn" onClick={() => { setExamState('dashboard'); setAnswers({}); }}>Return to dashboard →</button></div></main>;

  const proctorNav = [['Overview', '/proctor', 'grid'], ['Examinations', '/proctor/exams', 'book'], ['Candidates', '/proctor/candidates', 'users'], ['Flag review', '/proctor/flags', 'flag'], ['Reports', '/proctor/reports', 'chart']];
  const isCandidateDash = role === 'candidate';
  const flaggedCount = candidates.filter(c => c.state === 'flagged').length;
  return <div className="app-shell"><aside className="sidebar"><div className="brand-mark"><span className="brand-logo"><Icon name="shield" size={18}/></span><span>Clearview</span></div><div className="workspace-switch"><span className="workspace-icon">N</span><span><strong>Northstar University</strong><small>{isCandidateDash ? 'Candidate workspace' : 'Proctor workspace'}</small></span><span className="workspace-caret">⌄</span></div><div className="nav-caption">WORKSPACE</div><nav>{(isCandidateDash ? [['My exams', '/candidate', 'book'], ['My results', '/candidate/results', 'chart']] : proctorNav).map(([label, to, icon], i) => <NavLink key={to} to={to} end={i === 0} className={({ isActive }) => `nav-link ${isActive ? 'selected' : ''}`}><Icon name={icon} size={18}/><span>{label}</span>{label === 'Flag review' && flaggedCount > 0 && <b className="nav-badge">{flags.filter(f => f.status === 'Needs review').length}</b>}</NavLink>)}</nav><div className="sidebar-bottom"><div className="help-card"><span className="help-icon">?</span><strong>Need a hand?</strong><p>Visit our help center for quick answers.</p><button className="text-btn" onClick={() => show('Help center is not configured yet.')}>Visit help center <Icon name="arrow" size={13}/></button></div><NavLink to="/proctor/settings" className="nav-link"><Icon name="settings" size={18}/><span>Settings</span></NavLink><div className="profile-row"><Avatar name="Kunal Sharma"/><div><strong>Kunal Sharma</strong><small>{isCandidateDash ? 'Candidate' : 'Lead proctor'}</small></div>{demo && <button className="plain-icon" onClick={() => switchRole(isCandidateDash ? 'proctor' : 'candidate')} aria-label="Switch interface"><Icon name="more"/></button>}</div></div></aside>
    <main className="main-shell"><header className="topbar"><div className="breadcrumb"><span>Workspace</span><Icon name="chevron" size={14}/><strong>{isCandidateDash ? 'My exams' : (location.pathname.includes('exams') ? 'Examinations' : location.pathname.includes('flags') ? 'Flag review' : location.pathname.includes('reports') ? 'Reports' : 'Overview')}</strong></div><div className="topbar-right"><div className={`connection ${realtimeStatus}`}><i/>{realtimeStatus === 'connected' ? 'Live updates' : realtimeStatus === 'reconnecting' ? 'Reconnecting' : 'Live feed off'}</div><button className="plain-icon notification-button" onClick={() => show('You’re all caught up.')} aria-label="Notifications"><Icon name="bell"/><i/></button><span className="top-divider"/>{demo && <button className="role-switch" onClick={() => switchRole(isCandidateDash ? 'proctor' : 'candidate')}>View {isCandidateDash ? 'proctor' : 'candidate'} view <Icon name="arrow" size={14}/></button>}</div></header>
      <Routes><Route path="/candidate/*" element={<CandidateDashboard exams={examList} loaded={loaded} openExam={openExam} error={error} demo={demo} show={show}/>} /><Route path="*" element={<><div className="page-content"><div className="page-title-row"><div><div className="eyebrow">WEDNESDAY, DECEMBER 3, 2026 <span className="today-dot"/></div><h1>Good morning, Kunal <span>✦</span></h1><p>Here’s what’s happening across your examinations today.</p></div><div className="title-actions"><button className="btn outline" onClick={() => show('Reports will be available when the reporting API is connected.')}><Icon name="chart" size={16}/> Export report</button><button className="btn primary" onClick={() => show('Exam management is coordinated with the admin API owner.')}><Icon name="plus" size={16}/> Create exam</button></div></div>
        {demo && <div className="demo-banner"><span className="demo-tag">DEMO DATA</span><span>Sample candidates and review events are shown for layout preview. They are not real backend events.</span></div>}{error && <div className="error-banner"><Icon name="warning" size={17}/><span>{error}</span><button onClick={() => setError('')}>Dismiss</button></div>}
        <div className="exam-select-row"><div className="select-label"><span>Monitoring</span><strong>{examList[0]?.title || 'Assigned exam'}</strong></div><select aria-label="Select exam" onChange={e => { const next = examList.find(x => x.id === e.target.value); if (next) show(`Showing ${next.title}`); }}>{examList.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select><span className="exam-live"><i/>IN PROGRESS</span><span className="row-spacer"/><span className="date-display"><Icon name="clock" size={15}/> 10:30 – 12:00 PM</span><button className="plain-icon" aria-label="More exam options"><Icon name="more"/></button></div>
        <section className="stat-grid"><Stat title="Total candidates" value={loaded ? candidates.length || '—' : '…'} sub="Assigned to this exam" icon="users" tone="violet"/><Stat title="Active now" value={loaded ? candidates.filter(c => c.state === 'active').length || '—' : '…'} sub="Currently taking the exam" icon="grid" tone="green"/><Stat title="Inactive" value={loaded ? candidates.filter(c => c.state === 'inactive').length || '0' : '…'} sub="No recent session activity" icon="clock" tone="blue"/><Stat title="Flagged" value={loaded ? flaggedCount || '0' : '…'} sub="Require proctor review" icon="flag" tone="orange"/><Stat title="Completed" value={loaded ? candidates.filter(c => c.state === 'completed').length || '—' : '…'} sub="Submitted their examination" icon="check" tone="blue"/></section>
        <section className="monitor-layout"><div className="panel candidates-panel"><div className="panel-head"><div><h2>Live candidates <span className="count-chip">{candidates.length}</span></h2><p>Monitor candidate sessions in real time</p></div><button className="text-btn" onClick={() => show('Showing all candidates')}>View all <Icon name="chevron" size={14}/></button></div><div className="table-tools"><label className="search-box"><Icon name="search" size={16}/><input placeholder="Search candidates..." value={search} onChange={e => setSearch(e.target.value)}/><kbd>⌘ K</kbd></label><select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter candidates"><option value="all">All status</option><option value="active">Active</option><option value="flagged">Flagged</option><option value="inactive">Inactive</option><option value="completed">Completed</option></select><div className="sort-wrap"><button className="filter-btn" onClick={() => setSortMenu(v => !v)}>Sort <span>↕</span></button>{sortMenu && <div className="sort-menu">{[['recent', 'Most recent'], ['name', 'Name A–Z'], ['flags', 'Most flags']].map(([v, text]) => <button key={v} onClick={() => { setSort(v); setSortMenu(false); }}>{text}</button>)}</div>}</div></div><div className="candidate-table-wrap"><table className="candidate-table"><thead><tr><th>CANDIDATE</th><th>SESSION</th><th>FLAGS</th><th>LAST ACTIVE</th><th/></tr></thead><tbody>{filteredCandidates.slice(0, 6).map(c => <tr key={c.id} className={selected === c.id ? 'row-selected' : ''} onClick={() => { setSelected(c.id); if (!demo) api('events', { params: { candidateId: c.id } }).then(r => setEvents(Array.isArray(r) ? r : r?.items || [])).catch(e => setError(e.message)); }}><td><div className="candidate-cell"><Avatar name={c.name}/><span><strong>{c.name}</strong><small>{c.id}</small></span></div></td><td><Pill tone={c.state}>{c.session}</Pill></td><td><span className={c.flags ? 'flag-number flagged-number' : 'flag-number'}>{c.flags ? <Icon name="flag" size={13}/> : <span className="no-flags">—</span>}{c.flags || ''}</span></td><td className="last-active">{c.last}</td><td><button className="plain-icon" aria-label={`Open ${c.name}`}><Icon name="chevron" size={15}/></button></td></tr>)}</tbody></table>{!filteredCandidates.length && <Empty title="No candidates found" detail="Try a different search or filter."/>}</div><div className="table-foot"><span>Showing <strong>{Math.min(filteredCandidates.length, 6)}</strong> of <strong>{candidates.length}</strong> candidates</span><div><button className="pagination-btn" disabled>‹</button><button className="pagination-btn current-page">1</button><button className="pagination-btn">›</button></div></div></div>
          <div className="panel feed-panel"><div className="panel-head"><div><h2>Live flag feed <span className="live-feed-label"><i/>LIVE</span></h2><p>Recent signals requiring attention</p></div><button className="plain-icon" aria-label="Flag feed options"><Icon name="more"/></button></div><div className="flag-list">{flags.slice(0, 4).map(f => <button key={f.id} className="flag-item" onClick={() => { setReviewFlag(f); setNote(''); setReviewState(f.status === 'Reviewed' ? 'Reviewed' : 'Reviewed'); if (!demo) api('flags', { params: { id: f.id } }).catch(e => setError(e.message)); }}><span className={`flag-symbol ${f.severity}`}><Icon name="warning" size={15}/></span><span className="flag-main"><strong>{f.type}</strong><span><b>{f.name}</b> · {f.time}</span><span className="flag-meta"><Pill tone={f.severity}>{f.severity}</Pill> <span>{f.score != null ? `Score ${f.score}` : 'Score unavailable'}</span></span></span><Icon name="chevron" size={15}/></button>)}</div>{flags.length === 0 && <Empty title="No flags yet" detail="New review signals will appear here."/>}<button className="feed-all" onClick={() => navigate('/proctor/flags')}>View all flags <Icon name="arrow" size={14}/></button></div>
        </section><section className="panel timeline-panel"><div className="panel-head"><div><h2>Candidate activity <span className="subtle-id">{candidate?.name || 'Select a candidate'} {candidate && `· ${candidate.id}`}</span></h2><p>Chronological session events and review signals</p></div><button className="text-btn" onClick={() => { if (!demo && candidate) api('events', { params: { candidateId: candidate.id } }).then(r => setEvents(Array.isArray(r) ? r : r?.items || [])).catch(e => setError(e.message)); }}>View full timeline <Icon name="chevron" size={14}/></button></div><div className="timeline">{events.length ? events.slice(0, 5).map(ev => <div className="timeline-event" key={ev.id || `${ev.time}-${ev.title}`}><span className={`timeline-marker ${ev.tone || 'purple'}`}><i/></span><time>{ev.time || new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time><div><strong>{ev.title || ev.type}</strong><span>{ev.detail || ev.message || 'Activity event received'}</span></div></div>) : <Empty title="No activity to display" detail="Candidate events will appear after an exam session starts."/>}</div></section>
        </div></>}/></Routes></main><Notice message={notice} close={() => setNotice('')}/>
    {reviewFlag && <div className="overlay" onMouseDown={e => e.target === e.currentTarget && setReviewFlag(null)}><aside className="review-drawer"><div className="drawer-head"><div><span className="eyebrow">FLAG REVIEW</span><h2>Review signal</h2></div><button className="plain-icon" onClick={() => setReviewFlag(null)} aria-label="Close review"><Icon name="close"/></button></div><div className="drawer-candidate"><Avatar name={reviewFlag.name}/><div><strong>{reviewFlag.name}</strong><span>{reviewFlag.candidate}</span></div><Pill tone={candidates.find(c => c.id === reviewFlag.candidate)?.state || 'flagged'}>{candidates.find(c => c.id === reviewFlag.candidate)?.session || 'In progress'}</Pill></div><div className="review-detail"><span className={`flag-symbol ${reviewFlag.severity}`}><Icon name="warning" size={17}/></span><div><strong>{reviewFlag.type}</strong><span>{reviewFlag.time} · <Pill tone={reviewFlag.severity}>{reviewFlag.severity} severity</Pill></span></div></div><div className="score-card"><span>Suspicion score</span><strong>{reviewFlag.score ?? '—'}<small>/ 100</small></strong><div className="score-bar"><i style={{ width: `${reviewFlag.score || 0}%` }}/></div><small>Signals help prioritize human review. They are not a finding of misconduct.</small></div><div className="drawer-section"><h3>Candidate activity</h3><p>Review the timeline for context before recording an outcome.</p>{events.slice(-4).map(ev => <div className="drawer-event" key={ev.id}><span className={`timeline-marker ${ev.tone || 'purple'}`}><i/></span><time>{ev.time}</time><strong>{ev.title}</strong></div>)}</div><div className="drawer-section"><h3>Review outcome</h3><label className="field-label">Status</label><select value={reviewState} onChange={e => setReviewState(e.target.value)}><option>Reviewed</option><option>Needs follow-up</option><option>Dismissed</option></select><label className="field-label note-label">Review note</label><textarea value={note} onChange={e => setNote(e.target.value)} placeholder="Add context for the review record…" rows="3"/><button className="btn primary save-review" onClick={saveReview} disabled={!note.trim()}>Save review</button><h3 className="saved-title">Previous notes</h3>{(reviewNotes[reviewFlag.id] || []).length ? reviewNotes[reviewFlag.id].map((n, i) => <div className="saved-note" key={i}><strong>{n.author} <small>· {n.time}</small></strong><p>{n.note}</p><Pill tone="green">{n.status}</Pill></div>) : <div className="no-notes">No saved notes for this flag yet.</div>}</div></aside></div>}
    {error && <div className="error-strip">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
    {demo && <div className="mobile-nav"><button onClick={() => switchRole(isCandidateDash ? 'proctor' : 'candidate')}>Switch to {isCandidateDash ? 'proctor' : 'candidate'} view</button></div>}
  </div>;
}

function Stat({ title, value, sub, icon, tone }) { return <article className="stat-card"><span className={`stat-icon ${tone}`}><Icon name={icon}/></span><span className="stat-copy"><span>{title}</span><strong>{value}</strong><small>{sub}</small></span><span className="stat-more"><Icon name="more" size={17}/></span></article>; }
function CandidateDashboard({ exams, loaded, openExam, error, demo, show }) {
  return <div className="candidate-page"><div className="page-content"><div className="page-title-row"><div><div className="eyebrow">CANDIDATE PORTAL</div><h1>Good morning, Kunal <span>✦</span></h1><p>You’re all set. Here are your assigned examinations.</p></div><span className="candidate-ready"><i/> Account ready</span></div>{demo && <div className="demo-banner"><span className="demo-tag">DEMO DATA</span><span>Sample assigned exams are for preview only.</span></div>}{error && <div className="error-banner"><Icon name="warning" size={17}/>{error}</div>}<div className="candidate-welcome"><div><span className="eyebrow">UP NEXT</span><h2>{exams[0]?.title || 'No exams assigned yet'}</h2><p>{exams[0]?.course || 'Your assigned examinations will appear here.'}</p><div className="welcome-facts"><span><Icon name="clock" size={16}/>{exams[0]?.duration || '—'} minutes</span><span><Icon name="book" size={16}/>{exams[0]?.questions || '—'} questions</span><span><Icon name="clock" size={16}/>{exams[0]?.date || ''}</span></div></div><div className="welcome-art"><span className="art-circle one"/><span className="art-circle two"/><span className="art-shield"><Icon name="shield" size={42}/></span><span className="art-spark s1">✦</span><span className="art-spark s2">✧</span></div></div><div className="section-title"><div><h2>Your examinations</h2><p>Check the schedule and prepare ahead of time.</p></div><button className="text-btn" onClick={() => show('Showing all assigned exams')}>View schedule <Icon name="chevron" size={14}/></button></div>{!loaded ? <div className="exam-card-grid"><div className="skeleton-card"/><div className="skeleton-card"/></div> : exams.length ? <div className="exam-card-grid">{exams.map((e, i) => <article className="exam-card" key={e.id}><div className="exam-card-top"><span className={`exam-subject ${e.color || ['violet', 'blue', 'orange'][i % 3]}`}><Icon name="book"/></span><Pill tone={e.status === 'Ready' || e.status === 'In progress' ? 'green' : 'neutral'}>{e.status || 'Upcoming'}</Pill></div><span className="eyebrow">{e.course}</span><h3>{e.title}</h3><div className="exam-card-facts"><span><Icon name="clock" size={15}/>{e.duration} min</span><span><Icon name="book" size={15}/>{e.questions} questions</span></div><div className="exam-card-footer"><span><Icon name="clock" size={15}/>{e.date}</span><button className="btn primary" onClick={() => openExam(e)}>{i === 0 && (e.status === 'Ready' || e.status === 'In progress') ? 'View exam' : 'View details'} <Icon name="chevron" size={15}/></button></div></article>)}</div> : <Empty title="No exams assigned" detail="When an examination is assigned to you, it will show up here."/>}<div className="candidate-help-row"><span className="help-icon">?</span><span><strong>Need help getting ready?</strong><small>Read our guide to a smooth exam experience.</small></span><button className="text-btn" onClick={() => show('Candidate guide is not configured yet.')}>Read the guide <Icon name="arrow" size={13}/></button></div></div></div>;
}

function LoginGate({ checking, onLogin }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(e) { e.preventDefault(); setBusy(true); setError(''); try { await onLogin(email, password); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  return <main className="login-page"><div className="login-card"><div className="brand-mark"><span className="brand-logo"><Icon name="shield" size={18}/></span><span>Clearview</span></div><h1>Welcome back</h1><p>Sign in with your university account to continue.</p>{checking ? <div className="login-loading">Checking your session…</div> : <form onSubmit={submit}><label>Email address<input type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@university.edu"/></label><label>Password<input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password"/></label>{error && <div className="login-error">{error}</div>}<button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <Icon name="chevron" size={15}/></button></form>}<small>Live authentication requires the backend team’s confirmed login and current-user routes in VITE_API_ENDPOINTS.</small></div></main>;
}
