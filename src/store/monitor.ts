// crewmap — monitor store (v0.6).
//
// Holds the live node-state map + per-node activity timeline. Subscribes to
// `monitor:session-activity-changed` events via shell.monitor and re-fetches
// the state map on each tick.
//
// State precedence (mirrors Rust enum):
//   gray  — no recent activity attributable to the node (default)
//   yellow — last activity in last 5 min, not currently active
//   green  — currently active (last activity <30s)
//   red    — last session entry errored
//
// Privacy reminder: this store never stores message bodies. ActivityEntry is
// metadata-only (timestamp + tool name + subagent_type/skill literal).

import { create } from 'zustand';
import type { UnlistenFn } from '@tauri-apps/api/event';
import { shell } from '../lib/shell';
import type { MonitorState, ActivityEntry } from '../lib/shell/monitor';

interface MonitorStoreState {
  /** True between start() and stop(). */
  active: boolean;
  /** True if the backend reported ~/.claude/projects/<encoded-canvas>/ exists. */
  projectDirPresent: boolean;
  /** nodeId → state. Nodes missing here default to 'gray'. */
  nodeStates: Record<string, MonitorState>;
  /** Last refresh epoch ms (used for "stale" detection in UI). */
  lastRefreshAt: number | null;
  /** Per-node timeline cache (DetailPane consumer). */
  timelineByNode: Record<string, ActivityEntry[]>;
  /** Last error reported by the backend. */
  lastError: { message: string; at: number } | null;

  start: (canvasId: string) => Promise<void>;
  stop: () => Promise<void>;
  refresh: (canvasId: string) => Promise<void>;
  fetchTimeline: (canvasId: string, nodeId: string) => Promise<void>;
  /** Called by event-subscription helper when backend emits errors. */
  _markError: (message: string) => void;
  reset: () => void;
}

export const useMonitorStore = create<MonitorStoreState>((set, get) => ({
  active: false,
  projectDirPresent: false,
  nodeStates: {},
  lastRefreshAt: null,
  timelineByNode: {},
  lastError: null,

  async start(canvasId: string) {
    try {
      const res = await shell.monitor.start(canvasId);
      set({
        active: true,
        projectDirPresent: res.projectDirPresent,
      });
      await get().refresh(canvasId);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[crewmap] monitor.start failed:', e);
      set({ active: false, projectDirPresent: false, lastError: { message: String(e), at: Date.now() } });
    }
  },

  async stop() {
    try {
      await shell.monitor.stop();
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[crewmap] monitor.stop failed:', e);
    }
    set({
      active: false,
      projectDirPresent: false,
      nodeStates: {},
      timelineByNode: {},
      lastRefreshAt: null,
    });
  },

  async refresh(canvasId: string) {
    try {
      const res = await shell.monitor.nodeStates(canvasId);
      set({
        nodeStates: res.states,
        lastRefreshAt: res.computedAtMs,
      });
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[crewmap] monitor.refresh failed:', e);
    }
  },

  async fetchTimeline(canvasId: string, nodeId: string) {
    try {
      const res = await shell.monitor.sessionForNode(canvasId, nodeId, 10);
      set((s) => ({
        timelineByNode: { ...s.timelineByNode, [nodeId]: res.entries },
      }));
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[crewmap] monitor.fetchTimeline failed:', e);
    }
  },

  _markError(message: string) {
    set({ lastError: { message, at: Date.now() } });
  },

  reset() {
    set({
      active: false,
      projectDirPresent: false,
      nodeStates: {},
      timelineByNode: {},
      lastRefreshAt: null,
      lastError: null,
    });
  },
}));

// ============================================================================
// Event subscription helpers
// ============================================================================

let unlistens: UnlistenFn[] = [];

export async function subscribeMonitorEvents(): Promise<void> {
  await unsubscribeMonitorEvents();

  const unActivity = await shell.monitor.onSessionActivityChanged((payload) => {
    // Re-fetch on every change tick. The backend is the source of truth so
    // this is a cheap idempotent pull (sub-ms for ~100-node canvases).
    void useMonitorStore.getState().refresh(payload.canvasId);
  });

  const unErr = await shell.monitor.onError((payload) => {
    useMonitorStore.getState()._markError(payload.message);
  });

  unlistens = [unActivity, unErr];
}

export async function unsubscribeMonitorEvents(): Promise<void> {
  for (const u of unlistens) {
    try {
      u();
    } catch {
      // ignore
    }
  }
  unlistens = [];
}
