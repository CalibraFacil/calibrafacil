import { Trans } from "@lingui/react/macro";
import { ArrowRightIcon, ArrowUpRightIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import { cn } from "@calibra-facil/ui/utils";

import { HOME_PATHS, homePath } from "@/i18n";
import { DOCS_URL, REPOSITORY_URL } from "@/lib/site";

import { Container, EXTERNAL, PROOF_LINK } from "./section";

/*
 * The one 404 page. Cloudflare serves /404.html for every missing path
 * (wrangler.jsonc, not_found_handling), the ones under /en/, /fr/ and /es/
 * included, and
 * a static page cannot tell which language the reader came from. So it is the
 * pt-BR page, the site's default, with one line in each other language under
 * it that leads to that language's home page; it never guesses from the
 * browser.
 */

// Written in each language itself, as the page cannot activate three at once.
const OTHER_LANGUAGES = [
  {
    lang: "en",
    hreflang: "en",
    href: HOME_PATHS.en,
    notFound: "Page not found: this address does not exist or has moved.",
    link: "Go to the English page",
  },
  {
    lang: "fr-CA",
    hreflang: "fr",
    href: HOME_PATHS["fr-CA"],
    notFound: "Page introuvable\u00a0: cette adresse n’existe pas ou a changé.",
    link: "Aller à la page en français",
  },
  {
    lang: "es",
    hreflang: "es",
    href: HOME_PATHS.es,
    notFound: "Página no encontrada: esta dirección no existe o cambió.",
    link: "Ir a la página en español",
  },
] as const;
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
          <div className="mt-12 max-w-[44ch] space-y-5 border-t border-line pt-6 text-[0.9375rem] leading-[1.6] text-tx-2">
            {OTHER_LANGUAGES.map((language) => (
              <div key={language.lang} lang={language.lang}>
                <p>{language.notFound}</p>
                <a
                  href={language.href}
                  hrefLang={language.hreflang}
                  className={cn(PROOF_LINK, "mt-2")}
                >
                  {language.link}
                  <ArrowRightIcon
                    aria-hidden
                    className="size-3.5 transition-transform duration-150 ease-out group-hover:translate-x-0.5"
                  />
                </a>
              </div>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
