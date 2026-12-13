import type { Metadata } from "next";
import { DocsRoot } from "@/components/docs-root";
import { NotFoundView, notFoundMetadata } from "@/components/docs-page";
import { siteText } from "@/lib/site";
import { uiTranslations } from "@/lib/translations";

// Any URL no route matches. The two languages are separate root layouts
// (app/(pt-BR)/layout.tsx, app/(en)/en/layout.tsx), so there is no shared
// layout for Next's not-found.tsx to render in: this page brings its own
// document (`experimental.globalNotFound` in next.config.ts). The export
// writes it to out/404.html, served for unknown /docs URLs; unknown
// /docs/en URLs get the English page at out/en/404.html.

// No layout above it to add the docs' name to the title: written in full.
export const metadata: Metadata = {
  ...notFoundMetadata("pt-BR"),
  title: `${uiTranslations["pt-BR"].notFoundTitle} — ${siteText["pt-BR"].docsName}`,
};

export default function GlobalNotFound() {
  return (
    <DocsRoot lang="pt-BR">
      <NotFoundView lang="pt-BR" />
    </DocsRoot>
  );
}
