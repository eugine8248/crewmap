// crewmap — StatusPill — owns the status visualization in ONE place.
//
// Used by PmContent, SpecialistContent, SidebarTreeItem. Adding a new status
// requires editing only this file (1 edit, passes the heuristic).
//
// v0.4 — icon enrichment:
//   - running: spinning ring (CSS only, no JS interval)
//   - paused: pause-bars icon
//   - done: green checkmark
//   - failed: red exclamation
//   - idle: NO pill rendered when `hideIdle` is set (cleaner default in the
//     v0.4 detail header). Compact dot mode keeps the v0.1 behaviour (always
//     render a dot, including idle) so the canvas node still gets a visible
//     status anchor.
//
// v0.6 — live-monitor overlay:
//   The pill can carry an optional `monitorState` prop that overlays a live
//   dot on the static-status indicator. The static status (idle/running/done…
//   from session-registry.yaml) still drives the pill's main look; the monitor
//   adds a small colored ring outside the dot showing "this agent is firing
//   RIGHT NOW in a Claude Code session". Green pulses, yellow is steady,
//   red is steady but alarming, gray is hidden.

import type { NodeStatus } from '../../lib/schemas';
import type { MonitorState } from '../../lib/shell/monitor';
import { Check, CircleAlert, Loader2, Pause } from 'lucide-react';
import clsx from 'clsx';

interface Props {
  status: NodeStatus;
  /** Show only a dot, no label. */
  compact?: boolean;
  /** v0.4 — when true and status === 'idle', render nothing (cleaner default). */
  hideIdle?: boolean;
  /**
   * v0.6 — live-monitor state from ~/.claude/projects/ JSONL tail. Overlays a
   * small ring on the pill when not 'gray'. Pulses on 'green'.
   */
  monitorState?: MonitorState;
}

const colorClass: Record<NodeStatus, string> = {
  idle: 'bg-status-idle',
  running: 'bg-status-running cc-pulse',
  paused: 'bg-status-paused',
  done: 'bg-status-done',
  failed: 'bg-status-failed',
};

const labelText: Record<NodeStatus, string> = {
  idle: 'idle',
  running: 'running',
  paused: 'paused',
  done: 'done',
  failed: 'failed',
};

/** v0.4 — render an icon for the status. Returns null for idle. */
function StatusIcon({ status, size = 11 }: { status: NodeStatus; size?: number }) {
  switch (status) {
    case 'running':
      // Tailwind's animate-spin is CSS-only — no JS interval.
      return <Loader2 size={size} className="animate-spin" style={{ color: 'var(--cc-status-running, #b5c789)' }} />;
    case 'paused':
      return <Pause size={size} style={{ color: 'var(--cc-status-paused, #c7a17a)' }} />;
    case 'done':
      return <Check size={size} style={{ color: 'var(--cc-status-done, #7fb069)' }} />;
    case 'failed':
      return <CircleAlert size={size} style={{ color: 'var(--cc-status-failed, #c25450)' }} />;
    case 'idle':
    default:
      return null;
  }
}

/** v0.6 — live monitor ring colors. Mirrors the Rust enum. */
const monitorRingClass: Record<MonitorState, string> = {
  gray: '',
  yellow: 'cc-monitor-ring cc-monitor-ring--yellow',
  green: 'cc-monitor-ring cc-monitor-ring--green',
  red: 'cc-monitor-ring cc-monitor-ring--red',
};

/** Tooltip text per monitor state. */
const monitorTooltip: Record<MonitorState, string> = {
  gray: '',
  yellow: 'recent activity (last 5 min)',
  green: 'live: active in a Claude Code session now',
  red: 'last session entry errored',
};

export function StatusPill({
  status,
  compact = false,
  hideIdle = false,
  monitorState,
}: Props) {
  if (hideIdle && status === 'idle' && (!monitorState || monitorState === 'gray')) {
    return null;
  }

  const monitorClass = monitorState ? monitorRingClass[monitorState] : '';
  const monitorTitle = monitorState ? monitorTooltip[monitorState] : '';

  if (compact) {
    return (
      <span className="relative inline-flex items-center" title={monitorTitle || labelText[status]}>
        <span
          className={clsx('inline-block w-2 h-2 rounded-full', colorClass[status], monitorClass)}
        />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-text-muted">
      <span className={clsx('relative inline-flex items-center', monitorClass)} title={monitorTitle}>
        <StatusIcon status={status} />
        {/* Color dot kept as a fallback when icon is null (idle). */}
        {status === 'idle' && (
          <span className={clsx('w-1.5 h-1.5 rounded-full', colorClass[status])} />
        )}
      </span>
      {labelText[status]}
    </span>
  );
}
