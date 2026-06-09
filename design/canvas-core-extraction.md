# canvas-core Extraction Plan

**Date:** 2026-05-21
**Phase:** Design
**Specialists:** frontend (lead) + PM (cross-product coordination)
**Status:** PLAN ONLY in this cycle — extraction is a Build-cycle prerequisite task

This document specifies the API surface of `@crewmap/canvas-core` and the framedeck-side refactor required to extract it. It does NOT touch framedeck code in this cycle. Per the user's brief: *"READ-ONLY on framedeck source for canvas-core extraction planning."*

---

## Goals

1. Crewmap consumes canvas primitives via a published private npm package.
2. Framedeck imports the SAME primitives from the SAME package (no fork, no copy-paste).
3. The extraction surface is *minimal* — only primitives crewmap unambiguously needs. Anything framedeck-specific stays in framedeck.
4. After extraction, framedeck still ships green with no behavior change.

---

## Package shape

```
canvas-core/                              ← own git repo, OR a sibling folder published with npm/bun
├── package.json
│   ├── name: "@crewmap/canvas-core"
│   ├── version: 0.1.0
│   ├── main: dist/index.cjs
│   ├── module: dist/index.mjs
│   ├── types: dist/index.d.ts
│   ├── peerDependencies:
│   │   ├── react: ^18
│   │   ├── react-dom: ^18
│   │   └── @xyflow/react: ^12
│   └── private: true                     ← initially; publish OSS once crewmap launches
├── src/
│   ├── index.ts                          ← public API
│   ├── Canvas.tsx                        ← xyflow root wrapper with pan/zoom + theme tokens
│   ├── BaseNode.tsx                      ← geometry + selection ring + drag + NodeResizer slot
│   ├── Frame.tsx                         ← Blender-style colored group frame
│   ├── EdgeWithLabel.tsx                 ← arrow with optional hover label
│   ├── layout/
│   │   ├── forceDirected.ts
│   │   └── byCategory.ts
│   ├── theme/
│   │   ├── tokens.ts                     ← CSS vars consumers can override
│   │   └── ThemeProvider.tsx
│   └── yjs/
│       └── adapter.ts                    ← Yjs sync adapter (optional, OFF by default)
└── tsconfig.json
```

---

## Public API (what gets exported from `src/index.ts`)

```ts
// Components
export { Canvas } from './Canvas';
export { BaseNode } from './BaseNode';              // geometry-only wrapper — NOT framedeck's BoardNode-typed BaseNode
export { Frame } from './Frame';
export { EdgeWithLabel } from './EdgeWithLabel';
export { ThemeProvider } from './theme/ThemeProvider';

// xyflow re-exports (so consumers don't dual-import)
export { MiniMap, Controls, useReactFlow, Position, Handle } from '@xyflow/react';

// Layout helpers
export { layoutForceDirected } from './layout/forceDirected';
export { layoutByCategory } from './layout/byCategory';

// Yjs adapter (optional)
export { createYjsAdapter } from './yjs/adapter';

// Types
export type { CanvasProps, BaseNodeProps, FrameProps, EdgeWithLabelProps, LayoutNode, LayoutResult } from './types';
```

### What does NOT get exported (stays in framedeck)

- `CardContent` / `FrameContent` / `LabelContent` — these are framedeck-data-type-specific (BoardNode shape)
- `useMobileGestures` — currently mobile-touch logic specific to framedeck UX
- `PdfViewerOverlay`, `MediaPlayer`, `VoiceRecorder`, `KanbanView`, `TableView`, `TakesView`, `NarrationsTab`, `MembersTab`, `GuestLinksTab`, `AnalyticsTab` — all framedeck-creative-app-specific
- `useLiveCursors` (LiveCursors.tsx) — framedeck multi-user feature; the underlying Yjs adapter IS extracted, but framedeck-specific cursor render stays

### Key API decision — `BaseNode` is geometry-only

framedeck's current `BaseNode.tsx` is tightly coupled to `BoardNode` typed payloads. We extract a STRIPPED-DOWN `BaseNode` that:
- Accepts an arbitrary `data` prop (no type assumption)
- Renders selection ring, drag handles, NodeResizer slot, connection-handles slot
- Delegates ALL content rendering to a `children` prop or a `renderContent` callback prop

Then framedeck's `BaseNode.tsx` becomes:

```tsx
// In framedeck-app:
import { BaseNode as CanvasBaseNode } from '@crewmap/canvas-core';

export default function FramedeckBaseNode(props: NodeProps) {
  const d = props.data as BoardNodeData;
  return (
    <CanvasBaseNode {...props}>
      {d.node.type === 'card'  && <CardContent  ... />}
      {d.node.type === 'frame' && <FrameContent ... />}
      {d.node.type === 'label' && <LabelContent ... />}
    </CanvasBaseNode>
  );
}
```

