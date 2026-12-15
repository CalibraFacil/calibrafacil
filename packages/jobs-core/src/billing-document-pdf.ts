import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import {
  BillingDocumentHtml,
  billingDocumentLanguage,
  type BillingDocumentPrintInput,
} from "@calibra-facil/documents";
import { generatePdfFromHtml } from "./pdf-render.js";
import type { Env } from "./runtime-types.js";

export function buildBillingDocumentHtml(
  data: BillingDocumentPrintInput,
): string {
  const language = billingDocumentLanguage(
    data.seller.country,
    data.buyer.address.subdivision,
  );
  return renderToStaticMarkup(
    React.createElement(BillingDocumentHtml, { data, language }),
  );
}

export async function renderBillingDocumentPdf(
  env: Env,
  data: BillingDocumentPrintInput,
): Promise<Uint8Array> {
  return generatePdfFromHtml(env, buildBillingDocumentHtml(data));
}
