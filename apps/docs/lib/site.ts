import type { Lang } from "./i18n.ts";

export const docsBasePath = "/docs";

export const site = {
  name: "CalibraFácil",
  productUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "https://calibrafacil.com",
  docsUrl: process.env.NEXT_PUBLIC_DOCS_URL ?? "https://calibrafacil.com/docs",
  repositoryUrl: "https://github.com/CalibraFacil/calibrafacil",
};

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

export const selfHostingPath = "/auto-hospedagem/inicio-rapido";
export const developmentPath = "/desenvolvimento/arquitetura";
