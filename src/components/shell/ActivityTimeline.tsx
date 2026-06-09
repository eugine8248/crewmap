// crewmap — ActivityTimeline (v0.6).
//
// Detail-pane panel showing the last N activity entries for the selected
// node, sourced from Claude Code's per-session JSONLs via the live monitor.
//
// Privacy reminder: these entries are METADATA ONLY by construction. The
// monitor backend strips message bodies / tool inputs before this data
// reaches the renderer. See src-tauri/src/monitor/mod.rs PRIVACY POSTURE
// for the full contract.

import { useEffect } from 'react';
import type { Node } from '../../lib/schemas';
import { useMonitorStore } from '../../store/monitor';
import { useCanvasStore } from '../../store/canvas';
import { Activity } from 'lucide-react';

interface Props {
  node: Node;
}

export function ActivityTimeline({ node }: Props) {
  const canvasId = useCanvasStore((s) => s.canvasId);
  const entries = useMonitorStore((s) => s.timelineByNode[node.id]);
  const fetchTimeline = useMonitorStore((s) => s.fetchTimeline);
  const lastRefreshAt = useMonitorStore((s) => s.lastRefreshAt);
  const monitorActive = useMonitorStore((s) => s.active);
  const projectDirPresent = useMonitorStore((s) => s.projectDirPresent);

  // Fetch when the node changes OR the monitor ticks (lastRefreshAt).
  useEffect(() => {
    if (!canvasId || !node.id) return;
    if (node.type !== 'pm' && node.type !== 'specialist') return;
    void fetchTimeline(canvasId, node.id);
  }, [canvasId, node.id, node.type, lastRefreshAt, fetchTimeline]);

  // Only PMs + specialists get the timeline (categories/specs/routines don't
  // map to live sessions).
  if (node.type !== 'pm' && node.type !== 'specialist') return null;

  if (!monitorActive) {
    return null;
  }

  return (
    <div className="px-3 py-2 border-t border-border-soft">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-text-muted mb-1.5">
        <Activity size={11} />
        <span>Live activity</span>
      </div>
      {!projectDirPresent ? (
        <p className="text-xs text-text-muted italic">
          No Claude Code sessions tracked for this folder yet.
        </p>
      ) : !entries || entries.length === 0 ? (
        <p className="text-xs text-text-muted italic">
          No recent activity attributable to {node.name}.
        </p>
      ) : (
        <ul className="space-y-1 max-h-48 overflow-y-auto">
          {entries
            .slice()
            .reverse()
            .map((e, i) => (
              <li
                key={`${e.sessionId}-${e.timestamp}-${i}`}
                className="flex items-center gap-2 text-[11px] text-text"
              >
                <span className="text-text-muted font-mono text-[10px] shrink-0">
                  {formatTime(e.timestamp)}
                </span>
                <span className="truncate">
                  {labelFor(e)}
                  {e.isError && (
                    <span
                      className="ml-1.5 text-[9px] uppercase tracking-wider"
                      style={{ color: 'var(--cc-status-failed, #c25450)' }}
                    >
                      error
                    </span>
                  )}
                </span>
              </li>
            ))}
        </ul>
      )}
      <p className="mt-2 text-[10px] text-text-muted italic">
        Metadata only — never message bodies.
      </p>
    </div>
  );
}

function labelFor(e: { tool: string; subagentType: string; skill: string }): string {
  if (e.tool === 'Skill' && e.skill) return `Skill: ${e.skill}`;
  if (e.tool === 'Agent' && e.subagentType) return `Agent: ${e.subagentType}`;
  if (e.tool === 'Task' && e.subagentType) return `Task: ${e.subagentType}`;
  if (e.tool) return e.tool;
  return 'turn';
}

function formatTime(rfc3339: string): string {
  if (!rfc3339) return '—';
  // Pick HH:MM:SS from RFC3339 ("2026-05-21T18:42:31.123Z" → "18:42:31").
  const m = rfc3339.match(/T(\d{2}:\d{2}:\d{2})/);
  return m ? m[1] : rfc3339;
}
