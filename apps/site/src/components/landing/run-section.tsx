import { useRef, type ReactNode } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  ArrowUpRight01Icon,
  Book02Icon,
  CloudServerIcon,
  GitForkIcon,
  GithubIcon,
  LaptopIcon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons";

import { Button } from "@calibra-facil/ui/button";

import {
  CODESPACES_URL,
  CONTRIBUTING_URL,
  DEPLOYMENT_URL,
  DISCUSSIONS_URL,
  DOCS_URL,
  REPOSITORY_URL,
} from "@/lib/site";

import { CopyButton } from "./copy-button";
import { Container, EXTERNAL, SectionHeading } from "./section";

type Step = {
  /** Stable within its track, for the list key. */
  id: string;
  label: ReactNode;
  /** What to run, line by line; a step without one is an instruction. */
  command?: string;
  /** Names the command for the copy button: "o comando de clonar". */
  subject?: string;
};

type Track = {
  icon: IconSvgElement;
  title: string;
  audience: string;
  steps: Step[];
  /** What the track needs, under the steps. */
  note: string;
  /** Another way to the same result, after the note. */
  alternative?: ReactNode;
};

const LOCAL_APP_URL = "http://localhost:5173";
const LOCAL_INBOX_URL = "http://localhost:8025";

// The README's Quick start and Self-hosting (with deploy/setup.sh), step for
// step; app.test.tsx compares the commands and the requirements with the
// README, .nvmrc and the root package.json.
export const TRACKS: Track[] = [
  {
    icon: LaptopIcon,
    title: "Na sua máquina",
    audience: "Para avaliar: a TI ou quem vai testar o sistema.",
    steps: [
      {
        id: "clone",
        label: "Clone o repositório",
        command: `git clone \\\n  ${REPOSITORY_URL}.git\ncd calibrafacil`,
        subject: "os comandos de clonar o repositório",
      },
      {
        id: "install",
        label: "Instale e crie o laboratório de demonstração",
        command: "pnpm install\npnpm setup:dev",
        subject: "os comandos de instalação",
      },
      {
        id: "dev",
        label: "Suba a API, o sistema do laboratório e o portal",
        command: "pnpm dev",
        subject: "o comando de subir o sistema",
      },
      {
        id: "open",
        label: (
          <>
            Abra <Code>{LOCAL_APP_URL}</Code> e entre com{" "}
            <Code>admin@laboratorio.test</Code>, sem senha: o e-mail de acesso
            chega na caixa de entrada local, em <Code>{LOCAL_INBOX_URL}</Code>.
          </>
        ),
      },
    ],
    note: "Precisa de Node.js 24, pnpm 11, Bun 1.x e Docker com Compose. O Docker sobe PostgreSQL, armazenamento S3, Gotenberg e a caixa de entrada local. Nenhuma conta na nuvem.",
    alternative: (
      <>
        Sem instalar nada:{" "}
        <a
          href={CODESPACES_URL}
          {...EXTERNAL}
          className="font-medium text-foreground underline decoration-foreground/25 underline-offset-4 transition-colors duration-150 ease-out hover:decoration-primary"
        >
          abra no GitHub Codespaces
        </a>
        , que instala tudo e cria o laboratório de demonstração; depois rode{" "}
        <Code>pnpm dev</Code> e abra a porta 5173.
      </>
    ),
  },
  {
    icon: CloudServerIcon,
    title: "No seu servidor",
    audience: "Para usar em produção, com os domínios do laboratório.",
    steps: [
      {
        id: "download",
        label: "Baixe a configuração de produção",
        command: `git clone --depth 1 \\\n  ${REPOSITORY_URL}.git\ncd calibrafacil/deploy`,
        subject: "os comandos de baixar a configuração",
      },
      {
        id: "env",
        label: "Gere o deploy/.env com segredos novos",
        command: "./setup.sh",
        subject: "o comando de gerar o .env",
      },
      {
        id: "edit",
        label: (
          <>
            Edite o <Code>deploy/.env</Code>: <Code>APP_URL</Code>,{" "}
            <Code>PORTAL_URL</Code>, <Code>FILES_URL</Code>,{" "}
            <Code>EMAIL_FROM</Code> e <Code>SMTP_*</Code>. Aponte os três
            domínios para o servidor e abra as portas 80 e 443.
          </>
        ),
      },
      {
        id: "up",
        label: "Suba os serviços, com HTTPS",
        command: "docker compose up -d",
        subject: "o comando de subir os serviços",
      },
      {
        id: "lab",
        label: "Crie o seu laboratório",
        command:
          'docker compose exec api bun src/cli/create-lab.ts \\\n  --name "Meu Laboratório" --email voce@example.com',
        subject: "o comando de criar o laboratório",
      },
    ],
    note: "Um servidor com Docker roda tudo. Atualizações, backups e bancos gerenciados estão no guia de hospedagem.",
  },
];

/** An inline identifier in running text. */
function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-muted px-1 py-px font-mono text-[0.8125rem] text-foreground [overflow-wrap:anywhere]">
      {children}
    </code>
  );
}

