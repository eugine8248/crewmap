// crewmap — useLayout hook.
//
// Wraps the layout store with a debounced flush so dragging a node settles
// before we hit SQLite. 500ms debounce matches design/frontend-design.md.
//
// v0.5: records undo ops on drag-end. We snapshot the position at drag-start
// (the first 'position' change where dragging===true) and emit a 'node-move'
// op when the same node's last 'position' change arrives with dragging===false.
// Resize events follow the same pattern via 'dimensions' changes.

import { useEffect, useRef } from 'react';
import { useLayoutStore } from '../store/layout';
import { useCanvasStore } from '../store/canvas';
import { useUndoStore } from '../store/undo';
import type { NodeChange } from '@xyflow/react';

const DEBOUNCE_MS = 500;

interface MoveSnapshot {
  x: number;
  y: number;
  width: number | null;
  height: number | null;
}

export function useLayout() {
  const setPosition = useLayoutStore((s) => s.setPosition);
  const setDimensions = useLayoutStore((s) => s.setDimensions);
  const flush = useLayoutStore((s) => s.flush);
  const canvasId = useCanvasStore((s) => s.canvasId);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Per-nodeId before-snapshots taken when a drag begins.
  const moveSnapshots = useRef<Map<string, MoveSnapshot>>(new Map());

  // Final flush on unmount so we don't drop the last drag.
  useEffect(() => {
    return () => {
      if (flushTimer.current) clearTimeout(flushTimer.current);
      if (canvasId) {
        flush(canvasId).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasId]);

  function scheduleFlush() {
    if (!canvasId) return;
    if (flushTimer.current) clearTimeout(flushTimer.current);
    flushTimer.current = setTimeout(() => {
      flush(canvasId).catch(() => {});
    }, DEBOUNCE_MS);
  }

  /** xyflow onNodesChange handler — sift out position/dimension changes. */
  function onNodesChange(changes: NodeChange[]) {
    for (const c of changes) {
      if (c.type === 'position') {
        // Start-of-drag: snapshot the before-state if we don't already have one
        // for this node.
        if (c.dragging && !moveSnapshots.current.has(c.id)) {
          const prev = useLayoutStore.getState().byNodeId[c.id];
          moveSnapshots.current.set(c.id, {
            x: prev?.x ?? 0,
            y: prev?.y ?? 0,
            width: prev?.width ?? null,
            height: prev?.height ?? null,
          });
        }
        if (c.position) {
          setPosition(c.id, c.position.x, c.position.y);
        }
        // End-of-drag: emit undo op + clear snapshot. xyflow signals end-of-drag
        // with `dragging === false` and a final position payload.
        if (c.dragging === false) {
          const before = moveSnapshots.current.get(c.id);
          moveSnapshots.current.delete(c.id);
          if (before && c.position) {
            const after = { x: c.position.x, y: c.position.y };
            // Filter sub-pixel jitter (a click without drag).
            if (
              Math.abs(after.x - before.x) > 0.5 ||
              Math.abs(after.y - before.y) > 0.5
            ) {
              useUndoStore.getState().record({
                kind: 'node-move',
                nodeId: c.id,
                before: { x: before.x, y: before.y },
                after,
              });
            }
          }
        }
      } else if (c.type === 'dimensions' && c.dimensions) {
        const existing = useLayoutStore.getState().byNodeId[c.id];
        const beforeX = existing?.x ?? 0;
        const beforeY = existing?.y ?? 0;
        const beforeW = existing?.width ?? null;
        const beforeH = existing?.height ?? null;
        // v1.0.2 — write ONLY dimensions. The previous setPosition(id, 0, 0,
        // w, h) path clobbered the auto-layout positions to (0, 0) for every
        // PM/specialist on the first render after Reset Layout (xyflow's
        // ResizeObserver fires before the seed setTimeout, so `existing` was
        // undefined → x,y defaulted to 0,0). setDimensions is a no-op when
        // there's no prior entry, letting the seed timer write the correct
        // position uncontested.
        setDimensions(c.id, c.dimensions.width, c.dimensions.height);
        // Record a resize op if the dimensions actually changed.
        if (
          (beforeW !== null && Math.abs((beforeW ?? 0) - c.dimensions.width) > 0.5) ||
          (beforeH !== null && Math.abs((beforeH ?? 0) - c.dimensions.height) > 0.5)
        ) {
          useUndoStore.getState().record({
            kind: 'node-resize',
            nodeId: c.id,
            before: { x: beforeX, y: beforeY, width: beforeW, height: beforeH },
            after: {
              x: beforeX,
              y: beforeY,
              width: c.dimensions.width,
              height: c.dimensions.height,
            },
          });
        }
      }
    }
    scheduleFlush();
  }

  return { onNodesChange, scheduleFlush };
}
