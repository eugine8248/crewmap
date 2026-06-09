// crewmap — DetailHeader.

import type { Node } from '../../lib/schemas';
import { StatusPill } from '../canvas/StatusPill';
import { basename } from '../../lib/paths';
import { useMonitorStore } from '../../store/monitor';

interface Props {
  node: Node;
  onClose: () => void;
}

const kindLabel: Record<Node['type'], string> = {
  pm: 'Project Manager',
  specialist: 'Specialist',
  routine: 'Routine',
  spec: 'Spec',
  category: 'Category',
};

export function DetailHeader({ node, onClose }: Props) {
  const monitorState = useMonitorStore((s) => s.nodeStates[node.id]);
  return (
    <div className="px-3 py-2.5 border-b border-border-soft">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">
            {kindLabel[node.type]}
          </div>
          <div className="mt-0.5 font-semibold text-text truncate">{node.name}</div>
          {node.filePath && (
            <div className="mt-1 text-[10px] text-text-muted truncate font-mono" title={node.filePath}>
              {basename(node.filePath)}
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          {node.type !== 'category' && node.type !== 'spec' && (
            // v0.4 — hide the idle pill in the detail header (cleaner default).
            // The compact dot on the canvas node still shows idle so users can
            // visually find idle PMs.
            <StatusPill status={node.status} hideIdle monitorState={monitorState} />
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text text-xs"
            title="Close (Esc)"
          >
            ×
          </button>
        </div>
      </div>
    </div>
  );
}
