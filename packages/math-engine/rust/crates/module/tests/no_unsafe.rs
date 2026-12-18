//! There is no `unsafe` anywhere in this workspace, and the build says so three
//! ways (README rule 11):
//!
//! - `unsafe_code = "forbid"` in `[workspace.lints.rust]`, inherited by every
//!   crate through `[lints] workspace = true`;
//! - `#![forbid(unsafe_code)]` at the root of every crate: each `lib.rs`,
//!   `main.rs`, `src/bin/*.rs`, `build.rs` and file of `tests/`, `benches/` and
//!   `examples/`;
//! - this test, which reads every `.rs` file of the workspace and fails on the
//!   keyword `unsafe` in code. The lint would catch the keyword too, but only in
//!   code that is compiled: a file behind a feature or a `cfg` that no build
//!   here selects would pass it. A comment, a documentation line and a string
//!   that say the word are not code and are not counted.
//!
//! The scan is a small lexer for Rust's comments, strings, raw strings, byte
//! strings, characters and lifetimes, with its own tests below, so that it does
//! not take a quoted `"unsafe"` for the keyword nor miss one after a lifetime.

#![forbid(unsafe_code)]
#![allow(
    clippy::arithmetic_side_effects,
    clippy::unwrap_used,
    reason = "test code: positions in a source text, and a missing file is a test failure"
)]

use std::fs;
use std::path::{Path, PathBuf};

/// The source with every comment replaced by a space and the inside of every
/// string and character literal removed (the quotes stay), so that what is
/// left is the code and nothing that merely mentions it.
fn code_of(source: &str) -> String {
    let chars: Vec<char> = source.chars().collect();
    let at = |index: usize| chars.get(index).copied();
    let mut out = String::new();
    let mut index = 0;
    while let Some(c) = at(index) {
        match c {
            '/' if at(index + 1) == Some('/') => {
                while at(index).is_some_and(|c| c != '\n') {
                    index += 1;
                }
            }
            '/' if at(index + 1) == Some('*') => {
                let mut depth = 1;
                index += 2;
                while depth > 0 && at(index).is_some() {
                    if at(index) == Some('/') && at(index + 1) == Some('*') {
                        depth += 1;
                        index += 2;
                    } else if at(index) == Some('*') && at(index + 1) == Some('/') {
                        depth -= 1;
                        index += 2;
                    } else {
                        index += 1;
                    }
                }
                out.push(' ');
            }
            '"' => {
                index = skip_string(&chars, index + 1);
                out.push_str("\"\"");
            }
            '\'' => {
                let escaped = at(index + 1) == Some('\\');
                let plain = at(index + 2) == Some('\'') && at(index + 1) != Some('\'');
                if escaped {
                    index += 2;
                    while at(index).is_some_and(|c| c != '\'') {
                        index += 1;
                    }
                    index += 1;
                    out.push_str("''");
                } else if plain {
                    index += 3;
                    out.push_str("''");
                } else {
                    out.push('\'');
                    index += 1;
                }
            }
            c if c.is_alphabetic() || c == '_' => {
                let start = index;
                while at(index).is_some_and(|c| c.is_alphanumeric() || c == '_') {
                    index += 1;
                }
                let word: String = chars.get(start..index).unwrap_or_default().iter().collect();
                let hashes = (0..).take_while(|n| at(index + n) == Some('#')).count();
                match (word.as_str(), at(index), at(index + hashes)) {
                    ("r" | "br" | "cr", _, Some('"')) => {
                        index = skip_raw_string(&chars, index + hashes + 1, hashes);
                        out.push_str("\"\"");
                    }
                    ("b" | "c", Some('"'), _) => {
                        index = skip_string(&chars, index + 1);
                        out.push_str("\"\"");
                    }
                    ("b", Some('\''), _) => {
                        index += 1;
                        while at(index).is_some_and(|c| c != '\'') {
                            index += if at(index) == Some('\\') { 2 } else { 1 };
                        }
                        index += 1;
                        out.push_str("''");
                    }
                    ("r", Some('#'), _)
                        if at(index + 1).is_some_and(|c| c.is_alphabetic() || c == '_') =>
                    {
                        index += 1;
                    }
                    _ => out.push_str(&word),
                }
            }
            c => {
                out.push(c);
                index += 1;
            }
        }
    }
    out
}

/// The index just past the closing quote of a string whose body starts at `index`.
fn skip_string(chars: &[char], mut index: usize) -> usize {
    while let Some(&c) = chars.get(index) {
        index += if c == '\\' { 2 } else { 1 };
        if c == '"' {
            break;
        }
    }
    index
}

