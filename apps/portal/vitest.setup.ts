import { configure } from "@testing-library/react";
import { i18n } from "@lingui/core";

// A busy CI runner can take longer than Testing Library's 1 s default to
// settle a page that renders after its queries resolve: the asset page's
// interval suggestion timed out there twice. Waiting longer costs nothing
// when a test passes, so findBy* and waitFor get 5 s.
configure({ asyncUtilTimeout: 5_000 });

// Lingui: every suite renders in pt-BR, the source locale. No catalog is
// loaded: outside a production build the macros keep the pt-BR text next to
// the ID, so a message renders as written (docs/architecture/i18n.md).
i18n.loadAndActivate({ locale: "pt-BR", messages: {} });
