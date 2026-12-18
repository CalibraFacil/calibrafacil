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

type NCNotificationType = "created" | "escalated";
type NcKind = "work" | "equipment" | "documentation" | "out_of_tolerance";

export interface NCNotificationEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  type: NCNotificationType;
  ncNumber: string;
  ncType?: NcKind;
  description?: string;
  capaNumber?: string;
  actorName?: string;
  actionUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

function typeConfig({ t }: EmailText, type: NCNotificationType) {
  switch (type) {
    case "created":
      return {
        title: t("Nova não conformidade"),
        statusLabel: t("Registrada"),
        statusVariant: "warning" as const,
        previewText: t("Uma não conformidade foi registrada"),
        actionLabel: t("Ver NC"),
      };
    case "escalated":
      return {
        title: t("NC escalada para CAPA"),
        statusLabel: t("Escalada"),
        statusVariant: "info" as const,
        previewText: t("Uma não conformidade foi escalada para CAPA"),
        actionLabel: t("Ver CAPA"),
      };
  }
}

function ncKindLabel({ t }: EmailText, kind: NcKind | undefined) {
  switch (kind) {
    case "work":
      return t("Trabalho");
    case "equipment":
      return t("Equipamento");
    case "documentation":
      return t("Documentação");
    case "out_of_tolerance":
      return t("Fora de tolerância");
    default:
      return null;
  }
}

function introText(
  { t }: EmailText,
  type: NCNotificationType,
  ncNumber: string,
  actorName: string | undefined,
) {
  if (type === "created") {
    return actorName
      ? t("Uma nova não conformidade foi registrada por {actorName}.", {
          actorName,
        })
      : t("Uma nova não conformidade foi registrada.");
  }
  return actorName
    ? t(
        "A não conformidade {ncNumber} foi escalada para uma ação corretiva (CAPA) por {actorName}.",
        { ncNumber, actorName },
      )
    : t(
        "A não conformidade {ncNumber} foi escalada para uma ação corretiva (CAPA).",
        { ncNumber },
      );
}

export function NCNotificationEmail({
  locale,
  recipientName,
  type = "created",
  ncNumber = "NC-2024-0001",
  ncType,
  description,
  capaNumber,
  actorName,
  actionUrl = "#",
  logoSrc,
  brand,
}: NCNotificationEmailProps) {
  const text = emailText(locale);
  const { t, rich } = text;
  const config = typeConfig(text, type);
  const kindLabel = ncKindLabel(text, ncType);

  return (
    <EmailLayout
      locale={locale}
      previewText={t("{summary} – {ncNumber}", {
        summary: config.previewText,
        ncNumber,
      })}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Badge variant={config.statusVariant}>{t("Qualidade")}</Badge>
        <Title>{config.title}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>{introText(text, type, ncNumber, actorName)}</Paragraph>

        <DetailBox tone={type === "created" ? "warning" : "info"}>
          <DetailRow
            label={t("Não conformidade")}
            value={
              <HighlightValue tone={config.statusVariant}>
                {ncNumber}
              </HighlightValue>
            }
          />
          {kindLabel && <DetailRow label={t("Tipo")} value={kindLabel} />}
        </DetailBox>

        {type === "escalated" && capaNumber && (
          <DetailBox tone="info">
            <DetailRow
              label={t("CAPA criada")}
              value={<HighlightValue>{capaNumber}</HighlightValue>}
            />
          </DetailBox>
        )}

        {description && (
          <DetailBox>
            <DetailRow
              label={t("Descrição")}
              value={
                description.length > 200
                  ? `${description.slice(0, 200)}…`
                  : description
              }
            />
          </DetailBox>
        )}

        <StatusBox variant={config.statusVariant}>
          {rich("<0>Status:</0> {status}", { status: config.statusLabel }, [
            <strong key="0" />,
          ])}
        </StatusBox>

        <ActionButton href={actionUrl}>{config.actionLabel}</ActionButton>
        <LinkFallback locale={locale} url={actionUrl} />
      </EmailCard>
    </EmailLayout>
  );
}

NCNotificationEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  type: "created",
  ncNumber: "NC-2026-0003",
  ncType: "equipment",
  actorName: "Carlos",
  actionUrl: "https://app.example.com/dashboard/quality/nc/3",
} satisfies NCNotificationEmailProps;

export default NCNotificationEmail;
