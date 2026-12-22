import { Trans } from "@lingui/react/macro";

import { docsUrl, runLocallyLabel, runLocallyUrl } from "@/lib/site";

import { BUTTON_PRIMARY, BUTTON_QUIET, Container, DISPLAY } from "./section";

export function ClosingSection() {
  return (
    <section id="comece" aria-labelledby="comece-title">
      <Container className="py-24 sm:py-36 lg:py-48">
        <h2 id="comece-title" className={`${DISPLAY} max-w-[13ch]`}>
          <Trans>Comece pelo laboratório de demonstração</Trans>
        </h2>
        <div className="mt-9 flex flex-wrap gap-2.5">
          <a
            href={runLocallyUrl()}
            className={`${BUTTON_PRIMARY} max-sm:w-full`}
          >
            {runLocallyLabel()}
          </a>
          <a href={docsUrl()} className={`${BUTTON_QUIET} max-sm:w-full`}>
            <Trans>Ler a documentação</Trans>
          </a>
        </div>
      </Container>
    </section>
  );
}
