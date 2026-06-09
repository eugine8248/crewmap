// crewmap — FolderPickerEmptyState (v0.5 polished).
//
// The welcome screen shown when no agents-root is open. v0.5 expands this
// from a single button into a friendlier welcome with a value-prop blurb +
// "what crewmap detects" hint + Recent list.
//
// Pure-presentational: no Tauri imports, no IPC except shell.workspace.listRecent.

import { FolderOpen, Folder, Layers, GitBranch, Activity, Keyboard } from 'lucide-react';
import { useFolderPicker } from '../../hooks/useFolderPicker';
import { shell } from '../../lib/shell';
import { useEffect, useState } from 'react';
import type { RecentCanvas } from '../../lib/schemas';
import { useCanvasStore } from '../../store/canvas';

export function FolderPickerEmptyState() {
  const { pick } = useFolderPicker();
  const openRoot = useCanvasStore((s) => s.openRoot);
  const [recent, setRecent] = useState<RecentCanvas[]>([]);

  useEffect(() => {
    shell.workspace
      .listRecent()
      .then(setRecent)
      .catch(() => setRecent([]));
  }, []);

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-y-auto py-8">
      <div
        className="rounded-xl pointer-events-auto"
        style={{
          background: 'var(--cc-panel, #252420)',
          border: `1px solid var(--cc-border, #3a3936)`,
          width: 480,
          maxWidth: '92vw',
        }}
      >
        {/* Hero */}
        <div className="px-6 pt-6 pb-4 border-b border-border-soft text-center">
          <Folder
            size={40}
            className="inline-block mb-2"
            style={{ color: 'var(--cc-accent, #d97757)' }}
          />
          <div className="text-xl font-semibold text-text mb-1">Welcome to crewmap</div>
          <p className="text-xs text-text-muted leading-relaxed max-w-sm mx-auto">
            The canvas for Claude Code agents. Point crewmap at a folder containing your{' '}
            <code className="text-text">builders/</code>,{' '}
            <code className="text-text">quality/</code>,{' '}
            <code className="text-text">research/</code>, or other agent
            directories — it renders the whole stack as a live wiring diagram.
          </p>
        </div>

        {/* CTA */}
        <div className="px-6 py-4 border-b border-border-soft text-center">
          <button
            type="button"
            onClick={pick}
            className="inline-flex items-center gap-2 px-5 py-2 rounded text-sm font-medium"
            style={{
              background: 'var(--cc-accent, #d97757)',
              color: '#1d1c1a',
            }}
          >
            <FolderOpen size={14} />
            Choose folder
          </button>
          <div className="mt-2 text-[10px] text-text-muted">
            Or drop a folder onto this window
          </div>
        </div>

        {/* What crewmap detects */}
        <div className="px-6 py-4 border-b border-border-soft">
          <div className="text-[10px] uppercase tracking-wider text-text-muted mb-2">
            What crewmap detects
          </div>
          <ul className="space-y-1.5 text-xs text-text">
            <li className="flex items-start gap-2">
              <Layers size={12} className="mt-0.5 text-text-muted flex-shrink-0" />
              <span>
                <strong>PMs and specialists</strong> — every <code>skill.md</code>{' '}
                under <code>builders/</code> / <code>quality/</code> / etc.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <GitBranch size={12} className="mt-0.5 text-text-muted flex-shrink-0" />
              <span>
                <strong>Edges</strong> — containment + dispatch + escalation from
                folder layout + frontmatter
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Activity size={12} className="mt-0.5 text-text-muted flex-shrink-0" />
              <span>
                <strong>Live status</strong> — pulled from{' '}
                <code>session-registry.yaml</code> at the root
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Keyboard size={12} className="mt-0.5 text-text-muted flex-shrink-0" />
              <span>
                Press <kbd className="px-1 rounded bg-border-soft font-mono text-[10px]">?</kbd>{' '}
                anytime for keyboard shortcuts
              </span>
            </li>
          </ul>
        </div>

        {/* Recent */}
        {recent.length > 0 && (
          <div className="px-6 py-4">
            <div className="text-[10px] uppercase tracking-wider text-text-muted mb-2">
              Recent
            </div>
            <div className="space-y-1">
              {recent.slice(0, 5).map((r) => (
                <button
                  key={r.canvasId}
                  type="button"
                  onClick={() => openRoot(r.path)}
                  className="block w-full text-left px-2 py-1.5 text-xs text-text hover:bg-border-soft rounded"
                  title={r.path}
                >
                  <div className="font-medium">{r.label}</div>
                  <div className="text-text-muted text-[10px] truncate font-mono">{r.path}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
