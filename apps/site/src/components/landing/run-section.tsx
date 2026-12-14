import { useRef } from "react";
import { i18n, type MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { ArrowUpRightIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import { cn } from "@calibra-facil/ui/utils";

import {
  CODESPACES_URL,
  DEPLOYMENT_URL,
  DOCS_URL,
  docsUrl,
  REPOSITORY_URL,
} from "@/lib/site";

import { CopyButton } from "./copy-button";
import { Methods } from "./uncertainty-section";
import { Container, EXTERNAL, LEDE, PROOF_LINK, reveal } from "./section";

const LOCAL_APP_URL = "http://localhost:5173";
const LOCAL_INBOX_URL = "http://localhost:8025";

export const QUICK_START = `git clone \\\n  ${REPOSITORY_URL}.git\ncd calibrafacil\npnpm install\npnpm setup:dev\npnpm dev`;

export function requirements(): string {
  return t`Precisa de Node.js 24, pnpm 11, Bun 1.x e Docker com Compose. O Docker sobe PostgreSQL, armazenamento S3, Gotenberg e a caixa de entrada local.`;
}

function oneLine(command: string): string {
  return command.replace(/ \\\n\s*/g, " ");
}

function slashParts(text: string): { key: number; part: string }[] {
  const parts = text.split("/");
  return parts.map((part, index) => ({
    key: parts.slice(0, index).join("/").length,
    part,
  }));
}

function SlashBreaks({ text }: { text: string }) {
  const parts = slashParts(text);
  return (
    <>
      {parts.map(({ key, part }, index) => (
        <span key={key}>
          {part}
          {index < parts.length - 1 ? (
            <>
              /<wbr />
            </>
          ) : null}
        </span>
      ))}
    </>
  );
}

function afterLines(): string[] {
  const appUrl = LOCAL_APP_URL;
  const inboxUrl = LOCAL_INBOX_URL;
  const email = "admin@laboratorio.test";
  return [
    t`# abra ${appUrl}`,
    t`# entre como ${email}`,
    t`# link de acesso: ${inboxUrl}`,
  ];
}

function Terminal() {
  const codeRef = useRef<HTMLElement>(null);
  return (
    <div className="c-term c-frame flex flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-line py-1.5 pr-1.5 pl-3.5 sm:pl-5">
        <span className="text-[0.8125rem] text-tx-2">
          <Trans>Terminal</Trans>
        </span>
        <CopyButton
          value={oneLine(QUICK_START)}
          label={t`Copiar os comandos de instalação`}
          copiedMessage={t`Copiado: os comandos de instalação`}
          selectOnFailure={codeRef}
        />
      </div>
      <pre
        tabIndex={0}
        className="px-3.5 pt-4 pb-3 font-mono text-xs leading-[1.9] whitespace-pre-wrap text-tx [font-variant-ligatures:none] sm:px-5 sm:pt-5 sm:text-sm"
      >
        <code ref={codeRef}>
          {QUICK_START.split("\n").map((line, index) => (
            <span key={line}>
              {index > 0 ? "\n" : null}
              <span
                className={
                  line.startsWith("  ")
                    ? "inline-block pl-[2ch]"
                    : "before:mr-2 before:text-tx-3 before:content-['$']"
                }
              >
                <SlashBreaks text={line.trimStart()} />
              </span>
            </span>
          ))}
        </code>
      </pre>
      <p className="overflow-x-auto border-t border-line px-3.5 py-3 font-mono text-xs leading-[1.8] text-tx-2 sm:px-5">
        {afterLines().map((line) => (
          <span key={line} className="block whitespace-nowrap">
            {line}
          </span>
        ))}
      </p>
    </div>
  );
}

const LINKS: {
  label: MessageDescriptor;
  href: string;
  external?: boolean;
}[] = [
  {
    label: msg`Abrir no GitHub Codespaces`,
    href: CODESPACES_URL,
    external: true,
  },
  { label: msg`Ler a documentação`, href: DOCS_URL },
];

export function RunSection() {
  return (
    <section id="rodar" aria-labelledby="rodar-title" className="bg-stage">
      <Container className="py-16 sm:py-24">
        <div {...reveal()} className="max-w-[46rem]">
          <h2
            id="rodar-title"
            className="text-[clamp(2rem,1.3rem+2.8vw,3.25rem)] leading-[1.06] font-semibold tracking-[-0.032em] text-tx"
          >
            <Trans>Seu laboratório, no seu servidor</Trans>
          </h2>
          <p className={cn(LEDE, "mt-4")}>
            <Trans>
              Código aberto sob a licença MIT. Não há versão hospedada: cinco
              comandos sobem um laboratório de demonstração com cerca de 130
              calibrações em todas as etapas, como as desta página.
            </Trans>
          </p>
        </div>
        <div className="mt-10 grid items-start gap-8 sm:mt-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
          <div {...reveal(1)} className="min-w-0">
            <Terminal />
          </div>
          <div {...reveal(2)} className="min-w-0">
            <p className="text-sm leading-[1.6] text-tx-2">{requirements()}</p>
            <div className="mt-6 flex flex-col items-start gap-3">
              <Button
                size="xl"
                className="group rounded-full px-5 transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] max-sm:w-full"
                render={<a href={DEPLOYMENT_URL} {...EXTERNAL} />}
              >
                <Trans>Guia de hospedagem</Trans>
                <ArrowUpRightIcon className="transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Button>
              {LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href === DOCS_URL ? docsUrl() : link.href}
                  {...(link.external ? EXTERNAL : {})}
                  className={PROOF_LINK}
                >
                  {i18n._(link.label)}
                </a>
              ))}
            </div>
            <div className="mt-8 border-t border-line pt-6">
              <Methods />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
