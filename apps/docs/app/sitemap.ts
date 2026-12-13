import type { MetadataRoute } from "next";
import { absoluteUrl, languageAlternates } from "@/components/docs-root";
import { languages } from "@/lib/i18n";
import { source } from "@/lib/source";

// Written once at build time (output: "export"). The project site's
// robots.txt points crawlers here. Every page in both languages, each with
// its alternates (the same slug in the other language).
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
