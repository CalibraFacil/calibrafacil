import {
  renderBillingDocumentHtml,
  type BillingDocumentPrintInput,
} from "@calibra-facil/documents";
import QRCode from "qrcode";
import { generatePdfFromHtml } from "./pdf-render.js";
import type { Env } from "./runtime-types.js";

async function withQrCode(
  data: BillingDocumentPrintInput,
): Promise<BillingDocumentPrintInput> {
  const clearance = data.clearance;
  if (!clearance?.verificationUrl || clearance.qrCodeDataUrl) return data;
  const qrCodeDataUrl = await QRCode.toDataURL(clearance.verificationUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 360,
  });
  return { ...data, clearance: { ...clearance, qrCodeDataUrl } };
}

export async function renderBillingDocumentPdf(
  env: Env,
  data: BillingDocumentPrintInput,
  options: { archival?: "PDF/A-3b" } = {},
): Promise<Uint8Array> {
  return generatePdfFromHtml(
    env,
    renderBillingDocumentHtml(await withQrCode(data)),
    {
      paper: data.paper,
      ...options,
    },
  );
}
