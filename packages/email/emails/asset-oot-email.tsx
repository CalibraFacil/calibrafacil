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

interface AssetOotEmailProps {
  locale: EmailLocale;
  recipientName?: string;
  assetTag: string;
  assetName?: string;
  jobId: string;
  portalUrl: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function AssetOotEmail({
  locale,
  recipientName,
  assetTag = "EQ-0001",
  assetName,
  jobId = "CAL-2024-0001",
  portalUrl = "https://app.example.com/portal",
  logoSrc,
  brand,
}: AssetOotEmailProps) {
  const { t } = emailText(locale);
  return (
    <EmailLayout
      locale={locale}
      previewText={t(
        "Ação requerida: instrumento {assetTag} reprovado na condição como recebido",
        { assetTag },
      )}
      logoSrc={logoSrc}
      brand={brand}
    >
      <EmailCard logoSrc={logoSrc} brand={brand}>
        <Eyebrow>{t("Ação requerida")}</Eyebrow>
        <Title>{t("Instrumento reprovado na condição “como recebido”")}</Title>
        <Paragraph>
          {recipientName
            ? t("Olá, {name},", { name: recipientName })
            : t("Olá,")}
        </Paragraph>
        <Paragraph>
          {t(
            "O instrumento abaixo foi reprovado na condição “como recebido” durante a calibração, conforme a regra de decisão aplicada pelo laboratório no certificado.",
          )}
        </Paragraph>
        <DetailBox>
          <DetailRow
            label={t("Instrumento")}
            value={<HighlightValue>{assetTag}</HighlightValue>}
          />
          {assetName && <DetailRow label={t("Descrição")} value={assetName} />}
          <DetailRow label={t("Calibração")} value={jobId} />
        </DetailBox>
        <StatusBox variant="warning">
          {t(
            "Recomendamos avaliar se a validade de resultados de medição anteriores foi afetada e tomar as ações apropriadas. Registre a avaliação de impacto no Portal do Cliente.",
          )}
        </StatusBox>
        <ActionButton href={portalUrl}>
          {t("Avaliar impacto no portal")}
        </ActionButton>
        <LinkFallback locale={locale} url={portalUrl} />
      </EmailCard>
    </EmailLayout>
  );
}

AssetOotEmail.PreviewProps = {
  locale: "pt-BR",
  recipientName: "Ana",
  assetTag: "EQ-0001",
  assetName: "Paquímetro digital",
  jobId: "CAL-2026-0012",
  portalUrl: "https://portal.example.com",
} satisfies AssetOotEmailProps;

export default AssetOotEmail;
