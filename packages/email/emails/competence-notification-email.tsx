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

type CompetenceNotificationType =
  | "expiring"
  | "expired"
  | "requested"
  | "approved";

export interface CompetenceNotificationEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  type: CompetenceNotificationType;
  subjectName?: string;
  scopeDescription: string;
  dueDate?: string | Date;
  timeZone?: string;
  daysRemaining?: number;
  actorName?: string;
  actionUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

function typeConfig({ t }: EmailText, type: CompetenceNotificationType) {
  switch (type) {
    case "expiring":
      return {
        title: t("Competência vencendo"),
        previewText: t("Uma competência está próxima do vencimento"),
        badge: t("Atenção"),
        variant: "warning" as const,
        actionLabel: t("Revisar competência"),
      };
    case "expired":
      return {
        title: t("Competência expirada"),
        previewText: t("Uma competência expirou"),
        badge: t("Urgente"),
        variant: "error" as const,
        actionLabel: t("Revisar competência"),
      };
    case "requested":
      return {
        title: t("Nova solicitação de competência"),
        previewText: t("Uma qualificação foi solicitada"),
        badge: t("Solicitação"),
        variant: "info" as const,
        actionLabel: t("Avaliar solicitação"),
      };
    case "approved":
      return {
        title: t("Competência aprovada"),
        previewText: t("Sua qualificação foi aprovada"),
        badge: t("Aprovada"),
        variant: "success" as const,
        actionLabel: t("Ver competência"),
      };
  }
}

function introText(
  { t }: EmailText,
  type: CompetenceNotificationType,
  subject: string,
  scope: string,
  actorName: string | undefined,
) {
  if (type === "approved") {
    return actorName
      ? t("{actorName} aprovou a qualificação para {scope}.", {
          actorName,
          scope,
        })
      : t("A qualificação para {scope} foi aprovada.", { scope });
  }
  if (type === "requested") {
    return actorName
      ? t("{actorName} solicitou qualificação para {subject}.", {
          actorName,
          subject,
        })
      : t("Foi solicitada qualificação para {subject}.", { subject });
  }
  return t("A competência de {subject} precisa de atenção.", { subject });
}

export function CompetenceNotificationEmail({
  locale,
  recipientName,
  type = "expiring",
  subjectName,
  scopeDescription = "Escopo de competência",
  dueDate,
  timeZone,
  daysRemaining,
  actorName,
  actionUrl = "#",
  logoSrc,
  brand,
}: CompetenceNotificationEmailProps) {
  const text = emailText(locale);
  const { t, rich, day } = text;
  const config = typeConfig(text, type);
  const subject = subjectName ?? t("um técnico");

  return (
    <EmailLayout
      locale={locale}
      previewText={config.previewText}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Badge variant={config.variant}>{config.badge}</Badge>
        <Title>{config.title}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {introText(text, type, subject, scopeDescription, actorName)}
        </Paragraph>

        <DetailBox tone={config.variant}>
          {subjectName && (
            <DetailRow label={t("Profissional")} value={subjectName} />
          )}
          <DetailRow label={t("Escopo")} value={scopeDescription} />
          {dueDate && (
            <DetailRow
              label={t("Data de vencimento")}
              value={day(dueDate, timeZone)}
            />
          )}
          {typeof daysRemaining === "number" && (
            <DetailRow
              label={t("Prazo")}
              value={
                <HighlightValue tone={config.variant}>
                  {t(
                    "{count, plural, =0 {0 dias} one {# dia} other {# dias}}",
                    { count: daysRemaining },
                  )}
                </HighlightValue>
              }
            />
          )}
        </DetailBox>

        <StatusBox variant={config.variant}>
          {type === "expired"
            ? rich(
                "<0>Ação necessária:</0> revise o escopo antes de novas atribuições.",
                {},
                [<strong key="0" />],
              )
            : rich("<0>Status:</0> {status}", { status: config.badge }, [
                <strong key="0" />,
              ])}
        </StatusBox>

        <ActionButton href={actionUrl}>{config.actionLabel}</ActionButton>
        <LinkFallback locale={locale} url={actionUrl} />
      </EmailCard>
    </EmailLayout>
  );
}

CompetenceNotificationEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  type: "expiring",
  subjectName: "Carlos Pereira",
  scopeDescription: "Calibração dimensional",
  dueDate: "2026-06-21",
  daysRemaining: 30,
  actionUrl: "https://app.example.com/dashboard/personnel/123",
} satisfies CompetenceNotificationEmailProps;

export default CompetenceNotificationEmail;
