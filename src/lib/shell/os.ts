// crewmap — OS shell API (open-in-editor, reveal-in-explorer).
// Wraps the Rust commands which themselves use tauri-plugin-shell.

import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';

const OkResponseSchema = z.object({ ok: z.boolean() });

export async function openInEditor(nodeId: string): Promise<{ ok: boolean }> {
  const res = await invoke<unknown>('node_open_in_editor', { req: { nodeId } });
  return OkResponseSchema.parse(res);
}

export async function revealInExplorer(nodeId: string): Promise<{ ok: boolean }> {
  const res = await invoke<unknown>('node_reveal_in_explorer', { req: { nodeId } });
  return OkResponseSchema.parse(res);
}
