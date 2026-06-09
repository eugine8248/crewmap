// crewmap — edges shell API.
//
// v0.3: added create + delete for user-drawn edges. Scanner-derived edges
// flow through scan.run() → backend upsert; only user edges land here.

import { invoke } from '@tauri-apps/api/core';
import { EdgeSchema, type Edge, type UserEdgeKind } from '../schemas';
import { z } from 'zod';

const EdgesListResponseSchema = z.array(EdgeSchema);
const EdgesCreateResponseSchema = EdgeSchema;
const EdgesDeleteResponseSchema = z.object({ deleted: z.number() });

export async function list(canvasId: string): Promise<Edge[]> {
  const res = await invoke<unknown>('edges_list', { req: { canvasId } });
  return EdgesListResponseSchema.parse(res);
}

export interface CreateEdgeArgs {
  canvasId: string;
  sourceId: string;
  targetId: string;
  type: UserEdgeKind;
}

export async function create(args: CreateEdgeArgs): Promise<Edge> {
  const res = await invoke<unknown>('edges_create', {
    req: {
      canvasId: args.canvasId,
      sourceId: args.sourceId,
      targetId: args.targetId,
      type: args.type,
    },
  });
  return EdgesCreateResponseSchema.parse(res);
}

export async function remove(edgeId: string): Promise<{ deleted: number }> {
  const res = await invoke<unknown>('edges_delete', { req: { edgeId } });
  return EdgesDeleteResponseSchema.parse(res);
}
