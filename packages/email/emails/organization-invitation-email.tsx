/** @jsxRuntime automatic */
/** @jsxImportSource react */
import {
  ActionButton,
  DetailBox,
  DetailRow,
  EmailCard,
  EmailLayout,
  Eyebrow,
  LinkFallback,
  Paragraph,
  StatusBox,
  TextLink,
  Title,
  type EmailBrand,
} from "./components/email-layout";
import { emailText, type EmailLocale } from "../src/i18n";

interface OrganizationInvitationEmailProps {
  locale: EmailLocale;
  invitedByUsername: string;
  invitedByEmail: string;
  organizationName: string;
  inviteLink: string;
  roleLabel: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function organizationInvitationEmailSubject(
  locale: EmailLocale,
  organizationName: string,
): string {
  return emailText(locale).t("Convite para {organizationName}", {
    organizationName,
  });
}

export function OrganizationInvitationEmail({
  locale,
  invitedByUsername = "João",
  invitedByEmail = "joao@example.com",
  organizationName = "Acme Inc.",
  inviteLink = "https://example.com/accept-invitation/123",
  roleLabel,
  logoSrc,
  brand,
}: OrganizationInvitationEmailProps) {
  const { t, rich } = emailText(locale);

  return (
    <EmailLayout
      locale={locale}
      previewText={t("Você foi convidado para {organizationName}", {
        organizationName,
      })}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Eyebrow>{t("Acesso ao laboratório")}</Eyebrow>
        <Title>{t("Convite para organização")}</Title>

        <Paragraph>{t("Olá,")}</Paragraph>
        <Paragraph>
          {rich(
            "<0>{inviter}</0> (<1>{inviterEmail}</1>) convidou você para fazer parte da organização <2>{organizationName}</2>.",
            {
              inviter: invitedByUsername,
              inviterEmail: invitedByEmail,
              organizationName,
            },
            [
              <strong key="0" />,
              <TextLink key="1" href={`mailto:${invitedByEmail}`}>
                {null}
              </TextLink>,
              <strong key="2" />,
            ],
          )}
        </Paragraph>

        <DetailBox>
          <DetailRow label={t("Organização")} value={organizationName} />
          <DetailRow label={t("Perfil")} value={roleLabel} />
        </DetailBox>

        <ActionButton href={inviteLink}>{t("Aceitar convite")}</ActionButton>
        <LinkFallback locale={locale} url={inviteLink} />

        <StatusBox variant="warning">
          {rich(
            "<0>Aviso de segurança:</0> se você não esperava receber este convite, pode ignorar este e-mail.",
            {},
            [<strong key="0" />],
          )}
        </StatusBox>
      </EmailCard>
    </EmailLayout>
  );
}

OrganizationInvitationEmail.PreviewProps = {
  locale: "pt-BR",
  invitedByUsername: "João",
  invitedByEmail: "joao@example.com",
  organizationName: "Laboratório Exemplo",
  inviteLink: "https://example.com/accept-invitation/123",
  roleLabel: "Técnico",
} satisfies OrganizationInvitationEmailProps;

export default OrganizationInvitationEmail;
