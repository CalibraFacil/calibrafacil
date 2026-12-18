import { builtinModules } from "node:module";
import { defineConfig } from "vite";

const nodeBuiltins = builtinModules.flatMap((name) => [name, `node:${name}`]);

export default defineConfig({
  define: {
    "import.meta.url": "__bundleFileUrl",
  },
  esbuild: {
    jsx: "automatic",
    jsxImportSource: "react",
  },
  build: {
    emptyOutDir: true,
    lib: {
      entry: "src/bin.ts",
      formats: ["cjs"],
      fileName: () => "server.cjs",
    },
    outDir: "dist",
    rollupOptions: {
      output: {
        banner:
          'const __bundleFileUrl = require("node:url").pathToFileURL(__filename).href;',
      },
      external: [
        ...nodeBuiltins,
        "better-sqlite3",
        "usb",
        "serialport",
        "@serialport/bindings-cpp",
      ],
    },
    sourcemap: true,
    target: "node20",
  },
});
