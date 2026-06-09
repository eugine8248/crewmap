// crewmap — watcher shell API (v0.2).
//
// Thin wrapper over:
//   invoke('watcher_start' | 'watcher_stop')
//   event listeners for 'watcher:session-registry-changed' /
//                       'watcher:skill-file-changed' /
//                       'watcher:error'
//
// Business code never imports @tauri-apps/api/event directly — it goes
// through `shell.watcher.onSessionRegistryChanged(...)` etc. Swapping the
// shell (Tauri↔Electron) is a one-file change here.

import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { z } from 'zod';

const StartResponseSchema = z.object({
  canvasId: z.string(),
  root: z.string(),
  ok: z.boolean(),
});

const StopResponseSchema = z.object({
  ok: z.boolean(),
  wasRunning: z.boolean(),
});

export async function start(canvasId: string): Promise<{
  canvasId: string;
  root: string;
  ok: boolean;
}> {
  const res = await invoke<unknown>('watcher_start', { req: { canvasId } });
  return StartResponseSchema.parse(res);
}

export async function stop(): Promise<{ ok: boolean; wasRunning: boolean }> {
  const res = await invoke<unknown>('watcher_stop');
  return StopResponseSchema.parse(res);
}

// ============================================================================
// Event payloads — mirror Rust serde shapes in commands/watcher.rs.
// ============================================================================

export const SessionRegistryChangedSchema = z.object({
  canvasId: z.string(),
});
export type SessionRegistryChangedPayload = z.infer<typeof SessionRegistryChangedSchema>;

export const SkillFileChangedSchema = z.object({
  canvasId: z.string(),
  filePath: z.string(),
});
export type SkillFileChangedPayload = z.infer<typeof SkillFileChangedSchema>;

export const WatcherErrorSchema = z.object({
  canvasId: z.string(),
  message: z.string(),
});
export type WatcherErrorPayload = z.infer<typeof WatcherErrorSchema>;

// ============================================================================
// Subscriptions — each returns an UnlistenFn the caller invokes on cleanup.
// ============================================================================

export async function onSessionRegistryChanged(
  handler: (payload: SessionRegistryChangedPayload) => void,
): Promise<UnlistenFn> {
  return listen<unknown>('watcher:session-registry-changed', (event) => {
    const parsed = SessionRegistryChangedSchema.safeParse(event.payload);
    if (parsed.success) handler(parsed.data);
  });
}

export async function onSkillFileChanged(
  handler: (payload: SkillFileChangedPayload) => void,
): Promise<UnlistenFn> {
  return listen<unknown>('watcher:skill-file-changed', (event) => {
    const parsed = SkillFileChangedSchema.safeParse(event.payload);
    if (parsed.success) handler(parsed.data);
  });
}

export async function onError(
  handler: (payload: WatcherErrorPayload) => void,
): Promise<UnlistenFn> {
  return listen<unknown>('watcher:error', (event) => {
    const parsed = WatcherErrorSchema.safeParse(event.payload);
    if (parsed.success) handler(parsed.data);
  });
}
