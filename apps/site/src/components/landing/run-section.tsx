import { useRef } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

import { CODESPACES_URL, DEPLOYMENT_URL, REPOSITORY_URL } from "@/lib/site";

import { CopyButton } from "./copy-button";
import { Methods } from "./uncertainty-section";
import {
  BODY,
  BUTTON_PRIMARY,
  BUTTON_QUIET,
  Band,
  EXTERNAL,
  SectionHead,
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
    <div className="c-term c-window flex flex-col">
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
        className="px-5 pt-5 pb-5 font-mono text-xs leading-[1.9] whitespace-pre-wrap text-tx [font-variant-ligatures:none] sm:px-8 sm:pt-6 sm:text-sm"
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
      <p className="overflow-x-auto border-t border-line px-5 py-4 font-mono text-[0.8125rem] leading-[1.8] text-tx-2 sm:px-8">
        {afterLines().map((line) => (
          <span key={line} className="block whitespace-nowrap">
            {line}
          </span>
        ))}
      </p>
    </div>
  );
}

export function RunSection() {
  return (
    <Band id="rodar" labelledBy="rodar-title">
      <SectionHead
        id="rodar-title"
        title={<Trans>Seu laboratório, no seu servidor</Trans>}
      >
        <Trans>
          Código aberto, sem versão hospedada. Cinco comandos sobem o
          laboratório de demonstração.
        </Trans>
      </SectionHead>
      <div className="mt-10 grid gap-10 sm:mt-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <Terminal />
        <div className="flex flex-col gap-8">
          <p className={BODY}>{requirements()}</p>
          <div className="flex flex-wrap gap-2.5">
            <a href={DEPLOYMENT_URL} {...EXTERNAL} className={BUTTON_PRIMARY}>
              <Trans>Guia de hospedagem</Trans>
            </a>
            <a href={CODESPACES_URL} {...EXTERNAL} className={BUTTON_QUIET}>
              <Trans>Abrir no GitHub Codespaces</Trans>
            </a>
          </div>
          <div className="border-t border-line pt-7">
            <Methods />
          </div>
        </div>
      </div>
    </Band>
  );
}
