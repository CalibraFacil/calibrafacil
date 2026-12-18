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

type ComplianceAlertType = "asset" | "standard" | "standardExpired";

export interface ComplianceAlertEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  type: ComplianceAlertType;
  itemName: string;
  dueDate: string;
  timeZone?: string;
  daysRemaining: number;
  actionUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

function typeConfig({ t }: EmailText, type: ComplianceAlertType) {
  switch (type) {
    case "asset":
      return {
        title: t("Instrumento vencendo calibração"),
        previewText: t("Um instrumento está próximo da data de recalibração"),
        itemLabel: t("Instrumento"),
        actionLabel: t("Ver instrumento"),
        intro: t(
          "Um instrumento sob sua responsabilidade está próximo da data de recalibração.",
        ),
        reminder: t(
          "Confira a programação do instrumento e planeje a próxima calibração.",
        ),
      };
    case "standard":
      return {
        title: t("Padrão de referência vencendo"),
        previewText: t("Um padrão de referência está próximo do vencimento"),
        itemLabel: t("Padrão de referência"),
        actionLabel: t("Ver padrão"),
        intro: t(
          "Um padrão de referência do seu laboratório está próximo da data de vencimento.",
        ),
        reminder: t(
          "Confira a programação do padrão e planeje a próxima calibração.",
        ),
      };
    case "standardExpired":
      return {
        title: t("Padrão de referência vencido"),
        previewText: t("Um padrão de referência venceu"),
        itemLabel: t("Padrão de referência"),
        actionLabel: t("Ver padrão"),
        intro: t(
          "Um padrão de referência do seu laboratório passou da data de vencimento.",
        ),
        reminder: t(
          "Atualize ou substitua este padrão antes de utilizá-lo em novas calibrações.",
        ),
      };
  }
}

function urgency({ t }: EmailText, daysRemaining: number) {
  if (daysRemaining <= 3) {
    return { label: t("Urgente"), variant: "error" as const };
  }
  if (daysRemaining <= 7) {
    return { label: t("Atenção"), variant: "warning" as const };
  }
  return { label: t("Lembrete"), variant: "info" as const };
}

export function ComplianceAlertEmail({
  locale,
  recipientName,
  type = "asset",
  itemName = "Instrumento de Teste",
  dueDate = "2026-02-01",
  timeZone,
  daysRemaining = 7,
  actionUrl = "#",
  logoSrc,
  brand,
}: ComplianceAlertEmailProps) {
  const text = emailText(locale);
  const { t, rich, day } = text;
  const config = typeConfig(text, type);
  const level = urgency(text, daysRemaining);
  const isExpired = type === "standardExpired";
  const days = isExpired ? Math.abs(daysRemaining) : daysRemaining;
  const variant = isExpired ? "error" : level.variant;

  return (
    <EmailLayout
      locale={locale}
      previewText={t("{summary} – {item}", {
        summary: config.previewText,
        item: itemName,
      })}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Badge variant={variant}>
          {isExpired ? t("Vencido") : level.label}
        </Badge>
        <Title>{config.title}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>{config.intro}</Paragraph>

        <DetailBox>
          <DetailRow label={config.itemLabel} value={itemName} />
          <DetailRow
            label={t("Data de vencimento")}
            value={day(dueDate, timeZone)}
          />
          <DetailRow
            label={isExpired ? t("Vencido há") : t("Dias restantes")}
            value={
              <HighlightValue tone={variant}>
                {t("{count, plural, =0 {0 dias} one {# dia} other {# dias}}", {
                  count: days,
                })}
              </HighlightValue>
            }
          />
        </DetailBox>

        <StatusBox variant={variant}>
          {rich("<0>Lembrete:</0> {reminder}", { reminder: config.reminder }, [
            <strong key="0" />,
          ])}
        </StatusBox>

        <ActionButton href={actionUrl}>{config.actionLabel}</ActionButton>
        <LinkFallback locale={locale} url={actionUrl} />
      </EmailCard>
    </EmailLayout>
  );
}

ComplianceAlertEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  type: "asset",
  itemName: "Balança analítica (ACME)",
  dueDate: "2026-06-21",
  daysRemaining: 5,
  actionUrl: "https://app.example.com/dashboard/assets/1",
} satisfies ComplianceAlertEmailProps;

export default ComplianceAlertEmail;
