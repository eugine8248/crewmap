// crewmap — PmContent.
// Renders a PM node body. Sized roughly 220x80px per component-map.md.

import type { Node } from '../../lib/schemas';
import { StatusPill } from './StatusPill';
import { useNodesStore } from '../../store/nodes';
import { useMonitorStore } from '../../store/monitor';
import { useMemo } from 'react';

interface Props {
  node: Extract<Node, { type: 'pm' }>;
}

export function PmContent({ node }: Props) {
  const allNodes = useNodesStore((s) => s.byId);
  const ids = useNodesStore((s) => s.ids);
  const monitorState = useMonitorStore((s) => s.nodeStates[node.id]);

  // Count children (specialists whose parent_id matches this PM).
  const teamCount = useMemo(() => {
    return ids
      .map((id) => allNodes[id])
      .filter((n) => n && n.type === 'specialist' && n.parentId === node.id).length;
  }, [ids, allNodes, node.id]);

  const categoryColor = `category-${node.category ?? 'other'}`;

  return (
    <div
      className="rounded-lg overflow-hidden"
      style={{
        width: 220,
        background: 'var(--cc-panel, #252420)',
        border: '1px solid var(--cc-border, #3a3936)',
      }}
    >
      {/* Category color stripe. */}
      <div
        className={`bg-${categoryColor}`}
        style={{ height: 3 }}
      />
      <div className="px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-text truncate">{node.name}</span>
          <StatusPill status={node.status} compact monitorState={monitorState} />
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-text-muted">
          <span className="uppercase tracking-wider">PM</span>
          {teamCount > 0 && (
            <span className="text-text-muted">
              {teamCount} {teamCount === 1 ? 'specialist' : 'specialists'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
