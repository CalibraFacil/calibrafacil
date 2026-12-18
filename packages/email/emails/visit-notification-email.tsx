/** @jsxRuntime automatic */
/** @jsxImportSource react */
import {
  ActionButton,
  Badge,
  DetailBox,
  DetailRow,
  EmailCard,
  EmailLayout,
  LinkFallback,
  Paragraph,
  StatusBox,
  Title,
  type EmailBrand,
} from "./components/email-layout";
import { emailText, type EmailLocale, type EmailText } from "../src/i18n";

type VisitVariant =
  | "scheduled"
  | "confirmed"
  | "rescheduled"
  | "reschedule_declined"
  | "cancelled"
  | "reminder";

interface VisitNotificationEmailProps {
  locale: EmailLocale;
  variant: VisitVariant;
  recipientName?: string;
  customerName: string;
  scheduledAt: Date | string | null;
  timeZone?: string;
  technicianName?: string;
  addressText?: string;
  labName?: string;
  reason?: string;
  actionUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

function typeConfig({ t }: EmailText, variant: VisitVariant) {
  switch (variant) {
    case "scheduled":
      return {
        title: t("Visita no local agendada"),
        previewText: t(
          "Uma visita de calibração no local foi agendada para você",
        ),
        label: t("Agendada"),
        variant: "info" as const,
        actionLabel: t("Ver detalhes da visita"),
      };
    case "confirmed":
      return {
        title: t("Visita no local confirmada"),
        previewText: t(
          "Sua visita de calibração no local foi confirmada pelo laboratório",
        ),
        label: t("Confirmada"),
        variant: "success" as const,
        actionLabel: t("Acompanhar solicitação"),
      };
    case "rescheduled":
      return {
        title: t("Visita no local reagendada"),
        previewText: t(
          "A data da sua visita de calibração no local foi alterada",
        ),
        label: t("Reagendada"),
        variant: "warning" as const,
        actionLabel: t("Ver nova data"),
      };
    case "reschedule_declined":
      return {
        title: t("Reagendamento não foi possível"),
        previewText: t(
          "O laboratório não pôde reagendar a sua visita de calibração no local",
        ),
        label: t("Data mantida"),
        variant: "warning" as const,
        actionLabel: t("Ver visita no portal"),
      };
    case "cancelled":
      return {
        title: t("Visita no local cancelada"),
        previewText: t("Sua visita de calibração no local foi cancelada"),
        label: t("Cancelada"),
        variant: "error" as const,
        actionLabel: t("Ver solicitação"),
      };
    case "reminder":
      return {
        title: t("Lembrete: visita no local"),
        previewText: t(
          "Lembrete: a visita de calibração no local está se aproximando",
        ),
        label: t("Lembrete"),
        variant: "info" as const,
        actionLabel: t("Ver detalhes da visita"),
      };
  }
}

function introText(
  { t }: EmailText,
  variant: VisitVariant,
  customerName: string,
  labName: string | undefined,
) {
  switch (variant) {
    case "scheduled":
      return t(
        "Uma visita de calibração no local foi agendada para o cliente {customerName}.",
        { customerName },
      );
    case "confirmed":
      return labName
        ? t(
            "{labName} confirmou a visita de calibração no local para {customerName}.",
            { labName, customerName },
          )
        : t(
            "O laboratório confirmou a visita de calibração no local para {customerName}.",
            { customerName },
          );
    case "rescheduled":
      return labName
        ? t(
            "{labName} reagendou a visita de calibração no local para {customerName}.",
            { labName, customerName },
          )
        : t(
            "O laboratório reagendou a visita de calibração no local para {customerName}.",
            { customerName },
          );
    case "reschedule_declined":
      return labName
        ? t(
            "{labName} não pôde atender à sua solicitação de reagendamento da visita para {customerName}. A data original está mantida.",
            { labName, customerName },
          )
        : t(
            "O laboratório não pôde atender à sua solicitação de reagendamento da visita para {customerName}. A data original está mantida.",
            { customerName },
          );
    case "cancelled":
      return labName
        ? t(
            "{labName} cancelou a visita de calibração no local para {customerName}.",
            { labName, customerName },
          )
        : t(
            "O laboratório cancelou a visita de calibração no local para {customerName}.",
            { customerName },
          );
    case "reminder":
      return t(
        "Lembrete: a visita de calibração no local para {customerName} está se aproximando.",
        { customerName },
      );
  }
}

export function VisitNotificationEmail({
  locale,
  variant = "confirmed",
  recipientName,
  customerName = "Cliente",
  scheduledAt,
  timeZone,
  technicianName,
  addressText,
  labName,
  reason,
  actionUrl = "https://app.example.com/portal/requests",
  logoSrc,
  brand,
}: VisitNotificationEmailProps) {
  const text = emailText(locale);
  const { t, rich, instantDay } = text;
  const config = typeConfig(text, variant);
  const visitDay = scheduledAt
    ? instantDay(scheduledAt, timeZone ?? brand?.timeZone)
    : t("data a confirmar");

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
        <Paragraph>{introText(text, variant, customerName, labName)}</Paragraph>

        <DetailBox tone={variant === "cancelled" ? "error" : "default"}>
          {labName && <DetailRow label={t("Laboratório")} value={labName} />}
          <DetailRow label={t("Cliente")} value={customerName} />
          {variant !== "cancelled" && (
            <DetailRow label={t("Data da visita")} value={visitDay} />
          )}
          {variant === "cancelled" && scheduledAt && (
            <DetailRow label={t("Data prevista")} value={visitDay} />
          )}
          {technicianName && (
            <DetailRow
              label={t("Técnico responsável")}
              value={technicianName}
            />
          )}
          {addressText && (
            <DetailRow label={t("Endereço")} value={addressText} />
          )}
          {reason && <DetailRow label={t("Motivo")} value={reason} />}
        </DetailBox>

        <StatusBox variant={config.variant}>
          {rich("<0>Status:</0> {status}", { status: config.label }, [
            <strong key="0" />,
          ])}
        </StatusBox>

        {variant === "reminder" && (
          <Paragraph>
            {t(
              "Não vai poder receber a visita nesta data? Acesse o portal para confirmar presença ou solicitar o reagendamento.",
            )}
          </Paragraph>
        )}

        <ActionButton href={actionUrl}>{config.actionLabel}</ActionButton>
        <LinkFallback locale={locale} url={actionUrl} />
      </EmailCard>
    </EmailLayout>
  );
}

VisitNotificationEmail.PreviewProps = {
  locale: "pt-BR",
  variant: "confirmed",
  recipientName: "Maria Silva",
  customerName: "ACME Indústria Ltda",
  scheduledAt: "2026-06-25T13:00:00Z",
  technicianName: "João Técnico",
  addressText: "Rua das Flores, 100 — São Paulo, SP",
  labName: "Lab Metrologia",
  actionUrl: "https://app.example.com/portal/requests/42",
  brand: { name: "Lab Metrologia", isWhiteLabel: true },
} satisfies VisitNotificationEmailProps;

export default VisitNotificationEmail;
