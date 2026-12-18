// The module's bytes for a host that cannot read a file (a browser bundle, a
// Worker, an edge runtime): the build writes bytes.generated.ts, the module as
// base64 (about a third larger than the module itself), and this decodes it.
//
//   import { instantiate } from "./engine.ts";
//   import { moduleBytes } from "./bytes.ts";
//   const engine = instantiate(moduleBytes());
//
// bytes.generated.ts is derived from the sources, ignored by git and made by
// `pnpm wasm:build`; a host with a file system reads calibra_math_engine.wasm.
// `instantiate` checks these bytes against the digest in digest.generated.ts,
// which is committed with the pin, so a stale or altered bytes.generated.ts is
// refused rather than run.

import { WASM_BASE64 } from "./bytes.generated.ts";

/** The module's bytes: a new array on every call, so a caller cannot alter the next one's. */
export function moduleBytes(): Uint8Array {
  const binary = atob(WASM_BASE64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
