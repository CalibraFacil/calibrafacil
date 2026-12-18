/** @jsxRuntime automatic */
/** @jsxImportSource react */
import {
  ActionButton,
  EmailCard,
  EmailLayout,
  Eyebrow,
  LinkFallback,
  Paragraph,
  StatusBox,
  Title,
  type EmailBrand,
} from "./components/email-layout";
import { emailText, type EmailLocale } from "../src/i18n";

type NotificationVariant = "default" | "success" | "warning" | "error" | "info";

interface NotificationEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  title: string;
  message: string;
  actionUrl?: string;
  footer?: string;
  variant?: NotificationVariant;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function NotificationEmail({
  locale,
  recipientName,
  title,
  message,
  actionUrl,
  footer,
  variant = "default",
  logoSrc,
  brand,
}: NotificationEmailProps) {
  const { t } = emailText(locale);
  return (
    <EmailLayout
      locale={locale}
      previewText={title}
      footerNote={footer}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Eyebrow>{t("Atualização")}</Eyebrow>
        <Title>{title}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>

        {variant !== "default" ? (
          <StatusBox variant={variant}>{message}</StatusBox>
        ) : (
          <Paragraph>{message}</Paragraph>
        )}

        {actionUrl && (
          <>
            <ActionButton href={actionUrl}>{t("Ver detalhes")}</ActionButton>
            <LinkFallback locale={locale} url={actionUrl} />
          </>
        )}
      </EmailCard>
    </EmailLayout>
  );
}

NotificationEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  title: "Padrão de referência vencendo",
  message: "O padrão PD-001 está com calibração vencendo em 5 dias.",
  actionUrl: "https://app.example.com/dashboard",
} satisfies NotificationEmailProps;

export default NotificationEmail;
