// crewmap — concerns shell API (v0.5).
//
// Reads `<agents-root>/.agent-context/concerns.md` for the canvas's root path.
// Used by the in-app ConcernsView panel.
//
// The renderer never supplies a path — only a canvasId. Path is computed on
// the Rust side from the DB-resolved canvas.path. See backend command for the
// path-traversal guard.

import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';

const ConcernsReadResponseSchema = z.object({
  found: z.boolean(),
  content: z.string().nullable(),
  path: z.string(),
  mtime: z.string().nullable().optional(),
});

export type ConcernsReadResponse = z.infer<typeof ConcernsReadResponseSchema>;

export async function read(canvasId: string): Promise<ConcernsReadResponse> {
  const res = await invoke<unknown>('concerns_read', {
    req: { canvasId },
  });
  return ConcernsReadResponseSchema.parse(res);
}
