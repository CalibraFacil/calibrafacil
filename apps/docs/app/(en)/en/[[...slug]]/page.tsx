import type { Metadata } from "next";
import {
  DocsPageView,
  docsPageMetadata,
  docsStaticParams,
  type PageParams,
} from "@/components/docs-page";

// The English pages, at /docs/en/... (lib/i18n.ts).

export const dynamicParams = false;

export default async function Page(props: { params: Promise<PageParams> }) {
  const { slug } = await props.params;
  return <DocsPageView lang="en" slug={slug} />;
}

export function generateStaticParams(): PageParams[] {
  return docsStaticParams("en");
}

export async function generateMetadata(props: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  return docsPageMetadata("en", slug);
}
