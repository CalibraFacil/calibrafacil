import type { ReactNode } from "react";
import { DocsRoot, rootMetadata, rootViewport } from "@/components/docs-root";

// The root layout of the pt-BR pages (<html lang="pt-BR">). The English pages
// have their own (app/(en)/en/layout.tsx): with no middleware in a static
// export, each language is a route tree of its own.

export const metadata = rootMetadata("pt-BR");
export const viewport = rootViewport;

export default function Layout({ children }: { children: ReactNode }) {
  return <DocsRoot lang="pt-BR">{children}</DocsRoot>;
}
