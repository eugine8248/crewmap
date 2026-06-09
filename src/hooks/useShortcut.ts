// crewmap — useShortcut: platform-aware keyboard shortcut hook.
//
// Pass a string like "mod+o" or "mod+r" — "mod" resolves to Cmd on macOS,
// Ctrl elsewhere. Per architecture: branching lives in `shell.platform`.
//
// v0.5: added input-aware suppression. Browser inputs (text fields, etc.)
// typically expect Ctrl+Z / Ctrl+A to act on the field contents, not on the
// canvas — so we don't fire mod-shortcuts when focus is inside an editable
// control. Pass `allowInInputs: true` to override (used by mod+f focus-filter
// which intentionally targets the filter input).

import { useEffect } from 'react';
import { shell } from '../lib/shell';

interface Options {
  /** When true, the shortcut fires even when focus is in an input/textarea/contenteditable. */
  allowInInputs?: boolean;
}

export function useShortcut(
  combo: string,
  handler: (e: KeyboardEvent) => void,
  options: Options = {},
) {
  useEffect(() => {
    const allowInInputs = options.allowInInputs ?? false;
    const parts = combo.toLowerCase().split('+').map((p) => p.trim());
    const wantsMod = parts.includes('mod');
    const wantsShift = parts.includes('shift');
    const wantsAlt = parts.includes('alt');
    const key = parts[parts.length - 1];

    function onKey(e: KeyboardEvent) {
      const isMac = shell.platform.isMac();
      const modPressed = isMac ? e.metaKey : e.ctrlKey;
      if (wantsMod !== modPressed) return;
      if (wantsShift !== e.shiftKey) return;
      if (wantsAlt !== e.altKey) return;
      if (e.key.toLowerCase() !== key) return;

      // Avoid hijacking text-field shortcuts (Ctrl+A select-all, Ctrl+Z undo
      // text edits, Ctrl+F browser find) when the user is typing.
      if (!allowInInputs && isEditableTarget(e.target)) return;

      e.preventDefault();
      handler(e);
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [combo, handler, options.allowInInputs]);
}

function isEditableTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  const tag = t.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (t.isContentEditable) return true;
  return false;
}
