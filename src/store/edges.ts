// crewmap — edges cache store.
//
// v0.3: added user-edge actions. `createUserEdge` posts to the backend
// and patches the cache on success; `deleteEdge` removes locally then
// confirms server-side.

import { create } from 'zustand';
import type { Edge, UserEdgeKind } from '../lib/schemas';
import { shell } from '../lib/shell';

interface EdgesState {
  byId: Record<string, Edge>;
  ids: string[];
  load: (edges: Edge[]) => void;
  upsertLocal: (e: Edge) => void;
  removeLocal: (edgeId: string) => void;
  /** Create a user-drawn edge. Returns the persisted Edge or throws. */
  createUserEdge: (args: {
    canvasId: string;
    sourceId: string;
    targetId: string;
    type: UserEdgeKind;
  }) => Promise<Edge>;
  /** Delete an edge (any source). Returns the number deleted server-side. */
  deleteEdge: (edgeId: string) => Promise<number>;
  reset: () => void;
}

export const useEdgesStore = create<EdgesState>((set, get) => ({
  byId: {},
  ids: [],
  load(edges: Edge[]) {
    const byId: Record<string, Edge> = {};
    const ids: string[] = [];
    for (const e of edges) {
      byId[e.id] = e;
      ids.push(e.id);
    }
    set({ byId, ids });
  },
  upsertLocal(e: Edge) {
    set((s) => {
      const exists = s.byId[e.id];
      return {
        byId: { ...s.byId, [e.id]: e },
        ids: exists ? s.ids : [...s.ids, e.id],
      };
    });
  },
  removeLocal(edgeId: string) {
    set((s) => {
      if (!s.byId[edgeId]) return s;
      const { [edgeId]: _gone, ...rest } = s.byId;
      void _gone;
      return { byId: rest, ids: s.ids.filter((id) => id !== edgeId) };
    });
  },
  async createUserEdge(args) {
    // Post first; on success, patch local cache. This avoids leaving an
    // optimistic ghost edge in the UI if the backend rejects (e.g. self-edge
    // validation, unknown source/target ids).
    const created = await shell.edges.create(args);
    get().upsertLocal(created);
    return created;
  },
  async deleteEdge(edgeId: string) {
    // Optimistic: remove locally first; xyflow already animated it away in
    // onReconnectEnd. Then confirm server-side.
    get().removeLocal(edgeId);
    try {
      const res = await shell.edges.remove(edgeId);
      return res.deleted;
    } catch (e) {
      // If the server rejects we don't roll back (the user's intent was
      // delete) — surface it instead. Surfacing currently = console warn
      // until v0.4 adds a toast.
      // eslint-disable-next-line no-console
      console.warn('[crewmap] edge delete failed server-side:', e);
      throw e;
    }
  },
  reset() {
    set({ byId: {}, ids: [] });
  },
}));
