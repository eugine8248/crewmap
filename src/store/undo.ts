// crewmap — undo/redo store (v0.5).
//
// HOMEGROWN command-stack — not yjs UndoManager (canvas-core's yjs adapter has
// no `yjs` runtime dep; brief assumed it did, see v0.5 [STRUCTURAL-CONCERN]
// resolution in architecture-report.md addendum). The scope is small enough
// (5 op kinds, single-user, no collaborative editing) that a plain undo stack
// is the simpler, dependency-free choice.
//
// SCOPE:
//   - node move (xyflow position change → layout store)
//   - node resize (dimensions change → layout store)
//   - edge create (user-drawn via onConnect)
//   - edge delete (drag-to-empty-canvas + Relations tab delete)
//   - edge reconnect (the two-step create + delete from MainWindow.tsx)
//
// EXCLUDED (deliberately — see brief + v0.5 addendum):
//   - dispatch_fire (Path B is fire-and-forget; the terminal window already
//     opened; "undo Fire" would be confusing)
//   - dispatch_update_status (writes to session-registry.yaml which is the
//     dev's actual state; undoing a Pause/Kill would silently rewrite the
//     dev's intent)
//
// Stack depth: cap at 50 ops per the brief.
//
// Toast surface: emits transient status-bar messages through the toast store
// so the user sees "Undid: edge create" / "Redid: node move".

import { create } from 'zustand';
import type { Edge, UserEdgeKind } from '../lib/schemas';
import { useLayoutStore } from './layout';
import { useEdgesStore } from './edges';
import { useCanvasStore } from './canvas';
import { useToastStore } from './toast';

const MAX_DEPTH = 50;

// ---------------------------------------------------------------------------
// Op types — discriminated union so the apply/revert switch is exhaustive.
// ---------------------------------------------------------------------------

interface NodeMoveOp {
  kind: 'node-move';
  nodeId: string;
  before: { x: number; y: number };
  after: { x: number; y: number };
}

interface NodeResizeOp {
  kind: 'node-resize';
  nodeId: string;
  before: { x: number; y: number; width: number | null; height: number | null };
  after: { x: number; y: number; width: number | null; height: number | null };
}

interface EdgeCreateOp {
  kind: 'edge-create';
  edge: Edge;
}

interface EdgeDeleteOp {
  kind: 'edge-delete';
  /** Snapshot at time of delete — must include canvasId + sourceId + targetId
   *  + type so we can restore via createUserEdge. Derived edges are skipped
   *  by the recorder. */
  edge: Edge;
}

interface EdgeReconnectOp {
  kind: 'edge-reconnect';
  /** The edge as it was before reconnect (got deleted). */
  oldEdge: Edge;
  /** The edge as it is after reconnect (got created). */
  newEdge: Edge;
}

export type UndoOp =
  | NodeMoveOp
  | NodeResizeOp
  | EdgeCreateOp
  | EdgeDeleteOp
  | EdgeReconnectOp;

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

interface UndoState {
  /** Past ops — most recent at the end. */
  past: UndoOp[];
  /** Future ops — when the user undoes, ops move from past to future. */
  future: UndoOp[];
  /**
   * Suppression count — non-zero means "the ongoing change is being driven by
   * an undo/redo or by a programmatic restore", so the recorder must NOT
   * record it. Use begin/end pairs (see withSuppressed below).
   */
  suppress: number;

  record: (op: UndoOp) => void;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  reset: () => void;
  beginSuppress: () => void;
  endSuppress: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
}

export const useUndoStore = create<UndoState>((set, get) => ({
  past: [],
  future: [],
  suppress: 0,

  record(op: UndoOp) {
    if (get().suppress > 0) return;
    set((s) => {
      const past = [...s.past, op];
      if (past.length > MAX_DEPTH) past.shift();
      return {
        past,
        // New action invalidates redo branch (standard linear-undo semantics).
        future: [],
      };
    });
  },

  async undo() {
    const op = get().past[get().past.length - 1];
    if (!op) return;
    set((s) => ({ past: s.past.slice(0, -1) }));
    try {
      await revertOp(op);
      set((s) => ({ future: [...s.future, op] }));
      useToastStore.getState().info(`Undid: ${humanize(op)}`);
    } catch (e) {
      // On failure, put it back so the user can retry / surface the issue.
      set((s) => ({ past: [...s.past, op] }));
      useToastStore.getState().error(`Undo failed: ${humanize(op)} — ${String(e)}`);
      // eslint-disable-next-line no-console
      console.warn('[crewmap] undo failed:', e);
    }
  },

  async redo() {
    const op = get().future[get().future.length - 1];
    if (!op) return;
    set((s) => ({ future: s.future.slice(0, -1) }));
    try {
      await applyOp(op);
      set((s) => ({ past: [...s.past, op] }));
      useToastStore.getState().info(`Redid: ${humanize(op)}`);
    } catch (e) {
      set((s) => ({ future: [...s.future, op] }));
      useToastStore.getState().error(`Redo failed: ${humanize(op)} — ${String(e)}`);
      // eslint-disable-next-line no-console
      console.warn('[crewmap] redo failed:', e);
    }
  },

  reset() {
    set({ past: [], future: [], suppress: 0 });
  },

  beginSuppress() {
    set((s) => ({ suppress: s.suppress + 1 }));
  },
  endSuppress() {
    set((s) => ({ suppress: Math.max(0, s.suppress - 1) }));
  },

  canUndo() {
    return get().past.length > 0;
  },
  canRedo() {
    return get().future.length > 0;
  },
}));

