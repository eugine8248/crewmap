// crewmap — SpecContent. Smaller (~140×40px).

import type { Node } from '../../lib/schemas';

interface Props {
  node: Extract<Node, { type: 'spec' }>;
}

export function SpecContent({ node }: Props) {
  return (
    <div
      className="rounded overflow-hidden"
      style={{
        width: 140,
        background: 'var(--cc-panel, #252420)',
        border: '1px solid var(--cc-border-soft, #2a2926)',
      }}
    >
      <div className="px-2 py-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-text-muted uppercase tracking-wider">spec</span>
          <span className="text-[11px] text-text truncate">{node.name}</span>
        </div>
      </div>
    </div>
  );
}
