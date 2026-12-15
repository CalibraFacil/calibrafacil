import React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LabelHtml } from "../LabelHtml.js";
import {
  ServiceOrderDeliveryReceiptHtml,
  ServiceOrderIntakeDocumentHtml,
  ServiceOrderQuoteHtml,
  ServiceOrderTagHtml,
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

function matchesGolden(name: string, html: string) {
  return expect(`${html}\n`).toMatchFileSnapshot(
    `./__golden__/pt-BR/${name}.html`,
  );
}

describe("golden pt-BR service-order documents", { timeout: 30_000 }, () => {
  it("an intake document prints the same bytes as before document languages", async () => {
    await matchesGolden(
      "intake-legal",
      renderToString(
        React.createElement(ServiceOrderIntakeDocumentHtml, {
          data: brazilianIntakeFixture(),
        }),
      ),
    );
    await matchesGolden(
      "intake-industrial",
      renderToString(
        React.createElement(ServiceOrderIntakeDocumentHtml, {
          data: foreignIntakeFixture(),
        }),
      ),
    );
  });

  it("a quote prints the same bytes as before document languages", async () => {
    await matchesGolden(
      "quote-sent",
      renderToString(
        React.createElement(ServiceOrderQuoteHtml, { data: quoteFixture() }),
      ),
    );
    await matchesGolden(
      "quote-approved",
      renderToString(
        React.createElement(ServiceOrderQuoteHtml, {
          data: quoteFixture({
            status: "approved",
            approvedOptionalItemIds: [3],
          }),
        }),
      ),
    );
    await matchesGolden(
      "quote-plain",
      renderToString(
        React.createElement(ServiceOrderQuoteHtml, {
          data: plainQuoteFixture(),
        }),
      ),
    );
  });

  it("a delivery receipt prints the same bytes as before document languages", async () => {
    await matchesGolden(
      "delivery-legal",
      renderToString(
        React.createElement(ServiceOrderDeliveryReceiptHtml, {
          data: deliveryReceiptFixture(),
        }),
      ),
    );
    await matchesGolden(
      "delivery-industrial",
      renderToString(
        React.createElement(ServiceOrderDeliveryReceiptHtml, {
          data: industrialDeliveryReceiptFixture(),
        }),
      ),
    );
  });

  it("a service-order tag prints the same bytes as before document languages", async () => {
    await matchesGolden(
      "tag",
      renderToString(
        React.createElement(ServiceOrderTagHtml, { tag: tagFixture() }),
      ),
    );
  });

  it("a calibration label prints the same bytes as before document languages", async () => {
    await matchesGolden(
      "label",
      renderToString(React.createElement(LabelHtml, { label: labelFixture() })),
    );
    await matchesGolden(
      "label-unaccredited",
      renderToString(
        React.createElement(LabelHtml, {
          label: { ...labelFixture(), accreditationMark: null },
        }),
      ),
    );
  });
});
