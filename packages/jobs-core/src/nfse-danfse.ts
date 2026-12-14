import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import QRCode from "qrcode";
import { DanfseHtml } from "@calibra-facil/documents";
import { nfseLogoDataUrl, readDanfseFields } from "@calibra-facil/nfse";
import type { NfseDanfseBackgroundJobMessage } from "@calibra-facil/schemas";
import { nfseDocumentKey } from "@calibra-facil/shared/storage-keys";
import { log } from "./log";
import {
  generatePdfFromHtml,
  withOrgSession,
  type OrgSession,
} from "./pdf-render.js";
import type { Env } from "./runtime-types.js";

export type DanfseState = "authorized" | "canceled" | "substituted";

export function danfseStateOf(status: string): DanfseState | null {
  if (status === "AUTHORIZED") return "authorized";
  if (status === "CANCELED") return "canceled";
  if (status === "SUBSTITUTED") return "substituted";
  return null;
}

export async function buildDanfseHtml(input: {
  nfseXml: string;
  state: DanfseState;
}): Promise<string | null> {
  const fields = readDanfseFields(input.nfseXml);
  if (!fields) return null;
  const qrCodeDataUrl = await QRCode.toDataURL(fields.consultUrl, {
    errorCorrectionLevel: "M",
    margin: 0,
    width: 300,
  });
  return renderToStaticMarkup(
    React.createElement(DanfseHtml, {
      data: fields,
      state: input.state,
      qrCodeDataUrl,
      logoDataUrl: nfseLogoDataUrl(),
    }),
  );
}

export async function renderDanfsePdf(
  env: Env,
  input: { nfseXml: string; state: DanfseState },
): Promise<Uint8Array | null> {
  const html = await buildDanfseHtml(input);
  if (html === null) return null;
  return generatePdfFromHtml(env, html);
}

type DanfseRecord = {
  status: string;
  access_key: string | null;
  xml_object_key: string | null;
  org_slug: string | null;
};

export async function renderAndStoreDanfse(
  env: Env,
  session: OrgSession,
  nfseDocumentId: number,
): Promise<"stored" | "skipped"> {
  const result = await session.query<DanfseRecord>(
    `select d.status, d.access_key, d.xml_object_key, o.slug as org_slug
       from nfse_document d
       join organization o on o.id = d.organization_id
      where d.id = $1 and d.organization_id = $2`,
    [nfseDocumentId, session.organizationId],
  );
  const row = result.rows[0];
  const state = row ? danfseStateOf(row.status) : null;
  if (!row || !state || !row.access_key || !row.xml_object_key) {
    return "skipped";
  }
  const stored = await env.CERTIFICATES_BUCKET.get(row.xml_object_key);
  if (!stored) return "skipped";
  const nfseXml = Buffer.from(await stored.arrayBuffer()).toString("utf8");
  const pdf = await renderDanfsePdf(env, { nfseXml, state });
  if (!pdf) return "skipped";

  const pdfObjectKey = nfseDocumentKey({
    org: { id: session.organizationId, slug: row.org_slug ?? "" },
    accessKey: row.access_key,
    kind: "pdf",
  }).key;
  await env.CERTIFICATES_BUCKET.put(pdfObjectKey, pdf, {
    contentType: "application/pdf",
  });
  await session.query(
    `update nfse_document
        set pdf_object_key = $3, updated_at = now()
      where id = $1 and organization_id = $2 and status = $4`,
    [nfseDocumentId, session.organizationId, pdfObjectKey, row.status],
  );
  return "stored";
}

export async function processNfseDanfse(
  env: Env,
  message: NfseDanfseBackgroundJobMessage,
): Promise<void> {
  await withOrgSession(env, message.organizationId, async (session) => {
    const outcome = await renderAndStoreDanfse(
      env,
      session,
      message.nfseDocumentId,
    );
    if (outcome === "skipped") {
      log.warn(
        `[NFS-e] record ${message.nfseDocumentId} has no authorised XML; no DANFSe drawn`,
      );
    }
  });
}
