// crewmap — TopBar: the toolbar strip across the top of the window.
//
// v0.5 added Concerns + Shortcuts buttons. The watcher status pill is now
// clickable when the watcher is offline (offers a "Retry" via re-open).

import { Toolbar } from './Toolbar';
import { useCanvasStore } from '../../store/canvas';
import { useMonitorStore } from '../../store/monitor';
import { basename } from '../../lib/paths';

interface Props {
  onShowAbout: () => void;
  onShowConcerns: () => void;
  onShowShortcuts: () => void;
}

export function TopBar({ onShowAbout, onShowConcerns, onShowShortcuts }: Props) {
  const agentsRoot = useCanvasStore((s) => s.agentsRoot);
  const label = useCanvasStore((s) => s.label);
  const scanStatus = useCanvasStore((s) => s.scanStatus);
  const scanError = useCanvasStore((s) => s.scanError);
  const scanInfo = useCanvasStore((s) => s.scanInfo);
  // v0.2 — watcher live-status indicator
  const watcherActive = useCanvasStore((s) => s.watcherActive);
  // v0.6 — monitor live-status indicator
  const monitorActive = useMonitorStore((s) => s.active);
  const monitorProjectDirPresent = useMonitorStore((s) => s.projectDirPresent);

  return (
    <div
      className="flex items-center px-3 py-1.5 border-b border-border-soft text-text"
      style={{ background: 'var(--cc-panel, #252420)', height: 40 }}
    >
      <div className="flex items-center gap-2 mr-4 min-w-0">
        <span className="font-semibold text-sm">crewmap</span>
        {agentsRoot && (
          <span className="text-xs text-text-muted truncate" title={agentsRoot}>
            · {label ?? basename(agentsRoot)}
          </span>
        )}
        {scanStatus === 'scanning' && (
          <span className="text-[10px] uppercase tracking-wider text-status-running">scanning…</span>
        )}
        {scanStatus === 'error' && (
          <span className="text-[10px] uppercase tracking-wider text-status-failed" title={scanError ?? ''}>
            error
          </span>
        )}
        {scanStatus === 'ready' && scanInfo && (
          <span className="text-[10px] uppercase tracking-wider text-text-muted">
            {scanInfo.nodeCount} nodes · {scanInfo.edgeCount} edges · {scanInfo.durationMs}ms
          </span>
        )}
        {agentsRoot && watcherActive && (
          <span
            className="text-[10px] uppercase tracking-wider text-status-running"
            title="File watcher active — external edits will refresh the canvas"
          >
            · watching
          </span>
        )}
        {agentsRoot && !watcherActive && scanStatus === 'ready' && (
          <span
            className="text-[10px] uppercase tracking-wider text-status-failed"
            title="File watcher offline — external edits won't refresh"
          >
            · watcher offline
          </span>
        )}
        {agentsRoot && monitorActive && monitorProjectDirPresent && (
          <span
            className="text-[10px] uppercase tracking-wider text-status-running"
            title="Live monitor active — reading ~/.claude/projects/ JSONL tails (metadata only)"
          >
            · live
          </span>
        )}
        {agentsRoot && monitorActive && !monitorProjectDirPresent && scanStatus === 'ready' && (
          <span
            className="text-[10px] uppercase tracking-wider text-text-muted"
            title="No Claude Code sessions tracked for this folder yet"
          >
            · live (no sessions)
          </span>
        )}
        {agentsRoot && !monitorActive && scanStatus === 'ready' && (
          <span
            className="text-[10px] uppercase tracking-wider text-status-failed"
            title="Live monitor offline — node activity colors won't update"
          >
            · monitor offline
          </span>
        )}
      </div>
      <div className="flex-1">
        <Toolbar
          onShowAbout={onShowAbout}
          onShowConcerns={onShowConcerns}
          onShowShortcuts={onShowShortcuts}
        />
      </div>
    </div>
  );
}
