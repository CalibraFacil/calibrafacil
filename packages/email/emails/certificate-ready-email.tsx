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

interface CertificateReadyEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  jobId: string;
  assetName?: string;
  customerName?: string;
  portalUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function CertificateReadyEmail({
  locale,
  recipientName,
  jobId = "CAL-2024-0001",
  assetName,
  customerName,
  portalUrl = "https://app.example.com/portal/certificates",
  logoSrc,
  brand,
}: CertificateReadyEmailProps) {
  const { t } = emailText(locale);
  return (
    <EmailLayout
      locale={locale}
      previewText={t(
        "Certificado de calibração {jobId} disponível para download",
        { jobId },
      )}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Eyebrow>{t("Certificado emitido")}</Eyebrow>
        <Title>{t("Certificado disponível")}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {t(
            "O certificado de calibração está pronto para download no Portal do Cliente.",
          )}
        </Paragraph>

        <DetailBox>
          <DetailRow
            label={t("Calibração")}
            value={<HighlightValue>{jobId}</HighlightValue>}
          />
          {assetName && (
            <DetailRow label={t("Instrumento")} value={assetName} />
          )}
          {customerName && (
            <DetailRow label={t("Cliente")} value={customerName} />
          )}
        </DetailBox>

        <StatusBox variant="success">
          {t(
            "O certificado está disponível para download no Portal do Cliente.",
          )}
        </StatusBox>

        <ActionButton href={portalUrl}>{t("Acessar portal")}</ActionButton>
        <LinkFallback locale={locale} url={portalUrl} />
      </EmailCard>
    </EmailLayout>
  );
}

CertificateReadyEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  jobId: "CAL-2026-0012",
  assetName: "Balança analítica",
  portalUrl: "https://portal.example.com/certificates",
} satisfies CertificateReadyEmailProps;

export default CertificateReadyEmail;
