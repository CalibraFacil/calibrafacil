/** The features beyond the engine's WebAssembly set that a module's bytes use (wasm-features.mjs). */
export function forbiddenFeatures(bytes: Uint8Array): Array<[string, string]>;
