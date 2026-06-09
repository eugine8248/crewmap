// crewmap — RoutineContent.
// ~180×60px.

import type { Node } from '../../lib/schemas';
import { StatusPill } from './StatusPill';
import { Clock } from 'lucide-react';

interface Props {
  node: Extract<Node, { type: 'routine' }>;
}

export function RoutineContent({ node }: Props) {
  const fm = node.frontmatter as Record<string, unknown> | null;
  const cron = (fm?.['cron'] as string | undefined) ?? (fm?.['schedule'] as string | undefined);
  return (
    <div
      className="rounded-md overflow-hidden"
      style={{
        width: 180,
        background: 'var(--cc-panel, #252420)',
        border: '1px solid var(--cc-border-soft, #2a2926)',
        borderStyle: 'dashed',
      }}
    >
      <div className="px-2.5 py-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-text truncate">{node.name}</span>
          <StatusPill status={node.status} compact />
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2 text-[9px] text-text-muted uppercase tracking-wider">
          <span>routine</span>
          {cron && (
            <span className="flex items-center gap-1 normal-case">
              <Clock size={9} />
              <span className="font-mono">{cron}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
