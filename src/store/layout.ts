// crewmap — layout store.
//
// Persists xyflow node positions to SQLite via debounced `shell.layout.saveBulk`.

import { create } from 'zustand';
import type { Layout } from '../lib/schemas';
import { shell } from '../lib/shell';

interface LayoutState {
  byNodeId: Record<string, Layout>;
  dirtyIds: Set<string>;
  load: (layouts: Layout[]) => void;
  setPosition: (nodeId: string, x: number, y: number, width?: number, height?: number) => void;
  /**
   * v1.0.2 — update ONLY the dimensions (width/height) of an existing layout
   * entry without disturbing x/y. Use this from xyflow's `dimensions` change
   * events, which carry no position payload. The previous approach of calling
   * setPosition(id, 0, 0, w, h) when no prior entry existed clobbered the
   * computed-layout positions back to (0, 0) for every PM/specialist on the
   * first render after Reset Layout — leaving them stacked at canvas origin
   * (visible in the minimap as a single off-canvas cluster). When no prior
   * entry exists, this is a no-op (the auto-layout seed in MainWindow will
   * write the entry shortly after via setTimeout(0)).
   */
  setDimensions: (nodeId: string, width: number, height: number) => void;
  flush: (canvasId: string) => Promise<void>;
  reset: () => void;
}

export const useLayoutStore = create<LayoutState>((set, get) => ({
  byNodeId: {},
  dirtyIds: new Set<string>(),
  load(layouts: Layout[]) {
    const byNodeId: Record<string, Layout> = {};
    for (const l of layouts) byNodeId[l.nodeId] = l;
    set({ byNodeId, dirtyIds: new Set() });
  },
  setPosition(nodeId: string, x: number, y: number, width?: number, height?: number) {
    set((s) => {
      const prev = s.byNodeId[nodeId];
      const next: Layout = {
        canvasId: prev?.canvasId ?? '',
        nodeId,
        x,
        y,
        width: width ?? prev?.width ?? null,
        height: height ?? prev?.height ?? null,
        pinned: prev?.pinned ?? false,
      };
      const dirtyIds = new Set(s.dirtyIds);
      dirtyIds.add(nodeId);
      return {
        byNodeId: { ...s.byNodeId, [nodeId]: next },
        dirtyIds,
      };
    });
  },
  setDimensions(nodeId: string, width: number, height: number) {
    set((s) => {
      const prev = s.byNodeId[nodeId];
      // No prior entry → don't synthesize one with (0, 0) position. The
      // auto-layout seed in MainWindow's xNodes useMemo will write the
      // initial entry with computed x/y on the next tick.
      if (!prev) return s;
      const next: Layout = { ...prev, width, height };
      const dirtyIds = new Set(s.dirtyIds);
      dirtyIds.add(nodeId);
      return {
        byNodeId: { ...s.byNodeId, [nodeId]: next },
        dirtyIds,
      };
    });
  },
  async flush(canvasId: string) {
    const dirty = Array.from(get().dirtyIds);
    if (dirty.length === 0) return;
    const layouts: Layout[] = dirty
      .map((id) => {
        const l = get().byNodeId[id];
        if (!l) return null;
        return { ...l, canvasId };
      })
      .filter((l): l is Layout => l !== null);
    if (layouts.length === 0) return;
    try {
      await shell.layout.saveBulk(canvasId, layouts);
      set({ dirtyIds: new Set() });
    } catch (e) {
      // Soft-fail: keep dirty so next flush retries.
      console.error('layout flush failed', e);
    }
  },
  reset() {
    set({ byNodeId: {}, dirtyIds: new Set() });
  },
}));
