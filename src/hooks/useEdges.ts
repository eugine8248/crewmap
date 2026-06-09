// crewmap — useEdges selector hook.

import { useEdgesStore } from '../store/edges';
import type { Edge } from '../lib/schemas';
import { useMemo } from 'react';

export function useEdges(): Edge[] {
  const byId = useEdgesStore((s) => s.byId);
  const ids = useEdgesStore((s) => s.ids);
  return useMemo(() => ids.map((id) => byId[id]).filter(Boolean), [ids, byId]);
}
