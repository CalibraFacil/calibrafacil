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
import { emailText, type EmailLocale, type EmailText } from "../src/i18n";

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
  locale: EmailLocale;
  brand?: EmailBrand;

  serviceOrderNumber: string;
  customerName: string;
  customerTaxId?: string | null;
  assetManufacturer?: string | null;
  assetModel?: string | null;
  assetInventoryCode?: string | null;
  intakeDate: Date | string;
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
  text: EmailText;
  item: QuoteEmailItem;
  currency: string | undefined;
}

function ItemRow({ text, item, currency }: ItemRowProps) {
  const { money } = text;
  return (
    <Section className="mb-[8px]">
      <Text className="m-0 font-sans text-[14px] font-[500] leading-[1.4] text-fg">
        {item.description}
      </Text>
      <Text className="m-0 font-sans text-[13px] font-[420] leading-[1.4] text-fg-3">
        {item.quantity} {item.unit} × {money(item.unitPriceCents, currency)} ={" "}
        <span className="font-bold text-fg">
          {money(item.totalPriceCents, currency)}
        </span>
      </Text>
    </Section>
  );
}

interface ItemGroupProps {
  text: EmailText;
  label: string;
  items: QuoteEmailItem[];
  subtotal: number;
  currency: string | undefined;
}

function ItemGroup({ text, label, items, subtotal, currency }: ItemGroupProps) {
  if (items.length === 0) return null;
  return (
    <Section className="mb-4">
      <Text className="m-0 mb-2 font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
        {label}
      </Text>
      {items.map((item) => (
        <ItemRow key={item.id} text={text} item={item} currency={currency} />
      ))}
      <Text className="m-0 mt-2 border-t border-t-[rgba(0,0,0,0.06)] pt-2 text-right font-sans text-[13px] font-bold leading-[1.4] text-fg">
        {text.t("Subtotal: {amount}", {
          amount: text.money(subtotal, currency),
        })}
      </Text>
    </Section>
  );
}

export function quoteEmailSubject(
  locale: EmailLocale,
  serviceOrderNumber: string,
): string {
  return emailText(locale).t(
    "Orçamento {serviceOrderNumber} aguardando sua aprovação",
    { serviceOrderNumber },
  );
}

