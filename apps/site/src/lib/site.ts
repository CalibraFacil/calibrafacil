import { t } from "@lingui/core/macro";

import { homePath, pageLocale } from "@/i18n";

// Every link the site makes into the project. The repository is the product
// here: the docs, the guides and the community all live on GitHub.
export const REPOSITORY_URL = "https://github.com/CalibraFacil/calibrafacil";

const BLOB_URL = `${REPOSITORY_URL}/blob/main`;

export const CONTRIBUTING_URL = `${BLOB_URL}/CONTRIBUTING.md`;
export const DEPLOYMENT_URL = `${BLOB_URL}/DEPLOYMENT.md`;
export const SECURITY_URL = `${BLOB_URL}/SECURITY.md`;
export const LICENSE_URL = `${BLOB_URL}/LICENSE`;

// The README's "Open in GitHub Codespaces" route: the dev container
// (.devcontainer/) installs everything and seeds the demo laboratory.
export const CODESPACES_URL = REPOSITORY_URL.replace(
  "https://github.com/",
  "https://codespaces.new/",
);

// User documentation: apps/docs, built into this site at /docs
// (scripts/build-docs.mjs), pt-BR at /docs/ and English at /docs/en/.
export const DOCS_URL = "/docs/";

/** The docs in the page's language: pt-BR, else English (the docs have no
    French or Spanish yet). */
export function docsUrl(): string {
  return pageLocale() === "pt-BR" ? DOCS_URL : "/docs/en/";
}

// Validation dossiers of the uncertainty engine, one per released version.
export const VALIDATION_URL = `${REPOSITORY_URL}/tree/main/validation/math-engine`;

/** In-page anchor of the "install and run it yourself" section. */
export function runLocallyUrl(): string {
  return `${homePath()}#rodar`;
}

/** The one label every link to the install section uses. */
export function runLocallyLabel(): string {
  return t`Instalar no seu servidor`;
}
