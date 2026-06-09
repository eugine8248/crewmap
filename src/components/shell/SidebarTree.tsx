// crewmap — SidebarTree: hierarchical tree view of the agents-root.

import { useMemo } from 'react';
import { useNodes } from '../../hooks/useNodes';
import { useSelection } from '../../hooks/useSelection';
import { StatusPill } from '../canvas/StatusPill';
import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';

interface Props {
  filter: string;
}

export function SidebarTree({ filter }: Props) {
  const nodes = useNodes();
  const selectedId = useSelection((s) => s.selectedId);
  const setSelection = useSelection((s) => s.setSelection);

  const filtered = useMemo(() => {
    if (!filter.trim()) return nodes;
    const f = filter.toLowerCase();
    return nodes.filter((n) => n.name.toLowerCase().includes(f));
  }, [nodes, filter]);

  // Group by category, then list PMs, with specialists nested under their PM.
  const grouped = useMemo(() => {
    const byCategory = new Map<string, { pms: typeof filtered; loose: typeof filtered }>();
    const byParent = new Map<string, typeof filtered>();
    for (const n of filtered) {
      if (n.type === 'category') continue;
      if (n.parentId) {
        const list = byParent.get(n.parentId) ?? [];
        list.push(n);
        byParent.set(n.parentId, list);
      }
    }
    for (const n of filtered) {
      if (n.type === 'category' || n.parentId) continue;
      const cat = n.category ?? 'other';
      const entry = byCategory.get(cat) ?? { pms: [], loose: [] };
      if (n.type === 'pm') entry.pms.push(n);
      else entry.loose.push(n);
      byCategory.set(cat, entry);
    }
    return { byCategory, byParent };
  }, [filtered]);

  const catOrder = ['builders', 'quality', 'research', 'specialty', 'routines', 'specs', 'other'];

  if (nodes.length === 0) {
    return <div className="px-3 py-4 text-xs text-text-muted italic">No nodes yet — pick a folder.</div>;
  }
  if (filtered.length === 0) {
    return <div className="px-3 py-4 text-xs text-text-muted italic">No matches.</div>;
  }

  return (
    <div className="flex-1 overflow-y-auto text-xs">
      {catOrder.map((cat) => {
        const entry = grouped.byCategory.get(cat);
        if (!entry) return null;
        const all = [...entry.pms, ...entry.loose];
        if (all.length === 0) return null;
        return (
          <div key={cat} className="mb-2">
            <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-text-muted font-semibold">
              {cat}
            </div>
            {all.map((n) => {
              const children = grouped.byParent.get(n.id) ?? [];
              return (
                <div key={n.id}>
                  <SidebarTreeItem
                    node={n}
                    depth={0}
                    selected={selectedId === n.id}
                    onSelect={() => setSelection(n.id)}
                    childCount={children.length}
                  />
                  {children.map((c) => (
                    <SidebarTreeItem
                      key={c.id}
                      node={c}
                      depth={1}
                      selected={selectedId === c.id}
                      onSelect={() => setSelection(c.id)}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

interface ItemProps {
  node: ReturnType<typeof useNodes>[number];
  depth: number;
  selected: boolean;
  onSelect: () => void;
  childCount?: number;
}

function SidebarTreeItem({ node, depth, selected, onSelect, childCount }: ItemProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={clsx(
        'w-full text-left flex items-center gap-1.5 py-0.5 hover:bg-border-soft',
        selected && 'bg-border-soft',
      )}
      style={{ paddingLeft: 8 + depth * 14, paddingRight: 8 }}
    >
      {node.status && node.type !== 'spec' && node.type !== 'category' && (
        <StatusPill status={node.status} compact />
      )}
      {depth > 0 && <ChevronRight size={9} className="text-text-muted" />}
      <span className="flex-1 truncate text-text">{node.name}</span>
      {childCount !== undefined && childCount > 0 && (
        <span className="text-[9px] text-text-muted">{childCount}</span>
      )}
    </button>
  );
}
