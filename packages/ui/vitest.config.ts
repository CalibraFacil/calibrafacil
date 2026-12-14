import path from "node:path";
import { lingui } from "@lingui/vite-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    lingui({
      macroTransform: true,
      configPath: path.resolve(import.meta.dirname, "../../lingui.config.ts"),
    }),
  ],
  test: {
    setupFiles: ["./vitest.setup.ts"],
    testTimeout: 15_000,
  },
});
