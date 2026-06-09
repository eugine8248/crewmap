// crewmap — nodes shell API.

import { invoke } from '@tauri-apps/api/core';
import { NodeSchema, type Node } from '../schemas';
import { z } from 'zod';

const NodesListResponseSchema = z.array(NodeSchema);
const NodeBodyResponseSchema = z.object({ body: z.string() });

export async function list(canvasId: string): Promise<Node[]> {
  const res = await invoke<unknown>('nodes_list', { req: { canvasId } });
  return NodesListResponseSchema.parse(res);
}

export async function get(nodeId: string): Promise<Node> {
  const res = await invoke<unknown>('nodes_get', { req: { nodeId } });
  return NodeSchema.parse(res);
}

export async function getBody(nodeId: string): Promise<string> {
  const res = await invoke<unknown>('nodes_get_body', { req: { nodeId } });
  return NodeBodyResponseSchema.parse(res).body;
}
