"use client";

import {
  PageBreadcrumb,
  PageFooter,
  useDocsPage,
} from "fumadocs-ui/layouts/docs/page";
import { TOCPopover } from "fumadocs-ui/layouts/docs/page/slots/toc";
import { useI18n } from "fumadocs-ui/contexts/i18n";
import type { ComponentProps } from "react";
import { defaultLanguage, isLang } from "@/lib/i18n";
import { docsStrings } from "@/lib/translations";

function useDocsStrings() {
  const { locale } = useI18n();
  return docsStrings[
    locale !== undefined && isLang(locale) ? locale : defaultLanguage
  ];
}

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

export function PageTrail(props: ComponentProps<typeof PageBreadcrumb>) {
  const text = useDocsStrings();
  return (
    <PageBreadcrumb
      {...props}
      role="navigation"
      aria-label={text.breadcrumbLandmark}
    />
  );
}

export function PageNav(props: ComponentProps<typeof PageFooter>) {
  const text = useDocsStrings();
  return (
    <PageFooter
      {...props}
      data-page-nav=""
      role="navigation"
      aria-label={text.pageNavLandmark}
    />
  );
}

export function PageTocPopover(props: ComponentProps<typeof TOCPopover>) {
  const { text } = useI18n();
  return (
    <nav aria-label={text.toc} className="contents xl:hidden">
      <TOCPopover {...props} />
    </nav>
  );
}
