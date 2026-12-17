//! Port of `src/parser/`: wave-syntax, next wave.

pub mod ast;
pub mod identifiers;
pub mod options;
#[allow(
    clippy::module_inception,
    reason = "the file mirrors src/parser/parser.ts"
)]
pub mod parser;
pub mod tokenizer;
pub mod validate;
