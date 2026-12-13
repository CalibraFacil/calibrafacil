/// <reference types="@calibra-facil/i18n/po" />
import { i18n } from "@lingui/core";

import { loadUiCatalog } from "@calibra-facil/ui/catalog";

// The landing page is pt-BR only. It renders a few @calibra-facil/ui
// components (the button's spinner), whose text goes through Lingui, and a
// production build keeps only message IDs; so the page activates pt-BR with
// ui's catalog before it renders (docs/architecture/i18n.md).
const { messages } = await loadUiCatalog("pt-BR");
i18n.loadAndActivate({ locale: "pt-BR", messages });
