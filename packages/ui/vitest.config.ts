import path from "node:path";
import { lingui } from "@lingui/vite-plugin";
import { defineConfig } from "vitest/config";

// Component specs opt into jsdom with a `@vitest-environment jsdom` docblock;
// the rest (class-token maps, the scroll-tap guard) run in plain node.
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
