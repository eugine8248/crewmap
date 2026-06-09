// crewmap — Tauri IPC commands.
//
// Per Tauri idiom §1d: invoke for request/response, emit for streaming.
// Per Tauri idiom §2: every payload uses #[serde(rename_all = "camelCase")].
// Per Tauri idiom §4: never unwrap() in a command — Result<T, String> at the boundary.

pub mod concerns;
pub mod dispatch;
pub mod edge;
pub mod layout;
pub mod monitor;
pub mod node;
pub mod preferences;
pub mod scan;
pub mod shell_ext;
pub mod watcher;
pub mod workspace;
