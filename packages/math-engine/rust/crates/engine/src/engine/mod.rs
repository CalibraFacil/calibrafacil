//! Port of `src/engine/`: the part the syntax wave writes, the engine's options.
//! (The engine itself, `create.ts`, is next wave's.)

#[cfg(feature = "wave-formula")]
pub mod create;
pub mod options;
