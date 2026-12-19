import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";
import { contentSecurityPolicyForApi } from "../../packages/config/src/content-security-policy";

import tanstackRouter from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { lingui } from "@lingui/vite-plugin";
import viteTsConfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";

const keyPath = path.resolve(__dirname, "./certs/localhost+1-key.pem");
const certPath = path.resolve(__dirname, "./certs/localhost+1.pem");
const useHttpsInDev = process.env.VITE_DEV_HTTPS === "true";
const httpsConfig =
  fs.existsSync(keyPath) && fs.existsSync(certPath) && useHttpsInDev
    ? {
        key: fs.readFileSync(keyPath),
        cert: fs.readFileSync(certPath),
      }
    : undefined;

export default defineConfig({
  test: {
    globalSetup: ["./vitest.global-setup.js"],
    setupFiles: ["./vitest.setup.ts"],
    testTimeout: 15_000,
  },
  server: {
    host: true,
    port: Number(process.env.PORTAL_DEV_PORT ?? 5174),
    allowedHosts: (process.env.VITE_DEV_ALLOWED_HOSTS ?? "")
      .split(",")
      .map((host) => host.trim())
      .filter(Boolean),
    https: httpsConfig,
    proxy: {
      "/api": {
        target: process.env.DEV_API_ORIGIN ?? "http://localhost:3000",
        secure: false,
      },
    },
  },
  optimizeDeps: {
    exclude: ["better-auth"],
  },
  plugins: [
    contentSecurityPolicyForApi(),
    viteTsConfigPaths({
      projects: ["./tsconfig.json"],
    }),
    tailwindcss(),
    tanstackRouter({
      autoCodeSplitting: true,
    }),
    viteReact(),
    lingui({
      macroTransform: true,
      configPath: path.resolve(__dirname, "../../lingui.config.ts"),
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "vendor-ui-utils",
              test: /\/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(?:clsx|tailwind-merge|class-variance-authority)\//,
              priority: 60,
            },
            {
              name: "vendor-react",
              test: /\/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(?:react|react-dom|scheduler)\//,
              priority: 50,
            },
            { name: "vendor-motion", test: /\/motion\//, priority: 40 },
            {
              name: "vendor-charts",
              test: /\/recharts\/|\/d3-/,
              includeDependenciesRecursively: false,
              priority: 30,
            },
          ],
        },
      },
    },
  },
});
