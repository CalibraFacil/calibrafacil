import { createRouter } from "../../../server/router";
import { calendarDateFromInput } from "@calibra-facil/shared/calendar-date";
import { financeEndpoints } from "@calibra-facil/contracts";
import { mount } from "../../../lib/endpoint-mount";
import { CERTIFICATE_ISSUED_JOB_STATUSES } from "@calibra-facil/schemas";
import { isOneOf } from "@calibra-facil/shared/status-vocabulary";
import { parseNumericRouteIdentifier } from "@calibra-facil/shared/route-identifiers";
import { and, desc, eq, ilike, inArray, sql } from "drizzle-orm";
import {
  BILLING_DOCUMENT_MACHINE,
  RECEIVABLE_INSTALLMENT_MACHINE,
} from "@calibra-facil/schemas/machines";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  billingDocument,
  billingDocumentItem,
  calibrationJob,
  customer,
  organization,
  organizationUnit,
  receivableInstallment,
  service,
} from "@calibra-facil/db/schema";
import {
  DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
  resolveIssuedDueDate,
  LIVE_BILLING_DOCUMENT_STATUSES,
} from "@calibra-facil/shared";
import {
  type AuthVariables,
  memberTimeZone,
} from "../../../middleware/permission";
import {
  buildDefaultDueDate,
  ensureJobCommercialSnapshotFromJob,
  generateBillingDocumentNumber,
} from "../finance";
import {
  getDocumentById,
  getDocumentByPublicId,
  requireDocumentInUnitScope,
  requireLabDocument,
} from "../billing-document-access";
import { settleNfseBeforeVoid } from "../nfse/guards";
import {
  applyDocumentTaxes,
  freezeDocumentTaxes,
  loadDocumentTaxContext,
  printedIdentifiers,
} from "../billing-taxes";
import {
  documentLegalMentions,
  type TaxLineSpec,
} from "@calibra-facil/shared/tax";
import { renderBillingDocumentPdf } from "@calibra-facil/jobs-core/billing-document-pdf";
import { resolvePaperSize } from "@calibra-facil/shared/country";
import { createWorkerRuntimeEnv } from "../../../lib/runtime-env";
import {
  assertJobsNotAmendments,
  assertJobsNotOfServiceOrders,
  jobHasNoLiveBillingItem,
  jobIsNotAmendment,
  jobIsOfNoServiceOrder,
} from "../job-billing-ownership";
import { invalid, notFound } from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import { buildUnitScopeCondition } from "../../../lib/units";
import { requestActor } from "../../../middleware/request-actor";

async function lockBillingDocumentStatus(o: Pick<OrgDb, "select">, id: number) {
  const [row] = await o
    .select({ status: billingDocument.status })
    .from(billingDocument)
    .where(eq(billingDocument.id, id))
    .limit(1)
    .for("update");
  return row?.status ?? null;
}

const PREFIX = "/api/finance/documents";

