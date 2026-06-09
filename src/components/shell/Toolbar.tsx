// crewmap — Toolbar (inside TopBar).
// Open · Refresh · FitToView · ResetLayout · Concerns · Shortcuts · About
//
// v1.0.1 added Reset Layout — wipes stored positions for the current canvas
// so layoutByCategory recomputes from scratch. Recovery affordance for the
// v1.0 category-frame stacking regression: stored (0, 0) positions persisted
// from a buggy v1.0 run will keep masking the fix until cleared.

import {
  FolderOpen,
  RefreshCw,
  Maximize2,
  Info,
  MessageSquareWarning,
  Keyboard,
  LayoutGrid,
} from 'lucide-react';
import { useFolderPicker } from '../../hooks/useFolderPicker';
import { useCanvasStore } from '../../store/canvas';
import { useLayoutStore } from '../../store/layout';
import { useToastStore } from '../../store/toast';
import { shell } from '../../lib/shell';
import { useReactFlow } from '@crewmap/canvas-core';

interface Props {
  onShowAbout: () => void;
  onShowConcerns: () => void;
  onShowShortcuts: () => void;
}

export function Toolbar({ onShowAbout, onShowConcerns, onShowShortcuts }: Props) {
  const { pick } = useFolderPicker();
  const refresh = useCanvasStore((s) => s.refresh);
  const canvasId = useCanvasStore((s) => s.canvasId);
  const scanStatus = useCanvasStore((s) => s.scanStatus);
  let fitView: (() => void) | null = null;
  try {
    const rf = useReactFlow();
    fitView = () => rf.fitView({ padding: 0.2, duration: 300 });
  } catch {
    // Outside ReactFlowProvider — disable fit button.
  }

  // v1.0.1 — Reset Layout handler. Confirms via native dialog, wipes SQLite
  // rows for the current canvas, clears the in-memory layout store (drops
  // dirty flags so the next flush doesn't immediately re-persist), then
  // re-runs the canvas refresh pipeline so layoutByCategory recomputes.
  const onResetLayout = async () => {
    if (!canvasId) return;
    const ok = window.confirm(
      'Reset layout for this canvas? This clears all positions you have moved.',
    );
    if (!ok) return;
    try {
      const { removed } = await shell.layout.resetCanvas(canvasId);
      useLayoutStore.getState().reset();
      await refresh();
      useToastStore.getState().push(
        removed > 0 ? `Layout reset (${removed} positions cleared)` : 'Layout reset',
        'success',
      );
    } catch (e) {
      useToastStore.getState().push(`Reset layout failed: ${String(e)}`, 'error');
    }
  };

  return (
    <div className="flex items-center gap-1">
      <ToolButton onClick={pick} title="Open agents-root folder (Ctrl+O)" icon={<FolderOpen size={14} />} label="Open" />
      <ToolButton
        onClick={() => refresh()}
        disabled={!canvasId || scanStatus === 'scanning'}
        title="Re-scan (Ctrl+R)"
        icon={<RefreshCw size={14} className={scanStatus === 'scanning' ? 'animate-spin' : ''} />}
        label="Refresh"
      />
      <ToolButton
        onClick={() => fitView?.()}
        disabled={!fitView}
        title="Fit to view (Ctrl+0)"
        icon={<Maximize2 size={14} />}
        label="Fit"
      />
      <ToolButton
        onClick={onResetLayout}
        disabled={!canvasId || scanStatus === 'scanning'}
        title="Reset layout (clears stored positions and re-runs the auto-layout)"
        icon={<LayoutGrid size={14} />}
        label="Reset layout"
      />
      <div className="flex-1" />
      <ToolButton
        onClick={onShowConcerns}
        disabled={!canvasId}
        title="View concerns log for this agents-root"
        icon={<MessageSquareWarning size={14} />}
      />
      <ToolButton
        onClick={onShowShortcuts}
        title="Show keyboard shortcuts (?)"
        icon={<Keyboard size={14} />}
      />
      <ToolButton onClick={onShowAbout} title="About crewmap" icon={<Info size={14} />} />
    </div>
  );
}

interface ToolButtonProps {
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  icon: React.ReactNode;
  label?: string;
}

function ToolButton({ onClick, disabled, title, icon, label }: ToolButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs text-text hover:bg-border-soft disabled:opacity-40 disabled:cursor-not-allowed transition"
    >
      {icon}
      {label && <span>{label}</span>}
    </button>
  );
}
