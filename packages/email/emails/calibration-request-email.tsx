/** @jsxRuntime automatic */
/** @jsxImportSource react */
import {
  ActionButton,
  Badge,
  DetailBox,
  DetailRow,
  EmailCard,
  EmailLayout,
  HighlightValue,
  LinkFallback,
  Paragraph,
  StatusBox,
  Title,
  type EmailBrand,
} from "./components/email-layout";
import { emailText, type EmailLocale, type EmailText } from "../src/i18n";

type CalibrationRequestEmailType =
  | "submitted"
  | "underReview"
  | "approved"
  | "rejected"
  | "converted";

interface CalibrationRequestEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  type: CalibrationRequestEmailType;
  requestId: number;
  customerName: string;
  labName?: string;
  itemCount: number;
  requestedDueDate?: string | Date;
  timeZone?: string;
  actorName?: string;
  reason?: string;
  jobCodes?: string[];
  actionUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

function typeConfig({ t }: EmailText, type: CalibrationRequestEmailType) {
  switch (type) {
    case "submitted":
      return {
        title: t("Nova solicitação de calibração"),
        previewText: t("Uma solicitação de calibração foi enviada"),
        label: t("Nova solicitação"),
        variant: "info" as const,
        actionLabel: t("Abrir solicitação"),
      };
    case "underReview":
      return {
        title: t("Solicitação em análise"),
        previewText: t("Sua solicitação de calibração está em análise"),
        label: t("Em análise"),
        variant: "info" as const,
        actionLabel: t("Acompanhar solicitação"),
      };
    case "approved":
      return {
        title: t("Solicitação aprovada"),
        previewText: t("Sua solicitação de calibração foi aprovada"),
        label: t("Aprovada"),
        variant: "success" as const,
        actionLabel: t("Acompanhar solicitação"),
      };
    case "rejected":
      return {
        title: t("Solicitação recusada"),
        previewText: t("Sua solicitação de calibração foi recusada"),
        label: t("Recusada"),
        variant: "error" as const,
        actionLabel: t("Ver detalhes"),
      };
    case "converted":
      return {
        title: t("Solicitação convertida em calibrações"),
        previewText: t("Sua solicitação foi convertida em calibrações"),
        label: t("Convertida"),
        variant: "success" as const,
        actionLabel: t("Acompanhar solicitação"),
      };
  }
}

export function CalibrationRequestEmail({
  locale,
  recipientName,
  type = "submitted",
  requestId = 123,
  customerName = "Cliente",
  labName,
  itemCount = 1,
  requestedDueDate,
  timeZone,
  actorName,
  reason,
  jobCodes,
  actionUrl = "https://app.example.com/dashboard/requests/123",
  logoSrc,
  brand,
}: CalibrationRequestEmailProps) {
  const text = emailText(locale);
  const { t, rich, day } = text;
  const config = typeConfig(text, type);

  return (
    <EmailLayout
      locale={locale}
      previewText={config.previewText}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Badge variant={config.variant}>{config.label}</Badge>
        <Title>{config.title}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {type === "submitted"
            ? t(
                "{customerName} enviou uma solicitação de calibração para análise.",
                { customerName },
              )
            : type === "converted"
              ? t("A solicitação de calibração foi convertida em calibrações.")
              : t("A solicitação de calibração #{requestId} foi atualizada.", {
                  requestId: String(requestId),
                })}
        </Paragraph>

        <DetailBox tone={type === "rejected" ? "error" : "default"}>
          {labName && <DetailRow label={t("Laboratório")} value={labName} />}
          <DetailRow label={t("Cliente")} value={customerName} />
          <DetailRow
            label={t("Solicitação")}
            value={
              <HighlightValue tone={config.variant}>
                #{requestId}
              </HighlightValue>
            }
          />
          <DetailRow
            label={t("Instrumentos")}
            value={t(
              "{count, plural, =0 {0 itens} one {# item} other {# itens}}",
              { count: itemCount },
            )}
          />
          {requestedDueDate && (
            <DetailRow
              label={t("Data solicitada")}
              value={day(requestedDueDate, timeZone)}
            />
          )}
          {actorName && (
            <DetailRow label={t("Atualizado por")} value={actorName} />
          )}
          {jobCodes && jobCodes.length > 0 && (
            <DetailRow label={t("Calibrações")} value={jobCodes.join(", ")} />
          )}
          {reason && <DetailRow label={t("Motivo")} value={reason} />}
        </DetailBox>

        <StatusBox variant={config.variant}>
          {rich("<0>Status:</0> {status}", { status: config.label }, [
            <strong key="0" />,
          ])}
        </StatusBox>

        <ActionButton href={actionUrl}>{config.actionLabel}</ActionButton>
        <LinkFallback locale={locale} url={actionUrl} />
      </EmailCard>
    </EmailLayout>
  );
}

CalibrationRequestEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  type: "submitted",
  requestId: 123,
  customerName: "ACME Laboratórios",
  labName: "CalibraFácil Metrologia",
  itemCount: 3,
  requestedDueDate: "2026-06-21",
  actionUrl: "https://app.example.com/dashboard/requests/123",
} satisfies CalibrationRequestEmailProps;

export default CalibrationRequestEmail;
