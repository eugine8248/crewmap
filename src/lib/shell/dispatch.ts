// crewmap — dispatch shell API (v0.4).
//
// Wraps two Rust commands:
//   dispatch_fire           — opens a NEW terminal window with claude-code
//                             pre-queued for the target PM. Returns the cwd
//                             + launcher label.
//   dispatch_update_status  — writes a status change for a PM into
//                             session-registry.yaml (atomic-by-rename).
//
// Architecture: business code calls shell.dispatch.fire(...) / shell.dispatch.
// updateStatus(...) — never invoke('dispatch_fire') directly. Keeps the
// Tauri→Electron swap a single-layer rewrite.

import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';
import { NodeStatusEnum, type NodeStatus } from '../schemas';

const FireResponseSchema = z.object({
  ok: z.boolean(),
  cwd: z.string(),
  launcher: z.string(),
});
export type FireResponse = z.infer<typeof FireResponseSchema>;

const UpdateStatusResponseSchema = z.object({
  ok: z.boolean(),
  registryPath: z.string(),
});
export type UpdateStatusResponse = z.infer<typeof UpdateStatusResponseSchema>;

export interface FireArgs {
  nodeId: string;
  /** Optional. Falls back to a default prompt inside Rust if missing/empty. */
  promptHint?: string;
}

/**
 * Open a new terminal window with `claude` pre-loaded for the target PM.
 *
 * Path B per architecture-report.md v0.4 addendum: low-coupling, works today,
 * no MCP server. Future paths (A: shell out to claude-code directly, C: MCP)
 * are out of scope for v0.4.
 */
export async function fire(args: FireArgs): Promise<FireResponse> {
  const res = await invoke<unknown>('dispatch_fire', {
    req: {
      nodeId: args.nodeId,
      promptHint: args.promptHint ?? null,
    },
  });
  return FireResponseSchema.parse(res);
}

export interface UpdateStatusArgs {
  nodeId: string;
  status: NodeStatus;
}

/**
 * Write a status change for a PM into <root>/session-registry.yaml.
 *
 * WRITE SURFACE: this is the ONLY write path crewmap exposes onto the user's
 * filesystem (skill.md files remain read-only). v0.4 addendum to
 * architecture-report.md documents the narrowed contract.
 */
export async function updateStatus(args: UpdateStatusArgs): Promise<UpdateStatusResponse> {
  // Defensive: validate locally too so a bad caller crashes early, before the
  // Tauri command parses the same enum on the Rust side.
  NodeStatusEnum.parse(args.status);

  const res = await invoke<unknown>('dispatch_update_status', {
    req: {
      nodeId: args.nodeId,
      status: args.status,
    },
  });
  return UpdateStatusResponseSchema.parse(res);
}
