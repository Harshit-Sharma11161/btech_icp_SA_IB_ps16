import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, AlertOctagon, Search, ShieldAlert, Users } from 'lucide-react';
import { apiFetch } from '../../realtime/api.js';
import { createSocketClient } from '../../realtime/socket.js';
import { useAuth } from '../../components/AuthContext.jsx';
import SessionGrid from '../../components/SessionGrid.jsx';
import FlagFeed from '../../components/FlagFeed.jsx';

export default function ProctorConsolePage() {
  const { token } = useAuth();
  const navigate = useNavigate();

  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [sessionsMap, setSessionsMap] = useState(() => new Map());
  const [summary, setSummary] = useState({
    online: 0,
    flaggedCount: 0,
    bySeverity: { LOW: 0, MED: 0, HIGH: 0 },
  });
  const [liveFlags, setLiveFlags] = useState([]);
  const [pulsingIds, setPulsingIds] = useState(() => new Set());

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const pulseTimersRef = useRef(new Map());

  const triggerPulse = useCallback((sessionId) => {
    setPulsingIds((prev) => {
      const next = new Set(prev);
      next.add(sessionId);
      return next;
    });
    if (pulseTimersRef.current.has(sessionId)) {
      clearTimeout(pulseTimersRef.current.get(sessionId));
    }
    const timer = setTimeout(() => {
      setPulsingIds((prev) => {
        const next = new Set(prev);
        next.delete(sessionId);
        return next;
      });
      pulseTimersRef.current.delete(sessionId);
    }, 2500);
    pulseTimersRef.current.set(sessionId, timer);
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch('/exams?limit=50')
      .then((data) => {
        if (!active) return;
        const list = data.items || [];
        setExams(list);
        if (list.length > 0) {
          setSelectedExamId(list[0]._id);
        } else {
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load exams');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Initial REST load per selected exam, then Socket.IO delta updates only
  useEffect(() => {
    if (!selectedExamId || !token) return undefined;
    let active = true;
    setLoading(true);
    setError('');
    setLiveFlags([]);

    Promise.all([
      apiFetch(`/exams/${selectedExamId}`),
      apiFetch(`/exams/${selectedExamId}/sessions?limit=500`),
      apiFetch(`/exams/${selectedExamId}/flags?limit=50`),
    ])
      .then(([examData, sessData, flagData]) => {
        if (!active) return;
        if (examData.summary) setSummary(examData.summary);
        const map = new Map();
        for (const s of sessData.items || []) {
          map.set(s.id || s._id, s);
        }
        setSessionsMap(map);
        setLiveFlags(flagData.items || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load exam sessions');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const socket = createSocketClient(token);
    socket.on('connect', () => {
      socket.emit('proctor:join', { examId: selectedExamId });
    });

    socket.on('exam:summary', (nextSummary) => {
      if (active && nextSummary) setSummary(nextSummary);
    });

    socket.on('session:status', (delta) => {
      if (!active || !delta?.sessionId) return;
      setSessionsMap((prev) => {
        const next = new Map(prev);
        const existing = next.get(delta.sessionId);
        if (existing) {
          next.set(delta.sessionId, {
            ...existing,
            status: delta.status === 'FLAGGED' ? 'ONLINE' : delta.status,
            flagCount: delta.flagCount ?? existing.flagCount,
            maxSeverity: delta.maxSeverity ?? existing.maxSeverity,
          });
        } else {
          // New candidate joined mid-exam; reload single session list quietly or add stub
          next.set(delta.sessionId, {
            id: delta.sessionId,
            status: delta.status === 'FLAGGED' ? 'ONLINE' : delta.status,
            flagCount: delta.flagCount || 0,
            maxSeverity: delta.maxSeverity || null,
            candidate: { id: '', name: `Session ${delta.sessionId.slice(-5)}`, email: '' },
          });
        }
        return next;
      });
    });

    socket.on('flag:new', (flagEvent) => {
      if (!active || !flagEvent) return;
      setLiveFlags((prev) => {
        if (flagEvent.flagId && prev.some((f) => f.flagId === flagEvent.flagId)) return prev;
        return [flagEvent, ...prev].slice(0, 60);
      });
      triggerPulse(flagEvent.sessionId);
      setSessionsMap((prev) => {
        const next = new Map(prev);
        const existing = next.get(flagEvent.sessionId);
        if (existing) {
          next.set(flagEvent.sessionId, {
            ...existing,
            candidate: flagEvent.candidate || existing.candidate,
          });
        }
        return next;
      });
    });

    return () => {
      active = false;
      socket.disconnect();
    };
  }, [selectedExamId, token, triggerPulse]);

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Array.from(sessionsMap.values()).filter((s) => {
      if (statusFilter === 'ONLINE' && s.status !== 'ONLINE') return false;
      if (statusFilter === 'OFFLINE' && s.status !== 'OFFLINE') return false;
      if (statusFilter === 'FLAGGED' && !(s.flagCount > 0)) return false;
      if (q) {
        const name = (s.candidate?.name || '').toLowerCase();
        const email = (s.candidate?.email || '').toLowerCase();
        return name.includes(q) || email.includes(q);
      }
      return true;
    });
  }, [sessionsMap, search, statusFilter]);

  return (
    <div data-proctor="1" className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      {/* Header + Exam selector + Live summary counters */}
      <div
        data-proctor="1"
        className="rounded-xl border border-slate-700 bg-[#1E293B] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <h1 className="text-lg sm:text-xl font-bold">Proctor Live Console</h1>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-1.5 text-sm text-[#E2E8F0] focus:border-[#6366F1] focus:outline-none"
            >
              {exams.length === 0 && <option value="">No assigned exams</option>}
              {exams.map((ex) => (
                <option key={ex._id} value={ex._id}>
                  {ex.title} ({ex.sensitivity})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div data-proctor="1" className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <div className="rounded-lg bg-[#0F172A] border border-slate-700 px-3 py-2">
            <p className="text-slate-400 flex items-center gap-1">
              <Users className="h-3.5 w-3.5 text-[#22C55E]" /> Online
            </p>
            <p className="text-lg font-mono font-bold text-[#22C55E]">{summary.online}</p>
          </div>
          <div className="rounded-lg bg-[#0F172A] border border-slate-700 px-3 py-2">
            <p className="text-slate-400 flex items-center gap-1">
              <ShieldAlert className="h-3.5 w-3.5 text-[#F59E0B]" /> Flagged
            </p>
            <p className="text-lg font-mono font-bold text-[#F59E0B]">{summary.flaggedCount}</p>
          </div>
          <div className="rounded-lg bg-[#0F172A] border border-slate-700 px-3 py-2">
            <p className="text-slate-400 flex items-center gap-1">
              <AlertOctagon className="h-3.5 w-3.5 text-[#EF4444]" /> High
            </p>
            <p className="text-lg font-mono font-bold text-[#EF4444]">
              {summary.bySeverity?.HIGH || 0}
            </p>
          </div>
          <div className="rounded-lg bg-[#0F172A] border border-slate-700 px-3 py-2">
            <p className="text-slate-400 flex items-center gap-1">
              <Activity className="h-3.5 w-3.5 text-[#F59E0B]" /> Med
            </p>
            <p className="text-lg font-mono font-bold text-[#F59E0B]">
              {summary.bySeverity?.MED || 0}
            </p>
          </div>
          <div className="rounded-lg bg-[#0F172A] border border-slate-700 px-3 py-2 col-span-2 sm:col-span-1">
            <p className="text-slate-400">Low</p>
            <p className="text-lg font-mono font-bold text-[#3B82F6]">
              {summary.bySeverity?.LOW || 0}
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div data-proctor="1" className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter candidates by name or email..."
            className="w-full rounded-lg border border-slate-700 bg-[#1E293B] pl-9 pr-3 py-2 text-sm text-[#E2E8F0] focus:border-[#6366F1] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'ONLINE', 'OFFLINE', 'FLAGGED'].map((f) => (
            <button
              key={f}
              type="button"
              data-proctor="1"
              onClick={() => setStatusFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                statusFilter === f
                  ? 'bg-[#6366F1] border-[#6366F1] text-white'
                  : 'bg-[#1E293B] border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {f === 'FLAGGED' ? 'Flagged for Review' : f}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-[#1E293B] animate-pulse border border-slate-700" />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-[#EF4444]/50 bg-[#1E293B] p-5 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8">
            <SessionGrid
              sessions={filteredSessions}
              pulsingIds={pulsingIds}
              onSelectSession={(sid) => navigate(`/proctor/session/${sid}`)}
            />
          </div>
          <div className="xl:col-span-4">
            <FlagFeed
              flags={liveFlags}
              onSelectSession={(sid) => navigate(`/proctor/session/${sid}`)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
