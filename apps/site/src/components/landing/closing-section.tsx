import { Trans } from "@lingui/react/macro";
import { ArrowRightIcon } from "lucide-react";

import { cn } from "@calibra-facil/ui/utils";

import { docsUrl, runLocallyLabel, runLocallyUrl } from "@/lib/site";

import { Container, PILL_GHOST, PILL_PRIMARY, reveal } from "./section";

export function ClosingSection() {
  return (
    <section
      id="comece"
      aria-labelledby="comece-title"
      className="border-t border-line"
    >
      <Container className="py-28 text-center sm:py-40 lg:py-48">
        <h2
          id="comece-title"
          {...reveal()}
          className="mx-auto max-w-[22ch] text-[clamp(2.25rem,1.4rem+3.4vw,4rem)] leading-[1.04] font-semibold tracking-[-0.04em] text-tx"
        >
          <Trans>Comece pelo laboratório de demonstração</Trans>
        </h2>
        <div
          {...reveal(1)}
          className="mt-10 flex flex-wrap items-center justify-center gap-3"
        >
          <a
            href={runLocallyUrl()}
            className={cn(PILL_PRIMARY, "max-sm:w-full")}
          >
            {runLocallyLabel()}
            <ArrowRightIcon
              aria-hidden
              className="size-4 transition-transform duration-150 ease-out group-hover:translate-x-0.5"
            />
          </a>
          <a href={docsUrl()} className={cn(PILL_GHOST, "max-sm:w-full")}>
            <Trans>Ler a documentação</Trans>
          </a>
        </div>
      </Container>
    </section>
  );
}
