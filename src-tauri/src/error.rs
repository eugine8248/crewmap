// crewmap — application error type.
//
// Per Tauri idiom §4: never unwrap() in a command. Every fallible path uses
// Result<T, AppError>; commands map .map_err(|e| e.to_string()) at the IPC
// boundary so the client receives a serializable string.

use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("filesystem: {0}")]
    Fs(#[from] std::io::Error),

    #[error("yaml parse at {path}: {message}")]
    Yaml { path: String, message: String },

    #[error("database: {0}")]
    Db(#[from] rusqlite::Error),

    #[error("path not found: {0}")]
    PathNotFound(String),

    #[error("permission denied: {0}")]
    PermissionDenied(String),

    #[error("not an agents-root (no .claude/, builders/, etc.): {0}")]
    NotAnAgentsRoot(String),

    #[error("walk error: {0}")]
    Walk(String),

    #[error("invalid argument: {0}")]
    InvalidArg(String),

    #[error("other: {0}")]
    Other(String),
}

impl From<walkdir::Error> for AppError {
    fn from(e: walkdir::Error) -> Self {
        AppError::Walk(e.to_string())
    }
}

impl From<serde_json::Error> for AppError {
    fn from(e: serde_json::Error) -> Self {
        AppError::Other(format!("json: {}", e))
    }
}
