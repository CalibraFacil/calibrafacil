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

export interface PortalDueDigestItem {
  tag: string;
  name: string;
  dueDate: Date | string;
  daysUntilDue: number;
}

export type PortalDueDigestFrequency = "daily" | "weekly";

export interface PortalDueDigestEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  frequency: PortalDueDigestFrequency;
  overdueCount: number;
  dueSoonCount: number;
  items: PortalDueDigestItem[];
  moreCount: number;
  timeZone?: string;
  portalUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function portalDueDigestEmailSubject(
  locale: EmailLocale,
  overdueCount: number,
  dueSoonCount: number,
): string {
  const { t } = emailText(locale);
  if (overdueCount > 0 && dueSoonCount > 0) {
    return t(
      "Resumo de calibrações: {overdue, plural, =0 {0 vencidas} one {# vencida} other {# vencidas}} · {dueSoon} a vencer",
      { overdue: overdueCount, dueSoon: dueSoonCount },
    );
  }
  if (overdueCount > 0) {
    return t(
      "Resumo de calibrações: {overdue, plural, =0 {0 vencidas} one {# vencida} other {# vencidas}}",
      { overdue: overdueCount },
    );
  }
  return t("Resumo de calibrações: {dueSoon} a vencer", {
    dueSoon: dueSoonCount,
  });
}

function dueText(
  { t, day }: EmailText,
  item: PortalDueDigestItem,
  timeZone: string | undefined,
): string {
  const date = day(item.dueDate, timeZone);
  if (item.daysUntilDue < 0) {
    return t(
      "{days, plural, =0 {Vencida} one {Vencida há # dia} other {Vencida há # dias}} ({date})",
      { days: Math.abs(item.daysUntilDue), date },
    );
  }
  if (item.daysUntilDue === 0) return t("Vence hoje ({date})", { date });
  return t(
    "{days, plural, =0 {Vence hoje} one {Vence em # dia} other {Vence em # dias}} ({date})",
    { days: item.daysUntilDue, date },
  );
}

function summaryText(
  { t }: EmailText,
  frequency: PortalDueDigestFrequency,
  overdueCount: number,
  dueSoonCount: number,
): string {
  if (overdueCount > 0 && dueSoonCount > 0) {
    return frequency === "weekly"
      ? t(
          "Este é o seu resumo semanal da frota de instrumentos: {overdue, plural, =0 {nenhum instrumento está com a calibração vencida} one {# instrumento está com a calibração vencida} other {# instrumentos estão com a calibração vencida}} e {dueSoon, plural, =0 {nenhum vence nos próximos 30 dias} one {# vence nos próximos 30 dias} other {# vencem nos próximos 30 dias}}.",
          { overdue: overdueCount, dueSoon: dueSoonCount },
        )
      : t(
          "Este é o seu resumo diário da frota de instrumentos: {overdue, plural, =0 {nenhum instrumento está com a calibração vencida} one {# instrumento está com a calibração vencida} other {# instrumentos estão com a calibração vencida}} e {dueSoon, plural, =0 {nenhum vence nos próximos 30 dias} one {# vence nos próximos 30 dias} other {# vencem nos próximos 30 dias}}.",
          { overdue: overdueCount, dueSoon: dueSoonCount },
        );
  }
  if (overdueCount > 0) {
    return frequency === "weekly"
      ? t(
          "Este é o seu resumo semanal da frota de instrumentos: {overdue, plural, =0 {nenhum instrumento está com a calibração vencida} one {# instrumento está com a calibração vencida} other {# instrumentos estão com a calibração vencida}}.",
          { overdue: overdueCount },
        )
      : t(
          "Este é o seu resumo diário da frota de instrumentos: {overdue, plural, =0 {nenhum instrumento está com a calibração vencida} one {# instrumento está com a calibração vencida} other {# instrumentos estão com a calibração vencida}}.",
          { overdue: overdueCount },
        );
  }
  return frequency === "weekly"
    ? t(
        "Este é o seu resumo semanal da frota de instrumentos: {dueSoon, plural, =0 {nenhum instrumento vence nos próximos 30 dias} one {# instrumento vence nos próximos 30 dias} other {# instrumentos vencem nos próximos 30 dias}}.",
        { dueSoon: dueSoonCount },
      )
    : t(
        "Este é o seu resumo diário da frota de instrumentos: {dueSoon, plural, =0 {nenhum instrumento vence nos próximos 30 dias} one {# instrumento vence nos próximos 30 dias} other {# instrumentos vencem nos próximos 30 dias}}.",
        { dueSoon: dueSoonCount },
      );
}

export function PortalDueDigestEmail({
  locale,
  recipientName,
  frequency = "weekly",
  overdueCount = 1,
  dueSoonCount = 2,
  items = [],
  moreCount = 0,
  timeZone,
  portalUrl = "#",
  logoSrc,
  brand,
}: PortalDueDigestEmailProps) {
  const text = emailText(locale);
  const { t, rich } = text;
  const total = overdueCount + dueSoonCount;
  const tone = overdueCount > 0 ? "error" : "warning";

  return (
    <EmailLayout
      locale={locale}
      previewText={t(
        "Resumo de calibrações: {count, plural, =0 {nenhum instrumento requer atenção} one {# instrumento requer atenção} other {# instrumentos requerem atenção}}",
        { count: total },
      )}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Badge variant={tone}>
          {overdueCount > 0 ? t("Atenção") : t("Lembrete")}
        </Badge>
        <Title>{t("Resumo de calibrações")}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {summaryText(text, frequency, overdueCount, dueSoonCount)}
        </Paragraph>

        <DetailBox>
          {items.map((item) => (
            <DetailRow
              key={item.tag}
              label={item.tag}
              value={
                <>
                  {item.name}
                  {" · "}
                  <HighlightValue
                    tone={item.daysUntilDue < 0 ? "error" : "warning"}
                  >
                    {dueText(text, item, timeZone)}
                  </HighlightValue>
                </>
              }
            />
          ))}
          {moreCount > 0 ? (
            <DetailRow
              label="—"
              value={t(
                "{count, plural, =0 {e mais 0 instrumentos} one {e mais # instrumento} other {e mais # instrumentos}}",
                { count: moreCount },
              )}
            />
          ) : null}
        </DetailBox>

        <StatusBox variant={tone}>
          {rich(
            "<0>Próximo passo:</0> abra o portal para conferir o calendário de vencimentos e solicitar as calibrações.",
            {},
            [<strong key="0" />],
          )}
        </StatusBox>

        <ActionButton href={portalUrl}>{t("Abrir o portal")}</ActionButton>
        <LinkFallback locale={locale} url={portalUrl} />

        <Paragraph>
          {frequency === "weekly"
            ? t(
                "Você recebe este resumo porque ativou o aviso semanal no portal. Para deixar de recebê-lo, ajuste suas preferências em Configurações > Notificações.",
              )
            : t(
                "Você recebe este resumo porque ativou o aviso diário no portal. Para deixar de recebê-lo, ajuste suas preferências em Configurações > Notificações.",
              )}
        </Paragraph>
      </EmailCard>
    </EmailLayout>
  );
}

PortalDueDigestEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  frequency: "weekly",
  overdueCount: 1,
  dueSoonCount: 2,
  items: [
    {
      tag: "EQ-1",
      name: "Balança analítica",
      dueDate: "2026-06-18",
      daysUntilDue: -3,
    },
  ],
  moreCount: 2,
  portalUrl: "https://portal.example.com/assets",
} satisfies PortalDueDigestEmailProps;

export default PortalDueDigestEmail;
