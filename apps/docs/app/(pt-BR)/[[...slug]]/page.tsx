import type { Metadata } from "next";
import {
  DocsPageView,
  docsPageMetadata,
  docsStaticParams,
  type PageParams,
} from "@/components/docs-page";

// The pt-BR pages, at /docs/... with no language prefix (lib/i18n.ts).

export const dynamicParams = false;

export default async function Page(props: { params: Promise<PageParams> }) {
  const { slug } = await props.params;
  return <DocsPageView lang="pt-BR" slug={slug} />;
}

export function generateStaticParams(): PageParams[] {
  return docsStaticParams("pt-BR");
}

export async function generateMetadata(props: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  return docsPageMetadata("pt-BR", slug);
}
