// crewmap — EdgeTypePicker popover.
//
// Shown when the user finishes dragging a new edge between two nodes. The
// picker asks which user-edge type (dispatch / handoff / escalation) to
// persist. On confirm, the parent calls the create path; on cancel/dismiss,
// the optimistic edge (if any) gets rolled back by the caller.
//
// Positioned at a screen pixel coordinate (the drop point of the drag) by
// the parent. We render via a portal-less absolutely-positioned div so we
// don't need ReactDOM.createPortal; the Canvas container has its own
// stacking context.

import { useEffect, useRef } from 'react';
import type { UserEdgeKind } from '../../lib/schemas';

interface Props {
  x: number;
  y: number;
  onPick: (kind: UserEdgeKind) => void;
  onCancel: () => void;
}

const OPTIONS: Array<{ kind: UserEdgeKind; label: string; description: string; swatch: string }> = [
  {
    kind: 'dispatch',
    label: 'Dispatch',
    description: 'PM hands work to a specialist',
    swatch: 'var(--cc-accent, #d97757)',
  },
  {
    kind: 'handoff',
    label: 'Handoff',
    description: 'Peer-to-peer relay',
    swatch: 'var(--cc-secondary, #c7a17a)',
  },
  {
    kind: 'escalation',
    label: 'Escalation',
    description: 'Failure path / surface up',
    swatch: '#a86e6e',
  },
];

export function EdgeTypePicker({ x, y, onPick, onCancel }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);

  // Close on outside-click / Escape.
  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!ref.current) return;
      if (e.target instanceof Node && ref.current.contains(e.target)) return;
      onCancel();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel();
    }
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onCancel]);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Edge type"
      className="crewmap-edge-type-picker"
      style={{
        position: 'fixed',
        left: x,
        top: y,
        zIndex: 9999,
        background: 'var(--cc-panel, #252420)',
        border: '1px solid var(--cc-border-soft, #2a2926)',
        borderRadius: 8,
        boxShadow: '0 10px 30px -10px rgba(0,0,0,0.5)',
        padding: 6,
        minWidth: 220,
        color: 'var(--cc-text, #e8e3d8)',
        fontSize: 13,
      }}
    >
      <div
        style={{
          padding: '4px 8px',
          fontSize: 11,
          textTransform: 'uppercase',
          letterSpacing: 0.5,
          color: 'var(--cc-text-muted, #8a857a)',
        }}
      >
        Edge type
      </div>
      {OPTIONS.map((opt) => (
        <button
          key={opt.kind}
          type="button"
          onClick={() => onPick(opt.kind)}
          role="menuitem"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            width: '100%',
            padding: '8px 8px',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            borderRadius: 4,
            color: 'inherit',
            textAlign: 'left',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.04)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 2,
              background: opt.swatch,
              flexShrink: 0,
              border: '1px dashed var(--cc-text-muted, #8a857a)',
            }}
            aria-hidden
          />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span style={{ fontWeight: 500 }}>{opt.label}</span>
            <span style={{ color: 'var(--cc-text-muted, #8a857a)', fontSize: 11 }}>
              {opt.description}
            </span>
          </span>
        </button>
      ))}
      <button
        type="button"
        onClick={onCancel}
        style={{
          display: 'block',
          width: '100%',
          padding: '6px 8px',
          marginTop: 4,
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          color: 'var(--cc-text-muted, #8a857a)',
          fontSize: 12,
          textAlign: 'left',
          borderRadius: 4,
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.04)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
        }}
      >
        Cancel (Esc)
      </button>
    </div>
  );
}
