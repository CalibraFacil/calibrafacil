"use client";

import { RootProvider } from "fumadocs-ui/provider/next";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { DocsSearchDialog } from "@/components/search-dialog";
import { languages, localizedPath, type Lang } from "@/lib/i18n";
import { uiTranslations } from "@/lib/translations";

const locales = languages.map((locale) => ({
  locale,
  name: uiTranslations[locale].displayName,
}));

/**
 * fumadocs' provider with the docs' languages. With two locales the layout
 * shows the language switch (sidebar footer); choosing one opens the same
 * page in that language. fumadocs' own handler would put the code in front of
 * every path (`/pt-BR/...`), which this export does not have: pt-BR pages have
 * no prefix (lib/i18n.ts). The two languages are separate root layouts, so
 * the router loads the other one as a new document.
 */
export function DocsProvider({
  lang,
  children,
}: {
  lang: Lang;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <RootProvider
      search={{ SearchDialog: DocsSearchDialog }}
      i18n={{
        locale: lang,
        locales,
        translations: uiTranslations[lang],
        onLocaleChange: (value) => {
          const target = languages.find((item) => item === value);
          if (target && target !== lang) {
            router.push(localizedPath(pathname, target));
          }
        },
      }}
    >
      {children}
    </RootProvider>
  );
}
