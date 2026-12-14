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
    rehypeCodeOptions: {
      themes: { light: "github-light-high-contrast", dark: "github-dark" },
    },
    remarkPlugins: [remarkMath],
    rehypePlugins: (existing) => [rehypeKatex, ...existing, rehypeRegionLabels],
  },
});
