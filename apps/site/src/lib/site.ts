import { t } from "@lingui/core/macro";

import { homePath, pageLocale } from "@/i18n";

import { version } from "../../../../package.json";

export const REPOSITORY_URL = "https://github.com/CalibraFacil/calibrafacil";

export const RELEASE = version;

export const RELEASE_URL = `${REPOSITORY_URL}/releases/tag/v${version}`;

const BLOB_URL = `${REPOSITORY_URL}/blob/main`;

export const CONTRIBUTING_URL = `${BLOB_URL}/CONTRIBUTING.md`;
export const DEPLOYMENT_URL = `${BLOB_URL}/DEPLOYMENT.md`;
export const SECURITY_URL = `${BLOB_URL}/SECURITY.md`;
export const LICENSE_URL = `${BLOB_URL}/LICENSE`;

export const CODESPACES_URL = REPOSITORY_URL.replace(
  "https://github.com/",
  "https://codespaces.new/",
);

export const DOCS_URL = "/docs/";

export function docsUrl(): string {
  return pageLocale() === "pt-BR" ? DOCS_URL : "/docs/en/";
}

export const VALIDATION_URL = `${REPOSITORY_URL}/tree/main/validation/math-engine`;

export function runLocallyUrl(): string {
  return `${homePath()}#rodar`;
}

export function runLocallyLabel(): string {
  return t`Instalar no seu servidor`;
}
