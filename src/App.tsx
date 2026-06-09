// crewmap — app root.
//
// v0.1 has a single window so the App is just MainWindow + the ThemeProvider
// wrapper. Routing infrastructure (react-router) added in v0.2 when the
// Preferences modal lives at a path.
//
// v0.2 — subscribes to file-watcher events once at boot. The watcher itself
// is started inside `useCanvasStore.openRoot()` (so it's only running when
// a canvas is open).

import { ThemeProvider } from '@crewmap/canvas-core';
import { MainWindow } from './windows/MainWindow';
import { useTheme } from './hooks/useTheme';
import { useEffect } from 'react';
import { shell } from './lib/shell';
import {
  subscribeWatcherEvents,
  unsubscribeWatcherEvents,
} from './store/canvas';
import {
  subscribeMonitorEvents,
  unsubscribeMonitorEvents,
} from './store/monitor';

export function App() {
  const { resolved } = useTheme();

  // Boot: load persisted preferences + subscribe to watcher events. Both
  // are non-fatal — the store has sensible defaults and the canvas still
  // renders without watcher subscriptions (Ctrl+R refresh still works).
  useEffect(() => {
    shell.preferences.get().catch(() => {
      /* boot resilience: log to console only */
    });

    let cancelled = false;
    subscribeWatcherEvents().catch((e) => {
      if (cancelled) return;
      // eslint-disable-next-line no-console
      console.warn('[crewmap] failed to subscribe to watcher events:', e);
    });
    subscribeMonitorEvents().catch((e) => {
      if (cancelled) return;
      // eslint-disable-next-line no-console
      console.warn('[crewmap] failed to subscribe to monitor events:', e);
    });

    return () => {
      cancelled = true;
      void unsubscribeWatcherEvents();
      void unsubscribeMonitorEvents();
    };
  }, []);

  return (
    <ThemeProvider theme={resolved}>
      <MainWindow />
    </ThemeProvider>
  );
}
