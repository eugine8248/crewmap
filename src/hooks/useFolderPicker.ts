// crewmap — useFolderPicker: convenience hook for the toolbar "Open" button.

import { useCallback } from 'react';
import { shell } from '../lib/shell';
import { useCanvasStore } from '../store/canvas';

export function useFolderPicker() {
  const openRoot = useCanvasStore((s) => s.openRoot);

  const pick = useCallback(async () => {
    const path = await shell.dialog.openFolder();
    if (!path) return;
    await openRoot(path);
  }, [openRoot]);

  return { pick };
}
