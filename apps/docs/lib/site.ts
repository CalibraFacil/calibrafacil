import type { Lang } from "./i18n.ts";

// Path the docs are served under (next.config.ts basePath): the project site
// publishes them at calibrafacil.com/docs.
export const docsBasePath = "/docs";

// Public URLs of the documentation and the project site. Forks that host their
// own copy override them at build time.
export const site = {
  name: "CalibraFácil",
  productUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "https://calibrafacil.com",
  docsUrl: process.env.NEXT_PUBLIC_DOCS_URL ?? "https://calibrafacil.com/docs",
  repositoryUrl: "https://github.com/CalibraFacil/calibrafacil",
};

/** What the documentation is called and says about itself, per language. */
export const siteText: Record<
  Lang,
  { docsName: string; description: string; ogLocale: string }
> = {
  "pt-BR": {
    docsName: "Documentação CalibraFácil",
    description:
      "Documentação do CalibraFácil, software de código aberto para laboratórios de calibração — GUM, certificados ISO/IEC 17025.",
    ogLocale: "pt_BR",
  },
  en: {
    docsName: "CalibraFácil documentation",
    description:
      "Documentation for CalibraFácil, open-source software for calibration laboratories — GUM uncertainty, ISO/IEC 17025 certificates.",
    ogLocale: "en_US",
  },
};

// The two sections of the docs for people who run and change the code: the
// search dialog points at them when nothing matches.
export const selfHostingPath = "/auto-hospedagem/inicio-rapido";
export const developmentPath = "/desenvolvimento/arquitetura";
