// crewmap — dispatch store (v0.4).
//
// Tracks the in-flight state of dispatch actions per node so the UI can
// disable buttons + show a tiny spinner / error chip. Also holds the most
// recent fire-result for toast-style surfacing.

import { create } from 'zustand';
import { shell } from '../lib/shell';
import type { NodeStatus } from '../lib/schemas';
import { useCanvasStore } from './canvas';
import { useNodesStore } from './nodes';

interface InFlight {
  /** Which kind of action is in flight. */
  kind: 'fire' | 'status';
  startedAt: number;
}

export interface LastFireResult {
  nodeId: string;
  cwd: string;
  launcher: string;
  at: number;
}

interface DispatchState {
  /** Keyed by nodeId. */
  inFlight: Record<string, InFlight | undefined>;
  /** Last successful fire — surfaced as a toast / status bar message. */
  lastFire: LastFireResult | null;
  /** Last error (any action). Surfaced as a red toast. */
  lastError: { nodeId: string; message: string; at: number } | null;

  fire: (nodeId: string, promptHint?: string) => Promise<void>;
  updateStatus: (nodeId: string, status: NodeStatus) => Promise<void>;
  dismissError: () => void;
  dismissFire: () => void;
}

export const useDispatchStore = create<DispatchState>((set, get) => ({
  inFlight: {},
  lastFire: null,
  lastError: null,

  async fire(nodeId: string, promptHint?: string) {
    if (get().inFlight[nodeId]) return;
    set((s) => ({
      inFlight: { ...s.inFlight, [nodeId]: { kind: 'fire', startedAt: Date.now() } },
    }));
    try {
      const res = await shell.dispatch.fire({ nodeId, promptHint });
      set((s) => {
        const { [nodeId]: _, ...rest } = s.inFlight;
        void _;
        return {
          inFlight: rest,
          lastFire: {
            nodeId,
            cwd: res.cwd,
            launcher: res.launcher,
            at: Date.now(),
          },
        };
      });
    } catch (e) {
      const message = String(e);
      set((s) => {
        const { [nodeId]: _, ...rest } = s.inFlight;
        void _;
        return {
          inFlight: rest,
          lastError: { nodeId, message, at: Date.now() },
        };
      });
      // eslint-disable-next-line no-console
      console.warn('[crewmap] dispatch.fire failed:', e);
    }
  },

  async updateStatus(nodeId: string, status: NodeStatus) {
    if (get().inFlight[nodeId]) return;
    set((s) => ({
      inFlight: { ...s.inFlight, [nodeId]: { kind: 'status', startedAt: Date.now() } },
    }));
    try {
      await shell.dispatch.updateStatus({ nodeId, status });
      // Optimistic local update of the node's status — the watcher will see
      // the session-registry.yaml change and trigger a re-scan, but the user
      // gets immediate feedback either way.
      useNodesStore.getState().patchStatus(nodeId, status);
      set((s) => {
        const { [nodeId]: _, ...rest } = s.inFlight;
        void _;
        return { inFlight: rest };
      });
      // Best-effort: nudge a reload so any other PMs whose status changed in
      // the same registry get refreshed too. The watcher will also do this on
      // its own — this is belt-and-braces.
      void useCanvasStore.getState().reloadCachedData();
    } catch (e) {
      const message = String(e);
      set((s) => {
        const { [nodeId]: _, ...rest } = s.inFlight;
        void _;
        return {
          inFlight: rest,
          lastError: { nodeId, message, at: Date.now() },
        };
      });
      // eslint-disable-next-line no-console
      console.warn('[crewmap] dispatch.updateStatus failed:', e);
    }
  },

  dismissError() {
    set({ lastError: null });
  },
  dismissFire() {
    set({ lastFire: null });
  },
}));
