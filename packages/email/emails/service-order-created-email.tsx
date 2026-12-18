/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { ServiceOrderEmailLayout } from "./service-order-email-layout";
import type { EmailBrand } from "./components/email-layout";
import {
  emailBrandName,
  EmailCard,
  Title,
  Paragraph,
  DetailBox,
  DetailRow,
} from "./components/email-layout";
import { emailText, type EmailLocale } from "../src/i18n";

export interface ServiceOrderCreatedEmailProps {
  locale: EmailLocale;
  brand?: EmailBrand;
  serviceOrderNumber: string;
  customerName: string;
  assetManufacturer?: string | null;
  assetModel?: string | null;
  assetSerialNumber?: string | null;
  intakeDate: Date | string;
  claimedDefect: string;
}

export function serviceOrderCreatedEmailSubject(
  locale: EmailLocale,
  serviceOrderNumber: string,
): string {
  return emailText(locale).t("Ordem de Serviço {serviceOrderNumber} recebida", {
    serviceOrderNumber,
  });
}

export function ServiceOrderCreatedEmail({
  locale,
  brand,
  serviceOrderNumber,
  customerName,
  assetManufacturer,
  assetModel,
  assetSerialNumber,
  intakeDate,
  claimedDefect,
}: ServiceOrderCreatedEmailProps) {
  const { t, instantDay } = emailText(locale);
  const labName = emailBrandName(brand);
  const asset = [assetManufacturer, assetModel].filter(Boolean).join(" ");

  return (
    <ServiceOrderEmailLayout
      locale={locale}
      previewText={
        asset
          ? t("Nova OS {serviceOrderNumber} recebida — {asset}.", {
              serviceOrderNumber,
              asset,
            })
          : t("Nova OS {serviceOrderNumber} recebida.", { serviceOrderNumber })
      }
      brand={brand}
    >
      <EmailCard brand={brand}>
        <Title>{t("Ordem de serviço recebida")}</Title>
        <Paragraph>
          {t(
            "Olá, {customerName}! {labName} registrou a entrada do seu instrumento. Confira os detalhes abaixo.",
            { customerName, labName },
          )}
        </Paragraph>

        <DetailBox>
          <DetailRow label={t("Número da OS")} value={serviceOrderNumber} />
          <DetailRow
            label={t("Data de entrada")}
            value={instantDay(intakeDate, brand?.timeZone)}
          />
          {asset ? <DetailRow label={t("Instrumento")} value={asset} /> : null}
          {assetSerialNumber ? (
            <DetailRow label={t("Número de série")} value={assetSerialNumber} />
          ) : null}
          <DetailRow label={t("Defeito relatado")} value={claimedDefect} />
        </DetailBox>

        <Paragraph>
          {t("Em breve entraremos em contato com o diagnóstico e orçamento.")}
        </Paragraph>
      </EmailCard>
    </ServiceOrderEmailLayout>
  );
}

ServiceOrderCreatedEmail.PreviewProps = {
  locale: "pt-BR",
  serviceOrderNumber: "OS-2026-042",
  customerName: "Maria Silva",
  assetManufacturer: "Mettler Toledo",
  assetModel: "XS204",
  assetSerialNumber: "B812345678",
  intakeDate: "2026-06-19T13:00:00Z",
  claimedDefect: "Balança apresenta leitura instável e não zera.",
} satisfies ServiceOrderCreatedEmailProps;

export default ServiceOrderCreatedEmail;
