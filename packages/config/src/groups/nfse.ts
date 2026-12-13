import { defineGroup, example, url } from "../define";

export const nfseGroup = defineGroup({
  name: "nfse",
  title: "NFS-e (national system)",
  intro: [
    "Normally unset: the addresses of the national NFS-e API (Sefin Nacional) are built in.",
    "They were derived from the official documentation addresses, so set one of these if",
    "the national system answers elsewhere; each laboratory configures everything else in",
    "Configurações → NFS-e. The server needs outbound HTTPS to these hosts.",
  ],
  vars: {
    productionUrl: url({
      env: "NFSE_NATIONAL_PRODUCTION_URL",
      description:
        "Overrides the base URL of the national NFS-e API in production (default https://sefin.nfse.gov.br/v2).",
      example: example.commented(""),
    }),
    restrictedUrl: url({
      env: "NFSE_NATIONAL_RESTRICTED_URL",
      description:
        "Overrides the base URL of the national NFS-e API in produção restrita, the test environment (default https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional).",
      example: example.commented(""),
    }),
  },
});
