import { source } from "@/lib/source";
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
} from "fumadocs-ui/page";
import { EditOnGitHub } from "fumadocs-ui/layouts/docs/page";
import { notFound } from "next/navigation";
import { getMDXComponents } from "@/mdx-components";
import { createRelativeLink } from "fumadocs-ui/mdx";
import type { Metadata } from "next";
import { site } from "@/lib/site";
import { TOC, TOCProvider } from "fumadocs-ui/layouts/docs/page/slots/toc";
import {
  PageMain,
  PageNav,
  PageTocPopover,
  PageTrail,
} from "@/components/page-slots";
import { ptBrTranslations } from "@/lib/translations";

// The table of contents of a wide screen is a navigation of the page:
// fumadocs renders it as a bare <div id="nd-toc">, so it gets the landmark and
// its name here. On a narrow screen it is the popover (components/page-slots.tsx).
const tocLandmark = {
  container: {
    role: "navigation",
    "aria-label": ptBrTranslations.toc,
  },
} as const;

const tocSlots = { provider: TOCProvider, main: TOC, popover: PageTocPopover };

type PageParams = { slug?: string[] };

export default async function Page(props: { params: Promise<PageParams> }) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const MDX = page.data.body;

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
          href={`${site.repositoryUrl}/edit/main/apps/docs/content/docs/${page.path}`}
        />
      </div>
    </DocsPage>
  );
}

export function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(props: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const url = `${site.docsUrl}${page.url}`;

  return {
    title: page.data.title,
    description: page.data.description,
    alternates: { canonical: url },
    openGraph: {
      title: page.data.title,
      description: page.data.description,
      url,
      type: "article",
    },
  };
}
