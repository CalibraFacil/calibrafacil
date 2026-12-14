import type { ReactNode } from "react";
import { DocsRoot, rootMetadata, rootViewport } from "@/components/docs-root";

export const metadata = rootMetadata("en");
export const viewport = rootViewport;

export default function Layout({ children }: { children: ReactNode }) {
  return <DocsRoot lang="en">{children}</DocsRoot>;
}
