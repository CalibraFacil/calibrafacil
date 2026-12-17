import { join } from "node:path";
import { defineConfig } from "vitest/config";
import { RECORD_PATHS, recordRedirectPlugin } from "./plugin.js";

export default defineConfig({
  root: RECORD_PATHS.packageRoot,
  plugins: [recordRedirectPlugin()],
  test: {
    environment: "node",
    include: ["src/**/*.spec.ts"],
    setupFiles: [join(RECORD_PATHS.recordDir, "setup.ts")],
  },
});
