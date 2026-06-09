// crewmap — theme store.

import { create } from 'zustand';

export type ThemePref = 'system' | 'dark' | 'light';

interface ThemeState {
  preference: ThemePref;
  osTheme: 'dark' | 'light';
  setPreference: (p: ThemePref) => void;
  setOsTheme: (t: 'dark' | 'light') => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  preference: 'system',
  osTheme: 'dark',
  setPreference(p) {
    set({ preference: p });
  },
  setOsTheme(t) {
    set({ osTheme: t });
  },
}));
