import { readFileSync } from "node:fs";

let cached: string | null = null;

/**
 * The official NFS-e logo of the DANFSe header (see `assets/README.md`), as a
 * data URL, so the page that goes to the PDF renderer carries it.
 */
export function nfseLogoDataUrl(): string {
  cached ??= `data:image/png;base64,${readFileSync(
    new URL("../assets/nfse-logo-horizontal.png", import.meta.url),
  ).toString("base64")}`;
  return cached;
}
