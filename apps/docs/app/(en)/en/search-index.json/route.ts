import { buildSearchBlocks } from "@/lib/search-blocks";

// The English search index, at /docs/en/search-index.json (the pt-BR one is
// app/search-index.json/route.ts): each language searches its own pages.
export const dynamic = "force-static";

export function GET() {
  return Response.json(buildSearchBlocks("en"));
}
