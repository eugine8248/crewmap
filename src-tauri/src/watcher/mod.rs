// crewmap — file watcher (v0.2).
//
// Framework-agnostic: takes a Path + a callback, debounces events from the
// `notify` crate via `notify-debouncer-mini` (200 ms coalesce window), and
// classifies each path into either:
//
//   1. SessionRegistryChanged — `session-registry.yaml` at the agents-root.
//   2. SkillFileChanged       — any `*.md` change under the watched tree
//                               (excluding the skip-walk dirs scanner already
//                               ignores: node_modules, .git, target, etc.).
//   3. OtherIgnored           — events that don't match anything we surface.
//
// The Tauri command layer (`commands/watcher.rs`) consumes these events and
// `emit`s them to the renderer:
//
//   watcher:session-registry-changed → re-fetch status map
//   watcher:skill-file-changed       → re-fetch the affected node(s)
//
// Per backend-design.md (`watcher/debounce.rs`) we keep coalescing inside the
// debouncer itself; this module is the classifier on top.

use notify::RecursiveMode;
use notify_debouncer_mini::{
    new_debouncer, notify::Result as NotifyResult, DebounceEventResult, Debouncer,
};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Receiver};
use std::time::Duration;

/// Skip-walk directories — mirror of the scanner walker's filter_entry list.
/// Any path with one of these components is silently dropped.
const SKIP_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    "target",
    "dist",
    "build",
    ".next",
    ".turbo",
    "_vendor",
    "vendor",
];

/// Coalesce window — 200ms per architecture-report.md + backend-design.md.
pub const DEBOUNCE_MS: u64 = 200;

/// Filename for the live-status registry crewmap watches at the agents-root.
const SESSION_REGISTRY_FILE: &str = "session-registry.yaml";

/// Classified watcher event. `OtherIgnored` is the catch-all for non-md /
/// non-yaml hits or events inside skip dirs.
#[derive(Debug, Clone)]
pub enum WatchEvent {
    SessionRegistryChanged,
    SkillFileChanged { file_path: PathBuf },
    OtherIgnored,
}

/// Owns the debouncer + receiver. Dropping this stops the watch.
pub struct WatcherHandle {
    _debouncer: Debouncer<notify::RecommendedWatcher>,
    pub rx: Receiver<DebounceEventResult>,
    pub root: PathBuf,
}

/// Start watching `root` recursively. Caller drains `rx` on its own thread.
pub fn start(root: &Path) -> NotifyResult<WatcherHandle> {
    let (tx, rx) = channel::<DebounceEventResult>();

    let mut debouncer = new_debouncer(Duration::from_millis(DEBOUNCE_MS), move |res| {
        let _ = tx.send(res);
    })?;

    debouncer.watcher().watch(root, RecursiveMode::Recursive)?;

    Ok(WatcherHandle {
        _debouncer: debouncer,
        rx,
        root: root.to_path_buf(),
    })
}

/// Classify a single path that the debouncer surfaced. Pure — no IO.
///
/// The `root` is the agents-root crewmap is watching; it's how we recognise
/// `<root>/session-registry.yaml` vs a nested file.
pub fn classify(root: &Path, path: &Path) -> WatchEvent {
    // 1. Skip-dir filter — any component matching SKIP_DIRS is ignored.
    if path
        .components()
        .any(|c| SKIP_DIRS.contains(&c.as_os_str().to_string_lossy().as_ref()))
    {
        return WatchEvent::OtherIgnored;
    }

    // 2. session-registry.yaml at the agents-root.
    if path.file_name().map(|n| n.eq_ignore_ascii_case(SESSION_REGISTRY_FILE)).unwrap_or(false) {
        // Anywhere under root is fine — common pattern is exact root match but
        // editors may write to a sibling temp file; we still surface and let
        // the renderer re-fetch the status map.
        if path.starts_with(root) {
            return WatchEvent::SessionRegistryChanged;
        }
    }

    // 3. *.md files (case-insensitive).
    if let Some(ext) = path.extension() {
        if ext.eq_ignore_ascii_case("md") {
            return WatchEvent::SkillFileChanged {
                file_path: path.to_path_buf(),
            };
        }
    }

    WatchEvent::OtherIgnored
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn session_registry_at_root_is_classified() {
        let root = PathBuf::from("/agents");
        let path = root.join("session-registry.yaml");
        assert!(matches!(
            classify(&root, &path),
            WatchEvent::SessionRegistryChanged
        ));
    }

    #[test]
    fn md_file_is_skill_change() {
        let root = PathBuf::from("/agents");
        let path = root.join("builders/website-builder-pm/pm/skill.md");
        match classify(&root, &path) {
            WatchEvent::SkillFileChanged { file_path } => assert_eq!(file_path, path),
            other => panic!("expected SkillFileChanged, got {:?}", other),
        }
    }

    #[test]
    fn node_modules_is_ignored() {
        let root = PathBuf::from("/agents");
        let path = root.join("node_modules/foo/skill.md");
        assert!(matches!(
            classify(&root, &path),
            WatchEvent::OtherIgnored
        ));
    }

    #[test]
    fn vendor_is_ignored() {
        let root = PathBuf::from("/agents");
        let path = root.join("_vendor/coreyhaines/foo.md");
        assert!(matches!(
            classify(&root, &path),
            WatchEvent::OtherIgnored
        ));
    }

    #[test]
    fn yaml_other_than_session_registry_is_ignored() {
        let root = PathBuf::from("/agents");
        let path = root.join("some/other/config.yaml");
        assert!(matches!(
            classify(&root, &path),
            WatchEvent::OtherIgnored
        ));
    }
}
