// crewmap — CategoryFrame content (the inside of a canvas-core <Frame>).
//
// Rendered by registering an xyflow nodeType 'frame' that maps to a thin
// wrapper using canvas-core's <Frame> primitive.

import { Frame as CanvasFrame } from '@crewmap/canvas-core';
import type { Node } from '../../lib/schemas';
import type { NodeProps } from '@xyflow/react';

const colorByCategory: Record<string, string> = {
  builders: '#d97757',
  quality: '#6a996e',
  research: '#9f7ac4',
  specialty: '#d9a560',
  routines: '#88a6c4',
  specs: '#a89a84',
  other: '#8a857a',
};

interface CategoryNodeData {
  node: Extract<Node, { type: 'category' }>;
  childCount: number;
}

export function CategoryFrameNode(props: NodeProps) {
  const data = props.data as unknown as CategoryNodeData;
  const cat = data.node.category ?? 'other';
  const color = colorByCategory[cat] ?? colorByCategory.other;
  const fill = `${color}10`; // ~6% alpha via hex shorthand-ish (real impl: rgba)

  return (
    <CanvasFrame
      {...props}
      borderColor={color}
      fillColor={fill}
      title={cat}
      childCount={data.childCount}
      resizable
    />
  );
}
