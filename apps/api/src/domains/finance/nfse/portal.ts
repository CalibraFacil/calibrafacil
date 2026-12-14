import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  billingDocument,
  nfseDocument,
  serviceOrder,
} from "@calibra-facil/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { nfseFileName, type NfseObjectStore } from "./storage";

const CONSULT_URL = "https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=";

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
      verifiedAt: nfseDocument.verifiedAt,
      signatureVerifiedAt: nfseDocument.signatureVerifiedAt,
    })
    .from(serviceOrder)
    .innerJoin(
      billingDocument,
      and(
        eq(billingDocument.id, serviceOrder.billingDocumentId),
        eq(billingDocument.organizationId, organizationId),
        eq(billingDocument.customerId, serviceOrder.customerId),
      ),
    )
    .innerJoin(
      nfseDocument,
      and(
        eq(nfseDocument.billingDocumentId, billingDocument.id),
        eq(nfseDocument.organizationId, organizationId),
      ),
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

export async function toPortalNfseRows(
  rows: CustomerNfseRow[],
  store: () => NfseObjectStore,
) {
  const visible = rows.filter(
    (row): row is CustomerNfseRow & { accessKey: string } =>
      row.accessKey !== null &&
      row.environment === "production" &&
      (row.verifiedAt !== null || row.signatureVerifiedAt !== null),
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