export const financeDocumentsRouter = createRouter<{
  Variables: AuthVariables;
}>();
mount(
  financeDocumentsRouter,
  PREFIX,
  financeEndpoints.listDocuments,
  async (c, { query }) => {
    const member = c.get("member");
    const conditions = [
      eq(billingDocument.organizationId, member.organizationId),
      buildUnitScopeCondition(billingDocument.unitId, member),
    ];

    if (query.customerId) {
      conditions.push(eq(billingDocument.customerId, query.customerId));
    }

    if (query.status) {
      conditions.push(eq(billingDocument.status, query.status));
    }

    if (query.query) {
      conditions.push(
        ilike(
          sql<string>`coalesce(${billingDocument.documentNumber}, '') || ' ' || coalesce(${customer.name}, '')`,
          `%${query.query}%`,
        ),
      );
    }

    const documents = await orgDb(member.organizationId).transaction((o) =>
      o
        .select({
          id: billingDocument.id,
          publicId: billingDocument.publicId,
          documentNumber: billingDocument.documentNumber,
          status: billingDocument.status,
          customerId: billingDocument.customerId,
          customerName: customer.name,
          unitId: billingDocument.unitId,
          unitName: organizationUnit.name,
          issueDate: billingDocument.issueDate,
          dueDate: billingDocument.dueDate,
          subtotalCents: billingDocument.subtotalCents,
          discountCents: billingDocument.discountCents,
          taxCents: billingDocument.taxCents,
          totalCents: billingDocument.totalCents,
          currency: billingDocument.currency,
          exportStatus: billingDocument.exportStatus,
          exportedAt: billingDocument.exportedAt,
          createdAt: billingDocument.createdAt,
          updatedAt: billingDocument.updatedAt,
        })
        .from(billingDocument)
        .innerJoin(customer, eq(billingDocument.customerId, customer.id))
        .innerJoin(
          organizationUnit,
          eq(billingDocument.unitId, organizationUnit.id),
        )
        .where(and(...conditions))
        .orderBy(desc(billingDocument.createdAt)),
    );

    return { data: documents };
  },
);
mount(
  financeDocumentsRouter,
  PREFIX,
  financeEndpoints.listEligibleJobs,
  async (c, { query }) => {
    const member = c.get("member");
    const conditions = [
      eq(calibrationJob.organizationId, member.organizationId),
      buildUnitScopeCondition(calibrationJob.unitId, member),
      inArray(calibrationJob.status, CERTIFICATE_ISSUED_JOB_STATUSES),
    ];

    if (query.customerId) {
      conditions.push(eq(calibrationJob.customerId, query.customerId));
    }

    if (query.query) {
      conditions.push(ilike(calibrationJob.jobId, `%${query.query}%`));
    }

    const eligibleJobs = await orgDb(member.organizationId).transaction(
      async (o) => {
        const jobs = await o
          .select({
            id: calibrationJob.id,
            publicId: calibrationJob.publicId,
            jobId: calibrationJob.jobId,
            customerId: calibrationJob.customerId,
            customerName: customer.name,
            unitId: calibrationJob.unitId,
            unitName: organizationUnit.name,
            serviceId: calibrationJob.serviceId,
            serviceName: service.name,
            servicePrice: service.price,
            currency: service.currency,
            approvedAt: calibrationJob.approvedAt,
          })
          .from(calibrationJob)
          .innerJoin(customer, eq(calibrationJob.customerId, customer.id))
          .innerJoin(
            organizationUnit,
            eq(calibrationJob.unitId, organizationUnit.id),
          )
          .innerJoin(service, eq(calibrationJob.serviceId, service.id))
          .where(
            and(
              ...conditions,
              jobIsOfNoServiceOrder(o, member.organizationId),
              jobHasNoLiveBillingItem(o, member.organizationId),
              jobIsNotAmendment(),
            ),
          )
          .orderBy(
            desc(calibrationJob.approvedAt),
            desc(calibrationJob.createdAt),
          )
          .limit(query.limit);

        const eligible = [];
        for (const job of jobs) {
          const snapshot = await ensureJobCommercialSnapshotFromJob(
            {
              jobId: job.id,
              organizationId: member.organizationId,
            },
            o,
          );

          eligible.push({
            ...job,
            priceCents: snapshot.priceCents ?? 0,
            paymentTermDays: snapshot.paymentTermDays,
            snapshotId: snapshot.id,
          });
        }

        return eligible;
      },
    );

    return { data: eligibleJobs };
  },
);
mount(
  financeDocumentsRouter,
  PREFIX,
  financeEndpoints.createDocument,
  async (c, { body: input }) => {
    const member = c.get("member");

    const document = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const jobs = await ctx.o
          .select({
            id: calibrationJob.id,
            jobId: calibrationJob.jobId,
            customerId: calibrationJob.customerId,
            unitId: calibrationJob.unitId,
            serviceId: calibrationJob.serviceId,
            status: calibrationJob.status,
          })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.organizationId, member.organizationId),
              buildUnitScopeCondition(calibrationJob.unitId, member),
              inArray(calibrationJob.id, input.jobIds),
            ),
          )
          .orderBy(calibrationJob.id)
          .for("no key update");

        if (jobs.length !== input.jobIds.length) {
          throw notFound(
            "billing_jobs_not_found",
            "Uma ou mais ordens nao foram encontradas",
          );
        }

        await assertJobsNotAmendments(
          ctx.o,
          member.organizationId,
          input.jobIds,
        );

        const invalidJobs = jobs.filter(
          (job) => !isOneOf(CERTIFICATE_ISSUED_JOB_STATUSES, job.status),
        );
        if (invalidJobs.length > 0) {
          throw invalid(
            "billing_jobs_not_billable",
            "Apenas ordens aprovadas ou retificadas podem ser faturadas",
          );
        }

        const existingLinks = await ctx.o
          .select({
            jobId: billingDocumentItem.jobId,
            documentNumber: billingDocument.documentNumber,
          })
          .from(billingDocumentItem)
          .innerJoin(
            billingDocument,
            eq(billingDocumentItem.documentId, billingDocument.id),
          )
          .where(
            and(
              eq(billingDocument.organizationId, member.organizationId),
              inArray(billingDocument.status, LIVE_BILLING_DOCUMENT_STATUSES),
              inArray(billingDocumentItem.jobId, input.jobIds),
            ),
          );

        if (existingLinks.length > 0) {
          throw invalid(
            "billing_jobs_already_documented",
            `Uma ou mais ordens ja possuem documento ativo (${existingLinks[0]?.documentNumber ?? "sem numero"})`,
          );
        }

        await assertJobsNotOfServiceOrders(
          ctx.o,
          member.organizationId,
          input.jobIds,
        );

        const snapshots: Awaited<
          ReturnType<typeof ensureJobCommercialSnapshotFromJob>
        >[] = [];
        for (const job of jobs) {
          snapshots.push(
            await ensureJobCommercialSnapshotFromJob(
              {
                actorUserId: ctx.actor.userId,
                jobId: job.id,
                organizationId: member.organizationId,
              },
              ctx.o,
            ),
          );
        }

        const firstJob = jobs[0]!;
        const sharedCustomerId = firstJob.customerId;
        const sharedUnitId = firstJob.unitId;
        const sharedCurrency = snapshots[0]?.currency ?? "BRL";

        if (
          jobs.some(
            (job, index) =>
              job.customerId !== sharedCustomerId ||
              job.unitId !== sharedUnitId ||
              (snapshots[index]?.currency ?? "BRL") !== sharedCurrency,
          )
        ) {
          throw invalid(
            "billing_jobs_not_consolidatable",
            "A cobranca consolidada exige ordens do mesmo cliente, unidade e moeda",
          );
        }

        if (input.mode === "single" && jobs.length !== 1) {
          throw invalid(
            "billing_single_job_mode_violation",
            "O modo por OS aceita apenas uma ordem por documento",
          );
        }

        const subtotalCents = snapshots.reduce(
          (sum, snapshot) => sum + (snapshot.priceCents ?? 0),
          0,
        );
        const paymentTermDays =
          Math.max(
            ...snapshots.map((snapshot) => snapshot.paymentTermDays),
            DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
          ) || DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS;
        const dueDate =
          calendarDateFromInput(input.dueDate, memberTimeZone(member)) ??
          buildDefaultDueDate(paymentTermDays);
        const discountCents = input.discountCents ?? 0;
        const totalCents = Math.max(subtotalCents - discountCents, 0);

        const [created] = await ctx.o
          .insert(billingDocument)
          .values({
            organizationId: member.organizationId,
            customerId: sharedCustomerId,
            unitId: sharedUnitId,
            agreementId:
              snapshots.find((snapshot) => snapshot.agreementId)?.agreementId ??
              null,
            dueDate,
            currency: sharedCurrency,
            subtotalCents,
            discountCents,
            totalCents,
            notes: input.notes?.trim() || null,
            createdBy: ctx.actor.userId,
            updatedBy: ctx.actor.userId,
          })
          .returning();

        if (!created) {
          throw new Error("Falha ao criar documento financeiro");
        }

        await ctx.o.insert(billingDocumentItem).values(
          jobs.map((job, index) => ({
            organizationId: member.organizationId,
            documentId: created.id,
            jobId: job.id,
            jobCommercialSnapshotId: snapshots[index]?.id ?? null,
            description: snapshots[index]?.serviceName ?? job.jobId,
            quantity: 1,
            unitPriceCents: snapshots[index]?.priceCents ?? 0,
            totalCents: snapshots[index]?.priceCents ?? 0,
            sortOrder: index,
          })),
        );

        const applied = await applyDocumentTaxes(ctx.o, {
          documentId: created.id,
          mode: { kind: "defaults" },
        });

        await ctx.audit("financialDocument", created.id, {
          action: "document.create",
          changes: {
            jobIds: jobs.map((job) => job.id),
            mode: input.mode,
            subtotalCents,
            discountCents,
            taxCents: applied.totals.taxCents,
            taxTreatment: applied.plan.treatment,
            totalCents: applied.totals.totalCents,
          },
        });

        return {
          ...created,
          taxCents: applied.totals.taxCents,
          totalCents: applied.totals.totalCents,
        };
      },
    );

    return { data: document };
  },
);
mount(
  financeDocumentsRouter,
  PREFIX,
  financeEndpoints.getDocument,
  async (c, { params }) => {
    const member = c.get("member");
    const documentId = parseNumericRouteIdentifier(params.id);

    const document = await orgDb(member.organizationId).transaction((o) =>
      documentId === null
        ? getDocumentByPublicId(o, member.organizationId, params.id)
        : getDocumentById(o, member.organizationId, documentId),
    );
    if (!document) {
      throw notFound("billing_document_not_found", "Documento nao encontrado");
    }
    requireDocumentInUnitScope(member, document.unitId);

    return { data: document };
  },
);
mount(
  financeDocumentsRouter,
  PREFIX,
  financeEndpoints.getDocumentPdf,
  async (c, { params }) => {
    const member = c.get("member");
    const print = await orgDb(member.organizationId).transaction(async (o) => {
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
      const [lab] = await o
        .select({
          paperSize: organization.paperSize,
          country: organization.country,
        })
        .from(organization)
        .where(eq(organization.id, member.organizationId))
        .limit(1);
      const live =
        document.sellerSnapshot && document.buyerSnapshot
          ? null
          : await loadDocumentTaxContext(o, {
              organizationId: member.organizationId,
              customerId: document.customerId,
              unitId: document.unitId,
            });
      const seller = document.sellerSnapshot ?? live?.sellerSnapshot;
      const buyer = document.buyerSnapshot ?? live?.buyerSnapshot;
      if (!seller || !buyer) {
        throw notFound(
          "billing_document_not_found",
          "Documento nao encontrado",
        );
      }
      const mentions =
        document.status === "DRAFT" && live
          ? documentLegalMentions({
              sellerCountry: live.sellerCountry,
              categories: document.taxSummary.map((row) => row.category),
              exemptionTexts: document.items.flatMap((item) =>
                item.taxes.flatMap((tax) =>
                  tax.exemptionText ? [tax.exemptionText] : [],
                ),
              ),
              overrides: live.mentionOverrides,
            })
          : document.legalMentions;
      return {
        status: document.status,
        documentNumber: document.documentNumber,
        issueDate: document.issueDate
          ? document.issueDate.toISOString().slice(0, 10)
          : null,
        dueDate: document.dueDate.toISOString().slice(0, 10),
        currency: document.currency,
        seller,
        buyer,
        printedIdentifiers: {
          seller: printedIdentifiers(seller),
          buyer: printedIdentifiers(buyer),
        },
        items: document.items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          totalCents: item.totalCents,
          taxes: item.taxes,
        })),
        subtotalCents: document.subtotalCents,
        discountCents: document.discountCents,
        taxCents: document.taxCents,
        totalCents: document.totalCents,
        taxSummary: document.taxSummary,
        taxCurrency: document.taxCurrency,
        taxCurrencyRate: document.taxCurrencyRate,
        taxCurrencyRateSource: document.taxCurrencyRateSource,
        taxCurrencyTaxCents: document.taxCurrencyTaxCents,
        legalMentions: mentions,
        notes: document.notes,
        paper: resolvePaperSize({
          paperSize: lab?.paperSize,
          country: lab?.country,
        }),
      };
    });
    const pdf = await renderBillingDocumentPdf(createWorkerRuntimeEnv(), print);
    const fileName = `${print.documentNumber ?? `draft-${params.id}`}.pdf`;
    return new Response(
      new Blob([new Uint8Array(pdf)], { type: "application/pdf" }),
      {
        headers: {
          "content-type": "application/pdf",
          "content-disposition": `inline; filename="${fileName.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
          "cache-control": "private, no-store",
        },
      },
    );
  },
);
mount(
  financeDocumentsRouter,
  PREFIX,
  financeEndpoints.updateDocument,
  async (c, { params, body: input }) => {
    const member = c.get("member");
    const { id } = params;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabDocument(ctx.o, member, id);

        if (existing.status !== "DRAFT") {
          throw invalid(
            "billing_document_not_draft",
            "Apenas documentos em rascunho podem ser editados",
          );
        }

        const nextItems = existing.items.map((item) => {
          const incoming = input.items?.find(
            (candidate) => candidate.id === item.id,
          );
          if (!incoming) return item;

          return {
            ...item,
            description: incoming.description,
            quantity: incoming.quantity,
            unitPriceCents: incoming.unitPriceCents,
            totalCents: incoming.quantity * incoming.unitPriceCents,
          };
        });

        const hasSnapshotDivergence = nextItems.some((item) => {
          if (!item.jobCommercialSnapshotId) {
            return false;
          }

          return (
            item.quantity !== 1 ||
            item.description !==
              (item.snapshotServiceName ?? item.description) ||
            item.unitPriceCents !==
              (item.snapshotPriceCents ?? item.unitPriceCents)
          );
        });

        if (hasSnapshotDivergence && !input.reason?.trim()) {
          throw invalid(
            "billing_document_edit_reason_required",
            "Edicoes divergentes do snapshot exigem motivo",
          );
        }

        const subtotalCents = nextItems.reduce(
          (sum, item) => sum + item.totalCents,
          0,
        );
        const discountCents = input.discountCents ?? 0;
        const totalCents = Math.max(subtotalCents - discountCents, 0);

        await ctx.o
          .update(billingDocument)
          .set({
            dueDate:
              calendarDateFromInput(input.dueDate, memberTimeZone(member)) ??
              existing.dueDate,
            notes:
              input.notes === undefined
                ? existing.notes
                : input.notes.trim() || null,
            discountCents,
            subtotalCents,
            totalCents,
            updatedAt: new Date(),
            updatedBy: ctx.actor.userId,
          })
          .where(eq(billingDocument.id, id));

        for (const item of nextItems) {
          await ctx.o
            .update(billingDocumentItem)
            .set({
              description: item.description,
              quantity: item.quantity,
              unitPriceCents: item.unitPriceCents,
              totalCents: item.totalCents,
              updatedAt: new Date(),
            })
            .where(eq(billingDocumentItem.id, item.id));
        }

        const itemTaxes = new Map<number, TaxLineSpec[]>();
        for (const incoming of input.items ?? []) {
          if (
            incoming.taxes &&
            existing.items.some((item) => item.id === incoming.id)
          ) {
            itemTaxes.set(incoming.id, incoming.taxes);
          }
        }
        const applied = await applyDocumentTaxes(ctx.o, {
          documentId: id,
          mode: input.resetTaxes
            ? { kind: "defaults" }
            : { kind: "keep", itemTaxes },
          ...(input.taxCurrencyRate === undefined
            ? {}
            : {
                taxCurrencyRate: {
                  rate: input.taxCurrencyRate || null,
                  source: input.taxCurrencyRateSource?.trim() || null,
                },
              }),
        });

        await ctx.audit("financialDocument", id, {
          action: "document.update",
          changes: {
            reason: input.reason ?? null,
            dueDate: input.dueDate ?? existing.dueDate.toISOString(),
            discountCents,
            subtotalCents,
            taxCents: applied.totals.taxCents,
            totalCents: applied.totals.totalCents,
            ...(itemTaxes.size > 0 || input.resetTaxes
              ? {
                  taxes: applied.totals.summary.map((row) => ({
                    taxType: row.taxType,
                    category: row.category,
                    ratePercent: row.ratePercent,
                    taxCents: row.taxCents,
                  })),
                }
              : {}),
            ...(input.taxCurrencyRate === undefined
              ? {}
              : { taxCurrencyRate: applied.taxCurrencyRate }),
          },
          reason: input.reason?.trim() || null,
        });

        const detail = await getDocumentById(ctx.o, member.organizationId, id);
        if (!detail) {
          throw notFound(
            "billing_document_not_found",
            "Documento nao encontrado",
          );
        }
        return detail;
      },
    );

    return { data: updated };
  },
);
mount(
  financeDocumentsRouter,
  PREFIX,
  financeEndpoints.issueDocument,
  async (c, { params }) => {
    const member = c.get("member");
    const { id } = params;

    const issued = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabDocument(ctx.o, member, id);

        const lockedStatus = await lockBillingDocumentStatus(ctx.o, id);
        if (
          !lockedStatus ||
          !BILLING_DOCUMENT_MACHINE.canTransition(lockedStatus, "issue")
        ) {
          throw invalid(
            "billing_document_not_draft",
            "Documento ja foi emitido ou encerrado",
          );
        }

        const frozen = await freezeDocumentTaxes(ctx.o, {
          documentId: id,
          enforceBlockingWarnings: true,
        });

        const documentNumber = await generateBillingDocumentNumber(
          member.organizationId,
          ctx.tx,
        );
        const issueDate = new Date();
        const effectiveDueDate = resolveIssuedDueDate(
          existing.dueDate,
          issueDate,
          DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
          memberTimeZone(member),
        );

        await ctx.o
          .update(billingDocument)
          .set({
            documentNumber,
            status: BILLING_DOCUMENT_MACHINE.requireTargetOf(
              lockedStatus,
              "issue",
            ),
            issueDate,
            dueDate: effectiveDueDate,
            issuedBy: ctx.actor.userId,
            updatedBy: ctx.actor.userId,
            updatedAt: issueDate,
          })
          .where(eq(billingDocument.id, id));

        const [existingInstallment] = await ctx.o
          .select({ id: receivableInstallment.id })
          .from(receivableInstallment)
          .where(eq(receivableInstallment.documentId, id))
          .limit(1);

        if (!existingInstallment) {
          await ctx.o.insert(receivableInstallment).values({
            organizationId: member.organizationId,
            documentId: id,
            installmentNumber: 1,
            status: "OPEN",
            dueDate: effectiveDueDate,
            amountCents: frozen.totals.totalCents,
            currency: existing.currency,
          });
        }

        await ctx.audit("financialDocument", id, {
          action: "document.issue",
          changes: {
            documentNumber,
            issueDate: issueDate.toISOString(),
            dueDate: effectiveDueDate.toISOString(),
            taxCents: frozen.totals.taxCents,
            totalCents: frozen.totals.totalCents,
            taxTreatment: frozen.plan.treatment,
          },
        });

        const detail = await getDocumentById(ctx.o, member.organizationId, id);
        if (!detail) {
          throw notFound(
            "billing_document_not_found",
            "Documento nao encontrado",
          );
        }
        return detail;
      },
    );

    return { data: issued };
  },
);
mount(
  financeDocumentsRouter,
  PREFIX,
  financeEndpoints.voidDocument,
  async (c, { params, body: input }) => {
    const member = c.get("member");
    const { id } = params;

    const voided = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        await requireLabDocument(ctx.o, member, id);

        const lockedStatus = await lockBillingDocumentStatus(ctx.o, id);
        if (
          !lockedStatus ||
          !BILLING_DOCUMENT_MACHINE.canTransition(lockedStatus, "void")
        ) {
          throw invalid(
            "billing_document_already_void",
            "Documento ja esta anulado",
          );
        }

        await settleNfseBeforeVoid(ctx, id);

        await ctx.o
          .update(billingDocument)
          .set({
            status: BILLING_DOCUMENT_MACHINE.requireTargetOf(
              lockedStatus,
              "void",
            ),
            voidReason: input.reason,
            voidedBy: ctx.actor.userId,
            updatedAt: new Date(),
            updatedBy: ctx.actor.userId,
          })
          .where(eq(billingDocument.id, id));

        await ctx.o
          .update(receivableInstallment)
          .set({
            status: "VOID",
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(receivableInstallment.documentId, id),
              inArray(
                receivableInstallment.status,
                RECEIVABLE_INSTALLMENT_MACHINE.allowedFrom("void"),
              ),
            ),
          );

        await ctx.audit("financialDocument", id, {
          action: "document.void",
          changes: {
            reason: input.reason,
          },
          reason: input.reason,
        });

        const detail = await getDocumentById(ctx.o, member.organizationId, id);
        if (!detail) {
          throw notFound(
            "billing_document_not_found",
            "Documento nao encontrado",
          );
        }
        return detail;
      },
    );

    return { data: voided };
  },
);
