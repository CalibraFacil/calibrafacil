import { Trans } from "@lingui/react/macro";
import { ArrowRightIcon, ArrowUpRightIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import { cn } from "@calibra-facil/ui/utils";

import { HOME_PATHS, homePath } from "@/i18n";
import { DOCS_URL, REPOSITORY_URL } from "@/lib/site";

import { Container, EXTERNAL, PROOF_LINK } from "./section";

/*
 * The one 404 page. Cloudflare serves /404.html for every missing path
 * (wrangler.jsonc, not_found_handling), English ones under /en/ included, and
 * a static page cannot tell which language the reader came from. So it is the
 * pt-BR page, the site's default, with one line in English under it that
 * leads to the English home page; it never guesses from the browser.
 */
export function NotFound() {
  return (
    <section aria-labelledby="nao-encontrada-title">
      <Container className="py-24 sm:py-36">
        <div className="max-w-[40rem]">
          <p className="text-[0.8125rem] text-tx-2">
            <Trans>Erro 404 · fora da tolerância</Trans>
          </p>
          <h1
            id="nao-encontrada-title"
            className="mt-4 text-[clamp(2.125rem,1.35rem+3.3vw,3.75rem)] leading-[1.04] font-semibold tracking-[-0.04em] text-tx"
          >
            <Trans>
              Página não encontrada.{" "}
              <span className="text-tx-3">O endereço não existe ou mudou.</span>
            </Trans>
          </h1>
          <p className="mt-6 max-w-[44ch] text-base leading-[1.55] text-tx-2">
            <Trans>
              O site do CalibraFácil é uma página só; o guia de uso está na
              documentação e o código, no repositório.
            </Trans>
          </p>
          <div className="mt-8 flex flex-col gap-2.5 sm:flex-row">
            <Button size="xl" render={<a href={homePath()} />}>
              <Trans>Ir para o início</Trans>
            </Button>
            <Button size="xl" variant="outline" render={<a href={DOCS_URL} />}>
              <Trans>Documentação</Trans>
            </Button>
            <Button
              size="xl"
              variant="ghost"
              render={<a href={REPOSITORY_URL} {...EXTERNAL} />}
            >
              GitHub
              <ArrowUpRightIcon />
            </Button>
          </div>
          <div
            lang="en"
            className="mt-12 max-w-[44ch] border-t border-line pt-6 text-[0.9375rem] leading-[1.6] text-tx-2"
          >
            <p>Page not found: this address does not exist or has moved.</p>
            <a
              href={HOME_PATHS.en}
              hrefLang="en"
              className={cn(PROOF_LINK, "mt-2")}
            >
              Go to the English page
              <ArrowRightIcon
                aria-hidden
                className="size-3.5 transition-transform duration-150 ease-out group-hover:translate-x-0.5"
              />
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}
