// crewmap — MainWindow: three-pane layout with the canvas in the middle.
//
// v0.3 added drawable edges: onConnect → pending picker → edges_create;
// onReconnect → swap endpoints (delete + create); onReconnectEnd with no
// onReconnect → drop-to-empty-canvas = delete.
//
// v0.4 added DispatchActions row (in DetailPane).
//
// v0.5 added undo/redo (mod+z / mod+shift+z), shortcuts overlay (?),
// export canvas (mod+s → clipboard), concerns view modal, scan progress
// overlay, watcher-error toast surface, structured shortcut bindings.

import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Canvas,
  ReactFlowProvider,
  layoutByCategory,
  EdgeWithLabel,
  type LayoutNode,
} from '@crewmap/canvas-core';
import type { Node as XNode, Edge as XEdge, Connection } from '@xyflow/react';
import { TopBar } from '../components/shell/TopBar';
import { Sidebar } from '../components/shell/Sidebar';
import { DetailPane } from '../components/shell/DetailPane';
import { AboutModal } from '../components/modals/AboutModal';
import { FolderPickerEmptyState } from '../components/modals/FolderPickerEmptyState';
import { ShortcutsHelp } from '../components/modals/ShortcutsHelp';
import { ConcernsView } from '../components/modals/ConcernsView';
import { Toasts } from '../components/ui/Toasts';
import { ScanProgress } from '../components/ui/ScanProgress';
import { CrewmapBaseNode } from '../components/canvas/CrewmapBaseNode';
import { CategoryFrameNode } from '../components/canvas/CategoryFrame';
import { EdgeTypePicker } from '../components/canvas/EdgeTypePicker';
import { useNodes } from '../hooks/useNodes';
import { useEdges } from '../hooks/useEdges';
import { useLayout } from '../hooks/useLayout';
import { useSelection } from '../hooks/useSelection';
import { useCanvasStore } from '../store/canvas';
import { useLayoutStore } from '../store/layout';
import { useEdgesStore } from '../store/edges';
import { useUndoStore } from '../store/undo';
import { useToastStore } from '../store/toast';
import { useDispatchStore } from '../store/dispatch';
import { useShortcut } from '../hooks/useShortcut';
import { useKeyShortcut } from '../hooks/useKeyShortcut';
import { useFolderPicker } from '../hooks/useFolderPicker';
import { copyLayoutToClipboard } from '../lib/export-layout';
import type { UserEdgeKind, Edge } from '../lib/schemas';
import { useReactFlow } from '@xyflow/react';

const nodeTypes = {
  node: CrewmapBaseNode,
  frame: CategoryFrameNode,
};
const edgeTypes = {
  default: EdgeWithLabel,
};

