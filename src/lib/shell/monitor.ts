// crewmap — monitor shell API (v0.6).
//
// Reads Claude Code's per-session JSONLs from ~/.claude/projects/ and surfaces
// live activity → node-state mapping. Body content NEVER crosses this boundary
// (the backend strips it). See src-tauri/src/monitor/mod.rs PRIVACY POSTURE.
//
// Business code never imports @tauri-apps/api/* directly — goes through
// shell.monitor.* like every other capability.

import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { z } from 'zod';

// ============================================================================
// Schemas
// ============================================================================

export const MonitorStateEnum = z.enum(['gray', 'yellow', 'green', 'red']);
export type MonitorState = z.infer<typeof MonitorStateEnum>;

export const ActivityEntrySchema = z.object({
  timestamp: z.string(),
  tool: z.string(),
  subagentType: z.string(),
  skill: z.string(),
  isError: z.boolean(),
  sessionId: z.string(),
});
export type ActivityEntry = z.infer<typeof ActivityEntrySchema>;

const StartResponseSchema = z.object({
  canvasId: z.string(),
  ok: z.boolean(),
  projectDirPresent: z.boolean(),
});

const StopResponseSchema = z.object({
  ok: z.boolean(),
  wasRunning: z.boolean(),
});

const StatesResponseSchema = z.object({
  states: z.record(z.string(), MonitorStateEnum),
  computedAtMs: z.number(),
});

const TimelineResponseSchema = z.object({
  entries: z.array(ActivityEntrySchema),
});

const ActivityChangedSchema = z.object({
  canvasId: z.string(),
});
export type ActivityChangedPayload = z.infer<typeof ActivityChangedSchema>;

const MonitorErrorSchema = z.object({
  canvasId: z.string(),
  message: z.string(),
});
export type MonitorErrorPayload = z.infer<typeof MonitorErrorSchema>;

// ============================================================================
// Commands
// ============================================================================

export async function start(canvasId: string): Promise<{
  canvasId: string;
  ok: boolean;
  projectDirPresent: boolean;
}> {
  const res = await invoke<unknown>('monitor_start', { req: { canvasId } });
  return StartResponseSchema.parse(res);
}

export async function stop(): Promise<{ ok: boolean; wasRunning: boolean }> {
  const res = await invoke<unknown>('monitor_stop');
  return StopResponseSchema.parse(res);
}

export async function nodeStates(canvasId: string): Promise<{
  states: Record<string, MonitorState>;
  computedAtMs: number;
}> {
  const res = await invoke<unknown>('monitor_node_states', {
    req: { canvasId },
  });
  return StatesResponseSchema.parse(res);
}

export async function sessionForNode(
  canvasId: string,
  nodeId: string,
  limit?: number,
): Promise<{ entries: ActivityEntry[] }> {
  const res = await invoke<unknown>('monitor_session_for_node', {
    req: { canvasId, nodeId, limit },
  });
  return TimelineResponseSchema.parse(res);
}

// ============================================================================
// Event subscriptions
// ============================================================================

export async function onSessionActivityChanged(
  handler: (payload: ActivityChangedPayload) => void,
): Promise<UnlistenFn> {
  return listen<unknown>('monitor:session-activity-changed', (event) => {
    const parsed = ActivityChangedSchema.safeParse(event.payload);
    if (parsed.success) handler(parsed.data);
  });
}

export async function onError(
  handler: (payload: MonitorErrorPayload) => void,
): Promise<UnlistenFn> {
  return listen<unknown>('monitor:error', (event) => {
    const parsed = MonitorErrorSchema.safeParse(event.payload);
    if (parsed.success) handler(parsed.data);
  });
}
