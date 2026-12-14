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
  ActionButton,
  LinkFallback,
  Eyebrow,
  HighlightValue,
} from "./components/email-layout";
import { Section, Text } from "@react-email/components";
import { formatMoney } from "@calibra-facil/shared/format";

export interface QuoteEmailItem {
  id: number;
  type: string;
  description: string;
  quantity: number;
  unit: string;
  unitPriceCents: number;
  totalPriceCents: number;
  optional?: boolean;
}

export interface QuoteEmailProps {
  brand?: EmailBrand;

  serviceOrderNumber: string;
  customerName: string;
  customerTaxId?: string | null;
  assetManufacturer?: string | null;
  assetModel?: string | null;
  assetInventoryCode?: string | null;
  intakeDate: string;
  assetSerialNumber?: string | null;
  displaySpecs?: { label: string; value: string }[] | null;
  claimedDefect: string;

  items: QuoteEmailItem[];

  subtotalServicesCents: number;

  subtotalPartsCents: number;

  freightCents: number;

  discountCents: number;

  totalCents: number;

  currency?: string;

  approvalUrl: string;

  approvalCode?: string | null;
  codeEntryUrl?: string | null;
}

const SERVICE_TYPES = new Set([
  "service",
  "external_service",
  "other",
  "evaluation_fee",
]);

const PART_TYPES = new Set(["part"]);

const ADJUSTMENT_TYPES = new Set(["freight", "discount"]);

function groupItems(items: QuoteEmailItem[]): {
  services: QuoteEmailItem[];
  parts: QuoteEmailItem[];
  adjustments: QuoteEmailItem[];
  optionals: QuoteEmailItem[];
} {
  const services: QuoteEmailItem[] = [];
  const parts: QuoteEmailItem[] = [];
  const adjustments: QuoteEmailItem[] = [];
  const optionals: QuoteEmailItem[] = [];

  for (const item of items) {
    if (item.optional === true) {
      optionals.push(item);
    } else if (SERVICE_TYPES.has(item.type)) {
      services.push(item);
    } else if (PART_TYPES.has(item.type)) {
      parts.push(item);
    } else if (ADJUSTMENT_TYPES.has(item.type)) {
      adjustments.push(item);
    } else {
      services.push(item);
    }
  }

  return { services, parts, adjustments, optionals };
}

interface ItemRowProps {
  item: QuoteEmailItem;
  currency: string | undefined;
}

function ItemRow({ item, currency }: ItemRowProps) {
  return (
    <Section className="mb-[8px]">
      <Text className="m-0 font-sans text-[14px] font-[500] leading-[1.4] text-fg">
        {item.description}
      </Text>
      <Text className="m-0 font-sans text-[13px] font-[420] leading-[1.4] text-fg-3">
        {item.quantity} {item.unit} ×{" "}
        {formatMoney(item.unitPriceCents, currency)} ={" "}
        <span className="font-bold text-fg">
          {formatMoney(item.totalPriceCents, currency)}
        </span>
      </Text>
    </Section>
  );
}

interface ItemGroupProps {
  label: string;
  items: QuoteEmailItem[];
  subtotal: number;
  currency: string | undefined;
}

function ItemGroup({ label, items, subtotal, currency }: ItemGroupProps) {
  if (items.length === 0) return null;
  return (
    <Section className="mb-4">
      <Text className="m-0 mb-2 font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
        {label}
      </Text>
      {items.map((item) => (
        <ItemRow key={item.id} item={item} currency={currency} />
      ))}
      <Text className="m-0 mt-2 border-t border-t-[rgba(0,0,0,0.06)] pt-2 text-right font-sans text-[13px] font-bold leading-[1.4] text-fg">
        Subtotal: {formatMoney(subtotal, currency)}
      </Text>
    </Section>
  );
}

