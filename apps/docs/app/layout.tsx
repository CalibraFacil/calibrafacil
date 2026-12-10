import "./global.css";
import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata, Viewport } from "next";
import { site } from "@/lib/site";
import { ptBrTranslations, skipToContent } from "@/lib/translations";
import { DocsSearchDialog } from "@/components/search-dialog";

export const metadata: Metadata = {
  metadataBase: new URL(site.docsUrl),
  title: {
    default: site.docsName,
    template: `%s — ${site.docsName}`,
  },
  description: site.description,
  openGraph: {
    title: site.docsName,
    description: site.description,
    url: site.docsUrl,
    siteName: site.docsName,
    locale: site.locale,
    type: "website",
  },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: site.docsUrl },
};

// The page background in each scheme (--background in app/global.css).
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0e0e" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang={site.locale} suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        {/* First focusable element: jumps past the header and the sidebar to
            the page's <main id="nd-page"> (components/page-slots.tsx). */}
        <a
          href="#nd-page"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-fd-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-fd-primary-foreground focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-fd-primary"
        >
          {skipToContent}
        </a>
        <RootProvider
          search={{ SearchDialog: DocsSearchDialog }}
          i18n={{ locale: site.locale, translations: ptBrTranslations }}
        >
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
