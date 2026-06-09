// crewmap — SpecialistContent.
// ~180×60px per component-map.md.

import type { Node } from '../../lib/schemas';
import { StatusPill } from './StatusPill';
import { useMonitorStore } from '../../store/monitor';

interface Props {
  node: Extract<Node, { type: 'specialist' }>;
}

function roleFromName(name: string): string | null {
  // Heuristic: the role is often the slug suffix or a fixed set of canonical roles.
  const known = [
    'debugger',
    'qa',
    'frontend',
    'backend',
    'database',
    'cybersecurity',
    'ux-designer',
    'requirements-gatherer',
  ];
  const lower = name.toLowerCase();
  for (const k of known) {
    if (lower.includes(k.replace(/-/g, ' ')) || lower.includes(k)) return k;
  }
  return null;
}

export function SpecialistContent({ node }: Props) {
  const role = roleFromName(node.name);
  const monitorState = useMonitorStore((s) => s.nodeStates[node.id]);
  return (
    <div
      className="rounded-md overflow-hidden"
      style={{
        width: 180,
        background: 'var(--cc-panel, #252420)',
        border: '1px solid var(--cc-border-soft, #2a2926)',
      }}
    >
      <div className="px-2.5 py-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-text truncate">{node.name}</span>
          <StatusPill status={node.status} compact monitorState={monitorState} />
        </div>
        {role && (
          <div className="mt-0.5 text-[9px] uppercase tracking-wider text-text-muted">
            {role}
          </div>
        )}
      </div>
    </div>
  );
}
