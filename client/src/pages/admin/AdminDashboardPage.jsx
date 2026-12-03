import { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, Plus, Save, Search, Shield, Sliders } from 'lucide-react';
import { apiFetch } from '../../realtime/api.js';
import { useToast } from '../../components/ToastContext.jsx';

const SENS_LEVELS = ['LOW', 'MEDIUM', 'HIGH'];

function toLocalDatetimeInput(dateVal) {
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function SearchableMultiSelect({ label, users, selectedIds, onToggle }) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  }, [users, query]);

  return (
    <div className="rounded-lg border border-slate-700 bg-[#0F172A] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-300">{label}</span>
        <span className="text-xs font-mono text-slate-400">{selectedIds.length} selected</span>
      </div>
      <div className="relative">
        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${label.toLowerCase()}...`}
          className="w-full rounded-md border border-slate-700 bg-[#1E293B] pl-8 pr-2.5 py-1.5 text-xs text-[#E2E8F0] focus:border-[#6366F1] focus:outline-none"
        />
      </div>
      <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
        {filtered.length === 0 ? (
          <p className="text-xs text-slate-500 py-2 text-center">No matches</p>
        ) : (
          filtered.map((u) => {
            const checked = selectedIds.includes(u.id);
            return (
              <label
                key={u.id}
                className="flex items-center gap-2 rounded px-2 py-1 text-xs cursor-pointer hover:bg-slate-800"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(u.id)}
                  className="rounded border-slate-600 text-[#6366F1]"
                />
                <span className="truncate font-medium text-slate-200">{u.name}</span>
                <span className="truncate text-slate-400 ml-auto">{u.email}</span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  const { addToast } = useToast();
  const [tab, setTab] = useState('exams');

  const [exams, setExams] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [proctors, setProctors] = useState([]);
  const [fingerprints, setFingerprints] = useState([]);
  const [thresholds, setThresholds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Exam form state
  const [editingExamId, setEditingExamId] = useState('');
  const [title, setTitle] = useState('');
  const [startAt, setStartAt] = useState(() => toLocalDatetimeInput(Date.now() - 15 * 60000));
  const [endAt, setEndAt] = useState(() => toLocalDatetimeInput(Date.now() + 4 * 3600000));
  const [sensitivity, setSensitivity] = useState('MEDIUM');
  const [candidateIds, setCandidateIds] = useState([]);
  const [proctorIds, setProctorIds] = useState([]);
  const [savingExam, setSavingExam] = useState(false);

  // Fingerprint form state
  const [editingFpId, setEditingFpId] = useState('');
  const [fpName, setFpName] = useState('');
  const [fpTool, setFpTool] = useState('');
  const [fpMatcher, setFpMatcher] = useState('');
  const [fpWeight, setFpWeight] = useState(10);
  const [fpSeverity, setFpSeverity] = useState('HIGH');
  const [fpAllowed, setFpAllowed] = useState(false);
  const [savingFp, setSavingFp] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [examRes, candRes, procRes, fpRes] = await Promise.all([
        apiFetch('/exams?limit=50'),
        apiFetch('/users?role=CANDIDATE&limit=100'),
        apiFetch('/users?role=PROCTOR&limit=100'),
        apiFetch('/admin/fingerprints'),
      ]);
      setExams(examRes.items || []);
      setCandidates(candRes.items || []);
      setProctors(procRes.items || []);
      setFingerprints(fpRes.items || []);
      setThresholds(fpRes.thresholds || []);
    } catch (err) {
      setError(err.message || 'Failed to load admin configuration');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const resetExamForm = () => {
    setEditingExamId('');
    setTitle('');
    setStartAt(toLocalDatetimeInput(Date.now() - 15 * 60000));
    setEndAt(toLocalDatetimeInput(Date.now() + 4 * 3600000));
    setSensitivity('MEDIUM');
    setCandidateIds([]);
    setProctorIds([]);
  };

  const selectExamForEdit = (exam) => {
    setEditingExamId(exam._id);
    setTitle(exam.title);
    setStartAt(toLocalDatetimeInput(exam.startAt));
    setEndAt(toLocalDatetimeInput(exam.endAt));
    setSensitivity(exam.sensitivity || 'MEDIUM');
    setCandidateIds((exam.candidateIds || []).map((id) => (typeof id === 'string' ? id : id._id)));
    setProctorIds((exam.proctorIds || []).map((id) => (typeof id === 'string' ? id : id._id)));
  };

  const toggleId = (setter, id) => {
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSaveExam = async (e) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      addToast('Exam title must be at least 2 characters', 'error');
      return;
    }
    if (new Date(endAt) <= new Date(startAt)) {
      addToast('End time must be after start time', 'error');
      return;
    }
    setSavingExam(true);
    try {
      const payload = {
        title: title.trim(),
        startAt: new Date(startAt).toISOString(),
        endAt: new Date(endAt).toISOString(),
        sensitivity,
        candidateIds,
        proctorIds,
      };
      if (editingExamId) {
        await apiFetch(`/exams/${editingExamId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        addToast('Exam updated', 'success');
      } else {
        await apiFetch('/exams', { method: 'POST', body: JSON.stringify(payload) });
        addToast('Exam created', 'success');
      }
      resetExamForm();
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to save exam', 'error');
    } finally {
      setSavingExam(false);
    }
  };

  const handleSaveFingerprint = async (e) => {
    e.preventDefault();
    if (!fpName.trim() || !fpTool.trim() || !fpMatcher.trim()) {
      addToast('Name, tool, and matcher are required', 'error');
      return;
    }
    setSavingFp(true);
    try {
      const body = {
        fingerprint: {
          ...(editingFpId ? { id: editingFpId } : {}),
          name: fpName.trim(),
          tool: fpTool.trim(),
          matcher: fpMatcher.trim(),
          weight: Number(fpWeight),
          severity: fpSeverity,
          allowed: fpAllowed,
        },
      };
      const res = await apiFetch('/admin/fingerprints', {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setFingerprints(res.items || []);
      setEditingFpId('');
      setFpName('');
      setFpTool('');
      setFpMatcher('');
      setFpWeight(10);
      setFpSeverity('HIGH');
      setFpAllowed(false);
      addToast('Fingerprint saved', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to save fingerprint', 'error');
    } finally {
      setSavingFp(false);
    }
  };

  const toggleFpField = async (fp, field) => {
    try {
      const res = await apiFetch('/admin/fingerprints', {
        method: 'PATCH',
        body: JSON.stringify({ fingerprint: { id: fp._id, [field]: !fp[field] } }),
      });
      setFingerprints(res.items || []);
      addToast(`Updated ${fp.name}`, 'success');
    } catch (err) {
      addToast(err.message || 'Failed to update fingerprint', 'error');
    }
  };

  const handleSaveThresholds = async () => {
    try {
      const res = await apiFetch('/admin/fingerprints', {
        method: 'PATCH',
        body: JSON.stringify({
          thresholds: thresholds.map((t) => ({
            sensitivity: t.sensitivity,
            windowMs: Number(t.windowMs),
            flagScore: Number(t.flagScore),
          })),
        }),
      });
      setThresholds(res.thresholds || []);
      addToast('Thresholds saved', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to save thresholds', 'error');
    }
  };

  return (
    <div data-proctor="1" className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Admin Console</h1>
          <p className="text-sm text-slate-400">
            Configure monitored exams, user assignments, sensitivity, and detection fingerprints.
          </p>
        </div>

        <div className="flex gap-2 p-1 rounded-lg bg-[#1E293B] border border-slate-700">
          <button
            type="button"
            data-proctor="1"
            onClick={() => setTab('exams')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
              tab === 'exams' ? 'bg-[#6366F1] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Exam Setup
          </button>
          <button
            type="button"
            data-proctor="1"
            onClick={() => setTab('fingerprints')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
              tab === 'fingerprints' ? 'bg-[#6366F1] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            Fingerprints & Thresholds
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

      {!loading && !error && tab === 'exams' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSaveExam}
            className="lg:col-span-7 rounded-xl border border-slate-700 bg-[#1E293B] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {editingExamId ? 'Edit Exam' : 'Create New Exam'}
              </h2>
              {editingExamId && (
                <button
                  type="button"
                  data-proctor="1"
                  onClick={resetExamForm}
                  className="text-xs text-[#6366F1] hover:underline"
                >
                  + New Exam
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Exam Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Operating Systems Final"
                className="w-full rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-sm text-[#E2E8F0] focus:border-[#6366F1] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Start Time</label>
                <input
                  type="datetime-local"
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-sm text-[#E2E8F0]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">End Time</label>
                <input
                  type="datetime-local"
                  value={endAt}
                  onChange={(e) => setEndAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-sm text-[#E2E8F0]"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-700 bg-[#0F172A] p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">Detection Sensitivity</span>
                <span className="font-mono font-bold text-[#6366F1]">{sensitivity}</span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={1}
                value={SENS_LEVELS.indexOf(sensitivity)}
                onChange={(e) => setSensitivity(SENS_LEVELS[Number(e.target.value)])}
                className="w-full accent-[#6366F1]"
              />
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>LOW (score ≥ 12)</span>
                <span>MEDIUM (score ≥ 8)</span>
                <span>HIGH (score ≥ 5)</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SearchableMultiSelect
                label="Candidates"
                users={candidates}
                selectedIds={candidateIds}
                onToggle={(id) => toggleId(setCandidateIds, id)}
              />
              <SearchableMultiSelect
                label="Proctors"
                users={proctors}
                selectedIds={proctorIds}
                onToggle={(id) => toggleId(setProctorIds, id)}
              />
            </div>

            <button
              type="submit"
              data-proctor="1"
              disabled={savingExam}
              className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] hover:bg-indigo-500 disabled:opacity-50 px-5 py-2 text-sm font-semibold text-white"
            >
              <Save className="h-4 w-4" />
              {savingExam ? 'Saving...' : editingExamId ? 'Update Exam' : 'Create Exam'}
            </button>
          </form>

          <div className="lg:col-span-5 rounded-xl border border-slate-700 bg-[#1E293B] p-5 space-y-3">
            <h2 className="text-base font-semibold">Existing Exams ({exams.length})</h2>
            {exams.length === 0 ? (
              <p className="text-xs text-slate-400">No exams created yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                {exams.map((ex) => (
                  <div
                    key={ex._id}
                    className="rounded-lg border border-slate-700 bg-[#0F172A] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold truncate">{ex.title}</p>
                      <p className="text-xs text-slate-400">
                        Sensitivity: <span className="text-slate-200">{ex.sensitivity}</span> ·{' '}
                        {ex.candidateIds?.length || 0} candidates · {ex.proctorIds?.length || 0} proctors
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 truncate">
                        Set: {ex.fingerprintSetId}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-proctor="1"
                      onClick={() => selectExamForEdit(ex)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-600 px-2.5 py-1 text-xs hover:bg-slate-800 shrink-0"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {!loading && !error && tab === 'fingerprints' && (
        <div className="space-y-5">
          {/* Thresholds */}
          <div className="rounded-xl border border-slate-700 bg-[#1E293B] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Scoring Thresholds (30s Window)</h2>
              <button
                type="button"
                data-proctor="1"
                onClick={handleSaveThresholds}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                Save Thresholds
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {thresholds.map((t, idx) => (
                <div key={t.sensitivity} className="rounded-lg border border-slate-700 bg-[#0F172A] p-3 space-y-2">
                  <p className="text-xs font-bold text-[#6366F1]">{t.sensitivity} SENSITIVITY</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400">Flag Score</label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={t.flagScore}
                        onChange={(e) =>
                          setThresholds((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, flagScore: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="w-full rounded border border-slate-600 bg-[#1E293B] px-2 py-1 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400">Window (ms)</label>
                      <input
                        type="number"
                        min={5000}
                        max={120000}
                        step={1000}
                        value={t.windowMs}
                        onChange={(e) =>
                          setThresholds((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, windowMs: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="w-full rounded border border-slate-600 bg-[#1E293B] px-2 py-1 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Add / Edit Fingerprint */}
          <form
            onSubmit={handleSaveFingerprint}
            className="rounded-xl border border-slate-700 bg-[#1E293B] p-5 space-y-3"
          >
            <h2 className="text-base font-semibold">
              {editingFpId ? 'Edit Fingerprint' : 'Add Fingerprint'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <input
                type="text"
                value={fpName}
                onChange={(e) => setFpName(e.target.value)}
                placeholder="Name (e.g. Perplexity Overlay)"
                className="rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-xs text-[#E2E8F0]"
              />
              <input
                type="text"
                value={fpTool}
                onChange={(e) => setFpTool(e.target.value)}
                placeholder="Tool slug (e.g. perplexity)"
                className="rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-xs text-[#E2E8F0]"
              />
              <input
                type="text"
                value={fpMatcher}
                onChange={(e) => setFpMatcher(e.target.value)}
                placeholder='CSS matcher ([id*="sider"])'
                className="lg:col-span-2 rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-xs font-mono text-[#E2E8F0]"
              />
              <input
                type="number"
                min={1}
                max={20}
                value={fpWeight}
                onChange={(e) => setFpWeight(Number(e.target.value))}
                className="rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-xs font-mono text-[#E2E8F0]"
              />
              <select
                value={fpSeverity}
                onChange={(e) => setFpSeverity(e.target.value)}
                className="rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-xs text-[#E2E8F0]"
              >
                <option value="HIGH">HIGH</option>
                <option value="MED">MED</option>
                <option value="LOW">LOW</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fpAllowed}
                  onChange={(e) => setFpAllowed(e.target.checked)}
                />
                Allowed tool (downgrade flags to LOW, e.g. Grammarly)
              </label>
              <button
                type="submit"
                data-proctor="1"
                disabled={savingFp}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                {savingFp ? 'Saving...' : editingFpId ? 'Save Changes' : 'Add Fingerprint'}
              </button>
            </div>
          </form>

          {/* Fingerprints table */}
          <div className="rounded-xl border border-slate-700 bg-[#1E293B] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-700 text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-3">Tool</th>
                  <th className="px-4 py-3">Matcher</th>
                  <th className="px-4 py-3">Weight</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Allowed</th>
                  <th className="px-4 py-3">Active</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/70">
                {fingerprints.map((fp) => (
                  <tr key={fp._id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#E2E8F0]">{fp.name}</p>
                      <p className="text-[11px] text-slate-400">{fp.tool}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-300 max-w-xs truncate">
                      {fp.matcher}
                    </td>
                    <td className="px-4 py-3 font-mono">{fp.weight}</td>
                    <td className="px-4 py-3">{fp.severity}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        data-proctor="1"
                        onClick={() => toggleFpField(fp, 'allowed')}
                        className={`px-2 py-0.5 rounded text-[11px] ${
                          fp.allowed
                            ? 'bg-[#3B82F6]/20 text-[#93C5FD]'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {fp.allowed ? 'Allowed' : 'Restricted'}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        data-proctor="1"
                        onClick={() => toggleFpField(fp, 'isActive')}
                        className={`px-2 py-0.5 rounded text-[11px] ${
                          fp.isActive
                            ? 'bg-[#22C55E]/20 text-[#86EFAC]'
                            : 'bg-slate-700 text-slate-400'
                        }`}
                      >
                        {fp.isActive ? 'Active' : 'Disabled'}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        data-proctor="1"
                        onClick={() => {
                          setEditingFpId(fp._id);
                          setFpName(fp.name);
                          setFpTool(fp.tool);
                          setFpMatcher(fp.matcher);
                          setFpWeight(fp.weight);
                          setFpSeverity(fp.severity);
                          setFpAllowed(Boolean(fp.allowed));
                        }}
                        className="text-[#6366F1] hover:underline"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
