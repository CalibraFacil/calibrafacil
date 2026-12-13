import type { OrgDb } from "@calibra-facil/db/for-org";
import { nfseDocument, serviceOrder } from "@calibra-facil/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { nfseFileName, type NfseObjectStore } from "./storage";

/** The public consultation page of the national portal, by access key. */
const CONSULT_URL = "https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=";

/**
 * The NFS-e a customer may see for one of its service orders: the authorised
 * notes of the order's billing document. A note of the national test
 * environment has no fiscal value and is never handed to a customer; a draft,
 * a rejected or a canceled note is the laboratory's business.
 *
 * The caller has already proved the order is the customer's own.
 */
export async function listCustomerNfseOfServiceOrder(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  serviceOrderId: number,
) {
  return o
    .select({
      publicId: nfseDocument.publicId,
      nfseNumber: nfseDocument.nfseNumber,
      accessKey: nfseDocument.accessKey,
      environment: nfseDocument.environment,
      issuedAt: nfseDocument.issuedAt,
      serviceAmountCents: nfseDocument.serviceAmountCents,
      xmlObjectKey: nfseDocument.xmlObjectKey,
      pdfObjectKey: nfseDocument.pdfObjectKey,
    })
    .from(serviceOrder)
    .innerJoin(
      nfseDocument,
      eq(nfseDocument.billingDocumentId, serviceOrder.billingDocumentId),
    )
    .where(
      and(
        eq(serviceOrder.id, serviceOrderId),
        eq(serviceOrder.organizationId, organizationId),
        eq(nfseDocument.status, "AUTHORIZED"),
      ),
    )
    .orderBy(desc(nfseDocument.issuedAt), desc(nfseDocument.id));
}

type CustomerNfseRow = Awaited<
  ReturnType<typeof listCustomerNfseOfServiceOrder>
>[number];

/**
 * The wire rows of `GET /api/portal/service-orders/:id/nfse`, with a signed
 * link per stored file. `store` is asked for only when a file exists.
 */
export async function toPortalNfseRows(
  rows: CustomerNfseRow[],
  store: () => NfseObjectStore,
) {
  const visible = rows.filter(
    (row): row is CustomerNfseRow & { accessKey: string } =>
      row.accessKey !== null && row.environment !== "restricted_production",
  );
  return Promise.all(
    visible.map(async (row) => ({
      publicId: row.publicId,
      nfseNumber: row.nfseNumber,
      accessKey: row.accessKey,
      issuedAt: row.issuedAt,
      serviceAmountCents: row.serviceAmountCents,
      xmlUrl: row.xmlObjectKey
        ? await store().signedUrl(
            row.xmlObjectKey,
            nfseFileName(row.accessKey, "xml"),
          )
        : null,
      pdfUrl: row.pdfObjectKey
        ? await store().signedUrl(
            row.pdfObjectKey,
            nfseFileName(row.accessKey, "pdf"),
          )
        : null,
      consultUrl:
        row.environment === "production"
          ? `${CONSULT_URL}${row.accessKey}`
          : null,
    })),
  );
}
