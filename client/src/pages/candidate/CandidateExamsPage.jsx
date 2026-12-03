import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, PlayCircle, RefreshCw, Shield } from 'lucide-react';
import { apiFetch } from '../../realtime/api.js';

export default function CandidateExamsPage() {
  const navigate = useNavigate();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadExams = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch('/exams?limit=50');
      setExams(data.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load exams');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  return (
    <div data-proctor="1" className="max-w-4xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Assigned Exams</h1>
          <p className="text-sm text-slate-400">Select an active exam to enter the monitored test.</p>
        </div>
        <button
          type="button"
          data-proctor="1"
          onClick={loadExams}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-[#1E293B] px-3 py-1.5 text-xs font-medium hover:bg-slate-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {loading && (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-[#1E293B] animate-pulse border border-slate-700" />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-[#EF4444]/50 bg-[#1E293B] p-5 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      {!loading && !error && exams.length === 0 && (
        <div className="rounded-xl border border-slate-700 bg-[#1E293B] p-8 text-center">
          <p className="text-slate-300 font-medium">No exams assigned yet.</p>
          <p className="text-xs text-slate-400 mt-1">Ask an administrator to assign your account to an exam.</p>
        </div>
      )}

      {!loading && !error && exams.length > 0 && (
        <div className="grid gap-4">
          {exams.map((exam) => {
            const now = Date.now();
            const start = new Date(exam.startAt).getTime();
            const end = new Date(exam.endAt).getTime();
            const isOpen = now >= start && now <= end;
            return (
              <div
                key={exam._id}
                data-proctor="1"
                className="rounded-xl border border-slate-700 bg-[#1E293B] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold truncate">{exam.title}</h2>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        isOpen
                          ? 'bg-[#22C55E]/20 text-[#22C55E] border border-[#22C55E]/40'
                          : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {isOpen ? 'Window Open' : now < start ? 'Upcoming' : 'Closed'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {new Date(exam.startAt).toLocaleString()} — {new Date(exam.endAt).toLocaleTimeString()}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Shield className="h-3.5 w-3.5 text-[#6366F1]" />
                      Sensitivity: {exam.sensitivity}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  data-proctor="1"
                  disabled={!isOpen}
                  onClick={() => navigate(`/candidate/exam/${exam._id}`)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#6366F1] hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2 text-sm font-semibold text-white shrink-0"
                >
                  <PlayCircle className="h-4 w-4" />
                  Open Exam
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
