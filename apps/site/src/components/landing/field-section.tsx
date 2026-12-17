import type { ReactNode } from "react";
import { i18n } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { DatabaseIcon, MonitorIcon, WifiOffIcon } from "lucide-react";

import { REPOSITORY_URL } from "@/lib/site";

import { Nowrap } from "./citation";
import {
  Band,
  Cell,
  CellCaption,
  CellGroup,
  CellMedia,
  SectionHeading,
} from "./section";
import { Shot } from "./shot";
import { portalCertificateShot, portalShot } from "./shots";

const ISOLATION_URL = `${REPOSITORY_URL}/blob/main/docs/architecture/org-bound-db.md`;

const OFFLINE_AREAS = [
  msg`Calibrações`,
  msg`Ordens de serviço`,
  msg`Instrumentos`,
  msg`Clientes`,
];
const OFFLINE_STATUS = msg`Modo offline. Alterações locais serão sincronizadas quando a conexão voltar.`;

const POLICY = `CREATE POLICY tenant_isolation
  ON public."calibration_job"
  AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(
    current_setting(
      'calibra.organization_id', true),
    '')::text)`;

function Preview({
  description,
  children,
}: {
  description: string;
  children: ReactNode;
}) {
  return (
    <div
      role="img"
      aria-label={description}
      className="flex h-full flex-col justify-center"
    >
      <div aria-hidden>{children}</div>
    </div>
  );
}

function CertificateVisual() {
  return (
    <div className="overflow-hidden rounded-xl bg-bg ring-1 ring-line">
      <p className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-xs font-medium text-tx-2">
        <MonitorIcon aria-hidden className="size-3.5" />
        <Trans>Portal · Balança Analítica Ohaus PX224</Trans>
      </p>
      <Shot spec={portalCertificateShot()} />
    </div>
  );
}

function OfflineVisual() {
  const areaNames = OFFLINE_AREAS.map((area) => i18n._(area));
  const areas = areaNames.join(", ");
  const status = i18n._(OFFLINE_STATUS);
  return (
    <Preview
      description={t`O aplicativo desktop sem conexão: disponível offline para ${areas}, com o aviso “${status}”`}
    >
      <div className="overflow-hidden rounded-xl bg-bg ring-1 ring-line">
        <p className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-xs font-medium text-tx-2">
          <WifiOffIcon className="size-3.5" />
          {t`Desktop · sem conexão`}
        </p>
        <div className="px-4 py-4">
          <ul className="flex flex-wrap gap-1.5">
            {areaNames.map((area) => (
              <li
                key={area}
                className="rounded-md bg-ghost px-2 py-0.5 text-xs font-medium whitespace-nowrap text-tx ring-1 ring-line ring-inset"
              >
                {area}
              </li>
            ))}
          </ul>
          <p className="mt-3 flex gap-2 text-xs leading-[1.5] text-tx-2">
            <span className="mt-1 size-1.5 shrink-0 rounded-full bg-warn" />
            {status}
          </p>
        </div>
      </div>
    </Preview>
  );
}

function PolicyVisual() {
  const policy = POLICY.replace(/\s+/g, " ");
  return (
    <Preview
      description={t`A política tenant_isolation, gerada para cada tabela do laboratório; a da tabela calibration_job: ${policy}`}
    >
      <div className="overflow-hidden rounded-xl bg-bg ring-1 ring-line">
        <p className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-xs font-medium text-tx-2">
          <DatabaseIcon className="size-3.5" />
          {t`Banco · política em cada tabela`}
        </p>
        <pre className="overflow-hidden px-4 py-4 font-mono text-[0.6875rem] leading-[1.65] whitespace-pre text-tx">
          <code>{POLICY}</code>
        </pre>
      </div>
    </Preview>
  );
}

export function FieldSection() {
  return (
    <Band id="portal" labelledBy="portal-title">
      <SectionHeading
        id="portal-title"
        title={<Trans>O cliente acompanha os próprios instrumentos</Trans>}
        continuation={
          <Trans>
            Vencimentos, pedidos e certificados num portal com o domínio do
            laboratório
          </Trans>
        }
      />

      <CellGroup className="mt-12 sm:mt-16">
        <Cell>
          <figure className="m-0 flex flex-1 flex-col">
            <CellMedia className="px-5 pt-6 sm:px-10 sm:pt-10 lg:h-[392px]">
              <div className="overflow-hidden rounded-xl bg-bg ring-1 ring-line sm:max-lg:mx-auto sm:max-lg:w-[680px] lg:rounded-b-none">
                <Shot spec={portalShot()} />
              </div>
            </CellMedia>
            <figcaption className="contents">
              <CellCaption lead={<Trans>Os vencimentos primeiro</Trans>}>
                <Trans>
                  Menos <Nowrap>e-mail</Nowrap> e telefone para a sua equipe: o
                  cliente vê o que venceu, pede a calibração e baixa o
                  certificado.
                </Trans>
              </CellCaption>
            </figcaption>
          </figure>
        </Cell>
      </CellGroup>

      <CellGroup columns={3} className="mt-4">
        <Cell>
          <CellMedia className="flex h-[248px] flex-col justify-center px-5 sm:px-8">
            <CertificateVisual />
          </CellMedia>
          <CellCaption lead={<Trans>O cliente baixa os certificados</Trans>}>
            <Trans>
              Cada instrumento mostra o certificado em vigor, com o PDF e o link
              de verificação para repassar.
            </Trans>
          </CellCaption>
        </Cell>
        <Cell index={1}>
          <CellMedia className="flex h-[248px] flex-col justify-center px-5 sm:px-8">
            <OfflineVisual />
          </CellMedia>
          <CellCaption lead={<Trans>O técnico trabalha sem internet</Trans>}>
            <Trans>
              No aplicativo desktop, executa as calibrações atribuídas, abre
              ordens de serviço e cadastra instrumentos. A fila sincroniza ao
              reconectar.
            </Trans>
          </CellCaption>
        </Cell>
        <Cell index={2}>
          <CellMedia className="flex h-[248px] flex-col justify-center px-5 sm:px-8">
            <PolicyVisual />
          </CellMedia>
          <CellCaption
            lead={<Trans>Cada laboratório vê só os seus dados</Trans>}
            link={{
              href: ISOLATION_URL,
              label: t`Como o banco isola os laboratórios`,
            }}
          >
            <Trans>
              O próprio banco recusa toda consulta que não informe o
              laboratório.
            </Trans>
          </CellCaption>
        </Cell>
      </CellGroup>
    </Band>
  );
}
