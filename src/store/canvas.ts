// crewmap — canvas store.
//
// Top-level "what canvas are we on, what's its scan status" state.
//
// v0.2: started managing the file-watcher lifecycle. The watcher binds to
// whichever canvas is currently open; `openRoot` starts it after the first
// scan succeeds, `reset` stops it. Event subscriptions (registered at app
// boot via `subscribeWatcherEvents()`) refresh nodes/edges or just the
// status map depending on which file changed.

import { create } from 'zustand';
import { shell } from '../lib/shell';
import { useNodesStore } from './nodes';
import { useEdgesStore } from './edges';
import { useLayoutStore } from './layout';
import { useUndoStore } from './undo';
import { useConcernsStore } from './concerns';
import { useMonitorStore } from './monitor';
import type { UnlistenFn } from '@tauri-apps/api/event';

export type ScanStatus = 'idle' | 'scanning' | 'ready' | 'error';

interface CanvasState {
  agentsRoot: string | null;
  canvasId: string | null;
  label: string | null;
  scanStatus: ScanStatus;
  scanError: string | null;
  scanInfo: {
    nodeCount: number;
    edgeCount: number;
    durationMs: number;
    scannedAt: string;
  } | null;
  sidebarCollapsed: boolean;
  detailPaneOpen: boolean;
  /** Last time the watcher fired (epoch ms); useful for status pill UX. */
  lastWatcherEventAt: number | null;
  /** True between watcher_start and watcher_stop. */
  watcherActive: boolean;

  openRoot: (path: string) => Promise<void>;
  refresh: () => Promise<void>;
  /** Lightweight: re-fetch nodes+edges WITHOUT triggering a full scan. */
  reloadCachedData: () => Promise<void>;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setDetailPaneOpen: (open: boolean) => void;
  _markWatcherEvent: () => void;
  _setWatcherActive: (active: boolean) => void;
  reset: () => void;
}

export const useCanvasStore = create<CanvasState>((set, get) => ({
  agentsRoot: null,
  canvasId: null,
  label: null,
  scanStatus: 'idle',
  scanError: null,
  scanInfo: null,
  sidebarCollapsed: false,
  detailPaneOpen: true,
  lastWatcherEventAt: null,
  watcherActive: false,

  async openRoot(path: string) {
    set({ scanStatus: 'scanning', scanError: null, agentsRoot: path });
    try {
      const { canvasId } = await shell.workspace.openRoot(path);
      const label = path.split(/[\\/]/).filter(Boolean).pop() ?? 'crewmap';
      set({ canvasId, label });
      await get().refresh();

      // v0.2 — start the file watcher AFTER the first scan succeeds.
      try {
        await shell.watcher.stop().catch(() => {}); // idempotent
        await shell.watcher.start(canvasId);
        set({ watcherActive: true });
      } catch (e) {
        // Non-fatal — the canvas still renders. Surface but don't error the open.
        // eslint-disable-next-line no-console
        console.warn('[crewmap] watcher failed to start:', e);
        set({ watcherActive: false });
      }

      // v0.6 — start the live monitor (~/.claude/projects/ tail). Independent
      // of the file watcher; failure is non-fatal.
      try {
        await useMonitorStore.getState().start(canvasId);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.warn('[crewmap] monitor failed to start:', e);
      }
    } catch (e) {
      set({ scanStatus: 'error', scanError: String(e) });
    }
  },

  async refresh() {
    const { canvasId } = get();
    if (!canvasId) return;
    set({ scanStatus: 'scanning', scanError: null });
    try {
      const info = await shell.scan.run(canvasId);
      // Load fresh data into the stores.
      const [nodes, edges, layouts] = await Promise.all([
        shell.nodes.list(canvasId),
        shell.edges.list(canvasId),
        shell.layout.load(canvasId),
      ]);
      useNodesStore.getState().load(nodes);
      useEdgesStore.getState().load(edges);
      useLayoutStore.getState().load(layouts);
      set({
        scanStatus: 'ready',
        scanInfo: {
          nodeCount: info.nodeCount,
          edgeCount: info.edgeCount,
          durationMs: info.durationMs,
          scannedAt: info.scannedAt,
        },
      });
    } catch (e) {
      set({ scanStatus: 'error', scanError: String(e) });
    }
  },

  async reloadCachedData() {
    const { canvasId } = get();
    if (!canvasId) return;
    try {
      const [nodes, edges] = await Promise.all([
        shell.nodes.list(canvasId),
        shell.edges.list(canvasId),
      ]);
      useNodesStore.getState().load(nodes);
      useEdgesStore.getState().load(edges);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[crewmap] reloadCachedData failed:', e);
    }
  },

  setSidebarCollapsed(collapsed: boolean) {
    set({ sidebarCollapsed: collapsed });
    shell.preferences.set('sidebarCollapsed', collapsed).catch(() => {});
  },

  setDetailPaneOpen(open: boolean) {
    set({ detailPaneOpen: open });
    shell.preferences.set('detailPaneOpen', open).catch(() => {});
  },

  _markWatcherEvent() {
    set({ lastWatcherEventAt: Date.now() });
  },

  _setWatcherActive(active: boolean) {
    set({ watcherActive: active });
  },

  reset() {
    set({
      agentsRoot: null,
      canvasId: null,
      label: null,
      scanStatus: 'idle',
      scanError: null,
      scanInfo: null,
      lastWatcherEventAt: null,
      watcherActive: false,
    });
    // Reset child stores so switching agents-roots doesn't carry stale state.
    useUndoStore.getState().reset();
    useConcernsStore.getState().reset();
    // v0.6 — stop + reset the live monitor.
    void useMonitorStore.getState().stop();
    // Stop the watcher; ignore errors (it may already be stopped).
    shell.watcher.stop().catch(() => {});
  },
}));

