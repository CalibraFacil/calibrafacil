import type { NextConfig } from "next";
import { createMDX } from "fumadocs-mdx/next";

import { docsBasePath } from "./lib/site";

const withMDX = createMDX();

const config: NextConfig = {
  reactStrictMode: true,
  typescript: { ignoreBuildErrors: true },
  output: "export",
  basePath: docsBasePath,
  images: { unoptimized: true },
  experimental: { globalNotFound: true },
  allowedDevOrigins: (process.env.NEXT_DEV_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
};

export default withMDX(config);
