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
  EngineContract,
  EngineDossierLink,
  EngineOracleRequests,
  EngineVersion,
} from "@/components/mdx/engine-version";

type Labelled<T> = T & { "data-region-label"?: string };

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
    EngineContract,
    EngineOracleRequests,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
