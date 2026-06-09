// crewmap — ConcernsView (v0.5).
//
// Modal panel that reads `<agents-root>/.agent-context/concerns.md` and shows
// each entry as a structured row (phase, specialist, body, raised-at, tags).
// Filterable by phase + specialist. Empty state when concerns.md doesn't exist
// at the scanned root.
//
// Reuses the same modal styling as ShortcutsHelp / AboutModal for consistency.

import { useEffect, useMemo, useState } from 'react';
import { X, RotateCw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useConcernsStore, type ConcernEntry } from '../../store/concerns';
import { useCanvasStore } from '../../store/canvas';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ConcernsView({ open, onClose }: Props) {
  const canvasId = useCanvasStore((s) => s.canvasId);
  const load = useConcernsStore((s) => s.load);
  const loading = useConcernsStore((s) => s.loading);
  const error = useConcernsStore((s) => s.error);
  const found = useConcernsStore((s) => s.found);
  const entries = useConcernsStore((s) => s.entries);
  const resolvedPath = useConcernsStore((s) => s.resolvedPath);
  const mtime = useConcernsStore((s) => s.mtime);

  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [specialistFilter, setSpecialistFilter] = useState<string>('all');

  // Load whenever the panel opens (or on the first canvas mount).
  useEffect(() => {
    if (!open) return;
    if (!canvasId) return;
    void load(canvasId);
  }, [open, canvasId, load]);

  // Esc closes.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const phases = useMemo(
    () => Array.from(new Set(entries.map((e) => e.phase))).sort(),
    [entries],
  );
  const specialists = useMemo(
    () => Array.from(new Set(entries.map((e) => e.specialist))).sort(),
    [entries],
  );

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (phaseFilter !== 'all' && e.phase !== phaseFilter) return false;
      if (specialistFilter !== 'all' && e.specialist !== specialistFilter) return false;
      return true;
    });
  }, [entries, phaseFilter, specialistFilter]);

  if (!open) return null;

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
      aria-label="Concerns log"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-lg flex flex-col"
        style={{
          width: 620,
          maxWidth: '95vw',
          maxHeight: '85vh',
          background: 'var(--cc-panel, #252420)',
          border: `1px solid var(--cc-border, #3a3936)`,
        }}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-border-soft flex items-start justify-between">
          <div className="min-w-0">
            <div className="text-base font-semibold text-text">Concerns log</div>
            {resolvedPath && (
              <div
                className="text-[10px] text-text-muted font-mono truncate"
                title={resolvedPath}
              >
                {resolvedPath}
              </div>
            )}
            {mtime && (
              <div className="text-[10px] text-text-muted mt-0.5">
                Last updated {formatRelativeTime(mtime)}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1 ml-2">
            <button
              type="button"
              onClick={() => canvasId && void load(canvasId)}
              disabled={!canvasId || loading}
              className="text-text-muted hover:text-text disabled:opacity-30 p-1"
              title="Reload concerns.md"
            >
              <RotateCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-text-muted hover:text-text p-1"
              title="Close (Esc)"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Filters */}
        {found && entries.length > 0 && (
          <div className="px-4 py-2 border-b border-border-soft flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-text-muted text-[10px] uppercase tracking-wider">Phase</span>
              <select
                value={phaseFilter}
                onChange={(e) => setPhaseFilter(e.target.value)}
                className="bg-transparent text-text border border-border-soft rounded px-1.5 py-0.5"
              >
                <option value="all">All</option>
                {phases.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-text-muted text-[10px] uppercase tracking-wider">Specialist</span>
              <select
                value={specialistFilter}
                onChange={(e) => setSpecialistFilter(e.target.value)}
                className="bg-transparent text-text border border-border-soft rounded px-1.5 py-0.5"
              >
                <option value="all">All</option>
                {specialists.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1" />
            <span className="text-text-muted text-[10px]">
              {filtered.length} of {entries.length}
            </span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {loading && (
            <div className="text-text-muted text-xs italic">Loading concerns…</div>
          )}
          {!loading && error && (
            <div className="text-status-failed text-xs">
              <AlertTriangle size={12} className="inline mr-1" />
              Couldn&apos;t read concerns.md: {error}
            </div>
          )}
          {!loading && !error && !found && (
            <EmptyState />
          )}
          {!loading && !error && found && entries.length === 0 && (
            <div className="text-text-muted text-xs italic">
              concerns.md exists but couldn&apos;t be parsed into structured entries. The raw markdown is empty or doesn&apos;t match the expected pattern.
            </div>
          )}
          {!loading && !error && filtered.length > 0 && (
            <ul className="space-y-3">
              {filtered.map((e, i) => (
                <ConcernRow key={`${e.phase}-${e.specialist}-${e.raisedAt ?? i}`} entry={e} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="text-center py-8">
      <CheckCircle2
        size={28}
        className="inline-block mb-2"
        style={{ color: 'var(--cc-status-done, #7fb069)' }}
      />
      <div className="text-sm text-text font-medium">No concerns logged</div>
      <p className="mt-1 text-[11px] text-text-muted leading-relaxed max-w-xs mx-auto">
        concerns.md will appear here when PMs log DONE_WITH_CONCERNS entries inside <code>.agent-context/</code>.
      </p>
    </div>
  );
}

function ConcernRow({ entry }: { entry: ConcernEntry }) {
  const isStructural = entry.tags.includes('STRUCTURAL-CONCERN');
  const isResolved = entry.tags.includes('Resolved');
  return (
    <li
      className="rounded p-3"
      style={{
        background: 'var(--cc-bg, #1d1c1a)',
        border: `1px solid var(--cc-border-soft, #2a2926)`,
      }}
    >
      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
        <span
          className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded"
          style={{
            background: 'var(--cc-panel, #252420)',
            color: 'var(--cc-text-muted, #8a8780)',
          }}
        >
          {entry.phase}
        </span>
        <span
          className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded"
          style={{
            background: 'var(--cc-panel, #252420)',
            color: 'var(--cc-text-muted, #8a8780)',
          }}
        >
          {entry.specialist}
        </span>
        {isStructural && (
          <span
            className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded font-semibold"
            style={{
              background: 'rgba(194, 84, 80, 0.15)',
              color: 'var(--cc-status-failed, #c25450)',
            }}
          >
            structural
          </span>
        )}
        {isResolved && (
          <span
            className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded"
            style={{
              background: 'rgba(127, 176, 105, 0.15)',
              color: 'var(--cc-status-done, #7fb069)',
            }}
          >
            resolved
          </span>
        )}
        <div className="flex-1" />
        {entry.raisedAt && (
          <span className="text-[10px] text-text-muted font-mono">
            {entry.raisedAt}
          </span>
        )}
      </div>
      <pre className="whitespace-pre-wrap text-[11px] text-text leading-snug font-sans">
        {entry.text}
      </pre>
    </li>
  );
}

/** Coarse "5 minutes ago" / "2 hours ago" / "yesterday" string. */
function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (isNaN(ts)) return iso;
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return `${day}d ago`;
}
