import React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CertificateLanguage } from "@calibra-facil/shared/certificate-language";
import type { DocumentLanguage } from "@calibra-facil/shared/document-language";

import { LabelHtml } from "../LabelHtml.js";
import {
  ServiceOrderDeliveryReceiptHtml,
  ServiceOrderIntakeDocumentHtml,
  ServiceOrderQuoteHtml,
  ServiceOrderTagHtml,
  type ServiceOrderDocumentData,
} from "../ServiceOrderHtml.js";
import {
  brazilianIntakeFixture,
  deliveryReceiptFixture,
  foreignIntakeFixture,
  industrialDeliveryReceiptFixture,
  labelFixture,
  plainQuoteFixture,
  quoteFixture,
  tagFixture,
} from "./fixtures.js";
import {
  renderLabelHtml,
  renderServiceOrderDeliveryReceiptHtml,
  renderServiceOrderIntakeDocumentHtml,
  renderServiceOrderQuoteHtml,
  renderServiceOrderTagHtml,
  type ServiceOrderDocumentRenderOptions,
} from "./render.js";

function matchesGolden(language: string, name: string, html: string) {
  return expect(`${html}\n`).toMatchFileSnapshot(
    `./__golden__/${language}/${name}.html`,
  );
}

const BRAZIL = { language: "pt-BR", labCountry: "BR" } as const;

describe("golden pt-BR service-order documents", { timeout: 30_000 }, () => {
  it("an intake document prints the same bytes as before document languages", async () => {
    for (const options of [{}, BRAZIL]) {
      await matchesGolden(
        "pt-BR",
        "intake-legal",
        renderServiceOrderIntakeDocumentHtml(brazilianIntakeFixture(), options),
      );
      await matchesGolden(
        "pt-BR",
        "intake-industrial",
        renderServiceOrderIntakeDocumentHtml(foreignIntakeFixture(), options),
      );
    }
  });

  it("a quote prints the same bytes as before document languages", async () => {
    for (const options of [{}, BRAZIL]) {
      await matchesGolden(
        "pt-BR",
        "quote-sent",
        renderServiceOrderQuoteHtml(quoteFixture(), options),
      );
      await matchesGolden(
        "pt-BR",
        "quote-approved",
        renderServiceOrderQuoteHtml(
          quoteFixture({ status: "approved", approvedOptionalItemIds: [3] }),
          options,
        ),
      );
      await matchesGolden(
        "pt-BR",
        "quote-plain",
        renderServiceOrderQuoteHtml(plainQuoteFixture(), options),
      );
    }
  });

  it("a delivery receipt prints the same bytes as before document languages", async () => {
    for (const options of [{}, BRAZIL]) {
      await matchesGolden(
        "pt-BR",
        "delivery-legal",
        renderServiceOrderDeliveryReceiptHtml(
          deliveryReceiptFixture(),
          options,
        ),
      );
      await matchesGolden(
        "pt-BR",
        "delivery-industrial",
        renderServiceOrderDeliveryReceiptHtml(
          industrialDeliveryReceiptFixture(),
          options,
        ),
      );
    }
  });

  it("a service-order tag prints the same bytes as before document languages", async () => {
    for (const options of [{}, BRAZIL]) {
      await matchesGolden(
        "pt-BR",
        "tag",
        renderServiceOrderTagHtml(tagFixture(), options),
      );
    }
  });

  it("a calibration label prints the same bytes as before document languages", async () => {
    for (const language of [undefined, "pt-BR"] as const) {
      await matchesGolden(
        "pt-BR",
        "label",
        renderLabelHtml(labelFixture(), language),
      );
      await matchesGolden(
        "pt-BR",
        "label-unaccredited",
        renderLabelHtml(
          { ...labelFixture(), accreditationMark: null },
          language,
        ),
      );
    }
  });

  it("the components alone, as the web print preview renders them, still print pt-BR", () => {
    expect(
      renderToString(
        React.createElement(ServiceOrderIntakeDocumentHtml, {
          data: brazilianIntakeFixture(),
        }),
      ),
    ).toBe(renderServiceOrderIntakeDocumentHtml(brazilianIntakeFixture()));
    expect(
      renderToString(
        React.createElement(ServiceOrderQuoteHtml, { data: quoteFixture() }),
      ),
    ).toBe(renderServiceOrderQuoteHtml(quoteFixture()));
    expect(
      renderToString(
        React.createElement(ServiceOrderDeliveryReceiptHtml, {
          data: deliveryReceiptFixture(),
        }),
      ),
    ).toBe(renderServiceOrderDeliveryReceiptHtml(deliveryReceiptFixture()));
    expect(
      renderToString(
        React.createElement(ServiceOrderTagHtml, { tag: tagFixture() }),
      ),
    ).toBe(renderServiceOrderTagHtml(tagFixture()));
    expect(
      renderToString(React.createElement(LabelHtml, { label: labelFixture() })),
    ).toBe(renderLabelHtml(labelFixture()));
  });
});

