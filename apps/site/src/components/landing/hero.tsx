import { Trans } from "@lingui/react/macro";
import { ArrowRightIcon } from "lucide-react";

import { cn } from "@calibra-facil/ui/utils";

import {
  RELEASE,
  RELEASE_URL,
  REPOSITORY_URL,
  runLocallyLabel,
  runLocallyUrl,
} from "@/lib/site";

import { Nowrap } from "./citation";
import { GithubIcon } from "./github-icon";
import {
  Container,
  EXTERNAL,
  INSET,
  PILL_GHOST,
  PILL_PRIMARY,
} from "./section";
import { Shot } from "./shot";
import { appShot, verificationShot } from "./shots";

function ReleaseLink({ className }: { className?: string }) {
  return (
    <a
      href={RELEASE_URL}
      {...EXTERNAL}
      className={cn(
        "group inline-flex h-9 items-center gap-2.5 rounded-full py-1 pr-3.5 pl-1 text-[0.8125rem] text-tx-2 ring-1 ring-line ring-inset transition-colors duration-150 ease-out hover:text-tx pointer-coarse:h-11",
        className,
      )}
    >
      <span className="inline-flex h-7 items-center rounded-full bg-ghost px-2.5 font-medium text-tx tabular-nums ring-1 ring-line ring-inset">
        {RELEASE}
      </span>
      <Trans>Notas da versão</Trans>
      <ArrowRightIcon
        aria-hidden
        className="size-3.5 transition-transform duration-150 ease-out group-hover:translate-x-0.5"
      />
    </a>
  );
}

export function Hero() {
  return (
    <section
      id="produto"
      aria-labelledby="hero-title"
      className="relative overflow-hidden border-b border-line"
    >
      <Container className="pt-16 sm:pt-24 lg:pt-32">
        <div className={INSET}>
          <ReleaseLink className="c-rise mb-8 sm:mb-10" />
          <h1
            id="hero-title"
            className="c-rise max-w-[15ch] text-[clamp(2.375rem,1.55rem+3.3vw,4rem)] leading-[1.02] font-semibold tracking-[-0.038em] text-tx"
          >
            <Trans>
              Do pedido ao{" "}
              <span className="min-[370px]:whitespace-nowrap">
                certificado verificável
              </span>
            </Trans>
          </h1>
          <p
            className="c-rise mt-5 max-w-[34rem] text-[1.0625rem] leading-[1.55] text-tx-2 sm:mt-6 sm:text-lg"
            style={{ animationDelay: "90ms" }}
          >
            <Trans>
              Para laboratórios sob a <Nowrap>ISO/IEC 17025</Nowrap>: a
              incerteza sai calculada, e cada número pode ser refeito numa
              auditoria.
            </Trans>
          </p>
          <div
            className="c-rise mt-8 flex flex-wrap items-center gap-3 sm:mt-10"
            style={{ animationDelay: "180ms" }}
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
            <a
              href={REPOSITORY_URL}
              {...EXTERNAL}
              className={cn(PILL_GHOST, "max-sm:w-full")}
            >
              <GithubIcon aria-hidden className="size-4" />
              <Trans>Ver no GitHub</Trans>
            </a>
          </div>
        </div>

        <figure className="c-enter relative m-0 mt-14 sm:mt-20 lg:mb-24">
          <div className="overflow-hidden rounded-[20px] border border-line bg-s1 p-1.5 max-sm:h-[540px] max-sm:rounded-b-none max-sm:border-b-0 max-sm:pb-0 sm:p-2">
            <div className="h-full overflow-hidden rounded-[13px] bg-bg ring-1 ring-line max-sm:rounded-b-none">
              <Shot
                spec={appShot()}
                className="sm:max-lg:w-[1100px]"
                imgClassName="max-w-none"
              />
            </div>
          </div>
          <div className="absolute -right-6 -bottom-16 hidden h-[288px] w-[440px] overflow-hidden rounded-2xl bg-bg shadow-[0_24px_64px_-16px_rgb(0_0_0/0.55)] ring-1 ring-line-2 lg:block">
            <Shot spec={verificationShot()} />
          </div>
        </figure>
      </Container>
    </section>
  );
}
