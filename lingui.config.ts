import { defineConfig } from "@lingui/cli";
import { formatter } from "@lingui/format-po";

const tests = ["**/*.test.*", "**/*.spec.*", "**/*.e2e.*", "**/*.stack.*"];

export default defineConfig({
  sourceLocale: "pt-BR",
  locales: ["pt-BR", "en", "fr-CA", "es"],
  fallbackLocales: { default: "pt-BR" },
  orderBy: "message",
  runtimeConfigModule: {
    Trans: ["@calibra-facil/i18n/trans", "Trans"],
    useLingui: ["@calibra-facil/i18n/trans", "useLingui"],
  },
  format: formatter({ lineNumbers: false }),
  catalogs: [
    {
      path: "<rootDir>/packages/i18n/src/locales/{locale}",
      include: ["<rootDir>/packages/i18n/src"],
      exclude: tests,
    },
    {
      path: "<rootDir>/packages/ui/src/locales/{locale}",
      include: ["<rootDir>/packages/ui/src"],
      exclude: tests,
    },
    {
      path: "<rootDir>/apps/web/src/locales/{locale}",
      include: ["<rootDir>/apps/web/src"],
      exclude: [...tests, "**/routeTree.gen.ts"],
    },
    {
      path: "<rootDir>/apps/portal/src/locales/{locale}",
      include: ["<rootDir>/apps/portal/src"],
      exclude: [...tests, "**/routeTree.gen.ts"],
    },
    {
      path: "<rootDir>/apps/site/src/locales/{locale}",
      include: ["<rootDir>/apps/site/src"],
      exclude: tests,
    },
  ],
});
