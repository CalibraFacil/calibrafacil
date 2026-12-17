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
import { appShot } from "./shots";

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
            <a href={runLocallyUrl()} className={PILL_PRIMARY}>
              {runLocallyLabel()}
              <ArrowRightIcon
                aria-hidden
                className="size-4 transition-transform duration-150 ease-out group-hover:translate-x-0.5"
              />
            </a>
            <a href={REPOSITORY_URL} {...EXTERNAL} className={PILL_GHOST}>
              <GithubIcon aria-hidden className="size-4" />
              <Trans>Ver no GitHub</Trans>
            </a>
            <ReleaseLink className="max-lg:hidden lg:ml-auto" />
          </div>
        </div>

        <figure className="c-enter m-0 mt-14 sm:mt-20">
          <div className="h-[420px] overflow-hidden rounded-t-[20px] border border-b-0 border-line bg-s1 p-1.5 pb-0 sm:h-[560px] sm:p-2 sm:pb-0 lg:h-[640px]">
            <div className="h-full overflow-hidden rounded-t-[13px] bg-bg ring-1 ring-line">
              <Shot
                spec={appShot()}
                className="max-sm:w-[880px] sm:max-lg:w-[1100px]"
                imgClassName="max-w-none"
              />
            </div>
          </div>
        </figure>
      </Container>
    </section>
  );
}
