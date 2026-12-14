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
import { formatMoney } from "@calibra-facil/shared/format";

export interface QuoteApprovedEmailProps {
  brand?: EmailBrand;
  serviceOrderNumber: string;
  customerName: string;
  totalApprovedCents: number;
  acceptedOptionals?: { description: string; totalPriceCents: number }[];
  optionalsOffered?: number;
  currency?: string;
}

export function QuoteApprovedEmail({
  brand,
  serviceOrderNumber,
  customerName,
  totalApprovedCents,
  acceptedOptionals = [],
  optionalsOffered = 0,
  currency,
}: QuoteApprovedEmailProps) {
  const labName = emailBrandName(brand);
  const totalBrl = formatMoney(totalApprovedCents, currency);
  const previewText = `Orçamento ${serviceOrderNumber} aprovado — Total: ${totalBrl}`;

  return (
    <ServiceOrderEmailLayout previewText={previewText} brand={brand}>
      <EmailCard brand={brand}>
        <Title>Orçamento aprovado</Title>
        <Paragraph>
          Olá, {customerName}! O orçamento da ordem de serviço{" "}
          {serviceOrderNumber} foi aprovado. {labName} dará início ao serviço em
          breve.
        </Paragraph>

        <DetailBox>
          <DetailRow label="Número da OS" value={serviceOrderNumber} />
          <DetailRow label="Total aprovado" value={totalBrl} />
        </DetailBox>

        <Section className="mb-6 rounded-[10px] bg-bg px-5 py-5 text-left shadow-sm">
          <Text className="m-0 mb-1 font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
            Total aprovado
          </Text>
          <Text className="m-0 font-mono text-[24px] font-bold leading-[1.2] tracking-[0.02em] text-brand tabular-nums">
            {totalBrl}
          </Text>
        </Section>

        {optionalsOffered > 0 ? (
          <Section className="mb-6 rounded-[10px] bg-bg px-5 py-5 text-left shadow-sm">
            <Text className="m-0 mb-2 font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
              Opcionais
            </Text>
            {acceptedOptionals.length === 0 ? (
              <Text className="m-0 font-sans text-[14px] font-[420] leading-[1.4] text-fg">
                Aprovado sem opcionais.
              </Text>
            ) : (
              <>
                <Text className="m-0 mb-2 font-sans text-[14px] font-[420] leading-[1.4] text-fg">
                  Aprovado, com os opcionais aceitos:
                </Text>
                {acceptedOptionals.map((optional, index) => (
                  <Text
                    key={`${index}-${optional.description}`}
                    className="m-0 font-sans text-[13px] font-[420] leading-[1.4] text-fg-3"
                  >
                    {optional.description} —{" "}
                    {formatMoney(optional.totalPriceCents, currency)}
                  </Text>
                ))}
              </>
            )}
          </Section>
        ) : null}

        <Paragraph>
          Entraremos em contato quando o serviço for concluído. Obrigado pela
          confiança!
        </Paragraph>
      </EmailCard>
    </ServiceOrderEmailLayout>
  );
}

QuoteApprovedEmail.PreviewProps = {
  serviceOrderNumber: "OS-2026-042",
  customerName: "Maria Silva",
  totalApprovedCents: 54000,
  acceptedOptionals: [
    { description: "Capa protetora de acrílico", totalPriceCents: 9000 },
  ],
  optionalsOffered: 1,
} satisfies QuoteApprovedEmailProps;

export default QuoteApprovedEmail;
