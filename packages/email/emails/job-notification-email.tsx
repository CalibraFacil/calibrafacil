/** @jsxRuntime automatic */
/** @jsxImportSource react */
import {
  ActionButton,
  DetailBox,
  EmailCard,
  EmailLayout,
  Eyebrow,
  HighlightValue,
  LinkFallback,
  Paragraph,
  StatusBox,
  Title,
  type EmailBrand,
} from "./components/email-layout";
import { emailText, type EmailLocale, type EmailText } from "../src/i18n";

type JobNotificationType =
  | "submitted"
  | "approved"
  | "rejected"
  | "assigned"
  | "overdue";

export interface JobNotificationEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  type: JobNotificationType;
  jobId: string;
  message: string;
  actorName?: string;
  reason?: string;
  actionUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

function typeConfig({ t }: EmailText, type: JobNotificationType) {
  switch (type) {
    case "submitted":
      return {
        title: t("Calibração aguardando revisão"),
        statusLabel: t("Aguardando revisão"),
        statusVariant: "warning" as const,
        previewText: t("Uma calibração foi submetida para revisão"),
      };
    case "approved":
      return {
        title: t("Calibração aprovada"),
        statusLabel: t("Aprovada"),
        statusVariant: "success" as const,
        previewText: t("Sua calibração foi aprovada"),
      };
    case "rejected":
      return {
        title: t("Calibração rejeitada"),
        statusLabel: t("Rejeitada"),
        statusVariant: "error" as const,
        previewText: t("Sua calibração foi rejeitada"),
      };
    case "assigned":
      return {
        title: t("Nova calibração atribuída"),
        statusLabel: t("Atribuída"),
        statusVariant: "info" as const,
        previewText: t("Uma nova calibração foi atribuída a você"),
      };
    case "overdue":
      return {
        title: t("Calibração atrasada"),
        statusLabel: t("Atrasada"),
        statusVariant: "error" as const,
        previewText: t("Uma calibração está atrasada"),
      };
  }
}

export function JobNotificationEmail({
  locale,
  recipientName,
  type = "submitted",
  jobId = "OS-2024-0001",
  message,
  actorName,
  reason,
  actionUrl = "#",
  logoSrc,
  brand,
}: JobNotificationEmailProps) {
  const text = emailText(locale);
  const { t, rich } = text;
  const config = typeConfig(text, type);

  return (
    <EmailLayout
      locale={locale}
      previewText={t("{summary} – {jobId}", {
        summary: config.previewText,
        jobId,
      })}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Eyebrow>{t("Fluxo operacional")}</Eyebrow>
        <Title>{config.title}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>{message}</Paragraph>

        <DetailBox>
          <span className="mb-2 block font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
            {t("Calibração")}
          </span>
          <HighlightValue>{jobId}</HighlightValue>
        </DetailBox>

        <StatusBox variant={config.statusVariant}>
          {actorName
            ? rich(
                "<0>Status:</0> {status}, por <1>{actorName}</1>",
                { status: config.statusLabel, actorName },
                [<strong key="0" />, <strong key="1" />],
              )
            : rich("<0>Status:</0> {status}", { status: config.statusLabel }, [
                <strong key="0" />,
              ])}
        </StatusBox>

        {type === "rejected" && reason && (
          <StatusBox variant="error">
            {rich("<0>Motivo da rejeição:</0> {reason}", { reason }, [
              <strong key="0" />,
            ])}
          </StatusBox>
        )}

        <ActionButton href={actionUrl}>{t("Ver detalhes")}</ActionButton>
        <LinkFallback locale={locale} url={actionUrl} />
      </EmailCard>
    </EmailLayout>
  );
}

JobNotificationEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  type: "submitted",
  jobId: "CAL-2026-0012",
  message: "Carlos enviou a calibração CAL-2026-0012 para revisão.",
  actorName: "Carlos",
  actionUrl: "https://app.example.com/dashboard/jobs/1",
} satisfies JobNotificationEmailProps;

export default JobNotificationEmail;
