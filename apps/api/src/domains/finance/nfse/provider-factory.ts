import { readNfseConfig } from "@calibra-facil/config";
import {
  createNationalNfseProvider,
  type NfseCredential,
  type NfseProvider,
} from "@calibra-facil/nfse";

export function nfseProviderFor(credential: NfseCredential): NfseProvider {
  const config = readNfseConfig();
  return createNationalNfseProvider({
    credential,
    baseUrls: {
      ...(config.productionUrl ? { production: config.productionUrl } : {}),
      ...(config.restrictedUrl
        ? { restricted_production: config.restrictedUrl }
        : {}),
    },
  });
}
