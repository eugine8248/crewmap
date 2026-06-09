// crewmap — Zod schemas (one file, one place).
//
// Validates IPC payloads at the boundary so we crash early and loudly when
// Rust + JS drift. Discriminated union on Node.type.

import { z } from 'zod';

export const NodeKindEnum = z.enum(['pm', 'specialist', 'routine', 'spec', 'category']);
export type NodeKind = z.infer<typeof NodeKindEnum>;

export const NodeStatusEnum = z.enum(['idle', 'running', 'paused', 'done', 'failed']);
export type NodeStatus = z.infer<typeof NodeStatusEnum>;

export const EdgeKindEnum = z.enum(['containment', 'dispatch', 'escalation', 'reference', 'handoff']);
export type EdgeKind = z.infer<typeof EdgeKindEnum>;

/** v0.3 — distinguishes scanner-derived edges from user-drawn edges on the canvas. */
export const EdgeSourceEnum = z.enum(['derived', 'user']);
export type EdgeSource = z.infer<typeof EdgeSourceEnum>;

/** User-creatable edge types (subset of EdgeKind; containment/reference are scanner-only). */
export const UserEdgeKindEnum = z.enum(['dispatch', 'handoff', 'escalation']);
export type UserEdgeKind = z.infer<typeof UserEdgeKindEnum>;

const NodeBase = z.object({
  id: z.string(),
  canvasId: z.string(),
  name: z.string(),
  filePath: z.string().nullable(),
  parentId: z.string().nullable(),
  category: z.string().nullable(),
  frontmatter: z.unknown(),
  status: NodeStatusEnum,
  lastRunAt: z.string().nullable(),
});

export const NodeSchema = z.discriminatedUnion('type', [
  NodeBase.extend({ type: z.literal('pm') }),
  NodeBase.extend({ type: z.literal('specialist') }),
  NodeBase.extend({ type: z.literal('routine') }),
  NodeBase.extend({ type: z.literal('spec') }),
  NodeBase.extend({ type: z.literal('category') }),
]);
export type Node = z.infer<typeof NodeSchema>;

export const EdgeSchema = z.object({
  id: z.string(),
  canvasId: z.string(),
  sourceId: z.string(),
  targetId: z.string(),
  type: EdgeKindEnum,
  derivedFrom: z.string().nullable(),
  metadata: z.unknown(),
  /** v0.3 — defaults to 'derived' for back-compat with v0.1/v0.2 payloads. */
  source: EdgeSourceEnum.default('derived'),
});
export type Edge = z.infer<typeof EdgeSchema>;

export const LayoutSchema = z.object({
  canvasId: z.string(),
  nodeId: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  pinned: z.boolean(),
});
export type Layout = z.infer<typeof LayoutSchema>;

export const PreferencesSchema = z.object({
  theme: z.enum(['system', 'dark', 'light']),
  sidebarCollapsed: z.boolean(),
  detailPaneOpen: z.boolean(),
});
export type Preferences = z.infer<typeof PreferencesSchema>;

export const RecentCanvasSchema = z.object({
  canvasId: z.string(),
  path: z.string(),
  label: z.string(),
  lastOpenedAt: z.string(),
});
export type RecentCanvas = z.infer<typeof RecentCanvasSchema>;

export const ScanRunResponseSchema = z.object({
  canvasId: z.string(),
  scannedAt: z.string(),
  nodeCount: z.number(),
  edgeCount: z.number(),
  durationMs: z.number(),
});
export type ScanRunResponse = z.infer<typeof ScanRunResponseSchema>;
