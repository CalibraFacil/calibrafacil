import type { MethodEngine } from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";

export type { MethodEngine };

class MethodEngineStartupError extends Error {
  override readonly name = "MethodEngineStartupError";
}

export type LoadedMethodEngine = Awaited<ReturnType<typeof loadMathEngine>>;

function assertVerifiedMethodEngine<E extends MethodEngine>(engine: E): E {
  if (!engine.identity.verified) {
    throw new MethodEngineStartupError(
      `The calculation engine module ${engine.identity.moduleSha256} was loaded without checking its SHA-256; the API refuses to start on an unverified module`,
    );
  }
  return engine;
}

export async function loadVerifiedMethodEngine(): Promise<LoadedMethodEngine> {
  let engine: LoadedMethodEngine;
  try {
    engine = await loadMathEngine();
  } catch (error) {
    throw new MethodEngineStartupError(
      `The calculation engine module did not load: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  return assertVerifiedMethodEngine(engine);
}

let installed: MethodEngine | undefined;

export function installMethodEngine(engine: MethodEngine): void {
  installed = assertVerifiedMethodEngine(engine);
}

export function methodEngine(): MethodEngine {
  if (installed === undefined) {
    throw new MethodEngineStartupError(
      "The calculation engine was not loaded at start-up: createApiApp installs it",
    );
  }
  return installed;
}
