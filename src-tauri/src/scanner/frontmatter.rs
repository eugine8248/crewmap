// crewmap — frontmatter parser.
//
// Parses YAML frontmatter (between two `---` fences at the top of a .md file)
// into a serde_json::Value. Falls back to an empty object if no frontmatter
// found. Errors propagate as AppError::Yaml so commands can surface a parse
// failure to the UI.

use crate::error::AppError;
use std::fs;
use std::path::Path;

pub fn parse(path: &Path) -> Result<serde_json::Value, AppError> {
    let text = fs::read_to_string(path).map_err(|e| AppError::Yaml {
        path: path.display().to_string(),
        message: format!("read failed: {}", e),
    })?;

    parse_text(&text).map_err(|e| AppError::Yaml {
        path: path.display().to_string(),
        message: e,
    })
}

/// Parse frontmatter from a text blob. Returns the parsed JSON value (or
/// empty object if no frontmatter present).
pub fn parse_text(text: &str) -> Result<serde_json::Value, String> {
    let trimmed = text.trim_start_matches('\u{FEFF}'); // strip BOM if any

    if !trimmed.starts_with("---") {
        return Ok(serde_json::Value::Object(serde_json::Map::new()));
    }

    // Find the closing fence. The first 3 chars are the opening fence.
    let after_open = &trimmed[3..];
    // Skip the newline immediately after the opening fence.
    let after_open = after_open.trim_start_matches('\r').trim_start_matches('\n');

    // Look for a line that is exactly "---" (or "...") — the closing fence.
    let mut yaml_buf = String::new();
    let mut found_close = false;
    for line in after_open.split('\n') {
        let line_trimmed = line.trim_end_matches('\r');
        if line_trimmed == "---" || line_trimmed == "..." {
            found_close = true;
            break;
        }
        yaml_buf.push_str(line);
        yaml_buf.push('\n');
    }

    if !found_close {
        // No closing fence: treat as no frontmatter.
        return Ok(serde_json::Value::Object(serde_json::Map::new()));
    }

    if yaml_buf.trim().is_empty() {
        return Ok(serde_json::Value::Object(serde_json::Map::new()));
    }

    // Parse YAML → serde_json::Value via a two-step (yaml::Value → json::Value).
    let yaml_val: serde_yaml::Value =
        serde_yaml::from_str(&yaml_buf).map_err(|e| format!("yaml: {}", e))?;
    yaml_to_json(yaml_val).map_err(|e| format!("yaml→json: {}", e))
}

fn yaml_to_json(v: serde_yaml::Value) -> Result<serde_json::Value, String> {
    use serde_json::Value as J;
    use serde_yaml::Value as Y;
    Ok(match v {
        Y::Null => J::Null,
        Y::Bool(b) => J::Bool(b),
        Y::Number(n) => {
            if let Some(i) = n.as_i64() {
                J::Number(serde_json::Number::from(i))
            } else if let Some(f) = n.as_f64() {
                serde_json::Number::from_f64(f).map(J::Number).unwrap_or(J::Null)
            } else {
                J::Null
            }
        }
        Y::String(s) => J::String(s),
        Y::Sequence(seq) => {
            let mut out = Vec::with_capacity(seq.len());
            for item in seq {
                out.push(yaml_to_json(item)?);
            }
            J::Array(out)
        }
        Y::Mapping(map) => {
            let mut obj = serde_json::Map::new();
            for (k, v) in map {
                let key = match k {
                    Y::String(s) => s,
                    Y::Number(n) => n.to_string(),
                    Y::Bool(b) => b.to_string(),
                    _ => "_unknown_key".to_string(),
                };
                obj.insert(key, yaml_to_json(v)?);
            }
            J::Object(obj)
        }
        Y::Tagged(t) => yaml_to_json(t.value)?,
    })
}

/// Read the body of a markdown file (everything after the closing frontmatter
/// fence, or the whole file if no frontmatter).
pub fn read_body(path: &Path) -> Result<String, AppError> {
    let text = std::fs::read_to_string(path)?;
    let trimmed = text.trim_start_matches('\u{FEFF}');
    if !trimmed.starts_with("---") {
        return Ok(text);
    }
    // Skip past the closing fence.
    let after_open = &trimmed[3..];
    let after_open = after_open.trim_start_matches('\r').trim_start_matches('\n');
    if let Some(close_idx) = find_close_fence(after_open) {
        let body_start = close_idx + 3; // skip "---"
        let body = &after_open[body_start..];
        let body = body.trim_start_matches('\r').trim_start_matches('\n');
        Ok(body.to_string())
    } else {
        Ok(text)
    }
}

fn find_close_fence(s: &str) -> Option<usize> {
    let mut pos = 0;
    for line in s.split_inclusive('\n') {
        let line_trim_end = line.trim_end_matches(['\n', '\r']);
        if line_trim_end == "---" || line_trim_end == "..." {
            return Some(pos);
        }
        pos += line.len();
    }
    None
}
