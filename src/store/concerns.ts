// crewmap — concerns store (v0.5).
//
// Loads concerns.md from the agents-root + parses it into typed entries the
// ConcernsView panel can filter/group. Cached per canvas; reloaded on demand.
//
// Parser scope: the file format is loose markdown ("## YYYY-MM-DD — Phase"
// then "### Phase: X — specialist: Y" then "- **Concern:** ..." etc). We
// extract phase + specialist + concern text + raised-at timestamp where we
// can; for entries that don't match the structure we fall back to a "raw"
// row that just shows the markdown.

import { create } from 'zustand';
import { shell } from '../lib/shell';

export interface ConcernEntry {
  /** Phase (e.g. "Discovery", "Build/v0.4", "Architecture-Gate"). */
  phase: string;
  /** Specialist (e.g. "pm", "qa", "cybersec", "backend"). */
  specialist: string;
  /** The concern body text (markdown, may include bullets). */
  text: string;
  /** ISO timestamp if we found one ("2026-05-21T17:32Z"). */
  raisedAt: string | null;
  /** Severity / status hints inferred from the text ("STRUCTURAL-CONCERN", "Resolved"). */
  tags: string[];
  /** Cycle group label ("v0.4 cycle" / "Architecture cycle") if found. */
  cycle: string | null;
}

interface ConcernsState {
  /** True while a load is in flight. */
  loading: boolean;
  /** Last error message (raw IPC failure or parse warn). */
  error: string | null;
  /** Resolved file path (whether or not the file existed). */
  resolvedPath: string | null;
  /** True iff the file existed at the resolved path. */
  found: boolean;
  /** Raw markdown if loaded; null if the file didn't exist. */
  raw: string | null;
  /** Parsed entries. */
  entries: ConcernEntry[];
  /** mtime as rfc3339, if known. */
  mtime: string | null;

  load: (canvasId: string) => Promise<void>;
  reset: () => void;
}

export const useConcernsStore = create<ConcernsState>((set) => ({
  loading: false,
  error: null,
  resolvedPath: null,
  found: false,
  raw: null,
  entries: [],
  mtime: null,

  async load(canvasId: string) {
    set({ loading: true, error: null });
    try {
      const res = await shell.concerns.read(canvasId);
      const raw = res.content;
      const entries = raw ? parseConcernsMarkdown(raw) : [];
      set({
        loading: false,
        resolvedPath: res.path,
        found: res.found,
        raw,
        entries,
        mtime: res.mtime ?? null,
      });
    } catch (e) {
      set({ loading: false, error: String(e) });
    }
  },

  reset() {
    set({
      loading: false,
      error: null,
      resolvedPath: null,
      found: false,
      raw: null,
      entries: [],
      mtime: null,
    });
  },
}));

// ---------------------------------------------------------------------------
// Parser — loose markdown → ConcernEntry[].
//
// We tolerate variation. The canonical shape (from crewmap's own concerns.md,
// which is the de-facto schema spec for the project) is:
//
//   ## YYYY-MM-DD — <Cycle label>
//
//   ### Phase: <Phase> — specialist: <Specialist>
//   - **Concern:** <body...>
//   - **Mitigation:** <body...>
//   - **Raised:** <ISO timestamp>
//
// Entries that don't match the section pattern get bundled into a "raw"
// fallback so the user can still see them in the panel.
// ---------------------------------------------------------------------------

function parseConcernsMarkdown(md: string): ConcernEntry[] {
  const lines = md.split(/\r?\n/);
  const entries: ConcernEntry[] = [];

  let currentCycle: string | null = null;
  let currentPhase = '';
  let currentSpecialist = '';
  let currentBody: string[] = [];
  let currentRaisedAt: string | null = null;
  let currentTags: string[] = [];
  let inEntry = false;

  function flush() {
    if (!inEntry) return;
    const text = currentBody.join('\n').trim();
    if (text.length === 0 && !currentRaisedAt) {
      // No actual content — skip.
      inEntry = false;
      currentBody = [];
      currentRaisedAt = null;
      currentTags = [];
      return;
    }
    entries.push({
      phase: currentPhase || 'unknown',
      specialist: currentSpecialist || 'unknown',
      text,
      raisedAt: currentRaisedAt,
      tags: currentTags,
      cycle: currentCycle,
    });
    inEntry = false;
    currentBody = [];
    currentRaisedAt = null;
    currentTags = [];
  }

  // We extract ISO/loose-date timestamps from any of:
  //   - **Raised:** 2026-05-21T16:00Z
  //   - **Raised + resolved:** 2026-05-21T20:30Z
  //   - **Raised:** 2026-05-21T15:30Z
  const raisedRe = /^\s*-\s*\*\*Raised(?:\s*\+\s*resolved)?:\*\*\s*(.+?)\s*$/i;
  const concernRe = /^\s*-\s*\*\*Concern:\*\*\s*(.*)$/i;
  const resolvedRe = /^\s*-\s*\*\*Resolved.*?:\*\*\s*(.*)$/i;
  const mitigationRe = /^\s*-\s*\*\*Mitigation:\*\*\s*(.*)$/i;
  const phaseHeaderRe = /^###\s+(?:Phase:)?\s*(.+?)\s*(?:—|--|-)\s*specialist:\s*(.+?)\s*$/i;
  const cycleHeaderRe = /^##\s+(.+?)\s*$/;

  for (const line of lines) {
    const cycleMatch = line.match(cycleHeaderRe);
    if (cycleMatch) {
      flush();
      currentCycle = cycleMatch[1].trim();
      continue;
    }
    const phaseMatch = line.match(phaseHeaderRe);
    if (phaseMatch) {
      flush();
      currentPhase = phaseMatch[1].trim();
      currentSpecialist = phaseMatch[2].trim();
      inEntry = true;
      continue;
    }
    if (!inEntry) continue;

    const cm = line.match(concernRe);
    if (cm) {
      // Detect a [STRUCTURAL-CONCERN] tag for filtering.
      if (/\[STRUCTURAL-CONCERN\]/i.test(line)) {
        currentTags.push('STRUCTURAL-CONCERN');
      }
      currentBody.push(cm[1]);
      continue;
    }
    const rm = line.match(resolvedRe);
    if (rm) {
      currentTags.push('Resolved');
      currentBody.push(`Resolved: ${rm[1]}`);
      continue;
    }
    const mm = line.match(mitigationRe);
    if (mm) {
      currentBody.push(`Mitigation: ${mm[1]}`);
      continue;
    }
    const tm = line.match(raisedRe);
    if (tm) {
      currentRaisedAt = tm[1].trim();
      continue;
    }
    // Continuation: include the line in the body if it's a list-item or
    // a non-blank continuation.
    if (line.trim().length > 0 && (line.startsWith('-') || line.startsWith('  '))) {
      currentBody.push(line.trim());
    }
  }
  flush();
  return entries;
}
