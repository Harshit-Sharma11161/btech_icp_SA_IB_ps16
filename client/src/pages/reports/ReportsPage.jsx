import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileText } from 'lucide-react';
import { apiFetch } from '../../realtime/api.js';
import { useToast } from '../../components/ToastContext.jsx';

export default function ReportsPage() {
  const { addToast } = useToast();
  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch('/exams?limit=50')
      .then((data) => {
        if (!active) return;
        const list = data.items || [];
        setExams(list);
        if (list.length > 0) setSelectedExamId(list[0]._id);
        else setLoading(false);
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

  useEffect(() => {
    if (!selectedExamId) return undefined;
    let active = true;
    setLoading(true);
    setError('');
    apiFetch(`/exams/${selectedExamId}/report`)
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load report');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedExamId]);

  const handleExportFile = async (format) => {
    try {
      const res = await apiFetch(`/exams/${selectedExamId}/report?format=${format}`, { raw: true });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `exam-${selectedExamId}-report.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      addToast(`${format.toUpperCase()} report downloaded`, 'success');
    } catch (err) {
      addToast(err.message || `${format.toUpperCase()} export failed`, 'error');
    }
  };

  return (
    <div data-proctor="1" className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-5">
      <div className="rounded-xl border border-slate-700 bg-[#1E293B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Integrity Reports</h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Per-candidate summary and signal breakdown. Flags represent items surfaced for human review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-1.5 text-sm text-[#E2E8F0]"
          >
            {exams.map((ex) => (
              <option key={ex._id} value={ex._id}>
                {ex.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            data-proctor="1"
            disabled={!selectedExamId}
            onClick={() => handleExportFile('csv')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] hover:bg-indigo-500 disabled:opacity-40 px-3.5 py-1.5 text-xs font-semibold text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            data-proctor="1"
            disabled={!selectedExamId}
            onClick={() => handleExportFile('pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-[#0F172A] hover:bg-slate-800 disabled:opacity-40 px-3.5 py-1.5 text-xs font-semibold text-[#E2E8F0]"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </button>
        </div>
      </div>

      {loading && (
        <div className="h-64 rounded-xl bg-[#1E293B] animate-pulse border border-slate-700" />
      )}

      {!loading && error && (
        <div className="rounded-xl border border-[#EF4444]/50 bg-[#1E293B] p-5 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      {!loading && !error && report && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-700 bg-[#1E293B] p-4">
              <p className="text-xs text-slate-400">Total Sessions</p>
              <p className="text-2xl font-mono font-bold mt-1">{report.summary.totalSessions}</p>
            </div>
            <div className="rounded-xl border border-slate-700 bg-[#1E293B] p-4">
              <p className="text-xs text-slate-400">Flagged for Review</p>
              <p className="text-2xl font-mono font-bold text-[#F59E0B] mt-1">
                {report.summary.flaggedSessions}
              </p>
            </div>
            <div className="rounded-xl border border-slate-700 bg-[#1E293B] p-4">
              <p className="text-xs text-slate-400">Total Flags</p>
              <p className="text-2xl font-mono font-bold mt-1">{report.summary.totalFlags}</p>
            </div>
            <div className="rounded-xl border border-slate-700 bg-[#1E293B] p-4">
              <p className="text-xs text-slate-400">High Severity Flags</p>
              <p className="text-2xl font-mono font-bold text-[#EF4444] mt-1">
                {report.summary.bySeverity?.HIGH || 0}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-700 bg-[#1E293B] p-5 space-y-3">
            <h2 className="text-sm font-semibold">Flags by Signal Type</h2>
            {report.flagsByType.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                No flags recorded for this exam yet.
              </p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.flagsByType}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="code" stroke="#94A3B8" fontSize={11} />
                    <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#334155',
                        color: '#E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#6366F1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-700 bg-[#1E293B] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-700 text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Flags</th>
                  <th className="px-4 py-3">Max Severity</th>
                  <th className="px-4 py-3">Reviewed</th>
                  <th className="px-4 py-3">Suspicious / Cleared</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/70">
                {report.candidates.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No candidate sessions found for this exam.
                    </td>
                  </tr>
                ) : (
                  report.candidates.map((c) => (
                    <tr key={c.sessionId} className="hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#E2E8F0]">{c.candidateName}</p>
                        <p className="text-[11px] text-slate-400">{c.candidateEmail}</p>
                      </td>
                      <td className="px-4 py-3">{c.status}</td>
                      <td className="px-4 py-3 font-mono">{c.flagCount}</td>
                      <td className="px-4 py-3 font-mono">{c.maxSeverity}</td>
                      <td className="px-4 py-3 font-mono">
                        {c.reviewedCount}/{c.flagCount}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {c.suspiciousCount} / {c.clearedCount}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/proctor/session/${c.sessionId}`}
                          className="inline-flex items-center gap-1 text-[#6366F1] hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Timeline
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
