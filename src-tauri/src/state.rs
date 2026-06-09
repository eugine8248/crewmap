// crewmap — Tauri-managed app state.
//
// Per Tauri idiom §1e: Mutex wrapping is OUR responsibility. We use
// parking_lot::Mutex (faster than std, no poisoning).
//
// Per Tauri idiom §4: never hold a MutexGuard across .await. Commands grab
// the lock, perform the synchronous work, drop the guard before any await.
//
// v0.2: added a watcher session slot. At most one watcher runs at a time
// (the one bound to the currently-open canvas).

use crate::commands::monitor::MonitorSession;
use crate::commands::watcher::WatcherSession;
use parking_lot::Mutex;
use rusqlite::Connection;

pub struct AppState {
    pub db: Mutex<Connection>,
    pub watcher: Mutex<Option<WatcherSession>>,
    /// v0.6 — live-monitor session (tail-watcher on ~/.claude/projects/).
    pub monitor: Mutex<Option<MonitorSession>>,
}
