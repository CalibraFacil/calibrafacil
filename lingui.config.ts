import { defineConfig } from "@lingui/cli";
import { formatter } from "@lingui/format-po";
import {
  FALLBACK_LOCALES,
  LOCALES,
  SOURCE_LOCALE,
} from "./packages/i18n/src/locales";

const tests = ["**/*.test.*", "**/*.spec.*", "**/*.e2e.*", "**/*.stack.*"];

export default defineConfig({
  sourceLocale: SOURCE_LOCALE,
  locales: [...LOCALES],
  fallbackLocales: {
    ...Object.fromEntries(
      Object.entries(FALLBACK_LOCALES)
        .filter(([, chain]) => chain.length > 0)
        .map(([locale, chain]) => [locale, [...chain]]),
    ),
    default: SOURCE_LOCALE,
  },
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
      path: "<rootDir>/packages/email/src/locales/{locale}",
      include: ["<rootDir>/packages/email/src/messages.generated.ts"],
      exclude: tests,
    },
    {
      path: "<rootDir>/apps/site/src/locales/{locale}",
      include: ["<rootDir>/apps/site/src"],
      exclude: tests,
    },
  ],
});
