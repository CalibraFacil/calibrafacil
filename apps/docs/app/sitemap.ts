import type { MetadataRoute } from "next";
import { absoluteUrl, languageAlternates } from "@/components/docs-root";
import { languages } from "@/lib/i18n";
import { source } from "@/lib/source";

export const dynamic = "force-static";

const changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] =
  "weekly";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return languages.flatMap((lang) =>
    source.getPages(lang).map((page) => {
      const slugPath = page.slugs.length > 0 ? `/${page.slugs.join("/")}` : "";
      return {
        url: absoluteUrl(page.url),
        lastModified: now,
        changeFrequency,
        priority: page.slugs.length === 0 ? 1 : 0.7,
        alternates: { languages: languageAlternates(slugPath) },
      };
    }),
  );
}
