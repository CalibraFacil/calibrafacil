import { ArrowUpRightIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";

import { DOCS_URL, REPOSITORY_URL } from "@/lib/site";

import { Container, EXTERNAL } from "./section";

export function NotFound() {
  return (
    <section aria-labelledby="nao-encontrada-title">
      <Container className="py-24 sm:py-36">
        <div className="max-w-[40rem]">
          <p className="text-[0.8125rem] text-tx-2">
            Erro 404 · fora da tolerância
          </p>
          <h1
            id="nao-encontrada-title"
            className="mt-4 text-[clamp(2.125rem,1.35rem+3.3vw,3.75rem)] leading-[1.04] font-semibold tracking-[-0.04em] text-tx"
          >
            Página não encontrada.{" "}
            <span className="text-tx-3">O endereço não existe ou mudou.</span>
          </h1>
          <p className="mt-6 max-w-[44ch] text-base leading-[1.55] text-tx-2">
            O site do CalibraFácil é uma página só; o guia de uso está na
            documentação e o código, no repositório.
          </p>
          <div className="mt-8 flex flex-col gap-2.5 sm:flex-row">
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
              <ArrowUpRightIcon />
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
