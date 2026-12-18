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
import { Section, Text } from "@react-email/components";
import { emailText, type EmailLocale } from "../src/i18n";

export interface QuoteApprovedEmailProps {
  locale: EmailLocale;
  brand?: EmailBrand;
  serviceOrderNumber: string;
  customerName: string;
  totalApprovedCents: number;
  acceptedOptionals?: { description: string; totalPriceCents: number }[];
  optionalsOffered?: number;
  currency?: string;
}

export function quoteApprovedEmailSubject(
  locale: EmailLocale,
  serviceOrderNumber: string,
): string {
  return emailText(locale).t("Orçamento {serviceOrderNumber} aprovado", {
    serviceOrderNumber,
  });
}

export function QuoteApprovedEmail({
  locale,
  brand,
  serviceOrderNumber,
  customerName,
  totalApprovedCents,
  acceptedOptionals = [],
  optionalsOffered = 0,
  currency,
}: QuoteApprovedEmailProps) {
  const { t, money } = emailText(locale);
  const labName = emailBrandName(brand);
  const total = money(totalApprovedCents, currency);

  return (
    <ServiceOrderEmailLayout
      locale={locale}
      previewText={t(
        "Orçamento {serviceOrderNumber} aprovado — Total: {total}",
        { serviceOrderNumber, total },
      )}
      brand={brand}
    >
      <EmailCard brand={brand}>
        <Title>{t("Orçamento aprovado")}</Title>
        <Paragraph>
          {t(
            "Olá, {customerName}! O orçamento da ordem de serviço {serviceOrderNumber} foi aprovado. {labName} dará início ao serviço em breve.",
            { customerName, serviceOrderNumber, labName },
          )}
        </Paragraph>

        <DetailBox>
          <DetailRow label={t("Número da OS")} value={serviceOrderNumber} />
          <DetailRow label={t("Total aprovado")} value={total} />
        </DetailBox>

        <Section className="mb-6 rounded-[10px] bg-bg px-5 py-5 text-left shadow-sm">
          <Text className="m-0 mb-1 font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
            {t("Total aprovado")}
          </Text>
          <Text className="m-0 font-mono text-[24px] font-bold leading-[1.2] tracking-[0.02em] text-brand tabular-nums">
            {total}
          </Text>
        </Section>

        {optionalsOffered > 0 ? (
          <Section className="mb-6 rounded-[10px] bg-bg px-5 py-5 text-left shadow-sm">
            <Text className="m-0 mb-2 font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
              {t("Opcionais")}
            </Text>
            {acceptedOptionals.length === 0 ? (
              <Text className="m-0 font-sans text-[14px] font-[420] leading-[1.4] text-fg">
                {t("Aprovado sem opcionais.")}
              </Text>
            ) : (
              <>
                <Text className="m-0 mb-2 font-sans text-[14px] font-[420] leading-[1.4] text-fg">
                  {t("Aprovado, com os opcionais aceitos:")}
                </Text>
                {acceptedOptionals.map((optional, index) => (
                  <Text
                    key={`${index}-${optional.description}`}
                    className="m-0 font-sans text-[13px] font-[420] leading-[1.4] text-fg-3"
                  >
                    {optional.description} —{" "}
                    {money(optional.totalPriceCents, currency)}
                  </Text>
                ))}
              </>
            )}
          </Section>
        ) : null}

        <Paragraph>
          {t(
            "Entraremos em contato quando o serviço for concluído. Obrigado pela confiança!",
          )}
        </Paragraph>
      </EmailCard>
    </ServiceOrderEmailLayout>
  );
}

QuoteApprovedEmail.PreviewProps = {
  locale: "pt-BR",
  serviceOrderNumber: "OS-2026-042",
  customerName: "Maria Silva",
  totalApprovedCents: 54000,
  acceptedOptionals: [
    { description: "Capa protetora de acrílico", totalPriceCents: 9000 },
  ],
  optionalsOffered: 1,
} satisfies QuoteApprovedEmailProps;

export default QuoteApprovedEmail;
