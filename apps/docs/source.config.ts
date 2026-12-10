import {
  defineConfig,
  defineDocs,
  frontmatterSchema,
  metaSchema,
} from "fumadocs-mdx/config";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { rehypeRegionLabels } from "./lib/rehype-region-labels";

export const docs = defineDocs({
  dir: "content/docs",
  docs: { schema: frontmatterSchema },
  meta: { schema: metaSchema },
});

export default defineConfig({
  mdxOptions: {
    // github-light measures 4.27:1 (green) and 4.32:1 (red) on the code
    // surface; the high-contrast variant clears 4.5:1 on every token.
    rehypeCodeOptions: {
      themes: { light: "github-light-high-contrast", dark: "github-dark" },
    },
    remarkPlugins: [remarkMath],
    // The labels go last: they need the code blocks and the equations in
    // their final shape (lib/rehype-region-labels.ts).
    rehypePlugins: (existing) => [rehypeKatex, ...existing, rehypeRegionLabels],
  },
});
