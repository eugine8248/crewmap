// crewmap — shell abstraction surface.
//
// This is the ONLY thing UI/business code imports for shell access.
// Components NEVER import `@tauri-apps/*` directly. Swapping Tauri→Electron
// would mean re-implementing only this layer.
//
// Per `architecture-report.md § Shell-API abstractions`:
// - dialog, workspace, scan, nodes, edges, layout, os, preferences,
//   watcher (v0.2 stub), platform, menu (v0.2 stub).

import * as dialogMod from './dialog';
import * as workspaceMod from './workspace';
import * as scanMod from './scan';
import * as nodesMod from './nodes';
import * as edgesMod from './edges';
import * as layoutMod from './layout';
import * as osMod from './os';
import * as preferencesMod from './preferences';
import * as platformMod from './platform';
import * as watcherMod from './watcher';
import * as dispatchMod from './dispatch';
import * as concernsMod from './concerns';
import * as monitorMod from './monitor';

export const shell = {
  dialog: dialogMod,
  workspace: workspaceMod,
  scan: scanMod,
  nodes: nodesMod,
  edges: edgesMod,
  layout: layoutMod,
  /**
   * OS shell — opens files/folders in their default handler.
   * Renamed from `shell.shell.*` to `shell.os.*` (per frontend-design.md note).
   */
  os: osMod,
  preferences: preferencesMod,
  platform: platformMod,
  /**
   * v0.2 — file watcher. Live status pulse + node refresh on external edits.
   * Caller starts after openRoot completes and stops on canvas close.
   */
  watcher: watcherMod,
  /**
   * v0.4 — dispatch actions. Fire a new terminal with claude-code pre-loaded
   * for a PM (Path B) + update a PM's status in session-registry.yaml.
   * WRITE-surface limited to session-registry.yaml (skill.md stays read-only).
   */
  dispatch: dispatchMod,
  /**
   * v0.5 — read agents-root concerns.md for the in-app ConcernsView panel.
   * READ-only: just reads `<root>/.agent-context/concerns.md` and returns
   * text (size-capped, path-guarded).
   */
  concerns: concernsMod,
  /**
   * v0.6 — live monitor: read Claude Code's per-session JSONLs from
   * ~/.claude/projects/, map active sessions to canvas nodes, return
   * status colors (green/yellow/red/gray). METADATA ONLY — body content
   * never crosses this boundary (see src-tauri/src/monitor/mod.rs).
   */
  monitor: monitorMod,
};

// Convenience re-exports for the most common types.
export type {
  Node,
  Edge,
  Layout,
  Preferences,
  RecentCanvas,
  ScanRunResponse,
  NodeKind,
  NodeStatus,
  EdgeKind,
} from '../schemas';