export function QuoteEmail({
  brand,
  serviceOrderNumber,
  customerName,
  customerTaxId,
  assetManufacturer,
  assetModel,
  assetInventoryCode,
  intakeDate,
  assetSerialNumber,
  displaySpecs,
  claimedDefect,
  items,
  subtotalServicesCents,
  subtotalPartsCents,
  freightCents,
  discountCents,
  totalCents,
  currency,
  approvalUrl,
  approvalCode,
  codeEntryUrl,
}: QuoteEmailProps) {
  const labName = emailBrandName(brand);

  const { services, parts, adjustments, optionals } = groupItems(items);

  const assetDesc = [assetManufacturer, assetModel].filter(Boolean).join(" ");
  const previewText = `Orçamento ${serviceOrderNumber} — ${assetDesc || "instrumento"} — ${formatMoney(totalCents, currency)}`;

  const hasAdjustments =
    freightCents > 0 || discountCents > 0 || adjustments.length > 0;

  return (
    <ServiceOrderEmailLayout previewText={previewText} brand={brand}>
      <EmailCard brand={brand}>
        <Eyebrow>Orçamento #{serviceOrderNumber}</Eyebrow>
        <Title>Orçamento disponível para aprovação</Title>
        <Paragraph>
          Olá, {customerName}! {labName} preparou um orçamento para o seu
          instrumento. Confira os detalhes abaixo e clique no botão para aprovar
          ou recusar.
        </Paragraph>

        <DetailBox>
          <DetailRow label="Número da OS" value={serviceOrderNumber} />
          <DetailRow label="Cliente" value={customerName} />
          {customerTaxId ? (
            <DetailRow label="CNPJ / CPF" value={customerTaxId} />
          ) : null}
          {(assetManufacturer ?? assetModel) ? (
            <DetailRow
              label="Instrumento"
              value={[assetManufacturer, assetModel].filter(Boolean).join(" ")}
            />
          ) : null}
          {assetInventoryCode ? (
            <DetailRow label="Código / Tag" value={assetInventoryCode} />
          ) : null}
          <DetailRow label="Data de entrada" value={intakeDate} />
          {assetSerialNumber ? (
            <DetailRow label="Número de série" value={assetSerialNumber} />
          ) : null}
          {(displaySpecs ?? []).map((spec, index) => (
            <DetailRow
              key={`spec-${index}-${spec.label}`}
              label={spec.label}
              value={spec.value}
            />
          ))}
          <DetailRow label="Defeito relatado" value={claimedDefect} />
        </DetailBox>

        <Section className="mb-6 rounded-[10px] bg-bg px-5 py-5 text-left shadow-sm">
          <Text className="m-0 mb-4 font-sans text-[15px] font-bold leading-[1.4] text-fg">
            Itens do orçamento
          </Text>

          <ItemGroup
            label="Serviços"
            items={services}
            subtotal={subtotalServicesCents}
            currency={currency}
          />

          <ItemGroup
            label="Peças"
            items={parts}
            subtotal={subtotalPartsCents}
            currency={currency}
          />

          {hasAdjustments ? (
            <Section className="mb-4">
              <Text className="m-0 mb-2 font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
                Frete e descontos
              </Text>
              {adjustments.map((item) => (
                <ItemRow key={item.id} item={item} currency={currency} />
              ))}
              {freightCents > 0 ? (
                <Text className="m-0 mt-1 font-sans text-[13px] font-[420] leading-[1.4] text-fg-3">
                  Frete: {formatMoney(freightCents, currency)}
                </Text>
              ) : null}
              {discountCents > 0 ? (
                <Text className="m-0 mt-1 font-sans text-[13px] font-[420] leading-[1.4] text-fg-3">
                  Desconto: -{formatMoney(discountCents, currency)}
                </Text>
              ) : null}
            </Section>
          ) : null}

          <Section className="mt-2 border-t-2 border-t-brand pt-3">
            <Text className="m-0 text-right font-sans text-[18px] font-bold leading-[1.3] text-fg">
              {optionals.length > 0 ? "Total sem opcionais" : "Total"}:{" "}
              {formatMoney(totalCents, currency)}
            </Text>
          </Section>

          {optionals.length > 0 ? (
            <Section className="mt-5">
              <Text className="m-0 mb-1 font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
                Opcionais
              </Text>
              <Text className="m-0 mb-3 font-sans text-[13px] font-[420] leading-[1.4] text-fg-3">
                Você escolhe, ao aprovar, quais destes entram no serviço. Eles
                ficam fora do total acima.
              </Text>
              {optionals.map((item) => (
                <ItemRow key={item.id} item={item} currency={currency} />
              ))}
            </Section>
          ) : null}
        </Section>

        <Paragraph>
          Clique no botão abaixo para visualizar e aprovar o orçamento no
          portal. O link é exclusivo para esta ordem de serviço.
        </Paragraph>

        <ActionButton href={approvalUrl}>Aprovar Orçamento</ActionButton>
        <LinkFallback url={approvalUrl} />

        {approvalCode && codeEntryUrl ? (
          <Section className="mt-4 border-t border-t-[rgba(0,0,0,0.06)] pt-4">
            <Paragraph>
              Prefere digitar um código? Acesse a página abaixo e informe o
              código de aprovação:
            </Paragraph>
            <HighlightValue>{approvalCode}</HighlightValue>
            <LinkFallback url={codeEntryUrl} />
          </Section>
        ) : null}
      </EmailCard>
    </ServiceOrderEmailLayout>
  );
}

QuoteEmail.PreviewProps = {
  serviceOrderNumber: "OS-2026-042",
  customerName: "Maria Silva",
  customerTaxId: "12.345.678/0001-90",
  assetManufacturer: "Mettler Toledo",
  assetModel: "XS204",
  assetInventoryCode: "BAL-014",
  intakeDate: "19/06/2026",
  assetSerialNumber: "B812345678",
  displaySpecs: [
    { label: "Capacidade", value: "220 g" },
    { label: "Divisão", value: "0,1 mg" },
  ],
  claimedDefect: "Balança apresenta leitura instável e não zera.",
  items: [
    {
      id: 1,
      type: "service",
      description: "Calibração de balança analítica",
      quantity: 1,
      unit: "serviço",
      unitPriceCents: 25000,
      totalPriceCents: 25000,
    },
    {
      id: 2,
      type: "part",
      description: "Célula de carga",
      quantity: 1,
      unit: "un",
      unitPriceCents: 18000,
      totalPriceCents: 18000,
    },
    {
      id: 3,
      type: "part",
      description: "Capa protetora de acrílico",
      quantity: 1,
      unit: "un",
      unitPriceCents: 9000,
      totalPriceCents: 9000,
      optional: true,
    },
  ],
  subtotalServicesCents: 25000,
  subtotalPartsCents: 18000,
  freightCents: 4000,
  discountCents: 1000,
  totalCents: 46000,
  approvalUrl: "https://portal.example.com/orcamento/OS-2026-042?token=preview",
  approvalCode: "K7WM3P9A",
  codeEntryUrl: "https://portal.example.com/access-code",
} satisfies QuoteEmailProps;

export default QuoteEmail;
