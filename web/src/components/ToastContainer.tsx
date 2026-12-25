import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastItem {
  id: number;
  message: string;
  variant: 'success' | 'error' | 'info';
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2">
      {toasts.map((item) => {
        const icon =
          item.variant === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : item.variant === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
          );

        const borderClass =
          item.variant === 'success'
            ? 'border-emerald-500/35'
            : item.variant === 'error'
              ? 'border-rose-500/35'
              : 'border-[var(--accent-border)]';

        return (
          <div
            key={item.id}
            className={`glass-card flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs text-[var(--text-primary)] shadow-2xl ${borderClass}`}
          >
            {icon}
            <span className="flex-1 leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-primary)]"
              aria-label="关闭通知"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
