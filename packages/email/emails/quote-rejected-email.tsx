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

export interface QuoteRejectedEmailProps {
  brand?: EmailBrand;
  serviceOrderNumber: string;
  customerName: string;
  rejectionReason?: string | null;
}

export function QuoteRejectedEmail({
  brand,
  serviceOrderNumber,
  customerName,
  rejectionReason,
}: QuoteRejectedEmailProps) {
  const labName = emailBrandName(brand);
  const previewText = `Orçamento ${serviceOrderNumber} não aprovado — ${labName}`;

  return (
    <ServiceOrderEmailLayout previewText={previewText} brand={brand}>
      <EmailCard brand={brand}>
        <Title>Orçamento não aprovado</Title>
        <Paragraph>
          Olá, {customerName}! Informamos que o orçamento da ordem de serviço{" "}
          {serviceOrderNumber} não foi aprovado.
        </Paragraph>

        <DetailBox>
          <DetailRow label="Número da OS" value={serviceOrderNumber} />
          {rejectionReason ? (
            <DetailRow label="Motivo" value={rejectionReason} />
          ) : null}
        </DetailBox>

        <Paragraph>
          Entre em contato com {labName} caso tenha dúvidas ou deseje revisar o
          orçamento.
        </Paragraph>
      </EmailCard>
    </ServiceOrderEmailLayout>
  );
}

QuoteRejectedEmail.PreviewProps = {
  serviceOrderNumber: "OS-2026-042",
  customerName: "Maria Silva",
  rejectionReason: "Custo de reparo acima do valor de um instrumento novo.",
} satisfies QuoteRejectedEmailProps;

export default QuoteRejectedEmail;
