import { createApiApp } from "./app";
import { loadVerifiedMethodEngine } from "./lib/method-engine";

const app = createApiApp({ methodEngine: await loadVerifiedMethodEngine() });

export type AppType = typeof app;
export default app;
