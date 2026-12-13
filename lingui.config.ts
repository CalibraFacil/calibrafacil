import { defineConfig } from "@lingui/cli";
import { formatter } from "@lingui/format-po";

/**
 * Lingui catalogs of the browser apps and the public site
 * (docs/architecture/i18n.md).
 *
 * pt-BR is the source locale: the pt-BR text in the code is the message, its
 * hash is the ID, and `en`, `fr-CA` and `es` are translations of it. A
 * message a catalog has not translated yet falls back to pt-BR.
 *
 * One catalog per package, so `@calibra-facil/ui` is translated once for both
 * apps: each app loads its own catalog, ui's and the shared vocabulary's
 * (`packages/i18n`). `pnpm i18n:extract` refreshes them all.
 */
const tests = ["**/*.test.*", "**/*.spec.*", "**/*.e2e.*", "**/*.stack.*"];

export default defineConfig({
  sourceLocale: "pt-BR",
  locales: ["pt-BR", "en", "fr-CA", "es"],
  fallbackLocales: { default: "pt-BR" },
  orderBy: "message",
  // <Trans> and useLingui read the one global i18n, so no I18nProvider is
  // needed (packages/i18n/src/trans.tsx).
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
