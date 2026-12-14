import type { Metadata } from "next";
import { DocsRoot } from "@/components/docs-root";
import { NotFoundView, notFoundMetadata } from "@/components/docs-page";
import { siteText } from "@/lib/site";
import { uiTranslations } from "@/lib/translations";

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
