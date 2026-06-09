// crewmap — SidebarFilter: input box with platform-aware Cmd/Ctrl+F focus + Esc clear.

import { Search, X } from 'lucide-react';
import { useRef, useEffect, useState } from 'react';
import { useShortcut } from '../../hooks/useShortcut';

interface Props {
  value: string;
  onChange: (v: string) => void;
}

export function SidebarFilter({ value, onChange }: Props) {
  const ref = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);

  // allowInInputs:true so Ctrl+F still focuses the filter when the cursor is
  // already inside another input (lets the user re-target focus cheaply).
  useShortcut('mod+f', () => ref.current?.focus(), { allowInInputs: true });

  useEffect(() => {
    if (!focused) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onChange('');
        ref.current?.blur();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focused, onChange]);

  return (
    <div
      className="flex items-center gap-1.5 px-2 py-1 mx-2 my-1.5 rounded text-xs"
      style={{
        background: 'var(--cc-bg, #1d1c1a)',
        border: `1px solid var(--cc-border-soft, #2a2926)`,
      }}
    >
      <Search size={11} className="text-text-muted" />
      <input
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Filter…"
        className="bg-transparent outline-none flex-1 text-text placeholder:text-text-muted"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="text-text-muted hover:text-text"
          title="Clear"
        >
          <X size={11} />
        </button>
      )}
    </div>
  );
}
