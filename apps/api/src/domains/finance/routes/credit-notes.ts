import { creditNoteEndpoints } from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  embedFacturX,
  generateEInvoiceXml,
  type EInvoiceFormat,
} from "@calibra-facil/einvoice";
import { renderBillingDocumentPdf } from "@calibra-facil/jobs-core/billing-document-pdf";
import { parseNumericRouteIdentifier } from "@calibra-facil/shared/route-identifiers";
import { invalid, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import { createWorkerRuntimeEnv } from "../../../lib/runtime-env";
import {
  memberTimeZone,
  type AuthVariables,
  type MemberData,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { createRouter } from "../../../server/router";
import {
  getDocumentById,
  requireDocumentInUnitScope,
} from "../billing-document-access";
import {
  creditNoteEInvoiceOptions,
  creditNotePrintInput,
  loadCreditNoteEInvoiceSource,
} from "../credit-note-documents";
import {
  createCreditNote,
  documentCredit,
  getCreditNoteById,
  getCreditNoteByPublicId,
  issueCreditNote,
  listCreditNotes,
  requireLabCreditNote,
  voidCreditNote,
} from "../credit-notes";

const CREDIT_NOTES = "/api/finance/credit-notes";
const DOCUMENTS = "/api/finance/documents";

export const financeCreditNotesRouter = createRouter<{
  Variables: AuthVariables;
}>();

export const financeDocumentCreditRouter = createRouter<{
  Variables: AuthVariables;
}>();

async function readCreditNote(o: OrgDb, member: MemberData, id: number) {
  const creditNote = await getCreditNoteById(o, member.organizationId, id);
  if (!creditNote) {
    throw notFound("credit_note_not_found", "Nota de crédito não encontrada");
  }
  return creditNote;
}

function attachment(
  body: Uint8Array | string,
  fileName: string,
  mimeType: string,
  disposition: "inline" | "attachment",
): Response {
  const bytes =
    typeof body === "string" ? new TextEncoder().encode(body) : body;
  return new Response(new Blob([new Uint8Array(bytes)], { type: mimeType }), {
    headers: {
      "content-type": mimeType,
      "content-disposition": `${disposition}; filename="${fileName.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
      "cache-control": "private, no-store",
    },
  });
}

mount(
  financeCreditNotesRouter,
  CREDIT_NOTES,
  creditNoteEndpoints.listCreditNotes,
  async (c, { query }) => {
    const member = c.get("member");
    const data = await orgDb(member.organizationId).transaction((o) =>
      listCreditNotes(o, member, query),
    );
    return { data };
  },
);

mount(
  financeCreditNotesRouter,
  CREDIT_NOTES,
  creditNoteEndpoints.getCreditNote,
  async (c, { params }) => {
    const member = c.get("member");
    const numericId = parseNumericRouteIdentifier(params.id);
    const creditNote = await orgDb(member.organizationId).transaction((o) =>
      numericId === null
        ? getCreditNoteByPublicId(o, member.organizationId, params.id)
        : getCreditNoteById(o, member.organizationId, numericId),
    );
    if (!creditNote) {
      throw notFound("credit_note_not_found", "Nota de crédito não encontrada");
    }
    requireDocumentInUnitScope(member, creditNote.unitId);
    return { data: creditNote };
  },
);

mount(
  financeCreditNotesRouter,
  CREDIT_NOTES,
  creditNoteEndpoints.issueCreditNote,
  async (c, { params }) => {
    const member = c.get("member");
    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        await issueCreditNote(ctx, member, params.id);
        return readCreditNote(ctx.o, member, params.id);
      },
    );
    return { data };
  },
);

mount(
  financeCreditNotesRouter,
  CREDIT_NOTES,
  creditNoteEndpoints.voidCreditNote,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        await voidCreditNote(ctx, member, params.id, body.reason);
        return readCreditNote(ctx.o, member, params.id);
      },
    );
    return { data };
  },
);

mount(
  financeCreditNotesRouter,
  CREDIT_NOTES,
  creditNoteEndpoints.getCreditNotePdf,
  async (c, { params }) => {
    const member = c.get("member");
    const print = await orgDb(member.organizationId).transaction(async (o) => {
      const creditNote = await requireLabCreditNote(o, member, params.id);
      return creditNotePrintInput(o, member.organizationId, creditNote);
    });
    const pdf = await renderBillingDocumentPdf(createWorkerRuntimeEnv(), print);
    return attachment(
      pdf,
      `${print.documentNumber ?? `credit-note-draft-${params.id}`}.pdf`,
      "application/pdf",
      "inline",
    );
  },
);

mount(
  financeCreditNotesRouter,
  CREDIT_NOTES,
  creditNoteEndpoints.getCreditNoteEInvoiceOptions,
  async (c, { params }) => {
    const member = c.get("member");
    const data = await orgDb(member.organizationId).transaction(async (o) => {
      const creditNote = await requireLabCreditNote(o, member, params.id);
      const { source, sellerCountry } = await loadCreditNoteEInvoiceSource(o, {
        organizationId: member.organizationId,
        creditNote,
        timeZone: memberTimeZone(member),
      });
      return {
        sellerCountry: sellerCountry ?? "",
        formats: creditNoteEInvoiceOptions(creditNote, source, sellerCountry),
      };
    });
    return { data };
  },
);

mount(
  financeCreditNotesRouter,
  CREDIT_NOTES,
  creditNoteEndpoints.getCreditNoteEInvoice,
  async (c, { params }) => {
    const member = c.get("member");
    const format: EInvoiceFormat = params.format;
    const prepared = await orgDb(member.organizationId).transaction(
      async (o) => {
        const creditNote = await requireLabCreditNote(o, member, params.id);
        const { source, sellerCountry } = await loadCreditNoteEInvoiceSource(
          o,
          {
            organizationId: member.organizationId,
            creditNote,
            timeZone: memberTimeZone(member),
          },
        );
        const option = creditNoteEInvoiceOptions(
          creditNote,
          source,
          sellerCountry,
        ).find((entry) => entry.format === format);
        if (
          option?.problems.some((entry) => entry.code === "document_not_issued")
        ) {
          throw invalid(
            "einvoice_document_not_issued",
            "Só uma nota de crédito emitida gera o arquivo eletrônico",
          );
        }
        const generated = generateEInvoiceXml(source, format);
        if (!option || !generated.ok) {
          const codes = generated.ok
            ? ["format_not_offered"]
            : generated.problems.map((entry) => entry.code);
          throw invalid(
            "einvoice_not_valid",
            `A nota de crédito eletrônica não seria válida: ${codes.join(", ")}`,
          );
        }
        const print =
          format === "factur-x"
            ? await creditNotePrintInput(o, member.organizationId, creditNote)
            : null;
        return { generated, print, issueDate: source.issueDate };
      },
    );
    const { generated, print } = prepared;
    if (!print) {
      return attachment(
        generated.xml,
        generated.fileName,
        generated.mimeType,
        "attachment",
      );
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
    return attachment(
      pdf,
      generated.fileName,
      generated.mimeType,
      "attachment",
    );
  },
);

mount(
  financeDocumentCreditRouter,
  DOCUMENTS,
  creditNoteEndpoints.getDocumentCredit,
  async (c, { params }) => {
    const member = c.get("member");
    const data = await orgDb(member.organizationId).transaction(async (o) => {
      const document = await getDocumentById(
        o,
        member.organizationId,
        params.id,
      );
      if (!document) {
        throw notFound(
          "billing_document_not_found",
          "Documento nao encontrado",
        );
      }
      requireDocumentInUnitScope(member, document.unitId);
      return documentCredit(o, member.organizationId, document);
    });
    return { data };
  },
);

mount(
  financeDocumentCreditRouter,
  DOCUMENTS,
  creditNoteEndpoints.createCreditNote,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const id = await createCreditNote(ctx, member, params.id, {
          request:
            body.scope === "full"
              ? { scope: "full" }
              : { scope: "partial", lines: body.lines },
          reasonCode: body.reasonCode,
          reason: body.reason,
          notes: body.notes,
        });
        return readCreditNote(ctx.o, member, id);
      },
    );
    return { data };
  },
);
