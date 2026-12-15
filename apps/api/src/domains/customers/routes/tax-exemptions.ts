import { and, asc, eq } from "drizzle-orm";
import {
  CustomerTaxExemptionInputSchema,
  customerEndpoints,
} from "@calibra-facil/contracts";
import { customerTaxExemption, organization } from "@calibra-facil/db/schema";
import {
  calendarDateFromKey,
  calendarDateKey,
} from "@calibra-facil/shared/calendar-date";
import { customerTaxExemptionKey } from "@calibra-facil/shared/storage-keys";
import { createRouter } from "../../../server/router";
import { invalid, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import {
  createR2Client,
  deleteFromR2,
  generatePresignedUrl,
  resolveBucketName,
  uploadToR2,
  type R2Env,
} from "../../../lib/storage";
import type { AuthVariables } from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { requireLabCustomerId } from "../customer-access";

const PREFIX = "/api/customers";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

export const customerTaxExemptionsRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: R2Env;
}>();

type ExemptionRow = typeof customerTaxExemption.$inferSelect;

function toDto(row: ExemptionRow) {
  return {
    id: row.id,
    customerId: row.customerId,
    jurisdiction: row.jurisdiction,
    certificateNumber: row.certificateNumber,
    reason: row.reason,
    validFrom: row.validFrom ? calendarDateKey(row.validFrom, "UTC") : null,
    validUntil: row.validUntil ? calendarDateKey(row.validUntil, "UTC") : null,
    fileName: row.fileName,
    fileSizeBytes: row.fileSizeBytes,
    createdAt: row.createdAt.toISOString(),
  };
}

function textField(form: FormData, name: string): string | null {
  const value = form.get(name);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function fileKind(file: File): { extension: string; contentType: string } {
  const extension = (file.name.split(".").pop() ?? "").toLowerCase();
  const contentType = ALLOWED_CONTENT_TYPES[extension];
  if (!contentType || (file.type && file.type !== contentType)) {
    throw invalid(
      "customer_tax_exemption_file_invalid",
      "Envie o certificado em PDF, PNG ou JPG",
    );
  }
  if (file.size > MAX_FILE_BYTES) {
    throw invalid(
      "customer_tax_exemption_file_invalid",
      "Arquivo muito grande. Máximo 10MB.",
    );
  }
  return { extension, contentType };
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned.slice(-120) || "certificate";
}

mount(
  customerTaxExemptionsRouter,
  PREFIX,
  customerEndpoints.listTaxExemptions,
  async (c, { params }) => {
    const member = c.get("member");
    const customerId = await requireLabCustomerId(
      params.id,
      member.organizationId,
    );
    const rows = await orgDb(member.organizationId).transaction((o) =>
      o
        .select()
        .from(customerTaxExemption)
        .where(eq(customerTaxExemption.customerId, customerId))
        .orderBy(
          asc(customerTaxExemption.jurisdiction),
          asc(customerTaxExemption.id),
        ),
    );
    return { data: rows.map(toDto) };
  },
);

mount(
  customerTaxExemptionsRouter,
  PREFIX,
  customerEndpoints.createTaxExemption,
  async (c, { params }) => {
    const member = c.get("member");
    const customerId = await requireLabCustomerId(
      params.id,
      member.organizationId,
    );
    const form = await c.req.formData();
    const parsed = CustomerTaxExemptionInputSchema.safeParse({
      jurisdiction: textField(form, "jurisdiction") ?? "",
      certificateNumber: textField(form, "certificateNumber") ?? "",
      reason: textField(form, "reason"),
      validFrom: textField(form, "validFrom"),
      validUntil: textField(form, "validUntil"),
    });
    if (!parsed.success) {
      throw invalid(
        "invalid_request",
        "Dados do certificado de isenção inválidos",
      );
    }
    const input = parsed.data;
    if (
      input.validFrom &&
      input.validUntil &&
      input.validFrom > input.validUntil
    ) {
      throw invalid("invalid_request", "A validade termina antes de começar");
    }
    const upload = form.get("file");
    const file = upload instanceof File && upload.size > 0 ? upload : null;
    const kind = file ? fileKind(file) : null;
    const buffer = file ? await file.arrayBuffer() : null;

    const created = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [row] = await ctx.o
          .insert(customerTaxExemption)
          .values({
            organizationId: member.organizationId,
            customerId,
            jurisdiction: input.jurisdiction,
            certificateNumber: input.certificateNumber,
            reason: input.reason ?? null,
            validFrom: input.validFrom
              ? calendarDateFromKey(input.validFrom)
              : null,
            validUntil: input.validUntil
              ? calendarDateFromKey(input.validUntil)
              : null,
            createdBy: ctx.actor.userId,
          })
          .returning();
        if (!row)
          throw new Error("Falha ao registrar o certificado de isenção");
        const [lab] = await ctx.o
          .select({ slug: organization.slug })
          .from(organization)
          .where(eq(organization.id, member.organizationId))
          .limit(1);
        await ctx.audit("customer", customerId, {
          action: "tax_exemption.create",
          changes: {
            taxExemption: {
              old: null,
              new: {
                jurisdiction: row.jurisdiction,
                certificateNumber: row.certificateNumber,
                validUntil: input.validUntil ?? null,
              },
            },
          },
        });
        return { row, slug: lab?.slug ?? "" };
      },
    );

    if (!file || !kind || !buffer) return { data: toDto(created.row) };

    const fileName = sanitizeFileName(file.name);
    const { bucket, key } = customerTaxExemptionKey({
      org: { id: member.organizationId, slug: created.slug },
      customerId,
      exemptionId: created.row.id,
      fileName,
    });
    const env = c.env;
    await uploadToR2(
      createR2Client(env),
      resolveBucketName(env, bucket),
      key,
      buffer,
      kind.contentType,
    );
    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [row] = await ctx.o
          .update(customerTaxExemption)
          .set({
            fileObjectKey: key,
            fileName,
            fileContentType: kind.contentType,
            fileSizeBytes: file.size,
            updatedAt: new Date(),
          })
          .where(eq(customerTaxExemption.id, created.row.id))
          .returning();
        return row ?? created.row;
      },
    );
    return { data: toDto(updated) };
  },
);

