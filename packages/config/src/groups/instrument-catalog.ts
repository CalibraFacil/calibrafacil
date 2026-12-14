import { defineGroup, example, flag, integer, text } from "../define";

export const DEFAULT_INSTRUMENT_CATALOG_USER_AGENT =
  "Mozilla/5.0 (compatible; pam-catalog-reader)";

export const instrumentCatalogGroup = defineGroup({
  name: "instrumentCatalog",
  title: "Instrument catalog (Inmetro model approvals)",
  intro: [
    "The catalog of manufacturers and models starts from the Inmetro pages shipped with the",
    "code. The weekly reading of Inmetro's legislation search (class PAM) is off unless",
    "INSTRUMENT_CATALOG_SYNC=true; new models then wait for a reviewer in",
    "Configurações > Fabricantes e modelos.",
  ],
  vars: {
    syncEnabled: flag({
      env: "INSTRUMENT_CATALOG_SYNC",
      description:
        "true turns on the weekly reading of Inmetro's model approvals (Monday 02:00 UTC). Off by default: nothing is fetched from inmetro.gov.br.",
      default: false,
      tolerant: true,
      example: example.commented("false"),
    }),
    userAgent: text({
      env: "INSTRUMENT_CATALOG_USER_AGENT",
      description:
        "User-Agent the weekly reading sends to inmetro.gov.br. Name your installation and a contact if you want the site to know who reads.",
      default: DEFAULT_INSTRUMENT_CATALOG_USER_AGENT,
      example: example.commented(DEFAULT_INSTRUMENT_CATALOG_USER_AGENT),
    }),
    pagesPerList: integer({
      env: "INSTRUMENT_CATALOG_SYNC_PAGES",
      description:
        "Result pages (ten acts each) the weekly reading reads per instrument list, for new acts and again for older ones not read yet.",
      min: 1,
      max: 50,
      default: 5,
      tolerant: true,
      example: example.commented("5"),
    }),
    pdfsPerRun: integer({
      env: "INSTRUMENT_CATALOG_SYNC_PDFS",
      description:
        "Act PDFs the weekly reading downloads per run (brand, models and the plate table).",
      min: 0,
      max: 200,
      default: 20,
      tolerant: true,
      example: example.commented("20"),
    }),
    pauseMs: integer({
      env: "INSTRUMENT_CATALOG_SYNC_PAUSE_MS",
      description: "Pause between two requests to inmetro.gov.br.",
      min: 500,
      default: 2_000,
      tolerant: true,
      hidden: true,
    }),
    reviewOrganizationId: text({
      env: "INSTRUMENT_CATALOG_REVIEW_ORGANIZATION_ID",
      description:
        "Organization id whose administrators accept or refuse the models the weekly reading brings. Unset: the administrators of the only laboratory, when the installation has one.",
      example: example.commented(""),
    }),
  },
});
