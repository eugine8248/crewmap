// crewmap — export-layout (v0.5).
//
// Ctrl+S / Cmd+S exports the current canvas to JSON. We copy the result to
// the system clipboard via navigator.clipboard.writeText — that's read-only
// and works in Tauri's webview without needing any new plugin permissions.
//
// Per architecture rule: this is the ONLY place where the layout export
// payload is shaped. Anywhere else in the app that wants the canvas-as-JSON
// should call exportCanvasJSON() so the shape stays consistent.

import { useNodesStore } from '../store/nodes';
import { useEdgesStore } from '../store/edges';
import { useLayoutStore } from '../store/layout';
import { useCanvasStore } from '../store/canvas';

export interface LayoutExport {
  schemaVersion: 1;
  exportedAt: string;
  canvasId: string;
  agentsRoot: string | null;
  label: string | null;
  nodes: Array<{
    id: string;
    type: string;
    name: string;
    filePath: string | null;
    category: string | null;
    layout: { x: number; y: number; width: number | null; height: number | null } | null;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    type: string;
    edgeSource: string;
  }>;
}

export function exportCanvasJSON(): LayoutExport {
  const canvas = useCanvasStore.getState();
  const nodes = useNodesStore.getState();
  const edges = useEdgesStore.getState();
  const layouts = useLayoutStore.getState();

  const nodeList = nodes.ids.map((id) => {
    const n = nodes.byId[id];
    const l = layouts.byNodeId[id];
    return {
      id: n.id,
      type: n.type,
      name: n.name,
      filePath: n.filePath,
      category: n.category,
      layout: l
        ? { x: l.x, y: l.y, width: l.width, height: l.height }
        : null,
    };
  });

  const edgeList = edges.ids.map((id) => {
    const e = edges.byId[id];
    return {
      id: e.id,
      source: e.sourceId,
      target: e.targetId,
      type: e.type,
      edgeSource: e.source,
    };
  });

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    canvasId: canvas.canvasId ?? '',
    agentsRoot: canvas.agentsRoot,
    label: canvas.label,
    nodes: nodeList,
    edges: edgeList,
  };
}

/**
 * Copy the canvas JSON to the system clipboard. Returns the byte count so the
 * caller can surface a toast like "Copied 18,432 bytes to clipboard".
 */
export async function copyLayoutToClipboard(): Promise<number> {
  const payload = exportCanvasJSON();
  const text = JSON.stringify(payload, null, 2);
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
  } else {
    throw new Error('clipboard API unavailable');
  }
  return text.length;
}