const LANGUAGES: ReadonlyArray<{
  language: Exclude<DocumentLanguage, "pt-BR">;
  labCountry: string;
  currency: string;
}> = [
  { language: "en", labCountry: "US", currency: "USD" },
  { language: "es", labCountry: "CO", currency: "COP" },
  { language: "es-MX", labCountry: "MX", currency: "MXN" },
  { language: "fr-CA", labCountry: "CA", currency: "CAD" },
  { language: "fr-FR", labCountry: "FR", currency: "EUR" },
  { language: "de", labCountry: "DE", currency: "EUR" },
  { language: "it", labCountry: "IT", currency: "EUR" },
  { language: "nl", labCountry: "NL", currency: "EUR" },
  { language: "pl", labCountry: "PL", currency: "PLN" },
  { language: "pt-PT", labCountry: "PT", currency: "EUR" },
];

function inCurrency<T extends ServiceOrderDocumentData>(
  data: T,
  currency: string,
): T {
  return { ...data, currency };
}

describe(
  "golden service-order documents in each language",
  { timeout: 30_000 },
  () => {
    it.each(LANGUAGES)(
      "$language prints the intake document, the quote, the delivery receipt and the tag",
      async ({ language, labCountry, currency }) => {
        const options: ServiceOrderDocumentRenderOptions = {
          language,
          labCountry,
        };
        await matchesGolden(
          language,
          "intake-legal",
          renderServiceOrderIntakeDocumentHtml(
            inCurrency(brazilianIntakeFixture(), currency),
            options,
          ),
        );
        await matchesGolden(
          language,
          "quote-sent",
          renderServiceOrderQuoteHtml(
            inCurrency(quoteFixture(), currency),
            options,
          ),
        );
        await matchesGolden(
          language,
          "quote-approved",
          renderServiceOrderQuoteHtml(
            inCurrency(
              quoteFixture({
                status: "approved",
                approvedOptionalItemIds: [3],
              }),
              currency,
            ),
            options,
          ),
        );
        await matchesGolden(
          language,
          "delivery-legal",
          renderServiceOrderDeliveryReceiptHtml(
            inCurrency(deliveryReceiptFixture(), currency),
            options,
          ),
        );
        await matchesGolden(
          language,
          "tag",
          renderServiceOrderTagHtml(tagFixture(), options),
        );
      },
    );

    it.each<CertificateLanguage>(["en", "es", "es-MX", "fr-CA", "fr-FR", "de"])(
      "a calibration label follows a %s certificate",
      async (certificateLanguage) => {
        await matchesGolden(
          certificateLanguage,
          "label",
          renderLabelHtml(labelFixture(), certificateLanguage),
        );
      },
    );

    it("a bilingual certificate's label prints its first language", () => {
      expect(renderLabelHtml(labelFixture(), "fr-CA+en")).toBe(
        renderLabelHtml(labelFixture(), "fr-CA"),
      );
      expect(renderLabelHtml(labelFixture(), "de+en")).toBe(
        renderLabelHtml(labelFixture(), "de"),
      );
    });
  },
);
