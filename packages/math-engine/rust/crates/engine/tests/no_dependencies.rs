//! SPEC.md, principle 4: no third-party code in the engine. The manifest of
//! this crate may list dependencies for its tests only.

#![forbid(unsafe_code)]

use std::fs;
use std::path::Path;

#[test]
fn the_engine_has_no_dependencies() -> Result<(), String> {
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR")).join("Cargo.toml");
    let text = fs::read_to_string(&manifest).map_err(|error| error.to_string())?;
    let mut section = String::new();
    let mut found = Vec::new();
    for line in text.lines() {
        let line = line.trim();
        if line.starts_with('[') {
            section = line.to_owned();
            continue;
        }
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let shipped = section == "[dependencies]"
            || section == "[build-dependencies]"
            || (section.starts_with("[target.") && !section.contains("dev-dependencies"));
        if shipped {
            found.push(format!("{section} {line}"));
        }
    }
    if found.is_empty() {
        Ok(())
    } else {
        Err(format!(
            "the engine must ship no dependency, found: {found:?}"
        ))
    }
}
