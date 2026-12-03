import { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message, type = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => removeToast(id), 4000);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div
        data-proctor="1"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] sm:w-80 pointer-events-none"
      >
        {toasts.map((t) => {
          const styles =
            t.type === 'error'
              ? 'border-[#EF4444]/60 bg-[#1E293B] text-[#E2E8F0]'
              : t.type === 'success'
                ? 'border-[#22C55E]/60 bg-[#1E293B] text-[#E2E8F0]'
                : 'border-[#3B82F6]/60 bg-[#1E293B] text-[#E2E8F0]';
          const Icon =
            t.type === 'error' ? AlertTriangle : t.type === 'success' ? CheckCircle2 : Info;
          const iconColor =
            t.type === 'error'
              ? 'text-[#EF4444]'
              : t.type === 'success'
                ? 'text-[#22C55E]'
                : 'text-[#3B82F6]';

          return (
            <div
              key={t.id}
              data-proctor="1"
              className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 shadow-lg ${styles}`}
            >
              <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${iconColor}`} />
              <p className="text-xs sm:text-sm flex-1 leading-snug">{t.message}</p>
              <button
                type="button"
                data-proctor="1"
                onClick={() => removeToast(t.id)}
                className="text-slate-400 hover:text-slate-200"
                aria-label="Close notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
