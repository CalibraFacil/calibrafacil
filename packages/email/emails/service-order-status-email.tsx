/** @jsxRuntime automatic */
/** @jsxImportSource react */
import {
  SERVICE_ORDER_STATUS,
  SERVICE_ORDER_STATUSES,
  type ServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
import {
  ServiceOrderEmailLayout,
  ServiceOrderStatusBadge,
  serviceOrderStatusLabel,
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
import { emailText, type EmailLocale, type EmailText } from "../src/i18n";

interface StatusEmailContext {
  labName: string;
  customerName: string;
  serviceOrderNumber: string;
  statusLabel: string;
}

type Copy = (text: EmailText, context: StatusEmailContext) => string;

interface ServiceOrderStatusEmailCopy {
  readonly req: string;
  subject: Copy;
  previewText: Copy;
  badge: (text: EmailText) => string;
  title: Copy;
  intro: Copy;
  detailLabel?: (text: EmailText) => string;
  outro: (text: EmailText, context: StatusEmailContext) => readonly string[];
}

const STAGE_UPDATE = {
  req: "REQ-SOEMAIL-042",
  subject: ({ t }, { serviceOrderNumber }) =>
    t("OS {serviceOrderNumber} — atualização do serviço", {
      serviceOrderNumber,
    }),
  previewText: ({ t }, { serviceOrderNumber, statusLabel }) =>
    t("OS {serviceOrderNumber} — {status}.", {
      serviceOrderNumber,
      status: statusLabel,
    }),
  badge: ({ t }) => t("Atualização do serviço"),
  title: ({ t }, { statusLabel }) =>
    t("Atualização: {status}", { status: statusLabel }),
  intro: ({ t }, { customerName, labName }) =>
    t(
      "Olá, {customerName}! {labName} tem uma atualização sobre a sua ordem de serviço.",
      { customerName, labName },
    ),
  detailLabel: ({ t }) => t("Etapa atual"),
} satisfies Omit<ServiceOrderStatusEmailCopy, "outro">;

function stageUpdateClosing({ t }: EmailText, labName: string): string {
  return t(
    "Informaremos você quando houver mais novidades. Obrigado pela paciência e pela confiança em {labName}!",
    { labName },
  );
}

const STATUS_EMAIL_COPY = {
  opened: null,
  awaiting_quote_approval: null,
  quote_approved: null,
  quote_rejected: null,

  awaiting_tech_evaluation: {
    req: "REQ-SOEMAIL-043",
    subject: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — aguardando avaliação técnica", {
        serviceOrderNumber,
      }),
    previewText: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — aguardando avaliação técnica.", {
        serviceOrderNumber,
      }),
    badge: ({ t }) => t("Aguardando avaliação"),
    title: ({ t }) => t("Instrumento aguarda avaliação técnica"),
    intro: ({ t }, { customerName, serviceOrderNumber, labName }) =>
      t(
        "Olá, {customerName}! Seu instrumento na ordem de serviço {serviceOrderNumber} está aguardando avaliação técnica pela equipe especializada de {labName}.",
        { customerName, serviceOrderNumber, labName },
      ),
    outro: ({ t }) => [
      t(
        "Em breve nossa equipe técnica realizará a avaliação e informaremos você sobre os próximos passos. Obrigado pela paciência!",
      ),
    ],
  },
  under_evaluation: {
    req: "REQ-SOEMAIL-044",
    subject: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — em avaliação técnica", {
        serviceOrderNumber,
      }),
    previewText: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — em avaliação técnica.", {
        serviceOrderNumber,
      }),
    badge: ({ t }) => t("Em avaliação técnica"),
    title: ({ t }) => t("Avaliação técnica em andamento"),
    intro: ({ t }, { customerName, serviceOrderNumber, labName }) =>
      t(
        "Olá, {customerName}! A equipe técnica de {labName} está realizando a avaliação do instrumento da ordem de serviço {serviceOrderNumber}.",
        { customerName, serviceOrderNumber, labName },
      ),
    outro: ({ t }, { labName }) => [
      t(
        "Assim que a avaliação for concluída, informaremos você sobre os resultados e os próximos passos. Obrigado pela confiança em {labName}!",
        { labName },
      ),
    ],
  },
  repair_in_progress: {
    req: "REQ-SOEMAIL-041",
    subject: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — serviço iniciado", { serviceOrderNumber }),
    previewText: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — serviço iniciado pelo laboratório.", {
        serviceOrderNumber,
      }),
    badge: ({ t }) => t("Serviço iniciado"),
    title: ({ t }) => t("Serviço em andamento"),
    intro: ({ t }, { customerName, labName }) =>
      t(
        "Olá, {customerName}! {labName} iniciou a execução do serviço na sua ordem de serviço. Nossa equipe técnica está trabalhando no seu instrumento.",
        { customerName, labName },
      ),
    outro: ({ t }, { labName }) => [
      t(
        "Entraremos em contato quando o serviço for concluído. Obrigado pela confiança em {labName}!",
        { labName },
      ),
    ],
  },
  awaiting_calibration: {
    ...STAGE_UPDATE,
    outro: (text, { labName }) => [
      text.t(
        "O serviço técnico foi concluído e o instrumento aguarda o processo de calibração.",
      ),
      stageUpdateClosing(text, labName),
    ],
  },
  calibration_in_progress: {
    ...STAGE_UPDATE,
    outro: (text, { labName }) => [
      text.t(
        "O instrumento está sendo submetido ao processo de calibração pela equipe especializada.",
      ),
      stageUpdateClosing(text, labName),
    ],
  },
  awaiting_final_review: {
    req: "REQ-SOEMAIL-054",
    subject: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — em revisão final", { serviceOrderNumber }),
    previewText: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — em revisão final.", { serviceOrderNumber }),
    badge: ({ t }) => t("Em revisão final"),
    title: ({ t }) => t("Serviço em revisão final"),
    intro: ({ t }, { customerName, serviceOrderNumber, labName }) =>
      t(
        "Olá, {customerName}! O serviço da ordem de serviço {serviceOrderNumber} está passando pela etapa de revisão final em {labName}.",
        { customerName, serviceOrderNumber, labName },
      ),
    outro: ({ t }, { labName }) => [
      t(
        "Estamos quase concluindo! Em breve você será notificado sobre a disponibilidade do instrumento. Obrigado pela paciência e pela confiança em {labName}!",
        { labName },
      ),
    ],
  },
  ready_for_pickup: {
    req: "REQ-SOEMAIL-051",
    subject: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — pronto para retirada", {
        serviceOrderNumber,
      }),
    previewText: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — pronto para retirada.", {
        serviceOrderNumber,
      }),
    badge: ({ t }) => t("Pronto para retirada"),
    title: ({ t }) => t("Seu instrumento está pronto para retirada"),
    intro: ({ t }, { customerName, serviceOrderNumber, labName }) =>
      t(
        "Olá, {customerName}! O serviço da sua ordem de serviço {serviceOrderNumber} foi concluído e o instrumento está pronto para retirada em {labName}.",
        { customerName, serviceOrderNumber, labName },
      ),
    outro: ({ t }, { labName }) => [
      t(
        "Por favor, entre em contato com {labName} para combinar a retirada do instrumento. Obrigado pela confiança!",
        { labName },
      ),
    ],
  },
  delivered: {
    req: "REQ-SOEMAIL-052",
    subject: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — instrumento entregue", {
        serviceOrderNumber,
      }),
    previewText: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — instrumento entregue.", {
        serviceOrderNumber,
      }),
    badge: ({ t }) => t("Instrumento entregue"),
    title: ({ t }) => t("Confirmação de entrega"),
    intro: ({ t }, { customerName, serviceOrderNumber }) =>
      t(
        "Olá, {customerName}! Confirmamos que o instrumento da ordem de serviço {serviceOrderNumber} foi entregue com sucesso. Este é o seu comprovante de entrega.",
        { customerName, serviceOrderNumber },
      ),
    outro: ({ t }, { labName }) => [
      t(
        "Agradecemos pela confiança em {labName}. Se precisar de qualquer assistência adicional, não hesite em nos contatar.",
        { labName },
      ),
    ],
  },
  closed: {
    req: "REQ-SOEMAIL-053",
    subject: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — OS encerrada", { serviceOrderNumber }),
    previewText: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — ordem de serviço encerrada.", {
        serviceOrderNumber,
      }),
    badge: ({ t }) => t("OS encerrada"),
    title: ({ t }) => t("Ordem de serviço encerrada"),
    intro: ({ t }, { customerName, serviceOrderNumber, labName }) =>
      t(
        "Olá, {customerName}! A ordem de serviço {serviceOrderNumber} foi formalmente encerrada por {labName}.",
        { customerName, serviceOrderNumber, labName },
      ),
    outro: ({ t }, { labName }) => [
      t(
        "Obrigado por escolher {labName}. Estamos à disposição para atendê-lo em futuras necessidades.",
        { labName },
      ),
    ],
  },
  canceled: {
    req: "REQ-SOEMAIL-061",
    subject: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — OS cancelada", { serviceOrderNumber }),
    previewText: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — ordem de serviço cancelada.", {
        serviceOrderNumber,
      }),
    badge: ({ t }) => t("OS cancelada"),
    title: ({ t }) => t("Ordem de serviço cancelada"),
    intro: ({ t }, { customerName, serviceOrderNumber, labName }) =>
      t(
        "Olá, {customerName}! Informamos que a ordem de serviço {serviceOrderNumber} foi cancelada por {labName}.",
        { customerName, serviceOrderNumber, labName },
      ),
    outro: ({ t }, { labName }) => [
      t(
        "Se você tiver dúvidas sobre o cancelamento, entre em contato com {labName}. Agradecemos a sua compreensão.",
        { labName },
      ),
    ],
  },
  warranty_return: {
    req: "REQ-SOEMAIL-062",
    subject: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — retorno em garantia", {
        serviceOrderNumber,
      }),
    previewText: ({ t }, { serviceOrderNumber }) =>
      t("OS {serviceOrderNumber} — retorno em garantia.", {
        serviceOrderNumber,
      }),
    badge: ({ t }) => t("Retorno em garantia"),
    title: ({ t }) => t("Ordem de serviço em retorno de garantia"),
    intro: ({ t }, { customerName, serviceOrderNumber, labName }) =>
      t(
        "Olá, {customerName}! Informamos que a ordem de serviço {serviceOrderNumber} entrou no processo de retorno em garantia em {labName}.",
        { customerName, serviceOrderNumber, labName },
      ),
    outro: ({ t }, { labName }) => [
      t(
        "Nossa equipe irá avaliar o instrumento e entrar em contato com você em breve. Se tiver dúvidas, entre em contato com {labName}.",
        { labName },
      ),
    ],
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