mount(
  customerTaxExemptionsRouter,
  PREFIX,
  customerEndpoints.deleteTaxExemption,
  async (c, { params }) => {
    const member = c.get("member");
    const customerId = await requireLabCustomerId(
      params.id,
      member.organizationId,
    );
    const exemptionId = Number(params.exemptionId);
    if (!Number.isInteger(exemptionId) || exemptionId <= 0) {
      throw invalid("invalid_request", "ID invalido");
    }
    const removed = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [row] = await ctx.o
          .delete(customerTaxExemption)
          .where(
            and(
              eq(customerTaxExemption.id, exemptionId),
              eq(customerTaxExemption.customerId, customerId),
            ),
          )
          .returning();
        if (!row) {
          throw notFound(
            "customer_tax_exemption_not_found",
            "Certificado de isenção não encontrado",
          );
        }
        await ctx.audit("customer", customerId, {
          action: "tax_exemption.delete",
          changes: {
            taxExemption: {
              old: {
                jurisdiction: row.jurisdiction,
                certificateNumber: row.certificateNumber,
              },
              new: null,
            },
          },
        });
        return row;
      },
    );
    if (removed.fileObjectKey) {
      const env = c.env;
      await deleteFromR2(
        createR2Client(env),
        resolveBucketName(env, "documents"),
        removed.fileObjectKey,
      ).catch(() => undefined);
    }
    return { data: { id: removed.id } };
  },
);

mount(
  customerTaxExemptionsRouter,
  PREFIX,
  customerEndpoints.getTaxExemptionFileUrl,
  async (c, { params }) => {
    const member = c.get("member");
    const customerId = await requireLabCustomerId(
      params.id,
      member.organizationId,
    );
    const exemptionId = Number(params.exemptionId);
    const [row] = await orgDb(member.organizationId).transaction((o) =>
      o
        .select({
          fileObjectKey: customerTaxExemption.fileObjectKey,
          fileName: customerTaxExemption.fileName,
        })
        .from(customerTaxExemption)
        .where(
          and(
            eq(
              customerTaxExemption.id,
              Number.isInteger(exemptionId) ? exemptionId : 0,
            ),
            eq(customerTaxExemption.customerId, customerId),
          ),
        )
        .limit(1),
    );
    if (!row?.fileObjectKey || !row.fileName) {
      throw notFound(
        "customer_tax_exemption_not_found",
        "Certificado de isenção não encontrado",
      );
    }
    const env = c.env;
    const url = await generatePresignedUrl(
      createR2Client(env),
      resolveBucketName(env, "documents"),
      row.fileObjectKey,
      900,
    );
    return { url, fileName: row.fileName };
  },
);