// ============================================================================
// Watcher event wiring.
//
// Subscribe ONCE at app boot (App.tsx calls subscribeWatcherEvents). The
// returned cleanup runs on unmount, but in practice the lifetime is the
// whole window — Tauri tears down listeners when the renderer closes.
//
// Strategy:
//   - watcher:session-registry-changed → run a full re-scan (cheap @ 27ms).
//     The scan re-derives statuses + persists; reloadCachedData picks it up.
//   - watcher:skill-file-changed       → full re-scan too. We could narrow
//     this to "just re-parse this one file" in v0.3+ once the renderer can
//     reason about partial diffs, but for v0.2 the simplest correct path is
//     a re-scan (the entire scan is sub-50ms on the user's stack).
//   - watcher:error                    → log + flip status pill, no recovery.
// ============================================================================

let unlistens: UnlistenFn[] = [];

export async function subscribeWatcherEvents(): Promise<void> {
  // Defensive: clean any prior subscription (HMR / dev restart safety).
  await unsubscribeWatcherEvents();

  const store = useCanvasStore.getState();

  const unSession = await shell.watcher.onSessionRegistryChanged(() => {
    useCanvasStore.getState()._markWatcherEvent();
    // Re-scan to pick up status changes. refresh() is what the Ctrl+R
    // shortcut runs — same pathway, no extra surface.
    void useCanvasStore.getState().refresh();
  });

  const unSkill = await shell.watcher.onSkillFileChanged(() => {
    useCanvasStore.getState()._markWatcherEvent();
    void useCanvasStore.getState().refresh();
  });

  const unErr = await shell.watcher.onError((payload) => {
    // eslint-disable-next-line no-console
    console.warn('[crewmap] watcher error:', payload.message);
    store._setWatcherActive(false);
  });

  unlistens = [unSession, unSkill, unErr];
}

export async function unsubscribeWatcherEvents(): Promise<void> {
  for (const u of unlistens) {
    try {
      u();
    } catch {
      // ignore
    }
  }
  unlistens = [];
}
