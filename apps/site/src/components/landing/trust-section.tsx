import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  ArrowUpRight01Icon,
  DatabaseLockedIcon,
  LicenseIcon,
  LockIcon,
  ServerStack01Icon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons";

import {
  DecisionRuleIcon,
  DigitalSignatureIcon,
  TraceabilityChainIcon,
} from "@calibra-facil/ui/metrology-icons";

import { README_URL, REPOSITORY_URL } from "@/lib/site";

import { Nowrap, keepCitations } from "./citation";
import { Container, EXTERNAL, SectionHeading } from "./section";

const BLOB = `${REPOSITORY_URL}/blob/main`;
const TREE = `${REPOSITORY_URL}/tree/main`;

// Each claim is a mechanism the repository enforces, with the place a reader
// can check it.
const CLAIMS: {
  icon: IconSvgElement;
  title: string;
  body: string;
  where: string;
  href: string;
}[] = [
  {
    icon: LicenseIcon,
    title: "Código aberto, licença MIT",
    body: "Use, modifique e hospede onde quiser, inclusive comercialmente. Todo o sistema está no repositório: API, interfaces, motor de cálculo e assinatura.",
    where: "LICENSE",
    href: `${BLOB}/LICENSE`,
  },
  {
    icon: ServerStack01Icon,
    title: "Hospedado por você",
    body: "Um servidor com Docker roda o sistema inteiro, HTTPS incluído. Imagens para x86-64 e ARM64 a cada versão. Nenhuma conta proprietária é obrigatória.",
    where: "DEPLOYMENT.md",
    href: `${BLOB}/DEPLOYMENT.md`,
  },
  {
    icon: ViewOffSlashIcon,
    title: "Sem rastreamento de terceiros",
    body: "Nenhum SDK de analytics, replay ou rastreamento de erros. Um erro do servidor vira uma linha de log redigida, que fica no seu próprio servidor.",
    where: "packages/shared/src/telemetry",
    href: `${TREE}/packages/shared/src/telemetry`,
  },
  {
    icon: DatabaseLockedIcon,
    title: "Isolamento no banco de dados",
    body: "Row-level security do PostgreSQL em toda tabela de laboratório. A aplicação conecta com um papel de baixo privilégio e cada consulta roda presa a um laboratório; o que cruza laboratórios por desenho (identidade, rotinas agendadas, o portal) passa por um caminho de sistema nomeado e documentado.",
    where: "docs/architecture/org-bound-db.md",
    href: `${BLOB}/docs/architecture/org-bound-db.md`,
  },
  {
    icon: DigitalSignatureIcon,
    title: "Assinatura PAdES ICP-Brasil",
    body: "Certificados assinados com o A1 do laboratório, guardado cifrado, e carimbo do tempo (RFC 3161) quando o servidor tem uma ACT configurada. A verificação pública confere assinatura e cadeia, e a revogação pela LCR quando a lista pode ser obtida.",
    where: "packages/signing",
    href: `${TREE}/packages/signing`,
  },
  {
    icon: LockIcon,
    title: "Estados que o banco garante",
    body: "Cada ciclo de vida é uma máquina de estados, e gatilhos no PostgreSQL recusam qualquer transição fora dela. A versão aprovada não muda; muda por retificação.",
    where: "docs/architecture/state-machines.md",
    href: `${BLOB}/docs/architecture/state-machines.md`,
  },
  {
    icon: TraceabilityChainIcon,
    title: "Cálculo reproduzível",
    body: "O código do motor de incerteza é fixado por hash e validado contra resultados de referência a cada versão, com dossiê publicado.",
    where: "validation/math-engine",
    href: `${TREE}/validation/math-engine`,
  },
];

export function TrustSection() {
  return (
    <section
      id="confianca"
      aria-labelledby="confianca-title"
      className="border-t bg-[color-mix(in_oklab,var(--foreground)_2.5%,var(--background))] py-20 sm:py-28"
    >
      <Container>
        <SectionHeading
          id="confianca-title"
          eyebrow="Confiança"
          title="Nada para acreditar sob palavra. Tudo para conferir no código."
          lede="O CalibraFácil começou como um SaaS comercial usado em produção por laboratórios acreditados no Brasil e hoje é mantido como código aberto pela comunidade. Cada garantia abaixo aponta para onde ela está implementada."
        />

        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CLAIMS.map((claim) => (
            <li
              key={claim.title}
              className="flex flex-col rounded-2xl border bg-card p-6 shadow-xs"
            >
              <HugeiconsIcon
                icon={claim.icon}
                className="size-6 text-primary"
                strokeWidth={1.5}
              />
              <h3 className="mt-5 text-base font-semibold tracking-[-0.01em] text-foreground">
                {keepCitations(claim.title)}
              </h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">
                {keepCitations(claim.body)}
              </p>
              <a
                href={claim.href}
                {...EXTERNAL}
                className="group mt-5 -mb-2 inline-flex min-h-11 items-center gap-1.5 self-start font-mono text-xs text-foreground underline decoration-foreground/20 underline-offset-4 transition-colors duration-150 ease-out hover:decoration-primary"
              >
                <span className="sr-only">Conferir no repositório: </span>
                {claim.where}
                <HugeiconsIcon
                  icon={ArrowUpRight01Icon}
                  className="size-3.5 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
                />
              </a>
            </li>
          ))}
          <li className="flex flex-col rounded-2xl border border-dashed border-foreground/15 p-6 sm:col-span-2">
            <HugeiconsIcon
              icon={DecisionRuleIcon}
              className="size-6 text-muted-foreground"
              strokeWidth={1.5}
            />
            <h3 className="mt-5 text-base font-semibold tracking-[-0.01em] text-foreground">
              E o que ele não faz
            </h3>
            <p className="mt-1.5 max-w-[60ch] flex-1 text-sm leading-relaxed text-muted-foreground">
              O software é fornecido como está, sem garantia. Cada laboratório
              valida o uso que faz dele (<Nowrap>ISO/IEC 17025</Nowrap> §7.2.2 e
              §7.11) e responde pelos resultados e certificados que emite. O
              sistema estrutura o registro para que as decisões fiquem
              documentadas e rastreáveis; a decisão técnica continua sendo do
              responsável. Os dossiês de validação são referências técnicas, não
              aprovações.
            </p>
            <a
              href={README_URL}
              {...EXTERNAL}
              className="group mt-5 -mb-2 inline-flex min-h-11 items-center gap-1.5 self-start font-mono text-xs text-foreground underline decoration-foreground/20 underline-offset-4 transition-colors duration-150 ease-out hover:decoration-primary"
            >
              <span className="sr-only">Conferir no repositório: </span>
              README
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                className="size-3.5 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
              />
            </a>
          </li>
        </ul>
      </Container>
    </section>
  );
}
