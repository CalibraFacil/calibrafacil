/** @jsxRuntime automatic */
/** @jsxImportSource react */
import {
  ActionButton,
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
import { emailText, type EmailLocale } from "../src/i18n";

interface PortalInvitationEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  organizationName: string;
  labName?: string | null;
  inviteUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function portalInvitationEmailSubject(
  locale: EmailLocale,
  organizationName: string,
  labName: string | null,
): string {
  const { t } = emailText(locale);
  return labName
    ? t(
        "{labName} convidou você para o portal do cliente de {organizationName}",
        {
          labName,
          organizationName,
        },
      )
    : t("Convite para o portal do cliente de {organizationName}", {
        organizationName,
      });
}

export function PortalInvitationEmail({
  locale,
  recipientName,
  organizationName = "Cliente",
  labName,
  inviteUrl = "https://app.example.com/portal/accept-invite",
  logoSrc,
  brand,
}: PortalInvitationEmailProps) {
  const { t, rich } = emailText(locale);
  return (
    <EmailLayout
      locale={locale}
      previewText={t("Convite para o portal do cliente de {organizationName}", {
        organizationName,
      })}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Title>{t("Acesse o portal do cliente")}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {rich(
            "Você recebeu um convite para acessar <0>{organizationName}</0> no Portal CalibraFácil.",
            { organizationName },
            [<strong key="0" />],
          )}
        </Paragraph>
        {labName && (
          <Paragraph>
            {rich(
              "Este convite foi enviado pelo laboratório <0>{labName}</0>.",
              { labName },
              [<strong key="0" />],
            )}
          </Paragraph>
        )}

        <DetailBox>
          {labName && <DetailRow label={t("Laboratório")} value={labName} />}
          <DetailRow label={t("Cliente")} value={organizationName} />
        </DetailBox>

        <ActionButton href={inviteUrl}>{t("Aceitar convite")}</ActionButton>
        <LinkFallback locale={locale} url={inviteUrl} />

        <StatusBox variant="info">
          {t(
            "Este link expira em poucos minutos. Se você não esperava este convite, pode ignorar esta mensagem.",
          )}
        </StatusBox>
      </EmailCard>
    </EmailLayout>
  );
}

PortalInvitationEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  organizationName: "ACME Laboratórios",
  labName: "CalibraFácil Metrologia",
  inviteUrl: "https://app.example.com/portal/accept-invite?token=abc",
} satisfies PortalInvitationEmailProps;

export default PortalInvitationEmail;
