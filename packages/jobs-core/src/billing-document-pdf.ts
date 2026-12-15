import {
  renderBillingDocumentHtml,
  type BillingDocumentPrintInput,
} from "@calibra-facil/documents";
import { generatePdfFromHtml } from "./pdf-render.js";
import type { Env } from "./runtime-types.js";

export async function renderBillingDocumentPdf(
  env: Env,
  data: BillingDocumentPrintInput,
  options: { archival?: "PDF/A-3b" } = {},
): Promise<Uint8Array> {
  return generatePdfFromHtml(env, renderBillingDocumentHtml(data), {
    paper: data.paper,
    ...options,
  });
}
