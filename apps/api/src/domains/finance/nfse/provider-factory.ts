import { readNfseConfig } from "@calibra-facil/config";
import {
  createNationalNfseProvider,
  type NfseCredential,
  type NfseProvider,
} from "@calibra-facil/nfse";

/**
 * The issuing service a laboratory's NFS-e goes through. Today always the
 * national system; an aggregator adapter would be chosen here, per unit. The
 * specs replace this module with a fake provider.
 */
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
