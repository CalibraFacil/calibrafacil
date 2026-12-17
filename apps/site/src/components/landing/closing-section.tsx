import { Trans } from "@lingui/react/macro";
import { ArrowRightIcon } from "lucide-react";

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
          className="mx-auto text-[clamp(2.25rem,1.3rem+3.9vw,4.5rem)] leading-[1.04] font-semibold tracking-[-0.04em] text-tx"
        >
          <span className="block">
            <Trans>Código aberto</Trans>
          </span>
          <span className="block">
            <Trans>Pronto para o seu laboratório</Trans>
          </span>
        </h2>
        <div
          {...reveal(1)}
          className="mt-10 flex flex-wrap items-center justify-center gap-3"
        >
          <a href={runLocallyUrl()} className={PILL_PRIMARY}>
            {runLocallyLabel()}
            <ArrowRightIcon
              aria-hidden
              className="size-4 transition-transform duration-150 ease-out group-hover:translate-x-0.5"
            />
          </a>
          <a href={docsUrl()} className={PILL_GHOST}>
            <Trans>Ler a documentação</Trans>
          </a>
        </div>
      </Container>
    </section>
  );
}
