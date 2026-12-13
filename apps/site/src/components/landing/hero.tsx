import { Trans } from "@lingui/react/macro";
import { ArrowDownIcon, ArrowRightIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";

import { runLocallyLabel, runLocallyUrl } from "@/lib/site";

import { Nowrap } from "./citation";
import { Container } from "./section";
import { Frame, Shot } from "./shot";
import { recordShot } from "./shots";

/*
 * The claim, one sentence of what gets better, the next step, then the
 * product: the review of one calibration in the lab app, its results and
 * its uncertainty, at the column's exact width. Everything left-aligned, at
 * every width.
 */
export function Hero() {
  return (
    <section id="produto" aria-labelledby="hero-title">
      <Container className="pt-12 pb-16 sm:pt-20 sm:pb-24 lg:pt-24">
        <h1
          id="hero-title"
          className="text-[clamp(2.125rem,1.3rem+3.6vw,4rem)] leading-[1.04] font-semibold tracking-[-0.034em] text-tx"
        >
          {/* Two lines on a phone, never a lone last word. */}
          <Trans>
            Do pedido ao{" "}
            <span className="min-[370px]:whitespace-nowrap">
              certificado verificável
            </span>
          </Trans>
        </h1>
        <p className="mt-4 max-w-[38rem] text-base leading-[1.55] text-tx-2 sm:mt-5 sm:text-lg">
          <Trans>
            Para laboratórios sob a <Nowrap>ISO/IEC 17025</Nowrap>: a incerteza
            sai calculada, e cada número pode ser refeito numa auditoria.
          </Trans>
        </p>
        <div className="mt-7 flex flex-col items-start gap-3 sm:mt-8 sm:flex-row sm:items-center sm:gap-6">
          <Button
            size="xl"
            className="group rounded-full px-5 transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] max-sm:w-full"
            render={<a href={runLocallyUrl()} />}
          >
            {runLocallyLabel()}
            <ArrowRightIcon className="transition-transform duration-150 ease-out group-hover:translate-x-0.5" />
          </Button>
          <a
            href="#incerteza"
            className="group inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-medium text-tx transition-colors duration-150 ease-out hover:text-tx-2"
          >
            <Trans>Ver como funciona</Trans>
            <ArrowDownIcon
              aria-hidden
              className="size-4 text-tx-2 transition-transform duration-150 ease-out group-hover:translate-y-0.5"
            />
          </a>
        </div>

        <figure className="c-enter m-0 mt-12 sm:mt-16">
          <Frame>
            <Shot spec={recordShot()} />
          </Frame>
        </figure>
      </Container>
    </section>
  );
}
