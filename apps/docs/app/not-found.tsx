import Link from "fumadocs-core/link";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { HomeIcon } from "lucide-react";
import type { Metadata } from "next";
import { OpenSearchButton } from "@/components/open-search-button";
import { baseOptions } from "@/lib/layout.shared";
import { source } from "@/lib/source";
import { ptBrTranslations } from "@/lib/translations";

export const metadata: Metadata = {
  title: ptBrTranslations.notFoundTitle,
  robots: { index: false },
};

// The static export writes this to out/404.html, which the project site serves
// for any unknown /docs URL: the same chrome as a page (sidebar, search, theme),
// so a mistyped link leaves the reader inside the documentation.
export default function NotFound() {
  return (
    <DocsLayout tree={source.pageTree} {...baseOptions()}>
      <main
        id="nd-page"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-[900px] flex-col items-start gap-4 px-4 py-16 [grid-area:main] outline-none md:px-6 xl:px-8 xl:pt-28"
      >
        <p className="font-mono text-sm font-medium tracking-widest text-fd-muted-foreground">
          404
        </p>
        <h1>{ptBrTranslations.notFoundTitle}</h1>
        <p className="text-fd-muted-foreground">
          {ptBrTranslations.notFoundDescription}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg bg-fd-primary px-3.5 py-2 text-sm font-medium text-fd-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
          >
            <HomeIcon className="size-4" aria-hidden="true" />
            {ptBrTranslations.notFoundLink}
          </Link>
          <OpenSearchButton />
        </div>
      </main>
    </DocsLayout>
  );
}
