import { useState } from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, Info, Save } from 'lucide-react';

const SEV_STYLES = {
  HIGH: { cls: 'border-[#EF4444]/60 bg-[#EF4444]/10 text-[#FCA5A5]', Icon: AlertOctagon },
  MED: { cls: 'border-[#F59E0B]/60 bg-[#F59E0B]/10 text-[#FCD34D]', Icon: AlertTriangle },
  LOW: { cls: 'border-[#3B82F6]/60 bg-[#3B82F6]/10 text-[#93C5FD]', Icon: Info },
};

function FlagTimelineItem({ flag, onReview }) {
  const [note, setNote] = useState(flag.note || '');
  const [verdict, setVerdict] = useState(flag.verdict || 'SUSPICIOUS');
  const [saving, setSaving] = useState(false);

  const sev = SEV_STYLES[flag.severity] || SEV_STYLES.LOW;
  const Icon = sev.Icon;
  const signals = flag.evidence?.signals || [];

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onReview(flag._id, { reviewed: true, note, verdict });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-proctor="1"
      className="rounded-xl border border-slate-700 bg-[#1E293B] p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-medium ${sev.cls}`}
          >
            <Icon className="h-3.5 w-3.5" />
            {flag.severity}
          </span>
          <span className="font-mono text-sm font-semibold text-[#E2E8F0]">{flag.code}</span>
          <span className="text-xs font-mono text-slate-400">Score: {flag.score}</span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
          {flag.reviewed && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#22C55E]/20 text-[#86EFAC]">
              <CheckCircle2 className="h-3 w-3" />
              Reviewed ({flag.verdict || 'DONE'})
            </span>
          )}
          <span>{new Date(flag.raisedAt).toLocaleString()}</span>
        </div>
      </div>

      <div className="rounded-lg bg-[#0F172A] border border-slate-700/80 p-3 space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Evidence Signals ({signals.length})
        </p>
        {signals.length === 0 ? (
          <p className="text-xs text-slate-400">Threshold score {flag.score} crossed.</p>
        ) : (
          <div className="space-y-1">
            {signals.map((s, idx) => (
              <div
                key={`${s.code}-${s.t}-${idx}`}
                className="text-xs font-mono text-slate-300 flex flex-wrap gap-x-3 gap-y-0.5"
              >
                <span className="text-[#6366F1]">{s.code}</span>
                <span>sev={s.severity}</span>
                {s.meta && Object.keys(s.meta).length > 0 && (
                  <span className="text-slate-400 break-all">{JSON.stringify(s.meta)}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <div className="sm:col-span-6">
          <label className="block text-xs text-slate-400 mb-1">Proctor Note</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Sider overlay observed during Q2"
            className="w-full rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-1.5 text-sm text-[#E2E8F0] focus:border-[#6366F1] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-xs text-slate-400 mb-1">Verdict</label>
          <select
            value={verdict}
            onChange={(e) => setVerdict(e.target.value)}
            className="w-full rounded-lg border border-slate-600 bg-[#0F172A] px-2.5 py-1.5 text-sm text-[#E2E8F0] focus:border-[#6366F1] focus:outline-none"
          >
            <option value="SUSPICIOUS">Suspicious (Needs Review)</option>
            <option value="CLEARED">Cleared (False Positive)</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <button
            type="submit"
            data-proctor="1"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#6366F1] hover:bg-indigo-500 disabled:opacity-50 px-3 py-1.5 text-sm font-medium text-white"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Mark Reviewed'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function Timeline({ flags, onReview }) {
  if (flags.length === 0) {
    return (
      <div
        data-proctor="1"
        className="rounded-xl border border-slate-700 bg-[#1E293B] p-8 text-center text-sm text-slate-400"
      >
        No flags recorded for this candidate session.
      </div>
    );
  }

  return (
    <div data-proctor="1" className="space-y-4">
      {flags.map((flag) => (
        <FlagTimelineItem key={flag._id} flag={flag} onReview={onReview} />
      ))}
    </div>
  );
}
