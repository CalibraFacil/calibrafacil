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
