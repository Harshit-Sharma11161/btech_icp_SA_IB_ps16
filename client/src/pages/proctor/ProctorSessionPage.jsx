import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Monitor, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { apiFetch } from '../../realtime/api.js';
import { createSocketClient } from '../../realtime/socket.js';
import { useAuth } from '../../components/AuthContext.jsx';
import { useToast } from '../../components/ToastContext.jsx';
import Timeline from '../../components/Timeline.jsx';

export default function ProctorSessionPage() {
  const { sessionId } = useParams();
  const { token } = useAuth();
  const { addToast } = useToast();

  const [session, setSession] = useState(null);
  const [exam, setExam] = useState(null);
  const [flags, setFlags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadFlags = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch(`/sessions/${sessionId}/flags?limit=100`);
      setSession(data.session);
      setExam(data.exam);
      setFlags(data.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load candidate flags');
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadFlags();
  }, [loadFlags]);

  useEffect(() => {
    if (!exam?.id || !token) return undefined;
    const socket = createSocketClient(token);
    socket.on('connect', () => {
      socket.emit('proctor:join', { examId: exam.id });
    });
    socket.on('session:status', (delta) => {
      if (delta?.sessionId === sessionId) {
        setSession((prev) =>
          prev
            ? {
                ...prev,
                status: delta.status === 'FLAGGED' ? 'ONLINE' : delta.status,
                flagCount: delta.flagCount ?? prev.flagCount,
                maxSeverity: delta.maxSeverity ?? prev.maxSeverity,
              }
            : prev
        );
      }
    });
    socket.on('flag:new', (evt) => {
      if (evt?.sessionId === sessionId) {
        setFlags((prev) => [
          {
            _id: evt.flagId,
            code: evt.code,
            severity: evt.severity,
            score: evt.score,
            evidence: evt.evidence,
            raisedAt: new Date(evt.t).toISOString(),
            reviewed: false,
            note: '',
            verdict: null,
          },
          ...prev,
        ]);
      }
    });
    return () => socket.disconnect();
  }, [exam?.id, sessionId, token]);

  const handleReviewFlag = async (flagId, payload) => {
    try {
      const updated = await apiFetch(`/flags/${flagId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setFlags((prev) => prev.map((f) => (f._id === flagId ? updated : f)));
      addToast('Flag review saved', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to save review', 'error');
    }
  };

  if (loading) {
    return (
      <div data-proctor="1" className="max-w-5xl mx-auto p-6 space-y-4">
        <div className="h-28 rounded-xl bg-[#1E293B] animate-pulse border border-slate-700" />
        <div className="h-44 rounded-xl bg-[#1E293B] animate-pulse border border-slate-700" />
      </div>
    );
  }

  if (error || !session) {
    return (
      <div data-proctor="1" className="max-w-5xl mx-auto p-6">
        <div className="rounded-xl border border-[#EF4444]/50 bg-[#1E293B] p-6 text-sm text-[#FCA5A5]">
          {error || 'Session not found'}
        </div>
      </div>
    );
  }

  const isOnline = session.status === 'ONLINE';

  return (
    <div data-proctor="1" className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/proctor"
          className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Proctor Console
        </Link>
        <button
          type="button"
          data-proctor="1"
          onClick={loadFlags}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-[#1E293B] px-3 py-1.5 text-xs hover:bg-slate-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Timeline
        </button>
      </div>

      <div
        data-proctor="1"
        className="rounded-xl border border-slate-700 bg-[#1E293B] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <h1 className="text-xl font-bold">{session.candidate?.name || 'Candidate'}</h1>
          <p className="text-sm text-slate-400">
            {session.candidate?.email} · {exam?.title}
          </p>
          <p className="text-xs text-slate-400 inline-flex items-center gap-1.5">
            <Monitor className="h-3.5 w-3.5" />
            Viewport {session.screen?.width || 0}×{session.screen?.height || 0}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-600 bg-[#0F172A] px-3 py-1">
            <span className={`h-2 w-2 rounded-full ${isOnline ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'}`} />
            {isOnline ? <Wifi className="h-3.5 w-3.5 text-[#22C55E]" /> : <WifiOff className="h-3.5 w-3.5 text-[#F59E0B]" />}
            {session.status}
          </span>
          <span className="rounded-lg bg-[#0F172A] border border-slate-700 px-3 py-1 font-mono">
            Flags: <strong>{session.flagCount}</strong>
          </span>
          <span className="rounded-lg bg-[#0F172A] border border-slate-700 px-3 py-1 font-mono">
            Max Severity: <strong>{session.maxSeverity || 'NONE'}</strong>
          </span>
        </div>
      </div>

      <Timeline flags={flags} onReview={handleReviewFlag} />
    </div>
  );
}
