import React from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, Info, Wifi, WifiOff } from 'lucide-react';

const SEVERITY_STYLE = {
  HIGH: {
    border: 'border-[#EF4444]/70',
    badge: 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/40',
    label: 'High Review',
    Icon: AlertOctagon,
  },
  MED: {
    border: 'border-[#F59E0B]/70',
    badge: 'bg-[#F59E0B]/20 text-[#FCD34D] border-[#F59E0B]/40',
    label: 'Medium Review',
    Icon: AlertTriangle,
  },
  LOW: {
    border: 'border-[#3B82F6]/60',
    badge: 'bg-[#3B82F6]/20 text-[#93C5FD] border-[#3B82F6]/40',
    label: 'Low Review',
    Icon: Info,
  },
  CLEAN: {
    border: 'border-slate-700',
    badge: 'bg-[#22C55E]/15 text-[#86EFAC] border-[#22C55E]/40',
    label: 'Clean',
    Icon: CheckCircle2,
  },
};

function SessionTile({ session, isPulsing, onSelect }) {
  const sevKey = session.maxSeverity || 'CLEAN';
  const style = SEVERITY_STYLE[sevKey] || SEVERITY_STYLE.CLEAN;
  const SevIcon = style.Icon;
  const isOnline = session.status === 'ONLINE';
  const isEnded = session.status === 'ENDED';

  return (
    <button
      type="button"
      data-proctor="1"
      onClick={() => onSelect(session.id || session._id)}
      className={`w-full text-left rounded-xl border bg-[#1E293B] p-4 transition-all hover:bg-slate-800/90 ${
        style.border
      } ${isPulsing ? 'ring-2 ring-[#EF4444] animate-pulse' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#E2E8F0] truncate">
            {session.candidate?.name || 'Candidate'}
          </p>
          <p className="text-xs text-slate-400 truncate">{session.candidate?.email || ''}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium shrink-0 ${style.badge}`}
        >
          <SevIcon className="h-3 w-3" />
          {style.label}
        </span>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <span
            className={`h-2 w-2 rounded-full ${
              isOnline ? 'bg-[#22C55E]' : isEnded ? 'bg-slate-500' : 'bg-[#F59E0B]'
            }`}
          />
          {isOnline ? (
            <Wifi className="h-3 w-3 text-[#22C55E]" />
          ) : (
            <WifiOff className="h-3 w-3 text-slate-400" />
          )}
          <span>{session.status}</span>
        </span>

        <span className="font-mono text-slate-300">
          Flags: <strong className="text-[#E2E8F0]">{session.flagCount || 0}</strong>
        </span>
      </div>
    </button>
  );
}

export default React.memo(SessionTile);
