import { financeEndpoints } from "@calibra-facil/contracts";
import {
  embedFacturX,
  generateEInvoiceXml,
  type EInvoiceFormat,
} from "@calibra-facil/einvoice";
import { renderBillingDocumentPdf } from "@calibra-facil/jobs-core/billing-document-pdf";
import { invalid, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import { createWorkerRuntimeEnv } from "../../../lib/runtime-env";
import {
  memberTimeZone,
  type AuthVariables,
  type MemberData,
} from "../../../middleware/permission";
import { createRouter } from "../../../server/router";
import {
  getDocumentById,
  requireDocumentInUnitScope,
} from "../billing-document-access";
import { billingDocumentPrintInput } from "../billing-document-print";
import {
  documentEInvoiceOptions,
  loadEInvoiceSource,
} from "../einvoice-source";
import type { OrgDb } from "@calibra-facil/db/for-org";

const PREFIX = "/api/finance/documents";

export const financeEInvoiceRouter = createRouter<{
  Variables: AuthVariables;
}>();

async function requireDocument(o: OrgDb, member: MemberData, id: number) {
  const document = await getDocumentById(o, member.organizationId, id);
  if (!document) {
    throw notFound("billing_document_not_found", "Documento não encontrado");
  }
  requireDocumentInUnitScope(member, document.unitId);
  return document;
}

mount(
  financeEInvoiceRouter,
  PREFIX,
  financeEndpoints.getDocumentEInvoiceOptions,
  async (c, { params }) => {
    const member = c.get("member");
    const data = await orgDb(member.organizationId).transaction(async (o) => {
      const document = await requireDocument(o, member, params.id);
      const { source, sellerCountry } = await loadEInvoiceSource(o, {
        organizationId: member.organizationId,
        document,
        timeZone: memberTimeZone(member),
      });
      return {
        sellerCountry: sellerCountry ?? "",
        formats: documentEInvoiceOptions(document, source, sellerCountry),
      };
    });
    return { data };
  },
);

function attachment(
  body: Uint8Array | string,
  fileName: string,
  mimeType: string,
): Response {
  const bytes =
    typeof body === "string" ? new TextEncoder().encode(body) : body;
  return new Response(new Blob([new Uint8Array(bytes)], { type: mimeType }), {
    headers: {
      "content-type": mimeType,
      "content-disposition": `attachment; filename="${fileName}"`,
      "cache-control": "private, no-store",
    },
  });
}

mount(
  financeEInvoiceRouter,
  PREFIX,
  financeEndpoints.getDocumentEInvoice,
  async (c, { params }) => {
    const member = c.get("member");
    const format: EInvoiceFormat = params.format;
    const prepared = await orgDb(member.organizationId).transaction(
      async (o) => {
        const document = await requireDocument(o, member, params.id);
        const { source, sellerCountry } = await loadEInvoiceSource(o, {
          organizationId: member.organizationId,
          document,
          timeZone: memberTimeZone(member),
        });
        const option = documentEInvoiceOptions(
          document,
          source,
          sellerCountry,
        ).find((entry) => entry.format === format);
        if (
          option?.problems.some((entry) => entry.code === "document_not_issued")
        ) {
          throw invalid(
            "einvoice_document_not_issued",
            "Só um documento emitido gera fatura eletrônica",
          );
        }
        const generated = generateEInvoiceXml(source, format);
        if (!option || !generated.ok) {
          const codes = generated.ok
            ? ["format_not_offered"]
            : generated.problems.map((entry) => entry.code);
          throw invalid(
            "einvoice_not_valid",
            `A fatura eletrônica não seria válida: ${codes.join(", ")}`,
          );
        }
        const print =
          format === "factur-x"
            ? await billingDocumentPrintInput(
                o,
                member.organizationId,
                document,
              )
            : null;
        return { generated, print, issueDate: source.issueDate };
      },
    );
    const { generated, print } = prepared;
    if (!print) {
      return attachment(generated.xml, generated.fileName, generated.mimeType);
    }
    const pdfA3 = await renderBillingDocumentPdf(
      createWorkerRuntimeEnv(),
      print,
      { archival: "PDF/A-3b" },
    );
    const pdf = await embedFacturX(pdfA3, generated.xml, {
      title: generated.invoice.number,
      date: new Date(`${prepared.issueDate}T00:00:00Z`),
    });
    return attachment(pdf, generated.fileName, generated.mimeType);
  },
);
