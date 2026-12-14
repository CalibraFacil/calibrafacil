import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.spec.ts", "test/integration/*.spec.ts"],
    exclude: ["**/node_modules/**", "**/*.int.spec.ts"],
    coverage: {
      provider: "v8",
      include: [
        "src/domains/**/*.ts",
        "src/lib/**/*.ts",
        "src/middleware/**/*.ts",
        "src/server/**/*.ts",
      ],
      exclude: ["**/*.spec.ts", "**/types.ts"],
    },
    setupFiles: ["./test/setup.ts"],
  },
});
