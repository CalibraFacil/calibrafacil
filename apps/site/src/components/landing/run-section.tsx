import { useRef } from "react";
import { i18n, type MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { ArrowUpRightIcon } from "lucide-react";

import {
  CODESPACES_URL,
  DEPLOYMENT_URL,
  DOCS_URL,
  docsUrl,
  REPOSITORY_URL,
} from "@/lib/site";

import { CopyButton } from "./copy-button";
import { Methods } from "./uncertainty-section";
import {
  Band,
  Cell,
  CellGroup,
  EXTERNAL,
  PILL_PRIMARY,
  SectionHeading,
} from "./section";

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
    <div className="c-term flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-5 sm:pl-8">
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
        className="flex-1 px-5 pt-5 pb-4 font-mono text-xs leading-[1.9] whitespace-pre-wrap text-tx [font-variant-ligatures:none] sm:px-8 sm:pt-6 sm:text-sm"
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
      <p className="overflow-x-auto border-t border-line px-5 py-4 font-mono text-xs leading-[1.8] text-tx-2 sm:px-8">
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
    <Band id="rodar" labelledBy="rodar-title">
      <SectionHeading
        id="rodar-title"
        title={<Trans>Seu laboratório, no seu servidor</Trans>}
        continuation={
          <Trans>Código aberto sob a licença MIT, sem versão hospedada</Trans>
        }
      />
      <CellGroup
        columns={2}
        className="mt-12 sm:mt-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
      >
        <Cell className="bg-s1">
          <Terminal />
        </Cell>
        <Cell index={1}>
          <div className="flex flex-1 flex-col px-5 py-6 sm:px-8 sm:py-8">
            <p className="text-[0.9375rem] leading-[1.6] text-tx-2">
              <Trans>
                Cinco comandos sobem um laboratório de demonstração com cerca de
                80 calibrações em todas as etapas, como as desta página.
              </Trans>{" "}
              {requirements()}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <a href={DEPLOYMENT_URL} {...EXTERNAL} className={PILL_PRIMARY}>
                <Trans>Guia de hospedagem</Trans>
                <ArrowUpRightIcon
                  aria-hidden
                  className="size-4 transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </a>
              {LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href === DOCS_URL ? docsUrl() : link.href}
                  {...(link.external ? EXTERNAL : {})}
                  className="inline-flex min-h-11 items-center text-[0.9375rem] font-medium text-tx underline decoration-line-2 underline-offset-4 transition-colors duration-150 ease-out hover:decoration-tx sm:min-h-0"
                >
                  {i18n._(link.label)}
                </a>
              ))}
            </div>
            <div className="mt-auto border-t border-line pt-6 max-lg:mt-8">
              <Methods />
            </div>
          </div>
        </Cell>
      </CellGroup>
    </Band>
  );
}