export function MainWindow() {
  const [aboutOpen, setAboutOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [concernsOpen, setConcernsOpen] = useState(false);

  // Centralised toast surfaces for dispatch + watcher errors (subscribe to the
  // stores once at MainWindow scope so toasts appear regardless of which sub-
  // tree owns the error event).
  useDispatchErrorToasts();
  useFireSuccessToasts();

  return (
    <ReactFlowProvider>
      <div className="h-full w-full flex flex-col">
        <TopBar
          onShowAbout={() => setAboutOpen(true)}
          onShowConcerns={() => setConcernsOpen(true)}
          onShowShortcuts={() => setShortcutsOpen(true)}
        />
        <div className="flex-1 flex overflow-hidden">
          <Sidebar />
          <div className="flex-1 relative">
            <CanvasArea />
          </div>
          <DetailPane />
        </div>
      </div>
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <ShortcutsHelp open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <ConcernsView open={concernsOpen} onClose={() => setConcernsOpen(false)} />
      <Toasts />
      <GlobalShortcuts
        onShowShortcuts={() => setShortcutsOpen(true)}
        onShowConcerns={() => setConcernsOpen(true)}
      />
    </ReactFlowProvider>
  );
}

interface GlobalShortcutProps {
  onShowShortcuts: () => void;
  onShowConcerns: () => void;
}

function GlobalShortcuts({ onShowShortcuts, onShowConcerns }: GlobalShortcutProps) {
  const { pick } = useFolderPicker();
  const refresh = useCanvasStore((s) => s.refresh);
  const canvasId = useCanvasStore((s) => s.canvasId);
  const undo = useUndoStore((s) => s.undo);
  const redo = useUndoStore((s) => s.redo);
  const push = useToastStore((s) => s.push);

  // Canvas operations
  useShortcut('mod+o', () => pick());
  useShortcut('mod+r', () => canvasId && refresh());

  // Undo/redo
  useShortcut('mod+z', () => {
    if (!useUndoStore.getState().canUndo()) return;
    void undo();
  });
  // mod+shift+z = redo (also accept mod+y on Win, but mod+shift+z covers all platforms)
  useShortcut('mod+shift+z', () => {
    if (!useUndoStore.getState().canRedo()) return;
    void redo();
  });
  useShortcut('mod+y', () => {
    if (!useUndoStore.getState().canRedo()) return;
    void redo();
  });

  // Export
  useShortcut('mod+s', async () => {
    if (!canvasId) return;
    try {
      const bytes = await copyLayoutToClipboard();
      push(`Copied canvas JSON to clipboard (${formatBytes(bytes)})`, 'success');
    } catch (e) {
      push(`Export failed: ${String(e)}`, 'error');
    }
  });

  // Help
  useKeyShortcut('?', () => onShowShortcuts());

  // Concerns view (Shift+C — discoverable via the topbar button + ? overlay)
  // Not in the keyboard-shortcuts table above; surfaced via menu.
  useKeyShortcut('C', () => onShowConcerns(), { allowShift: true });

  return null;
}

function CanvasArea() {
  const sourceNodes = useNodes();
  const sourceEdges = useEdges();
  const { onNodesChange } = useLayout();
  const setSelection = useSelection((s) => s.setSelection);
  const layoutByNodeId = useLayoutStore((s) => s.byNodeId);
  const canvasId = useCanvasStore((s) => s.canvasId);
  const setPosition = useLayoutStore((s) => s.setPosition);

  // v0.5: scan-progress overlay state
  const scanStatus = useCanvasStore((s) => s.scanStatus);
  const scanError = useCanvasStore((s) => s.scanError);
  const refresh = useCanvasStore((s) => s.refresh);

  // v0.3 edge wiring state.
  const createUserEdge = useEdgesStore((s) => s.createUserEdge);
  const deleteEdge = useEdgesStore((s) => s.deleteEdge);
  const edgesById = useEdgesStore((s) => s.byId);
  const [pendingConnection, setPendingConnection] = useState<{
    connection: Connection;
    x: number;
    y: number;
  } | null>(null);
  // Tracks the success-state of the latest reconnect drag (xyflow standard
  // pattern from framedeck's onReconnect). If the user drops on empty canvas,
  // onReconnect never fires and we treat it as delete in onReconnectEnd.
  const reconnectSuccessful = useRef(true);

  // Compute xyflow nodes + edges from store nodes/edges + layouts.
  const xNodes: XNode[] = useMemo(() => {
    if (sourceNodes.length === 0) return [];

    // 1. Build layout-node array for category layout when positions are missing.
    const needsLayout = sourceNodes.filter((n) => !layoutByNodeId[n.id]);
    let computedLayouts: Record<string, LayoutNode> = {};
    if (needsLayout.length > 0) {
      const ln: LayoutNode[] = sourceNodes.map((n) => ({
        id: n.id,
        x: layoutByNodeId[n.id]?.x ?? 0,
        y: layoutByNodeId[n.id]?.y ?? 0,
        width: layoutByNodeId[n.id]?.width ?? undefined,
        height: layoutByNodeId[n.id]?.height ?? undefined,
        parentId: n.parentId ?? undefined,
        category: n.category ?? undefined,
      }));
      const positioned = layoutByCategory(ln, {
        laneWidth: 1200,
        itemGap: 32,
        framePadding: 24,
        // v1.0.1 patch — crewmap's source data uses `category:${canvasId}:${cat}`
        // frame ids (see frameId construction below). Without framePrefix the
        // emitted frame ids would be `category:${cat}` and the lookup at
        // `computedLayouts[n.id]` below would miss, falling through to (0, 0)
        // and stacking all 6 category frames at canvas origin.
        framePrefix: canvasId ?? undefined,
      });
      for (const p of positioned.nodes) {
        computedLayouts[p.id] = p;
      }
    }

    // 2. Compute child counts for frames.
    const childCounts: Record<string, number> = {};
    for (const n of sourceNodes) {
      if (n.type === 'category') continue;
      if (n.parentId) continue;
      const cat = n.category ?? 'other';
      const frameId = `category:${canvasId}:${cat}`;
      childCounts[frameId] = (childCounts[frameId] ?? 0) + 1;
    }

    // 3. Build xyflow nodes.
    const result: XNode[] = sourceNodes.map((n) => {
      const stored = layoutByNodeId[n.id];
      const computed = computedLayouts[n.id];
      const x = stored?.x ?? computed?.x ?? 0;
      const y = stored?.y ?? computed?.y ?? 0;

      if (n.type === 'category') {
        return {
          id: n.id,
          type: 'frame',
          position: { x, y },
          width: stored?.width ?? computed?.width ?? 1200,
          height: stored?.height ?? computed?.height ?? 320,
          data: {
            node: n,
            childCount: childCounts[n.id] ?? 0,
          },
          draggable: true,
          selectable: true,
          // Frames render below other nodes.
          zIndex: 0,
        };
      }

      return {
        id: n.id,
        type: 'node',
        position: { x, y },
        data: {
          node: n,
          hasEscalation: n.status === 'failed',
          hasBreach: false,
        },
        zIndex: 10,
      };
    });

    // 4. Initial-layout seed: write computed positions into the layout store
    //    once so subsequent reads use the stored value (they'll be flushed on
    //    next drag).
    if (Object.keys(computedLayouts).length > 0) {
      // Defer to next tick to avoid setState-during-render.
      setTimeout(() => {
        for (const id in computedLayouts) {
          const p = computedLayouts[id];
          if (!layoutByNodeId[id]) {
            setPosition(id, p.x, p.y, p.width, p.height);
          }
        }
      }, 0);
    }

    return result;
  }, [sourceNodes, layoutByNodeId, canvasId, setPosition]);

  const xEdges: XEdge[] = useMemo(() => {
    return sourceEdges.map((e) => ({
      id: e.id,
      source: e.sourceId,
      target: e.targetId,
      type: 'default',
      data: {
        edgeType: e.type,
        // Show edge type on hover (the user-readable label). Falls back to
        // derived field for derived edges (matches v0.2 behaviour).
        label: e.source === 'user' ? e.type : (e.derivedFrom ?? e.type),
        // v0.3 — user-drawn edges render dashed (canvas-core EdgeWithLabel
        // reads `data.dashed`).
        dashed: e.source === 'user',
      },
      animated: e.type === 'dispatch',
      // Reconnect is opt-in per edge in xyflow; we allow it on all edges so
      // the user can re-route or delete any of them (derived too — deleting
      // a derived edge that the scanner will re-derive is harmless; it
      // returns on next scan).
      reconnectable: true,
    }));
  }, [sourceEdges]);

  // -------------------------------------------------------------------------
  // v0.3 edge handlers (with v0.5 undo recording).
  // -------------------------------------------------------------------------

  // User dragged from a handle to another handle → new edge. Show picker
  // anchored at the drop coordinates so the user can pick a type.
  const onConnect = useCallback((conn: Connection) => {
    if (!conn.source || !conn.target) return;
    if (conn.source === conn.target) return;
    // Don't allow edges to/from category frame nodes.
    if (conn.source.startsWith('category:') || conn.target.startsWith('category:')) return;

    // Anchor the picker at the cursor position from the last pointer event.
    // xyflow doesn't give us the drop coords directly, so we read from the
    // module-level ref we update via onPaneMouseMove (cheap).
    const { x, y } = lastPointer.current;
    setPendingConnection({ connection: conn, x, y });
  }, []);

  const confirmEdgeType = useCallback(
    async (kind: UserEdgeKind) => {
      if (!pendingConnection || !canvasId) {
        setPendingConnection(null);
        return;
      }
      const { source: src, target: tgt } = pendingConnection.connection;
      setPendingConnection(null);
      if (!src || !tgt) return;
      try {
        const created = await createUserEdge({
          canvasId,
          sourceId: src,
          targetId: tgt,
          type: kind,
        });
        // Record undo op (skipped if recorder is suppressed — i.e. this call
        // came from an undo/redo replay).
        useUndoStore.getState().record({ kind: 'edge-create', edge: created });
      } catch (e) {
        useToastStore.getState().error(`Create edge failed: ${String(e)}`);
        // eslint-disable-next-line no-console
        console.warn('[crewmap] create edge failed:', e);
      }
    },
    [canvasId, createUserEdge, pendingConnection],
  );

  // Reconnect — swap endpoints. Delete old + create new (the backend has no
  // PATCH for edges; create is idempotent for the same source/target/kind
  // tuple).
  const onReconnectStart = useCallback(() => {
    reconnectSuccessful.current = false;
  }, []);
  const onReconnect = useCallback(
    async (oldEdge: XEdge, newConnection: Connection) => {
      reconnectSuccessful.current = true;
      if (!canvasId) return;
      if (!newConnection.source || !newConnection.target) return;
      if (newConnection.source === newConnection.target) return;
      // Carry the type over; reconnect doesn't change the edge type.
      const oldType = (oldEdge.data as { edgeType?: string } | undefined)?.edgeType;
      const userKind: UserEdgeKind | null =
        oldType === 'dispatch' || oldType === 'handoff' || oldType === 'escalation'
          ? oldType
          : 'dispatch';
      try {
        // Capture the old edge BEFORE delete (need it for undo restoration).
        const oldEdgeSnapshot: Edge | undefined = edgesById[oldEdge.id];
        // Optimistic local update happens in createUserEdge's success path +
        // deleteEdge's optimistic removeLocal.
        const createdEdge = await createUserEdge({
          canvasId,
          sourceId: newConnection.source,
          targetId: newConnection.target,
          type: userKind,
        });
        await deleteEdge(oldEdge.id);
        if (oldEdgeSnapshot) {
          useUndoStore.getState().record({
            kind: 'edge-reconnect',
            oldEdge: oldEdgeSnapshot,
            newEdge: createdEdge,
          });
        }
      } catch (e) {
        useToastStore.getState().error(`Reconnect failed: ${String(e)}`);
        // eslint-disable-next-line no-console
        console.warn('[crewmap] reconnect failed:', e);
      }
    },
    [canvasId, createUserEdge, deleteEdge, edgesById],
  );

  // Drop on empty canvas → delete.
  const onReconnectEnd = useCallback(
    async (_evt: unknown, edge: XEdge) => {
      if (reconnectSuccessful.current) {
        reconnectSuccessful.current = true;
        return;
      }
      reconnectSuccessful.current = true;
      try {
        const snapshot: Edge | undefined = edgesById[edge.id];
        await deleteEdge(edge.id);
        if (snapshot) {
          useUndoStore.getState().record({ kind: 'edge-delete', edge: snapshot });
        }
      } catch (e) {
        useToastStore.getState().error(`Delete edge failed: ${String(e)}`);
        // eslint-disable-next-line no-console
        console.warn('[crewmap] delete-on-drop failed:', e);
      }
    },
    [deleteEdge, edgesById],
  );

  // Track pointer so we can anchor the EdgeTypePicker at the drop point.
  const lastPointer = useRef({ x: 0, y: 0 });
  const onPaneMouseMove = useCallback((e: React.MouseEvent) => {
    lastPointer.current = { x: e.clientX, y: e.clientY };
  }, []);

  // Pan with arrow keys.
  useArrowKeyPan();

  if (sourceNodes.length === 0 && scanStatus !== 'scanning') {
    return (
      <>
        <FolderPickerEmptyState />
        {scanStatus === 'error' && (
          <ScanErrorOverlay error={scanError} onRetry={() => void refresh()} />
        )}
      </>
    );
  }

  return (
    <div
      className="h-full w-full relative"
      onMouseMove={onPaneMouseMove}
    >
      <Canvas
        nodes={xNodes}
        edges={xEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_e, n) => setSelection(n.id)}
        onPaneClick={() => setSelection(null)}
        onConnect={onConnect}
        onReconnectStart={onReconnectStart}
        onReconnect={onReconnect}
        onReconnectEnd={onReconnectEnd}
        proOptions={{ hideAttribution: true }}
      />
      {pendingConnection && (
        <EdgeTypePicker
          x={pendingConnection.x}
          y={pendingConnection.y}
          onPick={confirmEdgeType}
          onCancel={() => setPendingConnection(null)}
        />
      )}
      <ScanProgress
        active={scanStatus === 'scanning'}
        nodeCount={useCanvasStore.getState().scanInfo?.nodeCount}
      />
      {scanStatus === 'error' && scanError && (
        <ScanErrorOverlay error={scanError} onRetry={() => void refresh()} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Side effects: surface dispatch + watcher errors as toasts.
// ---------------------------------------------------------------------------

function useDispatchErrorToasts() {
  const lastError = useDispatchErrorSelector();
  const lastWatcherErrorAt = useWatcherErrorSelector();
  const push = useToastStore((s) => s.push);

  useEffect(() => {
    if (!lastError) return;
    push(lastError.message, 'error');
  }, [lastError?.at, push, lastError]);

  useEffect(() => {
    if (!lastWatcherErrorAt) return;
    push(
      'File watcher offline — external file changes won’t refresh until you re-open the folder.',
      'error',
    );
  }, [lastWatcherErrorAt, push]);
}

function useFireSuccessToasts() {
  const lastFire = useLastFireSelector();
  const push = useToastStore((s) => s.push);
  useEffect(() => {
    if (!lastFire) return;
    push(`Fired in ${lastFire.launcher} at ${shortenPath(lastFire.cwd)}`, 'success');
  }, [lastFire?.at, push, lastFire]);
}

function useDispatchErrorSelector() {
  return useDispatchStore((s) => s.lastError);
}

function useLastFireSelector() {
  return useDispatchStore((s) => s.lastFire);
}

function useWatcherErrorSelector() {
  // We don't currently track a "lastWatcherErrorAt" in the canvas store, but
  // watcherActive flipping from true→false is the signal. Re-tracking via
  // change detection: a tiny derived selector that fires once on transition.
  const watcherActive = useCanvasStore((s) => s.watcherActive);
  const prev = useRef<boolean | null>(null);
  const [lastErrAt, setLastErrAt] = useState<number | null>(null);

  useEffect(() => {
    if (prev.current === true && watcherActive === false) {
      setLastErrAt(Date.now());
    }
    prev.current = watcherActive;
  }, [watcherActive]);

  return lastErrAt;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function useArrowKeyPan() {
  const rf = useReactFlow();
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Ignore when typing in inputs.
      if (e.target instanceof HTMLElement) {
        const tag = e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (e.target.isContentEditable) return;
      }
      const PAN = 60;
      const vp = rf.getViewport();
      switch (e.key) {
        case 'ArrowLeft':
          rf.setViewport({ ...vp, x: vp.x + PAN });
          e.preventDefault();
          return;
        case 'ArrowRight':
          rf.setViewport({ ...vp, x: vp.x - PAN });
          e.preventDefault();
          return;
        case 'ArrowUp':
          rf.setViewport({ ...vp, y: vp.y + PAN });
          e.preventDefault();
          return;
        case 'ArrowDown':
          rf.setViewport({ ...vp, y: vp.y - PAN });
          e.preventDefault();
          return;
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rf]);
}

function ScanErrorOverlay({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
      <div
        className="rounded-xl pointer-events-auto p-5 text-center"
        style={{
          background: 'var(--cc-panel, #252420)',
          border: '1px solid var(--cc-status-failed, #c25450)',
          width: 380,
          maxWidth: '90vw',
        }}
      >
        <div
          className="text-sm font-semibold mb-1"
          style={{ color: 'var(--cc-status-failed, #c25450)' }}
        >
          Scan failed
        </div>
        <p className="text-xs text-text mb-3 break-words">{error ?? 'unknown error'}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded text-xs font-medium"
          style={{ background: 'var(--cc-accent, #d97757)', color: '#1d1c1a' }}
        >
          Retry
        </button>
      </div>
    </div>
  );
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function shortenPath(p: string, max = 48): string {
  if (p.length <= max) return p;
  return `…${p.slice(-(max - 1))}`;
}
