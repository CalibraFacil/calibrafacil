import type { ReactNode } from "react";
import {
  ArrowUpRightIcon,
  DatabaseIcon,
  MonitorIcon,
  WifiOffIcon,
} from "lucide-react";

import { cn } from "@calibra-facil/ui/utils";

import { REPOSITORY_URL } from "@/lib/site";

import { Nowrap } from "./citation";
import {
  Container,
  EXTERNAL,
  LEDE,
  PROOF_LINK,
  SectionTitle,
  reveal,
} from "./section";
import { Frame, Shot } from "./shot";
import { PORTAL_CERTIFICATE_SHOT, PORTAL_SHOT } from "./shots";

/*
 * The portal as a product band: the statement, the client's list of
 * instruments at the column's full width (the same customer and balance as
 * the record above), then three cards, each with a small real visual: the
 * portal's own certificate row, the desktop app's offline state in its own
 * words, and the database policy that keeps laboratories apart.
 */

const ISOLATION_URL = `${REPOSITORY_URL}/blob/main/docs/architecture/org-bound-db.md`;

// apps/web/src/runtime/sync-status.tsx: what the desktop keeps working
// without a connection, and the sentence it shows meanwhile.
const OFFLINE_AREAS = [
  "Calibrações",
  "Ordens de serviço",
  "Instrumentos",
  "Clientes",
];
const OFFLINE_STATUS =
  "Modo offline. Alterações locais serão sincronizadas quando a conexão voltar.";

// The generated policy on calibration_job (packages/db/sql/schema-extras.sql),
// word for word, wrapped only at its spaces.
const POLICY = `CREATE POLICY tenant_isolation
  ON public."calibration_job"
  AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(
    current_setting(
      'calibra.organization_id', true),
    '')::text)`;

/** The one preview style of the three cards: a labelled header, a body. */
function Preview({
  icon,
  label,
  description,
  children,
}: {
  icon: ReactNode;
  label: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div role="img" aria-label={description} className="flex h-full flex-col">
      <p className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-xs font-medium text-tx-2">
        {icon}
        {label}
      </p>
      <div
        aria-hidden
        className="flex flex-1 flex-col justify-center px-4 py-3"
      >
        {children}
      </div>
    </div>
  );
}

function CertificateVisual() {
  return (
    <div className="flex h-full flex-col">
      <p className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-xs font-medium text-tx-2">
        <MonitorIcon aria-hidden className="size-3.5" />
        Portal · Balança Analítica Marte AUY220
      </p>
      <div className="flex flex-1 items-center overflow-hidden">
        <Shot spec={PORTAL_CERTIFICATE_SHOT} />
      </div>
    </div>
  );
}

function OfflineVisual() {
  return (
    <Preview
      icon={<WifiOffIcon className="size-3.5" />}
      label="Desktop · sem conexão"
      description={`O aplicativo desktop sem conexão: disponível offline para ${OFFLINE_AREAS.join(", ")}, com o aviso “${OFFLINE_STATUS}”`}
    >
      <ul className="flex flex-wrap gap-1.5">
        {OFFLINE_AREAS.map((area) => (
          <li
            key={area}
            className="rounded-md border border-line-2 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-tx"
          >
            {area}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-[1.5] text-tx-2">{OFFLINE_STATUS}</p>
    </Preview>
  );
}

function PolicyVisual() {
  return (
    <Preview
      icon={<DatabaseIcon className="size-3.5" />}
      label="Banco · política em cada tabela"
      description={`A política tenant_isolation, gerada para cada tabela do laboratório; a da tabela calibration_job: ${POLICY.replace(/\s+/g, " ")}`}
    >
      <pre className="overflow-hidden font-mono text-[0.6875rem] leading-[1.6] whitespace-pre text-tx">
        <code>{POLICY}</code>
      </pre>
    </Preview>
  );
}

function Card({
  visual,
  title,
  children,
  index,
}: {
  visual: ReactNode;
  title: string;
  children: ReactNode;
  index: number;
}) {
  return (
    <li
      {...reveal(index)}
      className="grid content-start gap-4 md:max-lg:grid-cols-[362px_minmax(0,1fr)] md:max-lg:items-center md:max-lg:gap-8 lg:grid-rows-[224px_auto]"
    >
      <Frame className="sm:h-[224px]">{visual}</Frame>
      <div>
        <h3 className="text-xl leading-[1.25] font-semibold tracking-[-0.018em] text-tx">
          {title}
        </h3>
        <div className="mt-2 text-[0.9375rem] leading-[1.6] text-tx-2">
          {children}
        </div>
      </div>
    </li>
  );
}

export function FieldSection() {
  return (
    <section
      id="portal"
      aria-labelledby="portal-title"
      className="border-y border-line bg-band py-16 sm:py-24"
    >
      <Container>
        <div {...reveal()} className="max-w-[44rem]">
          <SectionTitle id="portal-title">
            O cliente acompanha os próprios instrumentos
          </SectionTitle>
          <p className={cn(LEDE, "mt-4")}>
            Vencimentos, pedidos e certificados num portal com o domínio do
            laboratório: menos <Nowrap>e-mail</Nowrap> e telefone para a sua
            equipe.
          </p>
        </div>

        <figure {...reveal(1)} className="m-0 mt-12 sm:mt-14">
          <Frame>
            {/* A tablet's capture is the table's own 680px, centred. */}
            <Shot
              spec={PORTAL_SHOT}
              className="sm:max-lg:mx-auto sm:max-lg:w-[680px]"
            />
          </Frame>
        </figure>

        <ul className="mt-12 grid gap-12 sm:mt-14 lg:grid-cols-3 lg:gap-6">
          <Card
            index={0}
            title="O cliente baixa os certificados"
            visual={<CertificateVisual />}
          >
            Cada instrumento mostra o certificado em vigor, com o PDF e o link
            de verificação para repassar.
          </Card>
          <Card
            index={1}
            title="O técnico trabalha sem internet"
            visual={<OfflineVisual />}
          >
            No aplicativo desktop, executa as calibrações atribuídas, abre
            ordens de serviço e cadastra instrumentos. A fila sincroniza ao
            reconectar.
          </Card>
          <Card
            index={2}
            title="Cada laboratório vê só os seus dados"
            visual={<PolicyVisual />}
          >
            <p>
              O próprio banco recusa toda consulta que não informe o
              laboratório.
            </p>
            <a
              href={ISOLATION_URL}
              {...EXTERNAL}
              className={cn(PROOF_LINK, "mt-2")}
            >
              Como o banco isola os laboratórios
              <ArrowUpRightIcon
                aria-hidden
                className="size-3.5 text-tx-2 transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              />
            </a>
          </Card>
        </ul>
      </Container>
    </section>
  );
}