Crewmap's `CrewmapBaseNode.tsx` is symmetrically thin:

```tsx
import { BaseNode as CanvasBaseNode } from '@crewmap/canvas-core';

export function CrewmapBaseNode(props: NodeProps<{node: Node}>) {
  const { node } = props.data;
  return (
    <CanvasBaseNode {...props}>
      {node.type === 'pm'         && <PmContent node={node} />}
      {node.type === 'specialist' && <SpecialistContent node={node} />}
      {node.type === 'routine'    && <RoutineContent node={node} />}
      {node.type === 'spec'       && <SpecContent node={node} />}
    </CanvasBaseNode>
  );
}
```

**This is the polymorphic+modular pattern made portable.** The cross-cutting concerns (selection visual, drag, resize) live ONCE in canvas-core. Per-product per-type content is the only thing each product owns.

---

## Framedeck refactor steps (Build-cycle prerequisite)

These run in the NEXT cycle, NOT this one:

1. **Create `@crewmap/canvas-core` package** (sibling folder OR own repo — see distribution decision below).
2. **Lift Canvas root + ThemeProvider** from framedeck `client/src/components/board/` into canvas-core.
3. **Strip BaseNode** to geometry-only; move type-content rendering out.
4. **Lift Frame primitive** (the Blender-style colored frame from `FrameContent.tsx`'s outer-shell logic only — palette derivation stays in framedeck).
5. **Lift EdgeWithLabel** if framedeck has one (verify in framedeck source).
6. **Lift Yjs adapter** if cleanly separable from framedeck's awareness logic.
7. **Lift layout helpers** if framedeck has any (force-directed grouping etc.).
8. **Build canvas-core** (`tsc` + bundler — tsup or unbuild for dual ESM/CJS).
9. **Update framedeck client** to import from `@crewmap/canvas-core`.
10. **Run framedeck full test suite + manual smoke** — verify no behavior regression.
11. **Publish canvas-core privately** (bun publish to private registry OR file: link to local sibling folder for now).
12. **Crewmap consumes canvas-core** as a new dependency.

Estimated effort: **~1 week** (per Discovery §5). PM will gate this against framedeck's session-snapshot to confirm framedeck is between cycles (don't extract during active framedeck Build).

---

## Distribution decision (locked at Architecture Report)

**Two options, recommendation: option B**

| | Option A: monorepo | Option B: separate repos + private npm |
|---|---|---|
| **Layout** | `/projects/crewmap-monorepo/{canvas-core, crewmap-app, framedeck-app}` with workspaces | crewmap stays in its own repo, framedeck stays in its own repo, canvas-core has its own repo |
| **Dev velocity** | Faster — change canvas-core + see it in both apps immediately via workspace symlinks | Slower — publish a version, bump consumers |
| **Coupling risk** | Higher — easy to slip framedeck-specific code into canvas-core | Lower — package boundary enforces discipline |
| **Framedeck disruption** | Framedeck's git history would need migrating — high risk | Framedeck stays untouched, only adds a dep |
| **CI/release** | Single CI handling all three | Independent — each ships when ready |

**Recommendation: separate repos.** Discovery §5 said "Private npm scope initially, with the option to make it OSS once Crewmap launches." Separate repos reinforce the "wrap third-party APIs behind your own interfaces" principle by giving canvas-core a hard package boundary. Framedeck's working tree stays clean (no rewrite of its repo structure).

During Build, while iterating, use **`bun link`** or `file:../canvas-core` references in `package.json` for fast inner-loop. Publish to a private registry (or even just GitHub Packages via the user's GH account) for stable consumption.

---

## Risk register

| Risk | Mitigation |
|---|---|
| Extraction takes > 1 week, blocks crewmap Build start | Time-boxed: if not green by day 7, fall back to copy-paste primitives into crewmap (technical debt, file a refactor task for v0.2) |
| Framedeck behavior regression after refactor | Manual smoke test of all framedeck cycles' golden flows before merging the refactor PR |
| canvas-core API churn during crewmap Build | Lock the public API at the end of the extraction sub-cycle; any API change requires a version bump + reviewer signoff |
| Yjs adapter is harder to extract than framedeck's tight cursor coupling implies | If extraction is messy, leave Yjs adapter in framedeck for now — crewmap doesn't need it in v0.1 anyway (yjs is OFF) |

---

## HANDOFF-STATE: DONE

This document is the spec for the next-cycle extraction task. PM references it from `architecture-report.md` § "canvas-core extraction" and from `ARCHITECTURE.md`.
