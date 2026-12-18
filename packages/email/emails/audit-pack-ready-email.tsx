/** @jsxRuntime automatic */
/** @jsxImportSource react */
import {
  ActionButton,
  DetailBox,
  DetailRow,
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
import { emailText, type EmailLocale } from "../src/i18n";

interface AuditPackReadyEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  customerName?: string;
  dateFrom: string;
  dateTo: string;
  certificateCount?: number;
  expiresAt?: string | Date;
  timeZone?: string;
  portalUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function AuditPackReadyEmail({
  locale,
  recipientName,
  customerName,
  dateFrom = "2026-01-01",
  dateTo = "2026-12-31",
  certificateCount = 0,
  expiresAt,
  timeZone,
  portalUrl = "https://app.example.com/portal/certificates",
  logoSrc,
  brand,
}: AuditPackReadyEmailProps) {
  const { t, day, instantDay } = emailText(locale);
  const period = t("{from} a {to}", {
    from: day(dateFrom, timeZone),
    to: day(dateTo, timeZone),
  });

  return (
    <EmailLayout
      locale={locale}
      previewText={t("Pacote de auditoria pronto para download")}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Eyebrow>{t("Pacote de auditoria")}</Eyebrow>
        <Title>{t("Pacote de auditoria disponível")}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {t(
            "O pacote de auditoria solicitado foi gerado e está pronto para download no Portal do Cliente.",
          )}
        </Paragraph>

        <DetailBox>
          <DetailRow
            label={t("Período")}
            value={<HighlightValue>{period}</HighlightValue>}
          />
          {customerName && (
            <DetailRow label={t("Cliente")} value={customerName} />
          )}
          <DetailRow
            label={t("Certificados")}
            value={String(certificateCount)}
          />
          {expiresAt && (
            <DetailRow
              label={t("Disponível até")}
              value={instantDay(expiresAt, timeZone)}
            />
          )}
        </DetailBox>

        <StatusBox variant="success">
          {t(
            "O arquivo ZIP contém os certificados do período, o relatório de situação da frota e o índice com links de verificação.",
          )}
        </StatusBox>

        <ActionButton href={portalUrl}>{t("Baixar pacote")}</ActionButton>
        <LinkFallback locale={locale} url={portalUrl} />
      </EmailCard>
    </EmailLayout>
  );
}

AuditPackReadyEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  dateFrom: "2026-01-01",
  dateTo: "2026-06-30",
  certificateCount: 12,
  portalUrl: "https://portal.example.com/certificates",
} satisfies AuditPackReadyEmailProps;

export default AuditPackReadyEmail;
