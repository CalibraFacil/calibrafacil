import { readOriginsConfig } from "@calibra-facil/config";

export function resolveTrustedAppUrl() {
  return readOriginsConfig().appBaseUrl;
}