export function QuoteEmail({
  locale,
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
  const text = emailText(locale);
  const { t, money, instantDay } = text;
  const labName = emailBrandName(brand);

  const { services, parts, adjustments, optionals } = groupItems(items);

  const assetDesc = [assetManufacturer, assetModel].filter(Boolean).join(" ");
  const total = money(totalCents, currency);
  const previewText = assetDesc
    ? t("Orçamento {serviceOrderNumber} — {asset} — {total}", {
        serviceOrderNumber,
        asset: assetDesc,
        total,
      })
    : t("Orçamento {serviceOrderNumber} — {total}", {
        serviceOrderNumber,
        total,
      });

  const hasAdjustments =
    freightCents > 0 || discountCents > 0 || adjustments.length > 0;

  return (
    <ServiceOrderEmailLayout
      locale={locale}
      previewText={previewText}
      brand={brand}
    >
      <EmailCard brand={brand}>
        <Eyebrow>
          {t("Orçamento #{serviceOrderNumber}", { serviceOrderNumber })}
        </Eyebrow>
        <Title>{t("Orçamento disponível para aprovação")}</Title>
        <Paragraph>
          {t(
            "Olá, {customerName}! {labName} preparou um orçamento para o seu instrumento. Confira os detalhes abaixo e clique no botão para aprovar ou recusar.",
            { customerName, labName },
          )}
        </Paragraph>

        <DetailBox>
          <DetailRow label={t("Número da OS")} value={serviceOrderNumber} />
          <DetailRow label={t("Cliente")} value={customerName} />
          {customerTaxId ? (
            <DetailRow label={t("CNPJ / CPF")} value={customerTaxId} />
          ) : null}
          {assetDesc ? (
            <DetailRow label={t("Instrumento")} value={assetDesc} />
          ) : null}
          {assetInventoryCode ? (
            <DetailRow label={t("Código / Tag")} value={assetInventoryCode} />
          ) : null}
          <DetailRow
            label={t("Data de entrada")}
            value={instantDay(intakeDate, brand?.timeZone)}
          />
          {assetSerialNumber ? (
            <DetailRow label={t("Número de série")} value={assetSerialNumber} />
          ) : null}
          {(displaySpecs ?? []).map((spec, index) => (
            <DetailRow
              key={`spec-${index}-${spec.label}`}
              label={spec.label}
              value={spec.value}
            />
          ))}
          <DetailRow label={t("Defeito relatado")} value={claimedDefect} />
        </DetailBox>

        <Section className="mb-6 rounded-[10px] bg-bg px-5 py-5 text-left shadow-sm">
          <Text className="m-0 mb-4 font-sans text-[15px] font-bold leading-[1.4] text-fg">
            {t("Itens do orçamento")}
          </Text>

          <ItemGroup
            text={text}
            label={t("Serviços")}
            items={services}
            subtotal={subtotalServicesCents}
            currency={currency}
          />

          <ItemGroup
            text={text}
            label={t("Peças")}
            items={parts}
            subtotal={subtotalPartsCents}
            currency={currency}
          />

          {hasAdjustments ? (
            <Section className="mb-4">
              <Text className="m-0 mb-2 font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
                {t("Frete e descontos")}
              </Text>
              {adjustments.map((item) => (
                <ItemRow
                  key={item.id}
                  text={text}
                  item={item}
                  currency={currency}
                />
              ))}
              {freightCents > 0 ? (
                <Text className="m-0 mt-1 font-sans text-[13px] font-[420] leading-[1.4] text-fg-3">
                  {t("Frete: {amount}", {
                    amount: money(freightCents, currency),
                  })}
                </Text>
              ) : null}
              {discountCents > 0 ? (
                <Text className="m-0 mt-1 font-sans text-[13px] font-[420] leading-[1.4] text-fg-3">
                  {t("Desconto: -{amount}", {
                    amount: money(discountCents, currency),
                  })}
                </Text>
              ) : null}
            </Section>
          ) : null}

          <Section className="mt-2 border-t-2 border-t-brand pt-3">
            <Text className="m-0 text-right font-sans text-[18px] font-bold leading-[1.3] text-fg">
              {optionals.length > 0
                ? t("Total sem opcionais: {total}", { total })
                : t("Total: {total}", { total })}
            </Text>
          </Section>

          {optionals.length > 0 ? (
            <Section className="mt-5">
              <Text className="m-0 mb-1 font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3">
                {t("Opcionais")}
              </Text>
              <Text className="m-0 mb-3 font-sans text-[13px] font-[420] leading-[1.4] text-fg-3">
                {t(
                  "Você escolhe, ao aprovar, quais destes entram no serviço. Eles ficam fora do total acima.",
                )}
              </Text>
              {optionals.map((item) => (
                <ItemRow
                  key={item.id}
                  text={text}
                  item={item}
                  currency={currency}
                />
              ))}
            </Section>
          ) : null}
        </Section>

        <Paragraph>
          {t(
            "Clique no botão abaixo para visualizar e aprovar o orçamento no portal. O link é exclusivo para esta ordem de serviço.",
          )}
        </Paragraph>

        <ActionButton href={approvalUrl}>{t("Aprovar orçamento")}</ActionButton>
        <LinkFallback locale={locale} url={approvalUrl} />

        {approvalCode && codeEntryUrl ? (
          <Section className="mt-4 border-t border-t-[rgba(0,0,0,0.06)] pt-4">
            <Paragraph>
              {t(
                "Prefere digitar um código? Acesse a página abaixo e informe o código de aprovação:",
              )}
            </Paragraph>
            <HighlightValue>{approvalCode}</HighlightValue>
            <LinkFallback locale={locale} url={codeEntryUrl} />
          </Section>
        ) : null}
      </EmailCard>
    </ServiceOrderEmailLayout>
  );
}

QuoteEmail.PreviewProps = {
  locale: "pt-BR",
  serviceOrderNumber: "OS-2026-042",
  customerName: "Maria Silva",
  customerTaxId: "12.345.678/0001-90",
  assetManufacturer: "Mettler Toledo",
  assetModel: "XS204",
  assetInventoryCode: "BAL-014",
  intakeDate: "2026-06-19T13:00:00Z",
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
