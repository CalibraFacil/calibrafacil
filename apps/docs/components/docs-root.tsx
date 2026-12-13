import "@/app/global.css";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { DocsProvider } from "@/components/docs-provider";
import { languages, langPrefix, type Lang } from "@/lib/i18n";
import { baseOptions } from "@/lib/layout.shared";
import { site, siteText } from "@/lib/site";
import { source } from "@/lib/source";
import { docsStrings } from "@/lib/translations";

// The document of one language: <html lang>, the skip link, fumadocs'
// provider and the docs layout (sidebar, search, language and theme
// switches). Each language is a root layout of its own (app/(pt-BR)/layout.tsx,
// app/(en)/en/layout.tsx) so that <html lang> is right in the exported HTML.

/** The URL of a page of the docs (`/` = the language's start page) in full. */
export function absoluteUrl(path: string): string {
  return path === "/" ? site.docsUrl : `${site.docsUrl}${path}`;
}

/** hreflang alternates of a page whose slug is shared by both languages. */
export function languageAlternates(slugPath: string): Record<string, string> {
  const alternates: Record<string, string> = {};
  for (const lang of languages) {
    alternates[lang] = absoluteUrl(`${langPrefix(lang)}${slugPath}` || "/");
  }
  alternates["x-default"] = alternates["pt-BR"] ?? site.docsUrl;
  return alternates;
}

export function rootMetadata(lang: Lang): Metadata {
  const text = siteText[lang];
  const home = absoluteUrl(langPrefix(lang) || "/");
  return {
    metadataBase: new URL(site.docsUrl),
    title: { default: text.docsName, template: `%s — ${text.docsName}` },
    description: text.description,
    openGraph: {
      title: text.docsName,
      description: text.description,
      url: home,
      siteName: text.docsName,
      locale: text.ogLocale,
      type: "website",
    },
    twitter: { card: "summary_large_image" },
    alternates: { canonical: home, languages: languageAlternates("") },
  };
}

// The page background in each scheme (--background in app/global.css).
export const rootViewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0e0e" },
  ],
};

export function DocsRoot({
  lang,
  children,
}: {
  lang: Lang;
  children: ReactNode;
}) {
  return (
    <html lang={lang} suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        {/* First focusable element: jumps past the header and the sidebar to
            the page's <main id="nd-page"> (components/page-slots.tsx). */}
        <a
          href="#nd-page"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-fd-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-fd-primary-foreground focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-fd-primary"
        >
          {docsStrings[lang].skipToContent}
        </a>
        <DocsProvider lang={lang}>
          <DocsLayout tree={source.getPageTree(lang)} {...baseOptions(lang)}>
            {children}
          </DocsLayout>
        </DocsProvider>
      </body>
    </html>
  );
}
