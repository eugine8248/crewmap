// crewmap — ShortcutsHelp overlay (v0.5).
//
// Triggered by `?`. Lists every shortcut crewmap registers. Platform-aware:
// shows Cmd on macOS, Ctrl on Win/Linux via shell.platform.isMac().

import { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import { shell } from '../../lib/shell';

interface Props {
  open: boolean;
  onClose: () => void;
}

interface Row {
  label: string;
  keys: string[]; // e.g. ['mod', 'z']
}

const ROWS: Row[] = [
  { label: 'Open folder', keys: ['mod', 'O'] },
  { label: 'Refresh / re-scan', keys: ['mod', 'R'] },
  { label: 'Undo', keys: ['mod', 'Z'] },
  { label: 'Redo', keys: ['mod', 'Shift', 'Z'] },
  { label: 'Export canvas layout (JSON to clipboard)', keys: ['mod', 'S'] },
  { label: 'Focus filter (sidebar)', keys: ['mod', 'F'] },
  { label: 'Pan canvas', keys: ['Arrow keys'] },
  { label: 'Fit to view', keys: ['mod', '0'] },
  { label: 'Close detail / clear selection', keys: ['Esc'] },
  { label: 'Show this overlay', keys: ['?'] },
];

export function ShortcutsHelp({ open, onClose }: Props) {
  const isMac = useMemo(() => shell.platform.isMac(), []);
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  function renderKey(k: string): string {
    if (k.toLowerCase() === 'mod') return isMac ? 'Cmd' : 'Ctrl';
    return k;
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 80,
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-lg p-5"
        style={{
          width: 460,
          background: 'var(--cc-panel, #252420)',
          border: `1px solid var(--cc-border, #3a3936)`,
        }}
      >
        <div className="flex items-start justify-between mb-3">
          <div className="text-base font-semibold text-text">Keyboard shortcuts</div>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text"
            title="Close (Esc)"
          >
            <X size={16} />
          </button>
        </div>
        <table className="w-full text-xs">
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.label} className="border-t border-border-soft">
                <td className="py-1.5 pr-2 text-text">{row.label}</td>
                <td className="py-1.5 text-right">
                  <span className="inline-flex gap-1">
                    {row.keys.map((k, i) => (
                      <kbd
                        key={`${k}-${i}`}
                        className="px-1.5 py-0.5 rounded text-[10px] font-mono"
                        style={{
                          background: 'var(--cc-bg, #1d1c1a)',
                          border: `1px solid var(--cc-border-soft, #2a2926)`,
                          color: 'var(--cc-text, #d0cfc8)',
                        }}
                      >
                        {renderKey(k)}
                      </kbd>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 text-[10px] text-text-muted italic">
          Tip: arrow keys pan the canvas only while the canvas is focused. Click the canvas first if pan doesn&apos;t respond.
        </div>
      </div>
    </div>
  );
}
