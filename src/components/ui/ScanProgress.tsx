// crewmap — ScanProgress (v0.5).
//
// Lightweight progress overlay shown while a scan is in flight. The backend's
// scan_run is synchronous (no scan:progress events are emitted in v0.1-v0.5)
// but on the user's stack the scan completes in ~30ms so an indeterminate
// indicator with a "starting up..." message is honest UX.
//
// For agents-roots with thousands of files (rare but possible), we want the
// user to see SOMETHING within ~200ms of clicking "Choose folder" — this
// component fills that gap. A real determinate bar would require emitting
// `scan:progress` events from Rust; deferred to v0.6+ since scans are fast
// enough today that nobody actually waits.

import { Loader2 } from 'lucide-react';

interface Props {
  /** True while a scan is in flight. */
  active: boolean;
  /** Optional progress fraction (0..1). When omitted, renders indeterminate. */
  progress?: number;
  /** Optional discovered count to show next to the bar. */
  nodeCount?: number;
  /** Optional label override. */
  label?: string;
}

export function ScanProgress({ active, progress, nodeCount, label }: Props) {
  if (!active) return null;

  const determinate = typeof progress === 'number' && progress >= 0 && progress <= 1;
  const pct = determinate ? Math.round((progress ?? 0) * 100) : null;

  return (
    <div
      className="absolute top-3 left-1/2 -translate-x-1/2 z-20"
      role="status"
      aria-live="polite"
    >
      <div
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-md shadow-md"
        style={{
          background: 'var(--cc-panel, #252420)',
          border: `1px solid var(--cc-border, #3a3936)`,
          minWidth: 220,
        }}
      >
        <Loader2
          size={12}
          className="animate-spin"
          style={{ color: 'var(--cc-accent, #d97757)' }}
        />
        <div className="flex-1 min-w-0">
          <div className="text-[11px] text-text font-medium">
            {label ?? 'Scanning agents-root…'}
          </div>
          <div className="mt-1 h-1 rounded-full overflow-hidden" style={{ background: 'var(--cc-bg, #1d1c1a)' }}>
            {determinate ? (
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${pct}%`,
                  background: 'var(--cc-accent, #d97757)',
                }}
              />
            ) : (
              // Indeterminate: a thin sliding bar via CSS keyframes (no JS interval).
              <div
                className="h-full rounded-full cc-progress-indeterminate"
                style={{
                  width: '40%',
                  background: 'var(--cc-accent, #d97757)',
                }}
              />
            )}
          </div>
        </div>
        {typeof nodeCount === 'number' && (
          <div className="text-[10px] text-text-muted font-mono whitespace-nowrap">
            {nodeCount} nodes
          </div>
        )}
        {determinate && (
          <div className="text-[10px] text-text-muted font-mono whitespace-nowrap">
            {pct}%
          </div>
        )}
      </div>
    </div>
  );
}
