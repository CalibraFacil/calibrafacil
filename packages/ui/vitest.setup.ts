import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";
import { i18n } from "@lingui/core";

// Same budget as the apps: a loaded CI runner can take longer than Testing
// Library's 1 s default to settle an async render.
configure({ asyncUtilTimeout: 5_000 });

// Vitest runs without globals, so Testing Library cannot register its own
// automatic cleanup: unmount between tests ourselves.
afterEach(cleanup);

// Lingui: every suite renders in pt-BR, the source locale. No catalog is
// loaded: outside a production build the macros keep the pt-BR text next to
// the ID, so a message renders as written (docs/architecture/i18n.md).
i18n.loadAndActivate({ locale: "pt-BR", messages: {} });
