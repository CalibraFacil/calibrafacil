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
import { emailText, type EmailLocale } from "../src/i18n";

interface CertificateAmendedEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  originalJobId: string;
  amendedJobId: string;
  assetName?: string;
  customerName?: string;
  reason?: string;
  actionUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function CertificateAmendedEmail({
  locale,
  recipientName,
  originalJobId = "CAL-2024-0001",
  amendedJobId = "CAL-2024-0001-R1",
  assetName,
  customerName,
  reason,
  actionUrl = "https://app.example.com/portal/certificates",
  logoSrc,
  brand,
}: CertificateAmendedEmailProps) {
  const { t } = emailText(locale);
  return (
    <EmailLayout
      locale={locale}
      previewText={t("Certificado {jobId} retificado", {
        jobId: originalJobId,
      })}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Badge variant="warning">{t("Retificado")}</Badge>
        <Title>{t("Certificado retificado")}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {t(
            "Um certificado de calibração foi retificado. A versão anterior foi substituída pela nova emissão abaixo.",
          )}
        </Paragraph>

        <DetailBox>
          <DetailRow label={t("Certificado anterior")} value={originalJobId} />
          <DetailRow
            label={t("Novo certificado")}
            value={
              <HighlightValue tone="warning">{amendedJobId}</HighlightValue>
            }
          />
          {assetName && (
            <DetailRow label={t("Instrumento")} value={assetName} />
          )}
          {customerName && (
            <DetailRow label={t("Cliente")} value={customerName} />
          )}
          {reason && <DetailRow label={t("Motivo")} value={reason} />}
        </DetailBox>

        <StatusBox variant="warning">
          {t("Use a versão retificada como referência a partir de agora.")}
        </StatusBox>

        <ActionButton href={actionUrl}>{t("Ver certificado")}</ActionButton>
        <LinkFallback locale={locale} url={actionUrl} />
      </EmailCard>
    </EmailLayout>
  );
}

CertificateAmendedEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  originalJobId: "CAL-2026-0012",
  amendedJobId: "CAL-2026-0012-R1",
  assetName: "Balança analítica",
  customerName: "ACME Laboratórios",
  reason: "Correção da identificação do instrumento.",
  actionUrl: "https://portal.example.com/certificates/CAL-2026-0012",
} satisfies CertificateAmendedEmailProps;

export default CertificateAmendedEmail;
