// crewmap — workspace shell API.
//
// Wraps three IPC commands: workspace_pick_folder, workspace_open_root,
// workspace_list_recent. Components call e.g. `shell.workspace.openRoot(path)`.
//
// v0.2: dropped the dynamic `import('./dialog')` re-export pattern that
// caused vite's "both statically and dynamically imported" warning. Dialog
// is consumed directly here (still wrapped — `shell.workspace.pickFolder()`
// just delegates to the same shell.dialog.openFolder() business code uses).

import { invoke } from '@tauri-apps/api/core';
import { openFolder } from './dialog';
import { RecentCanvasSchema, type RecentCanvas } from '../schemas';
import { z } from 'zod';

const OpenRootResponseSchema = z.object({ canvasId: z.string() });

export async function openRoot(path: string): Promise<{ canvasId: string }> {
  const res = await invoke<unknown>('workspace_open_root', { req: { path } });
  return OpenRootResponseSchema.parse(res);
}

const ListRecentResponseSchema = z.object({
  canvases: z.array(RecentCanvasSchema),
});

export async function listRecent(): Promise<RecentCanvas[]> {
  const res = await invoke<unknown>('workspace_list_recent');
  return ListRecentResponseSchema.parse(res).canvases;
}

/** Convenience re-export: always pick via the dialog plugin. */
export async function pickFolder(): Promise<string | null> {
  return openFolder();
}
