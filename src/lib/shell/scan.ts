// crewmap — scan shell API.

import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { ScanRunResponseSchema, type ScanRunResponse } from '../schemas';

export async function run(canvasId: string): Promise<ScanRunResponse> {
  const res = await invoke<unknown>('scan_run', { req: { canvasId } });
  return ScanRunResponseSchema.parse(res);
}

type ScanEvent = 'progress' | 'complete' | 'error';

/** Subscribe to a scan event. Returns an unsubscribe function. */
export function on(event: ScanEvent, cb: (payload: unknown) => void): () => void {
  const channel = `scan:${event}`;
  const unlistenP = listen(channel, (e) => cb(e.payload));
  let unlistenFn: (() => void) | null = null;
  unlistenP.then((u) => {
    unlistenFn = u;
  });
  return () => {
    if (unlistenFn) unlistenFn();
  };
}
