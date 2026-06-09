// crewmap — DispatchActions (v0.4).
//
// Action button row for the DetailPane. Shown only for PM nodes (dispatch /
// pause / resume / kill are PM-level concepts; specialists run inside a PM's
// session). Buttons are conditional on current status:
//
//   - Fire    — always shown (re-dispatch is allowed; the new terminal will
//                open and the user can replace the prompt or close the old
//                window).
//   - Pause   — shown only when status === 'running'.
//   - Resume  — shown only when status === 'paused'.
//   - Kill    — shown when status ∈ {'running','paused'}. Marks the PM as
//                'failed' in session-registry.yaml. (The actual claude-code
//                process is owned by the terminal window; the user closes
//                that to fully terminate; crewmap just records intent.)
//
// All four buttons go through `shell.dispatch.*` — never invoke directly.

import { Play, Pause, RotateCcw, X, Send } from 'lucide-react';
import type { Node, NodeStatus } from '../../lib/schemas';
import { useDispatchStore } from '../../store/dispatch';
import clsx from 'clsx';

interface Props {
  node: Extract<Node, { type: 'pm' }>;
}

export function DispatchActions({ node }: Props) {
  const fire = useDispatchStore((s) => s.fire);
  const updateStatus = useDispatchStore((s) => s.updateStatus);
  const inFlight = useDispatchStore((s) => s.inFlight[node.id]);

  const promptHint = extractPromptHint(node);
  const disabled = !!inFlight;

  return (
    <div className="px-3 py-2 border-b border-border-soft flex flex-wrap gap-1.5">
      <ActionButton
        icon={<Send size={12} />}
        label="Fire"
        title="Open a new terminal with Claude Code queued for this PM"
        onClick={() => void fire(node.id, promptHint)}
        disabled={disabled}
        loading={inFlight?.kind === 'fire'}
        emphasis
      />
      <ActionButton
        icon={<Pause size={12} />}
        label="Pause"
        title="Mark this PM as paused in session-registry.yaml"
        onClick={() => void updateStatus(node.id, 'paused')}
        disabled={disabled || !canPause(node.status)}
        loading={inFlight?.kind === 'status' && node.status === 'running'}
      />
      <ActionButton
        icon={<Play size={12} />}
        label="Resume"
        title="Mark this PM as running in session-registry.yaml"
        onClick={() => void updateStatus(node.id, 'running')}
        disabled={disabled || !canResume(node.status)}
        loading={inFlight?.kind === 'status' && node.status === 'paused'}
      />
      <ActionButton
        icon={<X size={12} />}
        label="Kill"
        title="Mark this PM as failed (the terminal window stays open; close it to actually stop the session)"
        onClick={() => void updateStatus(node.id, 'failed')}
        disabled={disabled || !canKill(node.status)}
        danger
      />
      {/* Idle-only convenience reset (a way out of failed/done back to idle). */}
      {(node.status === 'failed' || node.status === 'done') && (
        <ActionButton
          icon={<RotateCcw size={12} />}
          label="Reset"
          title="Reset status to idle (does not touch skill.md)"
          onClick={() => void updateStatus(node.id, 'idle')}
          disabled={disabled}
        />
      )}
    </div>
  );
}

function canPause(s: NodeStatus): boolean {
  return s === 'running';
}
function canResume(s: NodeStatus): boolean {
  return s === 'paused';
}
function canKill(s: NodeStatus): boolean {
  return s === 'running' || s === 'paused';
}

/**
 * Pull a short prompt hint from the PM's frontmatter description / name.
 * Capped at ~400 chars so the terminal launcher gets something concise.
 */
function extractPromptHint(node: Extract<Node, { type: 'pm' }>): string {
  const fm = node.frontmatter as Record<string, unknown> | null;
  let hint = '';
  if (fm && typeof fm === 'object' && !Array.isArray(fm)) {
    const desc = fm.description;
    if (typeof desc === 'string' && desc.trim().length > 0) {
      hint = desc.trim();
    }
  }
  if (!hint) {
    hint = `Read your skill.md for ${node.name} and report ready.`;
  }
  // Cap defensively — Rust also caps at 800.
  return hint.length > 400 ? hint.slice(0, 400) : hint;
}

interface ActionBtnProps {
  icon: React.ReactNode;
  label: string;
  title: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  /** Primary visual treatment (Fire). */
  emphasis?: boolean;
  /** Red treatment (Kill). */
  danger?: boolean;
}

function ActionButton({
  icon,
  label,
  title,
  onClick,
  disabled = false,
  loading = false,
  emphasis = false,
  danger = false,
}: ActionBtnProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={clsx(
        'inline-flex items-center gap-1.5 px-2 py-1 text-xs rounded border transition-colors',
        disabled && 'opacity-40 cursor-not-allowed',
        !disabled && !emphasis && !danger && 'text-text hover:bg-border-soft border-border-soft',
        !disabled && emphasis && 'text-text border-accent hover:bg-accent/10',
        !disabled && danger && 'text-status-failed border-status-failed hover:bg-status-failed/10',
      )}
      style={
        emphasis
          ? { borderColor: 'var(--cc-accent, #d97757)' }
          : danger
          ? { borderColor: 'var(--cc-status-failed, #c25450)', color: 'var(--cc-status-failed, #c25450)' }
          : undefined
      }
    >
      <span className={clsx(loading && 'animate-spin')}>{icon}</span>
      {label}
    </button>
  );
}
