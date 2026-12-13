import { i18n } from "@lingui/core";

// pt-BR, the landing's only language; outside a production build the macros
// keep the text next to the ID, so no catalog is needed.
i18n.loadAndActivate({ locale: "pt-BR", messages: {} });
