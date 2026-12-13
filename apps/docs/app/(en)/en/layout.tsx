import type { ReactNode } from "react";
import { DocsRoot, rootMetadata, rootViewport } from "@/components/docs-root";

// The root layout of the English pages (<html lang="en">), under /docs/en.

export const metadata = rootMetadata("en");
export const viewport = rootViewport;

export default function Layout({ children }: { children: ReactNode }) {
  return <DocsRoot lang="en">{children}</DocsRoot>;
}
