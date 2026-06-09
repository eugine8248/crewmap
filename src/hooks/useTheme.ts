// crewmap — useTheme: OS theme + preference resolution.

import { useEffect } from 'react';
import { useThemeStore } from '../store/theme';
import { shell } from '../lib/shell';

export function useTheme() {
  const preference = useThemeStore((s) => s.preference);
  const osTheme = useThemeStore((s) => s.osTheme);
  const setOsTheme = useThemeStore((s) => s.setOsTheme);

  useEffect(() => {
    setOsTheme(shell.platform.themePreference());
    const unsub = shell.platform.onThemeChange((t) => setOsTheme(t));
    return unsub;
  }, [setOsTheme]);

  const resolved = preference === 'system' ? osTheme : (preference as 'dark' | 'light');
  return { resolved, preference, osTheme };
}