function statusContext(
  text: EmailText,
  status: ServiceOrderEmailStatus,
  serviceOrderNumber: string,
  customerName: string,
  brand: EmailBrand | undefined,
): StatusEmailContext {
  return {
    labName: emailBrandName(brand),
    customerName,
    serviceOrderNumber,
    statusLabel: serviceOrderStatusLabel(text, status),
  };
}

export function serviceOrderStatusEmailSubject(
  locale: EmailLocale,
  status: ServiceOrderEmailStatus,
  serviceOrderNumber: string,
): string {
  const text = emailText(locale);
  return copyFor(status).subject(
    text,
    statusContext(text, status, serviceOrderNumber, "", undefined),
  );
}

export interface ServiceOrderStatusEmailProps {
  locale: EmailLocale;
  status: ServiceOrderEmailStatus;
  brand?: EmailBrand;
  serviceOrderNumber: string;
  customerName: string;
}

export function ServiceOrderStatusEmail({
  locale,
  status,
  brand,
  serviceOrderNumber,
  customerName,
}: ServiceOrderStatusEmailProps) {
  const text = emailText(locale);
  const copy = copyFor(status);
  const context = statusContext(
    text,
    status,
    serviceOrderNumber,
    customerName,
    brand,
  );

  return (
    <ServiceOrderEmailLayout
      locale={locale}
      previewText={copy.previewText(text, context)}
      brand={brand}
    >
      <EmailCard brand={brand}>
        <ServiceOrderStatusBadge status={status}>
          {copy.badge(text)}
        </ServiceOrderStatusBadge>
        <Title>{copy.title(text, context)}</Title>
        <Paragraph>{copy.intro(text, context)}</Paragraph>

        <DetailBox>
          <DetailRow
            label={text.t("Número da OS")}
            value={serviceOrderNumber}
          />
          <DetailRow
            label={
              copy.detailLabel === undefined
                ? text.t("Status")
                : copy.detailLabel(text)
            }
            value={context.statusLabel}
          />
        </DetailBox>

        {copy.outro(text, context).map((paragraph) => (
          <Paragraph key={paragraph}>{paragraph}</Paragraph>
        ))}
      </EmailCard>
    </ServiceOrderEmailLayout>
  );
}

ServiceOrderStatusEmail.PreviewProps = {
  locale: "pt-BR",
  status: "awaiting_tech_evaluation",
  serviceOrderNumber: "OS-2026-042",
  customerName: "Maria Silva",
} satisfies ServiceOrderStatusEmailProps;

export default ServiceOrderStatusEmail;