/// The index just past the closing quote and hashes of a raw string whose body starts at `index`.
fn skip_raw_string(chars: &[char], mut index: usize, hashes: usize) -> usize {
    while index < chars.len() {
        if chars.get(index) == Some(&'"')
            && (1..=hashes).all(|n| chars.get(index + n) == Some(&'#'))
        {
            return index + 1 + hashes;
        }
        index += 1;
    }
    index
}

fn words(code: &str) -> Vec<&str> {
    code.split(|c: char| !(c.is_alphanumeric() || c == '_'))
        .filter(|word| !word.is_empty())
        .collect()
}

fn unsafe_lines(source: &str) -> Vec<usize> {
    let code = code_of(source);
    code.lines()
        .enumerate()
        .filter(|(_, line)| words(line).contains(&"unsafe"))
        .map(|(number, _)| number + 1)
        .collect()
}

fn forbids_unsafe_code(source: &str) -> bool {
    let compact: String = code_of(source)
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect();
    compact.contains("#![forbid(unsafe_code)]")
}

fn mentions_unsafe_code_lint_outside_forbid(source: &str) -> bool {
    let code = code_of(source);
    let is_word = |c: char| c.is_alphanumeric() || c == '_';
    code.match_indices("unsafe_code").any(|(at, name)| {
        let before = code[..at].chars().next_back();
        let after = code[at + name.len()..].chars().next();
        let alone = !before.is_some_and(is_word) && !after.is_some_and(is_word);
        let stripped: String = code[..at].chars().filter(|c| !c.is_whitespace()).collect();
        alone && !stripped.ends_with("forbid(")
    })
}

fn rust_files(directory: &Path, into: &mut Vec<PathBuf>) {
    let mut entries: Vec<PathBuf> = fs::read_dir(directory)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .collect();
    entries.sort();
    for path in entries {
        let name = path.file_name().unwrap().to_string_lossy().into_owned();
        if path.is_dir() {
            if !matches!(name.as_str(), "target" | ".git" | "node_modules") {
                rust_files(&path, into);
            }
        } else if path.extension().is_some_and(|extension| extension == "rs") {
            into.push(path);
        }
    }
}

