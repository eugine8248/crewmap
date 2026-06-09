// crewmap — useNodes selector hook.

import { useNodesStore } from '../store/nodes';
import type { Node } from '../lib/schemas';
import { useMemo } from 'react';

export function useNodes(): Node[] {
  const byId = useNodesStore((s) => s.byId);
  const ids = useNodesStore((s) => s.ids);
  return useMemo(() => ids.map((id) => byId[id]).filter(Boolean), [ids, byId]);
}

export function useNode(id: string | null): Node | null {
  const byId = useNodesStore((s) => s.byId);
  if (!id) return null;
  return byId[id] ?? null;
}
