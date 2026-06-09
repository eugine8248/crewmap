// crewmap — AboutModal.

import { X } from 'lucide-react';
import { useEffect } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function AboutModal({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-lg p-5"
        style={{
          width: 380,
          background: 'var(--cc-panel, #252420)',
          border: `1px solid var(--cc-border, #3a3936)`,
        }}
      >
        <div className="flex items-start justify-between mb-3">
          <div>
            <div className="text-lg font-semibold text-text">crewmap</div>
            <div className="text-xs text-text-muted">v0.6.0</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>
        <p className="text-xs text-text leading-relaxed">
          The canvas for Claude Code agents — local-first, framework-agnostic. Reads your{' '}
          <code>.claude/agents/</code>, <code>builders/</code>, <code>quality/</code>,{' '}
          <code>research/</code>, <code>specialty/</code> and renders them as a live wiring diagram.
        </p>
        <div className="mt-4 text-[10px] text-text-muted">
          License: TBD pending v1.0 public launch · v0.6 — live-monitor overlay (reads
          ~/.claude/projects/ JSONLs; metadata only, never message bodies)
        </div>
      </div>
    </div>
  );
}
