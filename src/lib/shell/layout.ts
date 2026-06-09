// crewmap — layout shell API.

import { invoke } from '@tauri-apps/api/core';
import { LayoutSchema, type Layout } from '../schemas';
import { z } from 'zod';

const LayoutsListSchema = z.array(LayoutSchema);
const SaveBulkSchema = z.object({ saved: z.number() });
const ResetSchema = z.object({ removed: z.number() });

export async function load(canvasId: string): Promise<Layout[]> {
  const res = await invoke<unknown>('layout_load', { req: { canvasId } });
  return LayoutsListSchema.parse(res);
}

export async function saveBulk(
  canvasId: string,
  layouts: Layout[],
): Promise<{ saved: number }> {
  const res = await invoke<unknown>('layout_save_bulk', {
    req: { canvasId, layouts },
  });
  return SaveBulkSchema.parse(res);
}

/**
 * v1.0.1 — Reset Layout. Deletes ALL stored layout rows for a canvas so
 * the next render recomputes positions via layoutByCategory. Used by the
 * "Reset layout" button in the toolbar to recover from the v1.0 bug where
 * category frames stacked at (0, 0). Returns the number of rows removed.
 */
export async function resetCanvas(canvasId: string): Promise<{ removed: number }> {
  const res = await invoke<unknown>('layout_reset', { req: { canvasId } });
  return ResetSchema.parse(res);
}
