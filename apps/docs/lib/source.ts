import { docs } from "collections/server";
import { loader } from "fumadocs-core/source";
import { i18n } from "./i18n";

// Served under /docs via next.config `basePath` — Next prefixes every <Link>
// automatically, so page.url (and thus the sitemap join) stays un-prefixed here.
// With i18n, a pt-BR page's url has no language prefix and an English one
// starts with /en (lib/i18n.ts).
export const source = loader({
  baseUrl: "/",
  source: docs.toFumadocsSource(),
  i18n,
});