fn workspace() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn toml_code(path: &Path) -> String {
    fs::read_to_string(path)
        .unwrap()
        .lines()
        .map(|line| line.split('#').next().unwrap_or("").trim().to_owned())
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

fn members(root: &Path) -> Vec<PathBuf> {
    let manifest = toml_code(&root.join("Cargo.toml"));
    let list = manifest
        .split("members")
        .nth(1)
        .and_then(|rest| rest.split('[').nth(1))
        .and_then(|rest| rest.split(']').next())
        .unwrap();
    list.split(',')
        .map(|entry| entry.trim().trim_matches('"'))
        .filter(|entry| !entry.is_empty())
        .map(|entry| root.join(entry))
        .collect()
}

#[test]
fn no_rust_file_of_the_workspace_has_unsafe_in_its_code() {
    let root = workspace();
    let mut files = Vec::new();
    rust_files(&root, &mut files);
    assert!(
        files.len() > 50,
        "found only {} files under {}",
        files.len(),
        root.display()
    );
    let mut offending = Vec::new();
    for file in &files {
        let source = fs::read_to_string(file).unwrap();
        for line in unsafe_lines(&source) {
            offending.push(format!(
                "{}:{line}",
                file.strip_prefix(&root).unwrap().display()
            ));
        }
        if mentions_unsafe_code_lint_outside_forbid(&source) {
            offending.push(format!(
                "{}: names the unsafe_code lint other than to forbid it",
                file.strip_prefix(&root).unwrap().display()
            ));
        }
    }
    assert!(
        offending.is_empty(),
        "unsafe code:\n  {}",
        offending.join("\n  ")
    );
}

#[test]
fn every_crate_root_forbids_unsafe_code() {
    let root = workspace();
    let mut checked = Vec::new();
    for member in members(&root) {
        let mut roots = Vec::new();
        for single in ["src/lib.rs", "src/main.rs", "build.rs"] {
            if member.join(single).is_file() {
                roots.push(member.join(single));
            }
        }
        for directory in ["src/bin", "tests", "benches", "examples"] {
            if member.join(directory).is_dir() {
                let mut found = Vec::new();
                rust_files(&member.join(directory), &mut found);
                roots.extend(
                    found
                        .into_iter()
                        .filter(|path| path.parent() == Some(member.join(directory).as_path())),
                );
            }
        }
        assert!(!roots.is_empty(), "no crate root in {}", member.display());
        for file in roots {
            assert!(
                forbids_unsafe_code(&fs::read_to_string(&file).unwrap()),
                "{} has no #![forbid(unsafe_code)]",
                file.strip_prefix(&root).unwrap().display()
            );
            checked.push(file);
        }
    }
    assert!(checked.len() >= 5, "checked only {checked:?}");
}

#[test]
fn the_workspace_forbids_unsafe_code_and_every_crate_inherits_it() {
    let root = workspace();
    let manifest = toml_code(&root.join("Cargo.toml"));
    let lints = manifest
        .split("[workspace.lints.rust]")
        .nth(1)
        .and_then(|rest| rest.split("\n[").next())
        .unwrap();
    assert!(
        lints
            .lines()
            .any(|line| line.replace(' ', "") == "unsafe_code=\"forbid\""),
        "[workspace.lints.rust] does not forbid unsafe_code:\n{lints}"
    );
    for member in members(&root) {
        let manifest = toml_code(&member.join("Cargo.toml"));
        assert!(
            manifest.contains("[lints]\nworkspace = true"),
            "{} does not inherit the workspace lints",
            member.display()
        );
    }
}

#[test]
fn the_scan_sees_the_keyword_in_code_and_only_there() {
    assert_eq!(unsafe_lines("fn f() { unsafe { g() } }"), [1]);
    assert_eq!(unsafe_lines("a\nb\nunsafe fn f() {}\n"), [3]);
    assert_eq!(
        unsafe_lines("#[unsafe(no_mangle)]\npub extern \"C\" fn f() {}"),
        [1]
    );
    assert_eq!(unsafe_lines("unsafe impl Send for T {}"), [1]);
    assert_eq!(unsafe_lines("fn f() { let r#unsafe = 1; }"), [1]);
    assert_eq!(
        unsafe_lines("/* a /* nested */ unsafe */ unsafe fn f() {}"),
        [1]
    );
    assert_eq!(unsafe_lines("let c = '\"'; unsafe { }"), [1]);
    assert_eq!(unsafe_lines("fn f<'a>(x: &'a u8) { unsafe { } }"), [1]);
    assert_eq!(unsafe_lines("let s = \"a \\\" unsafe\"; unsafe { }"), [1]);
    assert_eq!(
        unsafe_lines("let c = b'\\''; let d = '\\''; unsafe { }"),
        [1]
    );

    assert!(unsafe_lines("// unsafe\n/// unsafe { }\n//! unsafe\n").is_empty());
    assert!(unsafe_lines("/* unsafe */ /* /* unsafe */ unsafe */").is_empty());
    assert!(unsafe_lines("let s = \"unsafe { }\"; let t = \"multi\nunsafe\nline\";").is_empty());
    assert!(unsafe_lines("let s = r#\"an \"unsafe\" block\"#; let u = r\"unsafe\";").is_empty());
    assert!(unsafe_lines("let s = r##\"a \"# unsafe \"## ;").is_empty());
    assert!(
        unsafe_lines("let s = b\"unsafe\"; let t = br#\"unsafe\"#; let u = c\"unsafe\";")
            .is_empty()
    );
    assert!(unsafe_lines("let c = 'u'; let d = '\\u{75}';").is_empty());
    assert!(unsafe_lines("let name = \"unsafe_exponent\"; fn unsafe_code_is_fine() {}").is_empty());
    assert!(unsafe_lines("#![forbid(unsafe_code)]").is_empty());
}

#[test]
fn the_forbid_attribute_is_found_in_code_and_not_in_a_comment() {
    assert!(forbids_unsafe_code(
        "//! docs\n\n#![forbid(unsafe_code)]\nfn main() {}"
    ));
    assert!(forbids_unsafe_code("#![ forbid ( unsafe_code ) ]"));
    assert!(!forbids_unsafe_code(
        "// #![forbid(unsafe_code)]\nfn main() {}"
    ));
    assert!(!forbids_unsafe_code("/* #![forbid(unsafe_code)] */"));
    assert!(!forbids_unsafe_code("#![deny(unsafe_code)]"));
    assert!(!forbids_unsafe_code("let s = \"#![forbid(unsafe_code)]\";"));
    assert!(mentions_unsafe_code_lint_outside_forbid(
        "#![allow(unsafe_code)]"
    ));
    assert!(mentions_unsafe_code_lint_outside_forbid(
        "#[expect(unsafe_code, reason = \"x\")]"
    ));
    assert!(!mentions_unsafe_code_lint_outside_forbid(
        "#![forbid(unsafe_code)]"
    ));
    assert!(!mentions_unsafe_code_lint_outside_forbid(
        "// allow(unsafe_code)"
    ));
}
