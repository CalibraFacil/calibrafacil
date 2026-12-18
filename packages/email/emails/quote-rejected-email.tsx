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

export interface QuoteRejectedEmailProps {
  locale: EmailLocale;
  brand?: EmailBrand;
  serviceOrderNumber: string;
  customerName: string;
  rejectionReason?: string | null;
}

export function quoteRejectedEmailSubject(
  locale: EmailLocale,
  serviceOrderNumber: string,
): string {
  return emailText(locale).t("Orçamento {serviceOrderNumber} não aprovado", {
    serviceOrderNumber,
  });
}

export function QuoteRejectedEmail({
  locale,
  brand,
  serviceOrderNumber,
  customerName,
  rejectionReason,
}: QuoteRejectedEmailProps) {
  const { t } = emailText(locale);
  const labName = emailBrandName(brand);

  return (
    <ServiceOrderEmailLayout
      locale={locale}
      previewText={t(
        "Orçamento {serviceOrderNumber} não aprovado — {labName}",
        { serviceOrderNumber, labName },
      )}
      brand={brand}
    >
      <EmailCard brand={brand}>
        <Title>{t("Orçamento não aprovado")}</Title>
        <Paragraph>
          {t(
            "Olá, {customerName}! Informamos que o orçamento da ordem de serviço {serviceOrderNumber} não foi aprovado.",
            { customerName, serviceOrderNumber },
          )}
        </Paragraph>

        <DetailBox>
          <DetailRow label={t("Número da OS")} value={serviceOrderNumber} />
          {rejectionReason ? (
            <DetailRow label={t("Motivo")} value={rejectionReason} />
          ) : null}
        </DetailBox>

        <Paragraph>
          {t(
            "Entre em contato com {labName} caso tenha dúvidas ou deseje revisar o orçamento.",
            { labName },
          )}
        </Paragraph>
      </EmailCard>
    </ServiceOrderEmailLayout>
  );
}

QuoteRejectedEmail.PreviewProps = {
  locale: "pt-BR",
  serviceOrderNumber: "OS-2026-042",
  customerName: "Maria Silva",
  rejectionReason: "Custo de reparo acima do valor de um instrumento novo.",
} satisfies QuoteRejectedEmailProps;

export default QuoteRejectedEmail;
