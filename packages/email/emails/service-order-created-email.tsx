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

export interface ServiceOrderCreatedEmailProps {
  brand?: EmailBrand;
  serviceOrderNumber: string;
  customerName: string;
  assetManufacturer?: string | null;
  assetModel?: string | null;
  assetSerialNumber?: string | null;
  intakeDate: string;
  claimedDefect: string;
}

export function ServiceOrderCreatedEmail({
  brand,
  serviceOrderNumber,
  customerName,
  assetManufacturer,
  assetModel,
  assetSerialNumber,
  intakeDate,
  claimedDefect,
}: ServiceOrderCreatedEmailProps) {
  const labName = emailBrandName(brand);

  const assetParts = [assetManufacturer, assetModel].filter(Boolean).join(" ");
  const previewText = `Nova OS ${serviceOrderNumber} recebida — ${assetParts || "instrumento"}.`;

  return (
    <ServiceOrderEmailLayout previewText={previewText} brand={brand}>
      <EmailCard brand={brand}>
        <Title>Ordem de Serviço recebida</Title>
        <Paragraph>
          Olá, {customerName}! {labName} registrou a entrada do seu instrumento.
          Confira os detalhes abaixo.
        </Paragraph>

        <DetailBox>
          <DetailRow label="Número da OS" value={serviceOrderNumber} />
          <DetailRow label="Data de entrada" value={intakeDate} />
          {(assetManufacturer ?? assetModel) ? (
            <DetailRow
              label="Instrumento"
              value={[assetManufacturer, assetModel].filter(Boolean).join(" ")}
            />
          ) : null}
          {assetSerialNumber ? (
            <DetailRow label="Número de série" value={assetSerialNumber} />
          ) : null}
          <DetailRow label="Defeito relatado" value={claimedDefect} />
        </DetailBox>

        <Paragraph>
          Em breve entraremos em contato com o diagnóstico e orçamento.
        </Paragraph>
      </EmailCard>
    </ServiceOrderEmailLayout>
  );
}

ServiceOrderCreatedEmail.PreviewProps = {
  serviceOrderNumber: "OS-2026-042",
  customerName: "Maria Silva",
  assetManufacturer: "Mettler Toledo",
  assetModel: "XS204",
  assetSerialNumber: "B812345678",
  intakeDate: "19/06/2026",
  claimedDefect: "Balança apresenta leitura instável e não zera.",
} satisfies ServiceOrderCreatedEmailProps;

export default ServiceOrderCreatedEmail;
