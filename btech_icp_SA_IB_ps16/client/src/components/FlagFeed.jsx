import { AlertOctagon, AlertTriangle, Info } from 'lucide-react';

const BADGE = {
  HIGH: { cls: 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/40', Icon: AlertOctagon },
  MED: { cls: 'bg-[#F59E0B]/20 text-[#FCD34D] border-[#F59E0B]/40', Icon: AlertTriangle },
  LOW: { cls: 'bg-[#3B82F6]/20 text-[#93C5FD] border-[#3B82F6]/40', Icon: Info },
};

export default function FlagFeed({ flags, onSelectSession }) {
  return (
    <div
      data-proctor="1"
      className="rounded-xl border border-slate-700 bg-[#1E293B] flex flex-col h-[520px]"
    >
      <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Live Flags for Review</h2>
        <span className="text-xs font-mono text-slate-400">{flags.length} recent</span>
      </div>

      {flags.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-6 text-center text-xs text-slate-400">
          No live flags raised yet. New overlay or focus flags will stream here in real time.
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto divide-y divide-slate-700/70">
          {flags.map((f, idx) => {
            const cfg = BADGE[f.severity] || BADGE.LOW;
            const Icon = cfg.Icon;
            return (
              <button
                key={f.flagId || `${f.sessionId}-${f.t}-${idx}`}
                type="button"
                data-proctor="1"
                onClick={() => onSelectSession(f.sessionId)}
                className="w-full text-left px-4 py-3 hover:bg-slate-800/70 transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#E2E8F0] truncate">
                    {f.candidate?.name || 'Candidate'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium ${cfg.cls}`}
                  >
                    <Icon className="h-3 w-3" />
                    {f.severity}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="font-mono text-slate-300 truncate">{f.code}</span>
                  <span className="font-mono shrink-0">
                    {new Date(f.t || f.raisedAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Flagged for review · Score {f.score ?? f.evidence?.score ?? '-'}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
