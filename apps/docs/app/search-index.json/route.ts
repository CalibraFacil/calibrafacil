import { buildSearchBlocks } from "@/lib/search-blocks";

// Exported once at build time as a static file (output: "export"), a .json
// path so that the host serves it compressed with the right content type. The
// browser downloads it and searches locally (lib/search-client.ts). This is
// the pt-BR index; the English one is app/(en)/en/search-index.json.
export const dynamic = "force-static";

export function GET() {
  return Response.json(buildSearchBlocks("pt-BR"));
}
