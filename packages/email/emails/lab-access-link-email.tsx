/** @jsxRuntime automatic */
/** @jsxImportSource react */
import {
  ActionButton,
  EmailCard,
  EmailLayout,
  LinkFallback,
  Paragraph,
  StatusBox,
  Title,
  type EmailBrand,
} from "./components/email-layout";
import { emailText, type EmailLocale } from "../src/i18n";

interface LabAccessLinkEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  accessUrl: string;
  organizationName?: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function labAccessLinkEmailSubject(locale: EmailLocale): string {
  return emailText(locale).t("Acesse o CalibraFácil");
}

export function labAccountSetupEmailSubject(
  locale: EmailLocale,
  organizationName: string,
): string {
  return emailText(locale).t("Configure seu acesso a {organizationName}", {
    organizationName,
  });
}

export function LabAccessLinkEmail({
  locale,
  recipientName,
  accessUrl = "https://app.example.com/claim-account",
  organizationName,
  logoSrc,
  brand,
}: LabAccessLinkEmailProps) {
  const { t } = emailText(locale);
  return (
    <EmailLayout
      locale={locale}
      previewText={
        organizationName
          ? t("Configure seu acesso ao CalibraFácil")
          : t("Acesse o CalibraFácil")
      }
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Title>
          {organizationName
            ? t("Configure seu acesso")
            : t("Acesse o CalibraFácil")}
        </Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {organizationName
            ? t(
                "Use o link abaixo para reivindicar seu acesso a {organizationName} no CalibraFácil.",
                { organizationName },
              )
            : t("Use o link abaixo para entrar no CalibraFácil.")}
        </Paragraph>

        <ActionButton href={accessUrl}>
          {organizationName ? t("Configurar acesso") : t("Entrar")}
        </ActionButton>
        <LinkFallback locale={locale} url={accessUrl} />

        <StatusBox variant="info">
          {organizationName
            ? t(
                "Este link expira em poucos dias. Se você não esperava este convite, pode ignorar esta mensagem.",
              )
            : t(
                "Este link expira em poucos minutos. Se você não solicitou acesso, pode ignorar esta mensagem.",
              )}
        </StatusBox>
      </EmailCard>
    </EmailLayout>
  );
}

LabAccessLinkEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  organizationName: "Laboratório Exemplo",
  accessUrl: "https://app.example.com/claim-account?token=abc",
} satisfies LabAccessLinkEmailProps;

export default LabAccessLinkEmail;
