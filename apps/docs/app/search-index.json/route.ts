import { buildSearchBlocks } from "@/lib/search-blocks";

export const dynamic = "force-static";

export function GET() {
  return Response.json(buildSearchBlocks("pt-BR"));
}
