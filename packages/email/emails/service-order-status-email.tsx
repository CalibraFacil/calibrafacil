/** @jsxRuntime automatic */
/** @jsxImportSource react */
import type { ReactNode } from "react";
import {
  SERVICE_ORDER_STATUS,
  SERVICE_ORDER_STATUSES,
  type ServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
import {
  ServiceOrderEmailLayout,
  ServiceOrderStatusBadge,
  ServiceOrderStatusRow,
} from "./service-order-email-layout";
import {
  DetailBox,
  DetailRow,
  EmailCard,
  emailBrandName,
  Paragraph,
  Title,
  type EmailBrand,
} from "./components/email-layout";

interface StatusEmailContext {
  labName: string;
  customerName: string;
  serviceOrderNumber: string;
  statusLabel: string;
}

interface ServiceOrderStatusEmailCopy {
  readonly req: string;
  subject: (serviceOrderNumber: string) => string;
  previewText: (context: StatusEmailContext) => string;
  badge: string;
  title: (context: StatusEmailContext) => ReactNode;
  intro: (context: StatusEmailContext) => ReactNode;
  detailLabel?: string;
  outro: (context: StatusEmailContext) => ReactNode;
}

const STAGE_UPDATE = {
  req: "REQ-SOEMAIL-042",
  subject: (n) => `OS ${n} — atualização do serviço`,
  previewText: ({ serviceOrderNumber, statusLabel }) =>
    `OS ${serviceOrderNumber} — ${statusLabel.toLowerCase()}.`,
  badge: "Atualização do serviço",
  title: ({ statusLabel }) => <>Atualização: {statusLabel}</>,
  intro: ({ customerName, labName }) => (
    <Paragraph>
      Olá, {customerName}! {labName} tem uma atualização sobre a sua ordem de
      serviço.
    </Paragraph>
  ),
  detailLabel: "Etapa atual",
} satisfies Omit<ServiceOrderStatusEmailCopy, "outro">;

function StageUpdateClosing({ labName }: { labName: string }) {
  return (
    <Paragraph>
      Informaremos você quando houver mais novidades. Obrigado pela paciência e
      pela confiança em {labName}!
    </Paragraph>
  );
}

const STATUS_EMAIL_COPY = {
  opened: null,
  awaiting_quote_approval: null,
  quote_approved: null,
  quote_rejected: null,

  awaiting_tech_evaluation: {
    req: "REQ-SOEMAIL-043",
    subject: (n) => `OS ${n} — aguardando avaliação técnica`,
    previewText: ({ serviceOrderNumber }) =>
      `OS ${serviceOrderNumber} — aguardando avaliação técnica.`,
    badge: "Aguardando avaliação",
    title: () => "Instrumento aguarda avaliação técnica",
    intro: ({ customerName, serviceOrderNumber, labName }) => (
      <Paragraph>
        Olá, {customerName}! Seu instrumento na ordem de serviço{" "}
        {serviceOrderNumber} está aguardando avaliação técnica pela equipe
        especializada de {labName}.
      </Paragraph>
    ),
    outro: () => (
      <Paragraph>
        Em breve nossa equipe técnica realizará a avaliação e informaremos você
        sobre os próximos passos. Obrigado pela paciência!
      </Paragraph>
    ),
  },
  under_evaluation: {
    req: "REQ-SOEMAIL-044",
    subject: (n) => `OS ${n} — em avaliação técnica`,
    previewText: ({ serviceOrderNumber }) =>
      `OS ${serviceOrderNumber} — em avaliação técnica.`,
    badge: "Em avaliação técnica",
    title: () => "Avaliação técnica em andamento",
    intro: ({ customerName, serviceOrderNumber, labName }) => (
      <Paragraph>
        Olá, {customerName}! A equipe técnica de {labName} está realizando a
        avaliação do instrumento da ordem de serviço {serviceOrderNumber}.
      </Paragraph>
    ),
    outro: ({ labName }) => (
      <Paragraph>
        Assim que a avaliação for concluída, informaremos você sobre os
        resultados e os próximos passos. Obrigado pela confiança em {labName}!
      </Paragraph>
    ),
  },
  repair_in_progress: {
    req: "REQ-SOEMAIL-041",
    subject: (n) => `OS ${n} — serviço iniciado`,
    previewText: ({ serviceOrderNumber }) =>
      `OS ${serviceOrderNumber} — serviço iniciado pelo laboratório.`,
    badge: "Serviço iniciado",
    title: () => "Serviço em andamento",
    intro: ({ customerName, labName }) => (
      <Paragraph>
        Olá, {customerName}! {labName} iniciou a execução do serviço na sua
        ordem de serviço. Nossa equipe técnica está trabalhando no seu
        instrumento.
      </Paragraph>
    ),
    outro: ({ labName }) => (
      <Paragraph>
        Entraremos em contato quando o serviço for concluído. Obrigado pela
        confiança em {labName}!
      </Paragraph>
    ),
  },
  awaiting_calibration: {
    ...STAGE_UPDATE,
    outro: ({ labName }) => (
      <>
        <Paragraph>
          O serviço técnico foi concluído e o instrumento aguarda o processo de
          calibração.
        </Paragraph>
        <StageUpdateClosing labName={labName} />
      </>
    ),
  },
  calibration_in_progress: {
    ...STAGE_UPDATE,
    outro: ({ labName }) => (
      <>
        <Paragraph>
          O instrumento está sendo submetido ao processo de calibração pela
          equipe especializada.
        </Paragraph>
        <StageUpdateClosing labName={labName} />
      </>
    ),
  },
  awaiting_final_review: {
    req: "REQ-SOEMAIL-054",
    subject: (n) => `OS ${n} — em revisão final`,
    previewText: ({ serviceOrderNumber }) =>
      `OS ${serviceOrderNumber} — em revisão final.`,
    badge: "Em revisão final",
    title: () => "Serviço em revisão final",
    intro: ({ customerName, serviceOrderNumber, labName }) => (
      <Paragraph>
        Olá, {customerName}! O serviço da ordem de serviço {serviceOrderNumber}{" "}
        está passando pela etapa de revisão final em {labName}.
      </Paragraph>
    ),
    outro: ({ labName }) => (
      <Paragraph>
        Estamos quase concluindo! Em breve você será notificado sobre a
        disponibilidade do instrumento. Obrigado pela paciência e pela confiança
        em {labName}!
      </Paragraph>
    ),
  },
  ready_for_pickup: {
    req: "REQ-SOEMAIL-051",
    subject: (n) => `OS ${n} — pronto para retirada`,
    previewText: ({ serviceOrderNumber }) =>
      `OS ${serviceOrderNumber} — pronto para retirada.`,
    badge: "Pronto para retirada",
    title: () => "Seu instrumento está pronto para retirada",
    intro: ({ customerName, serviceOrderNumber, labName }) => (
      <Paragraph>
        Olá, {customerName}! O serviço da sua ordem de serviço{" "}
        {serviceOrderNumber} foi concluído e o instrumento está pronto para
        retirada em {labName}.
      </Paragraph>
    ),
    outro: ({ labName }) => (
      <Paragraph>
        Por favor, entre em contato com {labName} para combinar a retirada do
        instrumento. Obrigado pela confiança!
      </Paragraph>
    ),
  },
  delivered: {
    req: "REQ-SOEMAIL-052",
    subject: (n) => `OS ${n} — instrumento entregue`,
    previewText: ({ serviceOrderNumber }) =>
      `OS ${serviceOrderNumber} — instrumento entregue.`,
    badge: "Instrumento entregue",
    title: () => "Confirmação de entrega",
    intro: ({ customerName, serviceOrderNumber }) => (
      <Paragraph>
        Olá, {customerName}! Confirmamos que o instrumento da ordem de serviço{" "}
        {serviceOrderNumber} foi entregue com sucesso. Este é o seu comprovante
        de entrega.
      </Paragraph>
    ),
    outro: ({ labName }) => (
      <Paragraph>
        Agradecemos pela confiança em {labName}. Se precisar de qualquer
        assistência adicional, não hesite em nos contatar.
      </Paragraph>
    ),
  },
  closed: {
    req: "REQ-SOEMAIL-053",
    subject: (n) => `OS ${n} — OS encerrada`,
    previewText: ({ serviceOrderNumber }) =>
      `OS ${serviceOrderNumber} — ordem de serviço encerrada.`,
    badge: "OS encerrada",
    title: () => "Ordem de serviço encerrada",
    intro: ({ customerName, serviceOrderNumber, labName }) => (
      <Paragraph>
        Olá, {customerName}! A ordem de serviço {serviceOrderNumber} foi
        formalmente encerrada por {labName}.
      </Paragraph>
    ),
    outro: ({ labName }) => (
      <Paragraph>
        Obrigado por escolher {labName}. Estamos à disposição para atendê-lo em
        futuras necessidades.
      </Paragraph>
    ),
  },
  canceled: {
    req: "REQ-SOEMAIL-061",
    subject: (n) => `OS ${n} — OS cancelada`,
    previewText: ({ serviceOrderNumber }) =>
      `OS ${serviceOrderNumber} — ordem de serviço cancelada.`,
    badge: "OS cancelada",
    title: () => "Ordem de serviço cancelada",
    intro: ({ customerName, serviceOrderNumber, labName }) => (
      <Paragraph>
        Olá, {customerName}! Informamos que a ordem de serviço{" "}
        {serviceOrderNumber} foi cancelada por {labName}.
      </Paragraph>
    ),
    outro: ({ labName }) => (
      <Paragraph>
        Se você tiver dúvidas sobre o cancelamento, entre em contato com{" "}
        {labName}. Agradecemos a sua compreensão.
      </Paragraph>
    ),
  },
  warranty_return: {
    req: "REQ-SOEMAIL-062",
    subject: (n) => `OS ${n} — retorno em garantia`,
    previewText: ({ serviceOrderNumber }) =>
      `OS ${serviceOrderNumber} — retorno em garantia.`,
    badge: "Retorno em garantia",
    title: () => "Ordem de serviço em retorno de garantia",
    intro: ({ customerName, serviceOrderNumber, labName }) => (
      <Paragraph>
        Olá, {customerName}! Informamos que a ordem de serviço{" "}
        {serviceOrderNumber} entrou no processo de retorno em garantia em{" "}
        {labName}.
      </Paragraph>
    ),
    outro: ({ labName }) => (
      <Paragraph>
        Nossa equipe irá avaliar o instrumento e entrar em contato com você em
        breve. Se tiver dúvidas, entre em contato com {labName}.
      </Paragraph>
    ),
  },
} satisfies Record<ServiceOrderStatus, ServiceOrderStatusEmailCopy | null>;

export type ServiceOrderEmailStatus = {
  [S in keyof typeof STATUS_EMAIL_COPY]: (typeof STATUS_EMAIL_COPY)[S] extends null
    ? never
    : S;
}[keyof typeof STATUS_EMAIL_COPY];

function copyFor(status: ServiceOrderEmailStatus): ServiceOrderStatusEmailCopy {
  const copy: ServiceOrderStatusEmailCopy | null = STATUS_EMAIL_COPY[status];
  if (copy === null) {
    throw new Error(`Service-order status "${status}" sends no status email`);
  }
  return copy;
}

export function sendsServiceOrderStatusEmail(
  status: ServiceOrderStatus,
): status is ServiceOrderEmailStatus {
  return STATUS_EMAIL_COPY[status] !== null;
}

export const SERVICE_ORDER_EMAIL_STATUSES: readonly ServiceOrderEmailStatus[] =
  SERVICE_ORDER_STATUSES.filter(sendsServiceOrderStatusEmail);

export function serviceOrderStatusEmailRequirement(
  status: ServiceOrderEmailStatus,
): string {
  return copyFor(status).req;
}

export function serviceOrderStatusEmailSubject(
  status: ServiceOrderEmailStatus,
  serviceOrderNumber: string,
): string {
  return copyFor(status).subject(serviceOrderNumber);
}

export interface ServiceOrderStatusEmailProps {
  status: ServiceOrderEmailStatus;
  brand?: EmailBrand;
  serviceOrderNumber: string;
  customerName: string;
}

export function ServiceOrderStatusEmail({
  status,
  brand,
  serviceOrderNumber,
  customerName,
}: ServiceOrderStatusEmailProps) {
  const copy = copyFor(status);
  const context: StatusEmailContext = {
    labName: emailBrandName(brand),
    customerName,
    serviceOrderNumber,
    statusLabel: SERVICE_ORDER_STATUS.label(status),
  };

  return (
    <ServiceOrderEmailLayout
      previewText={copy.previewText(context)}
      brand={brand}
    >
      <EmailCard brand={brand}>
        <ServiceOrderStatusBadge status={status}>
          {copy.badge}
        </ServiceOrderStatusBadge>
        <Title>{copy.title(context)}</Title>
        {copy.intro(context)}

        <DetailBox>
          <DetailRow label="Número da OS" value={serviceOrderNumber} />
          {copy.detailLabel === undefined ? (
            <ServiceOrderStatusRow status={status} />
          ) : (
            <DetailRow label={copy.detailLabel} value={context.statusLabel} />
          )}
        </DetailBox>

        {copy.outro(context)}
      </EmailCard>
    </ServiceOrderEmailLayout>
  );
}

ServiceOrderStatusEmail.PreviewProps = {
  status: "awaiting_tech_evaluation",
  serviceOrderNumber: "OS-2026-042",
  customerName: "Maria Silva",
} satisfies ServiceOrderStatusEmailProps;

export default ServiceOrderStatusEmail;
