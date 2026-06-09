// crewmap — folder picker.
// Wraps `@tauri-apps/plugin-dialog`'s open(). This file is the ONLY place
// that plugin is imported in the renderer.

import { open } from '@tauri-apps/plugin-dialog';

export async function openFolder(): Promise<string | null> {
  const result = await open({
    directory: true,
    multiple: false,
    title: 'Open agents-root folder',
  });
  if (result === null) return null;
  if (Array.isArray(result)) return result[0] ?? null;
  return result;
}
