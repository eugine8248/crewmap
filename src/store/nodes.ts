// crewmap — nodes cache store.
//
// Mirrors the SQLite nodes table client-side. Invalidates on refresh.

import { create } from 'zustand';
import type { Node, NodeStatus } from '../lib/schemas';

interface NodesState {
  byId: Record<string, Node>;
  ids: string[];
  load: (nodes: Node[]) => void;
  upsert: (n: Node) => void;
  /**
   * v0.4 — optimistic status patch for dispatch actions. The watcher's
   * follow-up re-scan will overwrite this with the authoritative value
   * from session-registry.yaml; this just makes the UI feel snappy.
   */
  patchStatus: (nodeId: string, status: NodeStatus) => void;
  reset: () => void;
}

export const useNodesStore = create<NodesState>((set) => ({
  byId: {},
  ids: [],
  load(nodes: Node[]) {
    const byId: Record<string, Node> = {};
    const ids: string[] = [];
    for (const n of nodes) {
      byId[n.id] = n;
      ids.push(n.id);
    }
    set({ byId, ids });
  },
  upsert(n: Node) {
    set((s) => {
      const exists = s.byId[n.id];
      return {
        byId: { ...s.byId, [n.id]: n },
        ids: exists ? s.ids : [...s.ids, n.id],
      };
    });
  },
  patchStatus(nodeId: string, status: NodeStatus) {
    set((s) => {
      const existing = s.byId[nodeId];
      if (!existing) return s;
      return {
        byId: { ...s.byId, [nodeId]: { ...existing, status } as Node },
      };
    });
  },
  reset() {
    set({ byId: {}, ids: [] });
  },
}));
