import { choice, defineGroup, example, url } from "../define";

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
    simplesFields: choice({
      env: "NFSE_DPS_SIMPLES_FIELDS",
      values: ["auto", "on", "off"],
      default: "auto",
      tolerant: true,
      description:
        "Whether the DPS of an ME/EPP carries regApIBSCBSSN and cAtvSN, the Simples fields of NT 009 Release 4: auto sends them from 2026-12-24 (the published release date), on and off force it while the national schema has not caught up.",
      example: example.commented("auto"),
    }),
    emptyIbsCbsGroup: choice({
      env: "NFSE_DPS_EMPTY_IBSCBS_GROUP",
      values: ["auto", "on", "off"],
      default: "auto",
      tolerant: true,
      description:
        "Whether a class taxed in full (CST 000) declares an empty gIBSCBS, which the NT 009 rules ask for: auto follows NFSE_DPS_SIMPLES_FIELDS, on and off force it.",
      example: example.commented("auto"),
    }),
  },
});
