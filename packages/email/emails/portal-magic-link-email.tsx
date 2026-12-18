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

interface PortalMagicLinkEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  magicLinkUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function portalMagicLinkEmailSubject(locale: EmailLocale): string {
  return emailText(locale).t("Acesse o Portal CalibraFácil");
}

export function PortalMagicLinkEmail({
  locale,
  recipientName,
  magicLinkUrl = "https://app.example.com/portal/sign-in",
  logoSrc,
  brand,
}: PortalMagicLinkEmailProps) {
  const { t } = emailText(locale);
  return (
    <EmailLayout
      locale={locale}
      previewText={t("Acesse o Portal CalibraFácil")}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Title>{t("Acesse o Portal CalibraFácil")}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {t("Use o link abaixo para entrar no portal do cliente.")}
        </Paragraph>

        <ActionButton href={magicLinkUrl}>{t("Entrar no portal")}</ActionButton>
        <LinkFallback locale={locale} url={magicLinkUrl} />

        <StatusBox variant="info">
          {t(
            "Este link expira em poucos minutos. Se você não solicitou acesso, pode ignorar esta mensagem.",
          )}
        </StatusBox>
      </EmailCard>
    </EmailLayout>
  );
}

PortalMagicLinkEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  magicLinkUrl: "https://app.example.com/portal/sign-in?token=abc",
} satisfies PortalMagicLinkEmailProps;

export default PortalMagicLinkEmail;
