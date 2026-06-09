// crewmap — CrewmapBaseNode: THE polymorphic xyflow node wrapper.
//
// THIS IS THE MODULAR PATTERN. ONE xyflow node type is registered globally
// (nodeTypes={{ node: CrewmapBaseNode }}), and this component branches on
// `data.node.type` to render the appropriate content child.
//
// Cross-cutting concerns (selection ring, drag, handles, escalation badge
// positioning) live HERE, in the wrapper. Per-type display logic lives in
// the content components.

import { BaseNode } from '@crewmap/canvas-core';
import type { NodeProps } from '@xyflow/react';
import type { Node } from '../../lib/schemas';
import { PmContent } from './PmContent';
import { SpecialistContent } from './SpecialistContent';
import { RoutineContent } from './RoutineContent';
import { SpecContent } from './SpecContent';
import { EscalationBadge } from './EscalationBadge';

export interface CrewmapNodeData {
  node: Node;
  /** Optional: true when escalation.txt or breach-handoff.json is non-empty. */
  hasEscalation?: boolean;
  hasBreach?: boolean;
}

export function CrewmapBaseNode(props: NodeProps) {
  const data = props.data as unknown as CrewmapNodeData | undefined;
  if (!data || !data.node) return null;
  const { node } = data;

  // No handles for category nodes (those render via Frame, not BaseNode).
  if (node.type === 'category') return null;

  return (
    <BaseNode {...props} showHandles={node.type === 'pm' || node.type === 'specialist'}>
      {data.hasBreach && <EscalationBadge kind="breach" />}
      {!data.hasBreach && data.hasEscalation && <EscalationBadge kind="escalation" />}
      {node.type === 'pm' && <PmContent node={node} />}
      {node.type === 'specialist' && <SpecialistContent node={node} />}
      {node.type === 'routine' && <RoutineContent node={node} />}
      {node.type === 'spec' && <SpecContent node={node} />}
    </BaseNode>
  );
}
