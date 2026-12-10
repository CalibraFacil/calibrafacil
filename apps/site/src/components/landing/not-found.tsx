import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";

import { Button } from "@calibra-facil/ui/button";
import { OutOfToleranceIcon } from "@calibra-facil/ui/metrology-icons";

import { DOCS_URL, REPOSITORY_URL } from "@/lib/site";

import { Container, EXTERNAL } from "./section";

export function NotFound() {
  return (
    <section
      aria-labelledby="nao-encontrada-title"
      className="relative isolate"
    >
      <div
        aria-hidden
        className="site-grid pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_60%_60%_at_50%_40%,#000_10%,transparent_100%)]"
      />
      <Container className="py-24 sm:py-32">
        <div className="mx-auto max-w-[36rem] text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-2xl border bg-card text-warning shadow-xs">
            <HugeiconsIcon icon={OutOfToleranceIcon} className="size-7" />
          </span>
          <p className="mt-6 font-mono text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Erro 404 · fora da tolerância
          </p>
          <h1
            id="nao-encontrada-title"
            className="mt-3 text-[clamp(2rem,1.5rem+2vw,2.75rem)] leading-[1.08] font-semibold tracking-[-0.025em] text-foreground"
          >
            Página não encontrada.
          </h1>
          <p className="mx-auto mt-4 max-w-[44ch] text-base leading-relaxed text-muted-foreground sm:text-[1.0625rem]">
            O endereço não existe ou mudou. O site do CalibraFácil é uma página
            só; o guia de uso está na documentação e o código, no repositório.
          </p>
          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Button size="xl" render={<a href="/" />}>
              Ir para o início
            </Button>
            <Button size="xl" variant="outline" render={<a href={DOCS_URL} />}>
              Documentação
            </Button>
            <Button
              size="xl"
              variant="ghost"
              render={<a href={REPOSITORY_URL} {...EXTERNAL} />}
            >
              GitHub
              <HugeiconsIcon icon={ArrowUpRight01Icon} strokeWidth={1.75} />
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
