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

export interface OotNotificationEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  labName: string;
  ncNumber: string;
  instrumentDescription: string;
  certificateNumber?: string;
  ackUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
  kind?: "as_found" | "standard_recall";
  standardName?: string;
}

export function ootNotificationEmailSubject(
  locale: EmailLocale,
  ncNumber: string,
): string {
  return emailText(locale).t(
    "Notificação de resultado fora de tolerância – {ncNumber}",
    { ncNumber },
  );
}

export function OotNotificationEmail({
  locale,
  recipientName,
  labName = "Laboratório",
  ncNumber = "NC-2026-0001",
  instrumentDescription = "Instrumento de medição",
  certificateNumber,
  ackUrl = "#",
  logoSrc,
  brand,
  kind,
  standardName,
}: OotNotificationEmailProps) {
  const { t, rich } = emailText(locale);
  const isStandardRecall = kind === "standard_recall";
  return (
    <EmailLayout
      locale={locale}
      previewText={ootNotificationEmailSubject(locale, ncNumber)}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Badge variant="warning">ISO/IEC 17025</Badge>
        <Title>{t("Notificação de resultado fora de tolerância")}</Title>

        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        {isStandardRecall ? (
          <Paragraph>
            {standardName
              ? t(
                  "O padrão de referência {standardName} utilizado na calibração do instrumento identificado abaixo foi posteriormente encontrado fora de tolerância durante a sua verificação ou recalibração periódica. Em atendimento à ISO/IEC 17025, o laboratório {labName} comunica formalmente esta ocorrência para que você possa avaliar o impacto sobre as medições realizadas com base no certificado emitido. Segue anexa a notificação formal em PDF.",
                  { standardName, labName },
                )
              : t(
                  "O padrão de referência utilizado na calibração do instrumento identificado abaixo foi posteriormente encontrado fora de tolerância durante a sua verificação ou recalibração periódica. Em atendimento à ISO/IEC 17025, o laboratório {labName} comunica formalmente esta ocorrência para que você possa avaliar o impacto sobre as medições realizadas com base no certificado emitido. Segue anexa a notificação formal em PDF.",
                  { labName },
                )}
          </Paragraph>
        ) : (
          <Paragraph>
            {t(
              "Durante a calibração do instrumento identificado abaixo, a condição “como encontrado” apresentou resultado fora da tolerância especificada. Em atendimento à ISO/IEC 17025, o laboratório {labName} comunica formalmente esta ocorrência para que você possa avaliar o impacto sobre as medições realizadas desde a última calibração válida. Segue anexa a notificação formal em PDF.",
              { labName },
            )}
          </Paragraph>
        )}

        <DetailBox tone="warning">
          <DetailRow
            label={t("Não conformidade")}
            value={<HighlightValue tone="warning">{ncNumber}</HighlightValue>}
          />
          <DetailRow label={t("Instrumento")} value={instrumentDescription} />
          {isStandardRecall && standardName && (
            <DetailRow label={t("Padrão de referência")} value={standardName} />
          )}
          {certificateNumber && (
            <DetailRow label={t("Certificado")} value={certificateNumber} />
          )}
        </DetailBox>

        <StatusBox variant="warning">
          {rich(
            "<0>Recomendação:</0> avalie as medições que possam ter sido afetadas no período e, em caso de dúvidas, entre em contato com o laboratório para suporte na análise de impacto.",
            {},
            [<strong key="0" />],
          )}
        </StatusBox>

        <ActionButton href={ackUrl}>{t("Confirmar recebimento")}</ActionButton>
        <LinkFallback locale={locale} url={ackUrl} />

        <Paragraph>
          {t(
            "A confirmação registra apenas o recebimento desta notificação e não implica qualquer avaliação ou aceite quanto ao impacto nos resultados de medição.",
          )}
        </Paragraph>
      </EmailCard>
    </EmailLayout>
  );
}

OotNotificationEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  labName: "Metrologia Precisa Ltda.",
  ncNumber: "NC-2026-0042",
  instrumentDescription: "Paquímetro digital 0–150 mm (TAG PQ-014)",
  certificateNumber: "CERT-2026-0318",
  ackUrl: "https://app.example.com/ack/oot/exemplo",
} satisfies OotNotificationEmailProps;

export default OotNotificationEmail;