/**
 * The command as one paste runs it: each " \" continuation joined to the
 * line it continues, so it also runs in a shell that does not read a trailing
 * backslash as a line continuation (PowerShell, cmd).
 */
function oneLine(command: string): string {
  return command.replace(/ \\\n\s*/g, " ");
}

/**
 * A command to run. It keeps its lines as written (a URL never breaks in the
 * middle) and scrolls sideways inside its box on a narrow screen, with a
 * shadow at the edge that has more to scroll to. The copy button copies the
 * one-line form.
 */
function CommandBlock({
  command,
  subject,
}: {
  command: string;
  subject: string;
}) {
  const codeRef = useRef<HTMLElement>(null);
  return (
    <div className="site-code mt-2 flex items-start rounded-lg">
      <pre
        tabIndex={0}
        className="site-scroll-x min-w-0 flex-1 content-center overflow-x-auto rounded-lg py-2.5 pl-3.5 font-mono pointer-coarse:min-h-11 text-[0.8125rem] leading-relaxed whitespace-pre text-foreground [font-variant-ligatures:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <code ref={codeRef}>{command}</code>
      </pre>
      <CopyButton
        value={oneLine(command)}
        subject={subject}
        selectOnFailure={codeRef}
        className="m-1.5 shrink-0"
      />
    </div>
  );
}

const COMMUNITY: {
  icon: IconSvgElement;
  title: string;
  body: string;
  href: string;
  external: boolean;
}[] = [
  {
    icon: Book02Icon,
    title: "Documentação",
    body: "Guia de uso do sistema, em português.",
    href: DOCS_URL,
    external: false,
  },
  {
    icon: GitForkIcon,
    title: "Contribuir",
    body: "Correções, métodos e documentação entram por pull request.",
    href: CONTRIBUTING_URL,
    external: true,
  },
  {
    icon: UserMultiple02Icon,
    title: "Discussões",
    body: "Dúvidas e ideias. Sem suporte comercial nem prazo de resposta.",
    href: DISCUSSIONS_URL,
    external: true,
  },
];

export function RunSection() {
  return (
    <section
      id="rodar"
      aria-labelledby="rodar-title"
      className="border-t py-20 sm:py-28"
    >
      <Container>
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            id="rodar-title"
            eyebrow="Instalar"
            title="Instale e rode, com um laboratório de demonstração."
            lede="Não há demonstração hospedada: o sistema roda numa máquina sua. A instalação local, para a TI avaliar, cria clientes, equipamentos e cerca de 130 calibrações em todas as etapas, para o sistema abrir como um laboratório em funcionamento. Todos os nomes e documentos são fictícios."
          />
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
            <Button
              size="lg"
              className="pointer-coarse:min-h-11"
              render={<a href={REPOSITORY_URL} {...EXTERNAL} />}
            >
              <HugeiconsIcon icon={GithubIcon} strokeWidth={1.75} />
              Ver no GitHub
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="pointer-coarse:min-h-11"
              render={<a href={DEPLOYMENT_URL} {...EXTERNAL} />}
            >
              Guia de hospedagem
              <HugeiconsIcon icon={ArrowUpRight01Icon} strokeWidth={1.75} />
            </Button>
          </div>
        </div>

        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          {TRACKS.map((track) => (
            <div
              key={track.title}
              className="flex min-w-0 flex-col rounded-2xl border bg-card shadow-xs"
            >
              <div className="flex items-start gap-3 border-b px-5 py-4">
                <HugeiconsIcon
                  icon={track.icon}
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  strokeWidth={1.5}
                />
                <div>
                  <h3 className="text-base font-semibold text-foreground">
                    {track.title}
                  </h3>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {track.audience}
                  </p>
                </div>
              </div>
              <ol className="flex-1 px-5 py-2">
                {track.steps.map((step, index) => (
                  <li key={step.id} className="py-3">
                    <p className="flex gap-2 text-sm leading-relaxed text-muted-foreground">
                      <span className="mt-px font-mono text-xs text-primary tabular-nums">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0">{step.label}</span>
                    </p>
                    {step.command ? (
                      <CommandBlock
                        command={step.command}
                        subject={step.subject ?? "o comando"}
                      />
                    ) : null}
                  </li>
                ))}
              </ol>
              <div className="space-y-2 border-t px-5 py-4 text-sm leading-relaxed text-muted-foreground">
                <p>{track.note}</p>
                {track.alternative ? <p>{track.alternative}</p> : null}
              </div>
            </div>
          ))}
        </div>

        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {COMMUNITY.map((item) => (
            <li key={item.title}>
              <a
                href={item.href}
                {...(item.external ? EXTERNAL : {})}
                className="group flex h-full gap-3.5 rounded-2xl border bg-card p-5 shadow-xs transition-colors duration-150 ease-out hover:bg-accent"
              >
                <HugeiconsIcon
                  icon={item.icon}
                  className="mt-0.5 size-5 shrink-0 text-muted-foreground transition-colors duration-150 ease-out group-hover:text-primary"
                  strokeWidth={1.5}
                />
                <span>
                  <span className="block text-[0.9375rem] font-semibold text-foreground">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">
                    {item.body}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
