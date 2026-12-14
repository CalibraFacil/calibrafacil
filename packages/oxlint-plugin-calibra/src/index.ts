import noApiImportInFrontend from "./rules/no-api-import-in-frontend.ts";
import noCalibrationJobUpdateOutsideOwner from "./rules/no-calibration-job-update-outside-owner.ts";
import noJobAuditInsertOutsideOwner from "./rules/no-job-audit-insert-outside-owner.ts";
import noRawLocaleFormatting from "./rules/no-raw-locale-formatting.ts";
import noJsonErrorBodyInRoutes from "./rules/no-json-error-body-in-routes.ts";
import noRawDbInRoutes from "./rules/no-raw-db-in-routes.ts";
import noProcessEnv from "./rules/no-process-env.ts";
import noUnparsedPortalFetch from "./rules/no-unparsed-portal-fetch.ts";
import noRouterCouplingInFeatures from "./rules/no-router-coupling-in-features.ts";
import noRawPaletteColorClasses from "./rules/no-raw-palette-color-classes.ts";
import noAppUiPrimitiveRecreation from "./rules/no-app-ui-primitive-recreation.ts";
import noErrorResponseInTransaction from "./rules/no-error-response-in-transaction.ts";
import noFeaturesImportFromLowLayers from "./rules/no-features-import-from-low-layers.ts";
import noLiteralQueryKeys from "./rules/no-literal-query-keys.ts";
import noApiDomainBoundaryViolations from "./rules/no-api-domain-boundary-violations.ts";
import noConsoleErrorOnServer from "./rules/no-console-error-on-server.ts";
import noUnlocalizedStrings from "./rules/no-unlocalized-strings.ts";
import noComments from "./rules/no-comments.ts";

export default {
  meta: {
    name: "calibra",
  },
  rules: {
    "no-api-import-in-frontend": noApiImportInFrontend,
    "no-calibration-job-update-outside-owner":
      noCalibrationJobUpdateOutsideOwner,
    "no-job-audit-insert-outside-owner": noJobAuditInsertOutsideOwner,
    "no-raw-locale-formatting": noRawLocaleFormatting,
    "no-json-error-body-in-routes": noJsonErrorBodyInRoutes,
    "no-router-coupling-in-features": noRouterCouplingInFeatures,
    "no-raw-db-in-routes": noRawDbInRoutes,
    "no-process-env": noProcessEnv,
    "no-unparsed-portal-fetch": noUnparsedPortalFetch,
    "no-raw-palette-color-classes": noRawPaletteColorClasses,
    "no-app-ui-primitive-recreation": noAppUiPrimitiveRecreation,
    "no-error-response-in-transaction": noErrorResponseInTransaction,
    "no-features-import-from-low-layers": noFeaturesImportFromLowLayers,
    "no-literal-query-keys": noLiteralQueryKeys,
    "no-api-domain-boundary-violations": noApiDomainBoundaryViolations,
    "no-console-error-on-server": noConsoleErrorOnServer,
    "no-unlocalized-strings": noUnlocalizedStrings,
    "no-comments": noComments,
  },
};
