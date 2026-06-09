// crewmap — useKeyShortcut: standalone single-key shortcut (no mod required).
//
// Companion to useShortcut (which handles Cmd/Ctrl+X chords). useKeyShortcut
// fires on a bare key press — used for "?" (help overlay), arrow keys for
// canvas pan (forwarded to xyflow), and "Esc" outside modal contexts.
//
// Critical detail: we DON'T fire when the user is typing into an input/textarea/
// contenteditable. Otherwise typing "?" in the sidebar filter would open the
// help overlay.

import { useEffect } from 'react';

interface Options {
  /** When true, ignore the shortcut if focus is inside an input/textarea/contenteditable. */
  ignoreInInputs?: boolean;
  /** When true, allow the shortcut to fire even with Shift held (e.g. "?" = Shift+/). */
  allowShift?: boolean;
}

export function useKeyShortcut(
  key: string,
  handler: (e: KeyboardEvent) => void,
  options: Options = { ignoreInInputs: true, allowShift: true },
) {
  useEffect(() => {
    const ignoreInputs = options.ignoreInInputs ?? true;
    const allowShift = options.allowShift ?? true;

    function onKey(e: KeyboardEvent) {
      // Compare on `e.key` (the produced character) — for "?" this works
      // because the produced key is "?" even though the user pressed Shift+/.
      if (e.key !== key) return;
      // Modifier checks. Mod/Alt/Ctrl combos are reserved for useShortcut.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!allowShift && e.shiftKey) return;

      if (ignoreInputs && isEditableTarget(e.target)) return;

      e.preventDefault();
      handler(e);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [key, handler, options.ignoreInInputs, options.allowShift]);
}

function isEditableTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  const tag = t.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (t.isContentEditable) return true;
  return false;
}
