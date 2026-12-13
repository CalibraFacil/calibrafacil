import Link from "fumadocs-core/link";
import { EditOnGitHub } from "fumadocs-ui/layouts/docs/page";
import { TOC, TOCProvider } from "fumadocs-ui/layouts/docs/page/slots/toc";
import { createRelativeLink } from "fumadocs-ui/mdx";
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
} from "fumadocs-ui/page";
import { HomeIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { absoluteUrl, languageAlternates } from "@/components/docs-root";
import { OpenSearchButton } from "@/components/open-search-button";
import {
  PageMain,
  PageNav,
  PageTocPopover,
  PageTrail,
} from "@/components/page-slots";
import { defaultLanguage, langPrefix, type Lang } from "@/lib/i18n";
import { site, siteText } from "@/lib/site";
import { source } from "@/lib/source";
import { uiTranslations } from "@/lib/translations";
import { getMDXComponents } from "@/mdx-components";

// A page of the docs, the same for both languages: the route files
// (app/(pt-BR)/[[...slug]]/page.tsx, app/(en)/en/[[...slug]]/page.tsx) only
// say which language they serve.

export type PageParams = { slug?: string[] };

const tocSlots = { provider: TOCProvider, main: TOC, popover: PageTocPopover };

/**
 * The file a page is written in, under content/docs: the loader drops the
 * language from the path (`metodos/formulas.mdx` for both), the file name
 * carries it (`metodos/formulas.en.mdx`, the "dot" convention of lib/i18n.ts).
 */
function contentFile(path: string, lang: Lang): string {
  // An English page's path already names its file (`page.en.mdx`).
  if (lang === defaultLanguage || path.endsWith(`.${lang}.mdx`)) return path;
  return path.replace(/\.mdx$/, `.${lang}.mdx`);
}

export function DocsPageView({ lang, slug }: { lang: Lang; slug?: string[] }) {
  const page = source.getPage(slug, lang);
  if (!page) notFound();

  const MDX = page.data.body;

  // The table of contents of a wide screen is a navigation of the page:
  // fumadocs renders it as a bare <div id="nd-toc">, so it gets the landmark
  // and its name here. On a narrow screen it is the popover
  // (components/page-slots.tsx).
  const tocLandmark = {
    container: { role: "navigation", "aria-label": uiTranslations[lang].toc },
  };

  return (
    <DocsPage
      toc={page.data.toc}
      full={page.data.full}
      slots={{
        container: PageMain,
        breadcrumb: PageTrail,
        footer: PageNav,
        toc: tocSlots,
      }}
      tableOfContent={tocLandmark}
    >
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
      <div className="mt-2 flex flex-wrap items-center gap-3 border-t pt-5">
        <EditOnGitHub
          href={`${site.repositoryUrl}/edit/main/apps/docs/content/docs/${contentFile(page.path, lang)}`}
        />
      </div>
    </DocsPage>
  );
}

export function docsStaticParams(lang: Lang): PageParams[] {
  return source.getPages(lang).map((page) => ({ slug: page.slugs }));
}

export function docsPageMetadata(lang: Lang, slug?: string[]): Metadata {
  const page = source.getPage(slug, lang);
  if (!page) notFound();

  const slugPath = page.slugs.length > 0 ? `/${page.slugs.join("/")}` : "";
  const url = absoluteUrl(page.url);

  return {
    title: page.data.title,
    description: page.data.description,
    alternates: { canonical: url, languages: languageAlternates(slugPath) },
    openGraph: {
      title: page.data.title,
      description: page.data.description,
      url,
      type: "article",
      locale: siteText[lang].ogLocale,
    },
  };
}

export function notFoundMetadata(lang: Lang): Metadata {
  return {
    title: uiTranslations[lang].notFoundTitle,
    robots: { index: false },
  };
}

/**
 * The 404 of a language, inside the docs' chrome (sidebar, search, theme), so
 * a mistyped link leaves the reader inside the documentation. The export
 * writes the pt-BR one to out/404.html (app/global-not-found.tsx) and the
 * English one to out/en/404.html (app/(en)/en/404/page.tsx): the project
 * site's host serves the nearest 404.html for an unknown URL.
 */
export function NotFoundView({ lang }: { lang: Lang }) {
  const text = uiTranslations[lang];
  return (
    <main
      id="nd-page"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-[900px] flex-col items-start gap-4 px-4 py-16 [grid-area:main] outline-none md:px-6 xl:px-8 xl:pt-28"
    >
      <p className="font-mono text-sm font-medium tracking-widest text-fd-muted-foreground">
        404
      </p>
      <h1>{text.notFoundTitle}</h1>
      <p className="text-fd-muted-foreground">{text.notFoundDescription}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Link
          href={langPrefix(lang) || "/"}
          className="inline-flex items-center gap-1.5 rounded-lg bg-fd-primary px-3.5 py-2 text-sm font-medium text-fd-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
        >
          <HomeIcon className="size-4" aria-hidden="true" />
          {text.notFoundLink}
        </Link>
        <OpenSearchButton />
      </div>
    </main>
  );
}