/**
 * Convenience wrapper — run an async fn with the recorder suppressed.
 * The recorder must NOT log the side-effects of undo/redo itself, otherwise
 * the stack would balloon.
 */
export async function withSuppressed<T>(fn: () => Promise<T>): Promise<T> {
  useUndoStore.getState().beginSuppress();
  try {
    return await fn();
  } finally {
    useUndoStore.getState().endSuppress();
  }
}

// ---------------------------------------------------------------------------
// Apply / revert — the actual side-effects.
//
// All side-effects route through the existing stores so the canvas/sqlite
// stays consistent. Undo writes go through the same IPC paths a normal user
// action would.
// ---------------------------------------------------------------------------

async function applyOp(op: UndoOp): Promise<void> {
  switch (op.kind) {
    case 'node-move':
      await withSuppressed(async () => {
        const canvasId = useCanvasStore.getState().canvasId;
        useLayoutStore
          .getState()
          .setPosition(op.nodeId, op.after.x, op.after.y);
        if (canvasId) await useLayoutStore.getState().flush(canvasId);
      });
      return;
    case 'node-resize':
      await withSuppressed(async () => {
        const canvasId = useCanvasStore.getState().canvasId;
        useLayoutStore
          .getState()
          .setPosition(
            op.nodeId,
            op.after.x,
            op.after.y,
            op.after.width ?? undefined,
            op.after.height ?? undefined,
          );
        if (canvasId) await useLayoutStore.getState().flush(canvasId);
      });
      return;
    case 'edge-create':
      await withSuppressed(async () => {
        await useEdgesStore.getState().createUserEdge({
          canvasId: op.edge.canvasId,
          sourceId: op.edge.sourceId,
          targetId: op.edge.targetId,
          type: op.edge.type as UserEdgeKind,
        });
      });
      return;
    case 'edge-delete':
      await withSuppressed(async () => {
        await useEdgesStore.getState().deleteEdge(op.edge.id);
      });
      return;
    case 'edge-reconnect':
      await withSuppressed(async () => {
        // Redo: re-create newEdge, delete oldEdge.
        await useEdgesStore.getState().createUserEdge({
          canvasId: op.newEdge.canvasId,
          sourceId: op.newEdge.sourceId,
          targetId: op.newEdge.targetId,
          type: op.newEdge.type as UserEdgeKind,
        });
        await useEdgesStore.getState().deleteEdge(op.oldEdge.id);
      });
      return;
  }
}

async function revertOp(op: UndoOp): Promise<void> {
  switch (op.kind) {
    case 'node-move':
      await withSuppressed(async () => {
        const canvasId = useCanvasStore.getState().canvasId;
        useLayoutStore
          .getState()
          .setPosition(op.nodeId, op.before.x, op.before.y);
        if (canvasId) await useLayoutStore.getState().flush(canvasId);
      });
      return;
    case 'node-resize':
      await withSuppressed(async () => {
        const canvasId = useCanvasStore.getState().canvasId;
        useLayoutStore
          .getState()
          .setPosition(
            op.nodeId,
            op.before.x,
            op.before.y,
            op.before.width ?? undefined,
            op.before.height ?? undefined,
          );
        if (canvasId) await useLayoutStore.getState().flush(canvasId);
      });
      return;
    case 'edge-create':
      await withSuppressed(async () => {
        await useEdgesStore.getState().deleteEdge(op.edge.id);
      });
      return;
    case 'edge-delete':
      await withSuppressed(async () => {
        await useEdgesStore.getState().createUserEdge({
          canvasId: op.edge.canvasId,
          sourceId: op.edge.sourceId,
          targetId: op.edge.targetId,
          type: op.edge.type as UserEdgeKind,
        });
      });
      return;
    case 'edge-reconnect':
      await withSuppressed(async () => {
        // Undo: re-create oldEdge, delete newEdge.
        await useEdgesStore.getState().createUserEdge({
          canvasId: op.oldEdge.canvasId,
          sourceId: op.oldEdge.sourceId,
          targetId: op.oldEdge.targetId,
          type: op.oldEdge.type as UserEdgeKind,
        });
        await useEdgesStore.getState().deleteEdge(op.newEdge.id);
      });
      return;
  }
}

function humanize(op: UndoOp): string {
  switch (op.kind) {
    case 'node-move':
      return 'node move';
    case 'node-resize':
      return 'node resize';
    case 'edge-create':
      return 'edge create';
    case 'edge-delete':
      return 'edge delete';
    case 'edge-reconnect':
      return 'edge reconnect';
  }
}
