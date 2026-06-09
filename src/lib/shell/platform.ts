// crewmap — platform abstraction.
//
// THE ONLY PLACE isMac / isWindows / isLinux ever appears in the renderer.
// Components consult `shell.platform.isMac()` etc. — they never inspect
// `navigator.userAgent` or call `@tauri-apps/api/os` directly.

let cachedPlatform: 'mac' | 'win' | 'linux' | 'unknown' | null = null;

function detect(): 'mac' | 'win' | 'linux' | 'unknown' {
  if (cachedPlatform) return cachedPlatform;
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('mac') || ua.includes('darwin')) cachedPlatform = 'mac';
  else if (ua.includes('win')) cachedPlatform = 'win';
  else if (ua.includes('linux')) cachedPlatform = 'linux';
  else cachedPlatform = 'unknown';
  return cachedPlatform;
}

export function isMac(): boolean {
  return detect() === 'mac';
}
export function isWindows(): boolean {
  return detect() === 'win';
}
export function isLinux(): boolean {
  return detect() === 'linux';
}

/** Returns 'dark' or 'light' from the OS preference. */
export function themePreference(): 'dark' | 'light' {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

/** Subscribe to OS theme changes. Returns unsubscribe. */
export function onThemeChange(cb: (theme: 'dark' | 'light') => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = (e: MediaQueryListEvent) => cb(e.matches ? 'dark' : 'light');
  mql.addEventListener('change', handler);
  return () => mql.removeEventListener('change', handler);
}

/** Platform-aware modifier key label for UI hints. */
export function modKeyLabel(): string {
  return isMac() ? '⌘' : 'Ctrl';
}
