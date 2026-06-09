// crewmap — preferences shell API.

import { invoke } from '@tauri-apps/api/core';
import { PreferencesSchema, type Preferences } from '../schemas';
import { z } from 'zod';

const SetResponseSchema = z.object({ ok: z.boolean() });

export async function get(): Promise<Preferences> {
  const res = await invoke<unknown>('preferences_get');
  return PreferencesSchema.parse(res);
}

export async function set<K extends keyof Preferences>(
  key: K,
  value: Preferences[K],
): Promise<{ ok: boolean }> {
  const res = await invoke<unknown>('preferences_set', {
    req: { key, value: value as unknown },
  });
  return SetResponseSchema.parse(res);
}
