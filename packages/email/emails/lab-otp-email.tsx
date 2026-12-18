/** @jsxRuntime automatic */
/** @jsxImportSource react */
import {
  DetailBox,
  EmailCard,
  EmailLayout,
  HighlightValue,
  Paragraph,
  StatusBox,
  Title,
  type EmailBrand,
} from "./components/email-layout";
import { emailText, type EmailLocale } from "../src/i18n";

interface LabOtpEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  otp: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function labOtpEmailSubject(locale: EmailLocale): string {
  return emailText(locale).t("Código de acesso ao CalibraFácil");
}

export function LabOtpEmail({
  locale,
  recipientName,
  otp = "123456",
  logoSrc,
  brand,
}: LabOtpEmailProps) {
  const { t } = emailText(locale);
  return (
    <EmailLayout
      locale={locale}
      previewText={t("Seu código de acesso ao CalibraFácil")}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Title>{t("Código de acesso")}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {t("Use o código abaixo para entrar no CalibraFácil.")}
        </Paragraph>

        <DetailBox>
          <HighlightValue>{otp}</HighlightValue>
        </DetailBox>

        <StatusBox variant="info">
          {t(
            "Este código expira em poucos minutos. Se você não solicitou acesso, pode ignorar esta mensagem.",
          )}
        </StatusBox>
      </EmailCard>
    </EmailLayout>
  );
}

LabOtpEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  otp: "123456",
} satisfies LabOtpEmailProps;

export default LabOtpEmail;
