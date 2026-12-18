import {
  installMethodEngine,
  loadVerifiedMethodEngine,
} from "../src/lib/method-engine";

export const testMethodEngine = await loadVerifiedMethodEngine();

installMethodEngine(testMethodEngine);
