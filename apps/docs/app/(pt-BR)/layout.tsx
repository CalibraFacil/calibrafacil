import type { ReactNode } from "react";
import { DocsRoot, rootMetadata, rootViewport } from "@/components/docs-root";

export const metadata = rootMetadata("pt-BR");
export const viewport = rootViewport;

export default function Layout({ children }: { children: ReactNode }) {
  return <DocsRoot lang="pt-BR">{children}</DocsRoot>;
}
