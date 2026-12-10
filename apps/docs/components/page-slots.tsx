"use client";

import {
  PageBreadcrumb,
  PageFooter,
  useDocsPage,
} from "fumadocs-ui/layouts/docs/page";
import { TOCPopover } from "fumadocs-ui/layouts/docs/page/slots/toc";
import type { ComponentProps } from "react";
import { ptBrTranslations } from "@/lib/translations";

// fumadocs renders the page column as <article id="nd-page">, with no <main>
// anywhere in the document. This slot is the same box (same id, same grid area
// and widths, so every #nd-page rule in app/global.css still applies) as the
// page's <main> landmark, and the target of the skip link in app/layout.tsx.
// tabIndex -1 lets the skip link move focus there.
export function PageMain(props: ComponentProps<"article">) {
  const { full } = useDocsPage();
  const { className, children } = props;
  return (
    <main
      id="nd-page"
      tabIndex={-1}
      data-full={full}
      className={`flex w-full flex-col gap-4 [grid-area:main] mx-auto px-4 py-6 outline-none md:px-6 md:pt-8 xl:px-8 xl:pt-14 ${
        full ? "max-w-[1168px]" : "max-w-[900px]"
      } ${className ?? ""}`}
    >
      {children}
    </main>
  );
}

// The trail above the title as a labelled navigation landmark. fumadocs spreads
// the extra props onto its <div>, and renders nothing on the landing page, so
// no empty landmark is left there.
export function PageTrail(props: ComponentProps<typeof PageBreadcrumb>) {
  return (
    <PageBreadcrumb
      {...props}
      role="navigation"
      aria-label="Trilha de navegação"
    />
  );
}

// The previous / next cards as a labelled landmark, with a stable hook for
// their styling (app/global.css) instead of matching fumadocs' utility classes.
export function PageNav(props: ComponentProps<typeof PageFooter>) {
  return (
    <PageFooter
      {...props}
      data-page-nav=""
      role="navigation"
      aria-label="Páginas anterior e seguinte"
    />
  );
}

// The table of contents of a narrow screen: a popover whose root holds a
// <header>, which is a banner (a second one next to the site's own) unless a
// <nav> sits around it. The nav is the landmark of the contents, named as the
// desktop one (components of the page that are hidden at a width are out of
// the accessibility tree, so only one of the two exists at a time: the wrapper
// is hidden with its content from the xl breakpoint) and takes no box of its
// own, so the popover keeps its place in the page grid.
export function PageTocPopover(props: ComponentProps<typeof TOCPopover>) {
  return (
    <nav aria-label={ptBrTranslations.toc} className="contents xl:hidden">
      <TOCPopover {...props} />
    </nav>
  );
}
