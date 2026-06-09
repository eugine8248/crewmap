// crewmap — Toasts (v0.5).
//
// Bottom-right stack of transient messages from useToastStore. The store
// drives auto-dismiss; this is purely the visual layer.

import { useToastStore, type Toast } from '../../store/toast';
import { X, Info, AlertCircle, CheckCircle2 } from 'lucide-react';

export function Toasts() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none"
      style={{ width: 320 }}
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const Icon =
    toast.severity === 'error'
      ? AlertCircle
      : toast.severity === 'success'
      ? CheckCircle2
      : Info;

  const accent =
    toast.severity === 'error'
      ? 'var(--cc-status-failed, #c25450)'
      : toast.severity === 'success'
      ? 'var(--cc-status-done, #7fb069)'
      : 'var(--cc-accent, #d97757)';

  return (
    <div
      className="pointer-events-auto rounded-md shadow-lg overflow-hidden"
      style={{
        background: 'var(--cc-panel, #252420)',
        border: `1px solid var(--cc-border, #3a3936)`,
        borderLeft: `3px solid ${accent}`,
      }}
      role={toast.severity === 'error' ? 'alert' : 'status'}
    >
      <div className="flex items-start gap-2 px-3 py-2">
        <Icon size={14} style={{ color: accent, marginTop: 2, flexShrink: 0 }} />
        <div className="flex-1 text-xs text-text leading-snug break-words">
          {toast.message}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-text-muted hover:text-text -mt-0.5"
          title="Dismiss"
        >
          <X size={12} />
        </button>
      </div>
    </div>
  );
}
