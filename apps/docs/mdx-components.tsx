import defaultMdxComponents from "fumadocs-ui/mdx";
import type { MDXComponents } from "mdx/types";
import type { ComponentProps } from "react";
import { Aside } from "@/components/mdx/aside";
import { Card, CardGrid } from "@/components/mdx/cards";
import {
  CodeRegion,
  EquationRegion,
  TableRegion,
} from "@/components/mdx/scroll-regions";
import { Steps } from "@/components/mdx/steps";
import {
  EngineDossierLink,
  EngineVersion,
} from "@/components/mdx/engine-version";

// Code blocks, tables and display equations are the scroll regions of
// components/mdx/scroll-regions.tsx; their accessible name is counted per page
// at compile time (lib/rehype-region-labels.ts) and passed down as
// `data-region-label`.
type Labelled<T> = T & { "data-region-label"?: string };

// Only a display equation is a region: every other span stays a plain element.
function Span({
  "data-region-label": label,
  ...props
}: Labelled<ComponentProps<"span">>) {
  if (
    typeof props.className === "string" &&
    props.className.includes("katex-display")
  ) {
    return <EquationRegion data-region-label={label} {...props} />;
  }
  return <span {...props} />;
}

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    pre: CodeRegion,
    table: TableRegion,
    span: Span,
    Aside,
    Card,
    CardGrid,
    Steps,
    EngineVersion,
    EngineDossierLink,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
