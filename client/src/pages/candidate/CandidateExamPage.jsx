import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, ShieldAlert, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import { apiFetch } from '../../realtime/api.js';
import { createSignalTransporter, createSocketClient } from '../../realtime/socket.js';
import { startDetector } from '../../detector/index.js';
import { useAuth } from '../../components/AuthContext.jsx';
import { useToast } from '../../components/ToastContext.jsx';

const QUESTIONS = [
  {
    id: 'q1',
    type: 'mcq',
    prompt: '1. Which SQL isolation level prevents dirty reads and non-repeatable reads?',
    options: ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'NONE'],
  },
  {
    id: 'q2',
    type: 'mcq',
    prompt: '2. Which data structure is most commonly used by relational databases for B+ tree indexes?',
    options: ['Linked List', 'Balanced Multi-way Search Tree', 'Stack', 'Hash Heap'],
  },
  {
    id: 'q3',
    type: 'mcq',
    prompt: '3. In normalization, 3NF removes which type of dependency?',
    options: ['Partial dependency', 'Transitive dependency', 'Multivalued dependency', 'Join dependency'],
  },
  {
    id: 'q4',
    type: 'text',
    prompt: '4. Briefly explain why ACID durability matters during a crash recovery.',
  },
];

function formatRemaining(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export default function CandidateExamPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const { token, logout } = useAuth();
  const { addToast } = useToast();

  const [exam, setExam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);

  const [phase, setPhase] = useState('consent'); // consent | active | submitted
  const [sessionId, setSessionId] = useState('');
  const [connState, setConnState] = useState('connecting'); // live | reconnecting | http-fallback
  const [remainingMs, setRemainingMs] = useState(0);
  const [answers, setAnswers] = useState({});
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [flaggedEvents, setFlaggedEvents] = useState([]);

  const cleanupRef = useRef(null);
  const socketRef = useRef(null);
  const heartbeatRef = useRef(null);
  const forcedLogoutRef = useRef(false);

  const handleForcedLogout = (flagCount = 5) => {
    if (forcedLogoutRef.current) return;
    forcedLogoutRef.current = true;
    cleanupRef.current?.();
    cleanupRef.current = null;
    clearInterval(heartbeatRef.current);
    socketRef.current?.disconnect();
    socketRef.current = null;
    addToast(`Session terminated: ${flagCount} integrity flags reached. Logging out.`, 'error');
    logout();
    navigate('/login', {
      replace: true,
      state: {
        forcedLogoutReason: `You were automatically logged out after reaching ${flagCount} integrity flags during the exam.`,
      },
    });
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch(`/exams/${examId}`)
      .then((data) => {
        if (!active) return;
        setExam(data.exam);
        setRemainingMs(Math.max(0, new Date(data.exam.endAt).getTime() - Date.now()));
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load exam');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [examId]);

  useEffect(() => {
    if (phase !== 'active' || !exam) return undefined;
    const timer = setInterval(() => {
      setRemainingMs(Math.max(0, new Date(exam.endAt).getTime() - Date.now()));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, exam]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      clearInterval(heartbeatRef.current);
      socketRef.current?.disconnect();
    };
  }, []);

  const handleStartExam = async () => {
    setStarting(true);
    try {
      const sessionData = await apiFetch(`/exams/${examId}/sessions`, {
        method: 'POST',
        body: JSON.stringify({
          userAgent: navigator.userAgent,
          screen: { width: window.innerWidth, height: window.innerHeight },
        }),
      });

      let fingerprints = [];
      try {
        const fpRes = await apiFetch('/fingerprints/active');
        fingerprints = fpRes.items || [];
      } catch {
        // Fallback to built-in default fingerprints
      }

      const sid = sessionData.sessionId;
      setSessionId(sid);

      const socket = createSocketClient(token);
      socketRef.current = socket;

      const transporter = createSignalTransporter({
        socket,
        sessionId: sid,
        onStatusChange: (status) => setConnState(status),
        onResult: (res) => {
          if (Array.isArray(res?.flagsRaised) && res.flagsRaised.length > 0) {
            setFlaggedEvents((prev) => [...res.flagsRaised, ...prev].slice(0, 10));
            const latest = res.flagsRaised[0];
            addToast(`Flagged for review: ${latest.code} (${latest.severity})`, 'error');
          }
          if (res?.forceLogout) {
            handleForcedLogout(res.flagCount || 5);
          }
        },
      });

      socket.on('session:force_logout', (payload) => {
        if (payload?.sessionId === sid) {
          handleForcedLogout(payload.flagCount || 5);
        }
      });

      socket.on('connect', () => {
        setConnState('live');
        socket.emit('session:join', { sessionId: sid, token: sessionData.wsToken }, () => {
          transporter.flushQueue();
        });
      });

      socket.on('disconnect', () => {
        setConnState('reconnecting');
      });

      socket.on('connect_error', () => {
        setConnState('http-fallback');
      });

      heartbeatRef.current = setInterval(() => {
        if (socket.connected) {
          socket.emit('heartbeat', {
            sessionId: sid,
            focused: document.hasFocus(),
          });
        }
      }, 10000);

      cleanupRef.current = startDetector((batch) => transporter.sendBatch(batch), {
        fingerprints,
        flushMs: 2500,
        scanMs: 5000,
      });

      setPhase('active');
      addToast('Integrity monitoring started', 'info');
    } catch (err) {
      addToast(err.message || 'Could not start exam session', 'error');
    } finally {
      setStarting(false);
    }
  };

  const handleSubmitExam = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      cleanupRef.current?.();
      cleanupRef.current = null;
      clearInterval(heartbeatRef.current);
      socketRef.current?.disconnect();
      socketRef.current = null;

      await apiFetch(`/sessions/${sessionId}/end`, { method: 'POST' });
      setPhase('submitted');
      addToast('Exam submitted and monitoring stopped', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to submit exam', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div data-proctor="1" className="max-w-3xl mx-auto p-6">
        <div className="h-48 rounded-2xl bg-[#1E293B] animate-pulse border border-slate-700" />
      </div>
    );
  }

  if (error || !exam) {
    return (
      <div data-proctor="1" className="max-w-3xl mx-auto p-6">
        <div className="rounded-xl border border-[#EF4444]/50 bg-[#1E293B] p-6 text-sm text-[#FCA5A5]">
          {error || 'Exam not found'}
        </div>
      </div>
    );
  }

  if (phase === 'consent') {
    return (
      <div data-proctor="1" className="max-w-2xl mx-auto px-4 py-8">
        <div className="rounded-2xl border border-slate-700 bg-[#1E293B] p-6 space-y-5">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-6 w-6 text-[#F59E0B] shrink-0 mt-0.5" />
            <div>
              <h1 className="text-xl font-bold">{exam.title}</h1>
              <p className="text-sm text-slate-400 mt-1">Consented Integrity Monitoring Notice</p>
            </div>
          </div>

          <div className="rounded-xl bg-[#0F172A] border border-slate-700 p-4 text-sm text-slate-300 space-y-2">
            <p>During this exam session, lightweight browser integrity monitoring is active:</p>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-400">
              <li>Detects floating overlay elements, extension signatures, and tab focus shifts.</li>
              <li>Collects metadata only — <strong>no keystroke logging, no webcam, and no screen capture</strong>.</li>
              <li>Signals are flagged for human proctor review only.</li>
            </ul>
          </div>

          <label className="flex items-start gap-2.5 text-sm text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-1 rounded border-slate-600 bg-[#0F172A] text-[#6366F1]"
            />
            <span>I understand that integrity monitoring will run while this exam is active.</span>
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              data-proctor="1"
              disabled={!consentChecked || starting}
              onClick={handleStartExam}
              className="rounded-lg bg-[#6366F1] hover:bg-indigo-500 disabled:opacity-40 px-5 py-2.5 text-sm font-semibold text-white"
            >
              {starting ? 'Starting Session...' : 'Start Monitored Exam'}
            </button>
            <button
              type="button"
              data-proctor="1"
              onClick={() => navigate('/candidate')}
              className="rounded-lg border border-slate-600 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
            >
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'submitted') {
    return (
      <div data-proctor="1" className="max-w-xl mx-auto px-4 py-12">
        <div className="rounded-2xl border border-[#22C55E]/40 bg-[#1E293B] p-8 text-center space-y-4">
          <CheckCircle2 className="h-12 w-12 text-[#22C55E] mx-auto" />
          <h1 className="text-2xl font-bold">Exam Submitted</h1>
          <p className="text-sm text-slate-300">
            Your responses have been recorded and integrity monitoring has stopped.
          </p>
          <button
            type="button"
            data-proctor="1"
            onClick={() => navigate('/candidate')}
            className="rounded-lg bg-[#6366F1] hover:bg-indigo-500 px-5 py-2 text-sm font-semibold text-white"
          >
            Return to Exams
          </button>
        </div>
      </div>
    );
  }

  return (
    <div data-proctor="1" className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      {/* Persistent integrity monitoring badge & timer */}
      <div
        data-proctor="1"
        className="rounded-xl border border-[#6366F1]/50 bg-[#1E293B] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div data-proctor="1" className="flex items-center gap-2.5">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#22C55E] animate-pulse" />
          <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
          <span className="text-xs sm:text-sm font-medium text-[#E2E8F0]">
            Integrity monitoring is active
          </span>
        </div>

        <div data-proctor="1" className="flex items-center gap-4 text-xs sm:text-sm font-mono">
          {flaggedEvents.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#FCA5A5]">
              <ShieldAlert className="h-3.5 w-3.5" />
              {flaggedEvents.length} flagged
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            {connState === 'live' ? (
              <Wifi className="h-3.5 w-3.5 text-[#22C55E]" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-[#F59E0B]" />
            )}
            {connState === 'live'
              ? 'Live'
              : connState === 'http-fallback'
                ? 'HTTP Fallback'
                : 'Reconnecting'}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0F172A] border border-slate-700 text-[#E2E8F0]">
            <Clock className="h-3.5 w-3.5 text-[#6366F1]" />
            {formatRemaining(remainingMs)}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmitExam} className="space-y-5">
        <div className="rounded-xl border border-slate-700 bg-[#1E293B] p-5">
          <h1 className="text-xl font-bold">{exam.title}</h1>
          <p className="text-xs text-slate-400 mt-1">Session ID: {sessionId}</p>
        </div>

        {QUESTIONS.map((q) => (
          <div
            key={q.id}
            data-proctor="1"
            className="rounded-xl border border-slate-700 bg-[#1E293B] p-5 space-y-3"
          >
            <p className="text-sm sm:text-base font-medium text-[#E2E8F0]">{q.prompt}</p>
            {q.type === 'mcq' ? (
              <div className="space-y-2">
                {q.options.map((opt) => (
                  <label
                    key={opt}
                    className="flex items-center gap-2.5 rounded-lg border border-slate-700 bg-[#0F172A] px-3 py-2 text-sm cursor-pointer hover:border-slate-500"
                  >
                    <input
                      type="radio"
                      name={q.id}
                      value={opt}
                      checked={answers[q.id] === opt}
                      onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                      className="text-[#6366F1]"
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            ) : (
              <textarea
                rows={4}
                value={answers[q.id] || ''}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                placeholder="Type your response..."
                className="w-full rounded-lg border border-slate-700 bg-[#0F172A] p-3 text-sm text-[#E2E8F0] focus:border-[#6366F1] focus:outline-none"
              />
            )}
          </div>
        ))}

        <div className="flex justify-end">
          <button
            type="submit"
            data-proctor="1"
            disabled={submitting}
            className="rounded-lg bg-[#22C55E] hover:bg-emerald-500 disabled:opacity-50 px-6 py-2.5 text-sm font-semibold text-slate-950"
          >
            {submitting ? 'Submitting...' : 'Submit Exam'}
          </button>
        </div>
      </form>
    </div>
  );
}
