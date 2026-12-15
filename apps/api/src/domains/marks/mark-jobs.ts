import type {
  JobMarksDto,
  MarkAuthorizationDto,
  SealingPointDto,
} from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  asset,
  assetModelSealingPoint,
  assetType,
  calibrationJob,
  customer,
  inmetroTypeApproval,
  instrumentModel,
  instrumentModelApproval,
  legalMetrologyAuthorization,
  mark,
  markAccountability,
  markEntry,
  markLot,
  markNotice,
  serviceOrder,
} from "@calibra-facil/db/schema";
import type {
  MarkEntryInput,
  RecordMarkEntriesInput,
  SealingPointsInput,
} from "@calibra-facil/schemas/marks";
import {
  MARK_ACCOUNTABILITY_MACHINE,
  MARK_MACHINE,
  MARK_NOTICE_MACHINE,
} from "@calibra-facil/schemas/machines/marks";
import {
  isLegalMetrologyAuthorizationKind,
  legalInstrumentCategoryForAssetType,
  type LegalMetrologyCapability,
} from "@calibra-facil/shared/country/legal-metrology";
import {
  MARK_TYPE_REGISTRY,
  accountabilityDueOn,
  accountabilityRequired,
  authorizationKindHasMarkType,
  isMarkTypeId,
  marksForAuthorizationKind,
  parseMarkNumber,
  schemeHasCheckDigit,
  type MarkTypeId,
} from "@calibra-facil/shared/country/marks";
import type {
  MarkDeliveryWarning,
  MarkNoticeKind,
} from "@calibra-facil/shared/marks";
import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import {
  conflict,
  forbidden,
  invalid,
  notFound,
} from "../../lib/domain-errors";
import type { OrgContext } from "../../lib/org-context";

export type MarkWriteContext = Pick<OrgContext, "o" | "org" | "actor">;
import { buildUnitScopeCondition } from "../../lib/units";
import type { MemberData } from "../../middleware/permission";
import {
  canApply,
  dayFromKey,
  dayKeyOf,
  isManager,
  loadAuthorizations,
  userNames,
  writeMarkEvents,
  type Reader,
} from "./mark-common";

export type JobRef =
  | { kind: "service_order"; id: number }
  | { kind: "calibration_job"; id: number };

type ResolvedJob = {
  ref: JobRef;
  publicId: string;
  label: string;
  unitId: number;
  assetId: number;
  closed: boolean;
};

type JobContext = {
  job: ResolvedJob;
  asset: typeof asset.$inferSelect;
  assetTypeSlug: string | null;
  category: string | null;
  authorization: {
    row: typeof legalMetrologyAuthorization.$inferSelect;
    dto: MarkAuthorizationDto;
  } | null;
  modelKey: string | null;
  modelLabel: string | null;
};

export type EntryOrigin = "cloud" | "desktop";

export type RecordResult = {
  created: number;
  conflicts: Array<{
    clientEntryId: string;
    numberText: string | null;
    reason: string;
  }>;
};

function jobColumn(ref: JobRef) {
  return ref.kind === "service_order"
    ? markEntry.serviceOrderId
    : markEntry.calibrationJobId;
}

function jobIds(ref: JobRef) {
  return {
    serviceOrderId: ref.kind === "service_order" ? ref.id : null,
    calibrationJobId: ref.kind === "calibration_job" ? ref.id : null,
  };
}

export function jobRefOf(input: {
  serviceOrderId?: number | null;
  calibrationJobId?: number | null;
}): JobRef {
  if (input.serviceOrderId)
    return { kind: "service_order", id: input.serviceOrderId };
  if (input.calibrationJobId)
    return { kind: "calibration_job", id: input.calibrationJobId };
  throw invalid("invalid_request", "Indique o serviço");
}

async function resolveJob(
  o: Reader,
  memberData: MemberData | null,
  ref: JobRef,
): Promise<ResolvedJob> {
  if (ref.kind === "service_order") {
    const conditions = [
      eq(serviceOrder.id, ref.id),
      eq(serviceOrder.organizationId, o.organizationId),
    ];
    if (memberData)
      conditions.push(buildUnitScopeCondition(serviceOrder.unitId, memberData));
    const [row] = await o
      .select({
        publicId: serviceOrder.publicId,
        label: serviceOrder.serviceOrderNumber,
        unitId: serviceOrder.unitId,
        assetId: serviceOrder.assetId,
        status: serviceOrder.status,
      })
      .from(serviceOrder)
      .where(and(...conditions))
      .limit(1);
    if (!row)
      throw notFound(
        "service_order_not_found",
        "Ordem de serviço não encontrada",
      );
    return {
      ref,
      publicId: row.publicId,
      label: row.label,
      unitId: row.unitId,
      assetId: row.assetId,
      closed: row.status === "closed" || row.status === "canceled",
    };
  }
  const conditions = [
    eq(calibrationJob.id, ref.id),
    eq(calibrationJob.organizationId, o.organizationId),
  ];
  if (memberData)
    conditions.push(buildUnitScopeCondition(calibrationJob.unitId, memberData));
  const [row] = await o
    .select({
      publicId: calibrationJob.publicId,
      label: calibrationJob.jobId,
      unitId: calibrationJob.unitId,
      assetId: calibrationJob.assetId,
      status: calibrationJob.status,
    })
    .from(calibrationJob)
    .where(and(...conditions))
    .limit(1);
  if (!row) {
    throw notFound("job_not_found", "Serviço não encontrado");
  }
  return {
    ref,
    publicId: row.publicId,
    label: row.label,
    unitId: row.unitId,
    assetId: row.assetId,
    closed: row.status === "CANCELED",
  };
}

function normalizeModelPart(value: string | null): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function modelKeyOf(row: {
  modelId: string | null;
  manufacturer: string | null;
  model: string | null;
}): string | null {
  if (row.modelId) return `catalog:${row.modelId}`;
  const model = normalizeModelPart(row.model);
  if (!model) return null;
  return `text:${normalizeModelPart(row.manufacturer)}|${model}`;
}

function authorizationCovers(
  row: typeof legalMetrologyAuthorization.$inferSelect,
  capabilities: readonly LegalMetrologyCapability[],
  category: string | null,
): boolean {
  const caps = row.capabilities;
  if (!capabilities.some((cap) => caps.includes(cap))) return false;
  if (row.instrumentCategories.length === 0 || category === null) return true;
  return row.instrumentCategories.includes(category);
}

async function jobContext(
  o: Reader,
  memberData: MemberData | null,
  ref: JobRef,
): Promise<JobContext> {
  const job = await resolveJob(o, memberData, ref);
  const [row] = await o
    .select({ asset, slug: assetType.slug })
    .from(asset)
    .leftJoin(assetType, eq(assetType.id, asset.assetTypeId))
    .where(
      and(
        eq(asset.id, job.assetId),
        eq(asset.labOrganizationId, o.organizationId),
      ),
    )
    .limit(1);
  if (!row) throw notFound("asset_not_found", "Instrumento não encontrado");
  const category = legalInstrumentCategoryForAssetType(row.slug);
  const legal = row.asset.metrologyRegime === "LEGAL";
  const capabilities: LegalMetrologyCapability[] =
    ref.kind === "service_order" ? ["repair", "seal"] : ["verify"];
  const authorizations = legal ? await loadAuthorizations(o) : [];
  const authorization =
    authorizations.find(
      ({ row: auth, dto }) =>
        authorizationCovers(auth, capabilities, category) &&
        (ref.kind === "service_order" ||
          marksForAuthorizationKind(dto.kind).types.some(
            (id) => MARK_TYPE_REGISTRY[id].role === "verification",
          )),
    ) ?? null;
  const modelLabel =
    [row.asset.manufacturer, row.asset.model].filter(Boolean).join(" ") || null;
  return {
    job,
    asset: row.asset,
    assetTypeSlug: row.slug,
    category,
    authorization,
    modelKey: modelKeyOf(row.asset),
    modelLabel,
  };
}

async function sealingPoints(
  o: Reader,
  modelKey: string | null,
): Promise<SealingPointDto[]> {
  if (!modelKey) return [];
  const rows = await o
    .select()
    .from(assetModelSealingPoint)
    .where(
      and(
        eq(assetModelSealingPoint.organizationId, o.organizationId),
        eq(assetModelSealingPoint.modelKey, modelKey),
      ),
    )
    .orderBy(asc(assetModelSealingPoint.position));
  return rows.map((p) => ({
    id: p.id,
    code: p.code,
    label: p.label,
    position: p.position,
    source: p.source === "approval" ? "approval" : "laboratory",
  }));
}

async function catalogPlan(o: Reader, modelId: string | null) {
  if (!modelId) return null;
  const rows = await o
    .select({
      number: inmetroTypeApproval.number,
      year: inmetroTypeApproval.year,
      pdfUrl: inmetroTypeApproval.pdfUrl,
      plans: inmetroTypeApproval.sealingPlans,
      modelName: instrumentModel.name,
    })
    .from(instrumentModelApproval)
    .innerJoin(
      inmetroTypeApproval,
      eq(inmetroTypeApproval.id, instrumentModelApproval.approvalId),
    )
    .innerJoin(
      instrumentModel,
      eq(instrumentModel.id, instrumentModelApproval.modelId),
    )
    .where(eq(instrumentModelApproval.modelId, modelId));
  for (const row of rows) {
    const plan =
      row.plans.find((candidate) =>
        candidate.modelNames.some(
          (name) =>
            normalizeModelPart(name) === normalizeModelPart(row.modelName),
        ),
      ) ?? row.plans[0];
    if (plan) {
      return {
        approvalLabel: `${row.number}/${row.year}`,
        annexLabel: plan.annexLabel,
        title: plan.title,
        pdfUrl: row.pdfUrl,
        pdfPage: plan.pdfPage,
        points: plan.points,
      };
    }
  }
  return null;
}

async function pointSuggestions(
  o: Reader,
  context: JobContext,
): Promise<string[]> {
  if (!context.modelKey) return [];
  const sameModel = context.asset.modelId
    ? eq(asset.modelId, context.asset.modelId)
    : and(
        sql`lower(coalesce(${asset.manufacturer}, '')) = ${normalizeModelPart(context.asset.manufacturer)}`,
        sql`lower(coalesce(${asset.model}, '')) = ${normalizeModelPart(context.asset.model)}`,
      );
  const rows = await o
    .selectDistinct({ text: markEntry.sealingPointText })
    .from(markEntry)
    .innerJoin(asset, eq(asset.id, markEntry.assetId))
    .where(
      and(
        eq(markEntry.organizationId, o.organizationId),
        isNotNull(markEntry.sealingPointText),
        sameModel,
      ),
    )
    .limit(12);
  return rows.flatMap((row) => (row.text ? [row.text] : []));
}

async function heldMarks(
  o: Reader,
  userId: string,
  types: readonly MarkTypeId[],
) {
  if (types.length === 0) return [];
  const rows = await o
    .select({
      id: mark.id,
      markType: mark.markType,
      number: mark.number,
      displayNumber: mark.displayNumber,
    })
    .from(mark)
    .where(
      and(
        eq(mark.organizationId, o.organizationId),
        eq(mark.status, "with_technician"),
        eq(mark.holderUserId, userId),
        inArray(mark.markType, [...types]),
      ),
    )
    .orderBy(asc(mark.markType), asc(mark.number))
    .limit(400);
  return rows.flatMap((row) =>
    isMarkTypeId(row.markType) ? [{ ...row, markType: row.markType }] : [],
  );
}

function repairRequired(context: JobContext): boolean {
  if (!context.authorization || context.job.ref.kind !== "service_order")
    return false;
  return marksForAuthorizationKind(context.authorization.dto.kind).types.some(
    (id) =>
      MARK_TYPE_REGISTRY[id].role === "repair" &&
      MARK_TYPE_REGISTRY[id].stocked,
  );
}

async function entriesOf(o: Reader, ref: JobRef) {
  return o
    .select({
      entry: markEntry,
      markStatus: mark.status,
      markDisplay: mark.displayNumber,
    })
    .from(markEntry)
    .leftJoin(mark, eq(mark.id, markEntry.markId))
    .where(
      and(
        eq(markEntry.organizationId, o.organizationId),
        eq(jobColumn(ref), ref.id),
      ),
    )
    .orderBy(asc(markEntry.performedAt), asc(markEntry.id));
}

async function accountabilityOf(o: Reader, ref: JobRef) {
  const [row] = await o
    .select()
    .from(markAccountability)
    .where(
      and(
        eq(markAccountability.organizationId, o.organizationId),
        ref.kind === "service_order"
          ? eq(markAccountability.serviceOrderId, ref.id)
          : eq(markAccountability.calibrationJobId, ref.id),
      ),
    )
    .limit(1);
  return row ?? null;
}

function warningsFor(
  context: JobContext,
  entries: ReadonlyArray<{ entry: typeof markEntry.$inferSelect }>,
  noSealRemovedDeclared: boolean,
): MarkDeliveryWarning[] {
  if (!context.authorization || context.job.ref.kind !== "service_order")
    return [];
  const live = entries.filter(({ entry }) => entry.revertedAt === null);
  const warnings: MarkDeliveryWarning[] = [];
  const hasRepair = live.some(
    ({ entry }) =>
      entry.action === "applied" &&
      isMarkTypeId(entry.markType) &&
      MARK_TYPE_REGISTRY[entry.markType].role === "repair",
  );
  if (repairRequired(context) && !hasRepair)
    warnings.push("repair_mark_missing");
  if (
    !noSealRemovedDeclared &&
    !live.some(({ entry }) => entry.action === "removed")
  ) {
    warnings.push("removed_marks_undeclared");
  }
  return warnings;
}

export async function getJobMarks(
  o: Reader,
  memberData: MemberData,
  ref: JobRef,
): Promise<JobMarksDto> {
  const context = await jobContext(o, memberData, ref);
  const authorization = context.authorization;
  if (!authorization) {
    return {
      applicable: false,
      job: {
        ...context.job.ref,
        publicId: context.job.publicId,
        label: context.job.label,
      },
      authorization: null,
      markTypes: [],
      assetId: context.asset.id,
      modelKey: context.modelKey,
      modelLabel: context.modelLabel,
      sealingPoints: [],
      catalogPoints: [],
      catalogPlan: null,
      pointSuggestions: [],
      entries: [],
      heldMarks: [],
      noSealRemovedDeclared: false,
      servicePerformed: true,
      accountability: null,
      notices: [],
      deliveryWarnings: [],
    };
  }
  const types = [...marksForAuthorizationKind(authorization.dto.kind).types];
  const [points, plan, suggestions, entries, held, account] = await Promise.all(
    [
      sealingPoints(o, context.modelKey),
      catalogPlan(o, context.asset.modelId),
      pointSuggestions(o, context),
      entriesOf(o, ref),
      heldMarks(o, memberData.userId, types),
      accountabilityOf(o, ref),
    ],
  );
  const notices = await o
    .select()
    .from(markNotice)
    .where(
      and(
        eq(markNotice.organizationId, o.organizationId),
        ref.kind === "service_order"
          ? eq(markNotice.serviceOrderId, ref.id)
          : eq(markNotice.calibrationJobId, ref.id),
      ),
    );
  const names = await userNames(
    o,
    entries.map(({ entry }) => entry.performedByUserId),
  );
  const noSeal = account?.noSealRemovedDeclared ?? false;
  return {
    applicable: true,
    job: {
      ...context.job.ref,
      publicId: context.job.publicId,
      label: context.job.label,
    },
    authorization: authorization.dto,
    markTypes: types,
    assetId: context.asset.id,
    modelKey: context.modelKey,
    modelLabel: context.modelLabel,
    sealingPoints: points,
    catalogPoints: points.length === 0 ? (plan?.points ?? []) : [],
    catalogPlan: plan
      ? {
          approvalLabel: plan.approvalLabel,
          annexLabel: plan.annexLabel,
          title: plan.title,
          pdfUrl: plan.pdfUrl,
          pdfPage: plan.pdfPage,
        }
      : null,
    pointSuggestions: suggestions,
    entries: entries.flatMap(({ entry, markStatus, markDisplay }) =>
      isMarkTypeId(entry.markType)
        ? [
            {
              id: entry.id,
              clientEntryId: entry.clientEntryId,
              action: entry.action,
              origin: entry.origin,
              markType: entry.markType,
              markId: entry.markId,
              markStatus,
              numberText: entry.numberText,
              displayNumber: markDisplay ?? entry.numberText,
              numberMissingReason: entry.numberMissingReason,
              sealingPointId: entry.sealingPointId,
              sealingPointText: entry.sealingPointText,
              foundCondition: entry.foundCondition,
              irregularitySuspected: entry.irregularitySuspected,
              controlStubOn: entry.controlStubOn,
              pendingSupply: entry.pendingSupply,
              performedByUserId: entry.performedByUserId,
              performedByName: entry.performedByUserId
                ? (names.get(entry.performedByUserId) ?? null)
                : null,
              performedAt: entry.performedAt.toISOString(),
              photoAttachmentId: entry.photoAttachmentId,
              source: entry.source,
              revertedAt: entry.revertedAt?.toISOString() ?? null,
            },
          ]
        : [],
    ),
    heldMarks: held,
    noSealRemovedDeclared: noSeal,
    servicePerformed: account?.servicePerformed ?? true,
    accountability: account
      ? {
          id: account.id,
          publicId: account.publicId,
          status: account.status,
          dueOn: account.dueOn
            ? account.dueOn.toISOString().slice(0, 10)
            : null,
        }
      : null,
    notices: notices.map((notice) => ({
      id: notice.id,
      publicId: notice.publicId,
      kind: notice.kind,
      status: notice.status,
      entryId: notice.entryId,
    })),
    deliveryWarnings: warningsFor(context, entries, noSeal),
  };
}

function refuseNumber(reason: string): never {
  if (reason === "check_digit") {
    throw invalid(
      "mark_number_check_digit",
      "O dígito verificador não confere com o número",
    );
  }
  throw invalid("mark_number_format", "Número em formato não reconhecido");
}

function canonicalOf(markType: MarkTypeId, raw: string): string {
  const scheme = MARK_TYPE_REGISTRY[markType].numberScheme;
  if (!scheme) return raw.trim();
  const parsed = parseMarkNumber(scheme, raw);
  if (parsed.valid) return parsed.canonical;
  if (
    schemeHasCheckDigit(scheme) ||
    scheme === "ES_PRECINTO" ||
    scheme === "MX_FOLIO"
  ) {
    refuseNumber(parsed.reason);
  }
  return raw.trim();
}

function noticeKindsFor(entry: MarkEntryInput): MarkNoticeKind[] {
  if (entry.action !== "removed") return [];
  const kinds: MarkNoticeKind[] = [];
  if (entry.foundCondition !== null && entry.foundCondition !== "intact") {
    kinds.push("seal_not_intact");
  }
  if (entry.irregularitySuspected) kinds.push("irregularity");
  if (MARK_TYPE_REGISTRY[entry.markType].role === "rejection") {
    kinds.push("rejection_mark_present");
  }
  return kinds;
}

async function openAccountability(
  ctx: MarkWriteContext,
  memberData: MemberData,
  context: JobContext,
  serviceDay: string,
  fields: {
    noSealRemovedDeclared: boolean | null;
    servicePerformed: boolean | null;
  },
) {
  const existing = await accountabilityOf(ctx.o, context.job.ref);
  if (existing) {
    const set: Partial<typeof markAccountability.$inferInsert> = {};
    if (fields.noSealRemovedDeclared !== null)
      set.noSealRemovedDeclared = fields.noSealRemovedDeclared;
    if (fields.servicePerformed !== null)
      set.servicePerformed = fields.servicePerformed;
    if (Object.keys(set).length > 0) {
      await ctx.o
        .update(markAccountability)
        .set(set)
        .where(
          and(
            eq(markAccountability.id, existing.id),
            eq(markAccountability.organizationId, ctx.org),
          ),
        );
    }
    return existing.id;
  }
  const authorization = context.authorization;
  if (!authorization) return null;
  const required = accountabilityRequired(authorization.dto.kind);
  const status = required
    ? MARK_ACCOUNTABILITY_MACHINE.requireTargetOf(null, "open")
    : MARK_ACCOUNTABILITY_MACHINE.requireTargetOf(null, "waive");
  const due = required
    ? accountabilityDueOn({
        authorizationKind: authorization.dto.kind,
        category: context.category,
        serviceDate: serviceDay,
      })
    : null;
  const [row] = await ctx.o
    .insert(markAccountability)
    .values({
      organizationId: ctx.org,
      authorizationId: authorization.row.id,
      ...jobIds(context.job.ref),
      assetId: context.asset.id,
      serviceDate: dayFromKey(serviceDay),
      dueOn: due ? dayFromKey(due) : null,
      status,
      noSealRemovedDeclared: fields.noSealRemovedDeclared ?? false,
      servicePerformed: fields.servicePerformed ?? true,
    })
    .returning({ id: markAccountability.id });
  if (!row) throw new Error("mark accountability insert returned no row");
  await writeMarkEvents(ctx.o, memberData.userId, [
    {
      accountabilityId: row.id,
      command: required ? "open" : "waive",
      toStatus: status,
      ...jobIds(context.job.ref),
    },
  ]);
  return row.id;
}

async function syncLegacyColumns(ctx: MarkWriteContext, ref: JobRef) {
  if (ref.kind !== "service_order") return;
  const rows = await ctx.o
    .select()
    .from(markEntry)
    .where(
      and(
        eq(markEntry.organizationId, ctx.org),
        eq(markEntry.serviceOrderId, ref.id),
        isNull(markEntry.revertedAt),
      ),
    )
    .orderBy(asc(markEntry.performedAt), asc(markEntry.id));
  const roleOf = (type: string) =>
    isMarkTypeId(type) ? MARK_TYPE_REGISTRY[type].role : null;
  const removed = rows.find(
    (row) => row.action === "removed" && roleOf(row.markType) === "sealing",
  );
  const affixed = rows.find(
    (row) => row.action === "applied" && roleOf(row.markType) === "sealing",
  );
  const repair = rows.find(
    (row) => row.action === "applied" && roleOf(row.markType) === "repair",
  );
  await ctx.o
    .update(serviceOrder)
    .set({
      removedSealingMarkNumber: removed?.numberText ?? null,
      affixedSealingMarkNumber: affixed?.numberText ?? null,
      inmetroRepairMarkNumber: repair?.numberText ?? null,
      inmetroRepairMarkAppliedAt: repair?.performedAt ?? null,
      inmetroRepairMarkAppliedByUserId: repair?.performedByUserId ?? null,
    })
    .where(
      and(
        eq(serviceOrder.id, ref.id),
        eq(serviceOrder.organizationId, ctx.org),
      ),
    );
}

async function lockMarkByNumber(
  o: OrgDb,
  markType: MarkTypeId,
  canonical: string,
) {
  const [row] = await o
    .select()
    .from(mark)
    .where(
      and(
        eq(mark.organizationId, o.organizationId),
        eq(mark.markType, markType),
        eq(mark.number, canonical),
      ),
    )
    .limit(1)
    .for("update");
  return row ?? null;
}

async function takeFromCountLot(
  ctx: MarkWriteContext,
  authorizationId: number,
  markType: MarkTypeId,
) {
  const [lot] = await ctx.o
    .select({ id: markLot.id, remaining: markLot.remaining })
    .from(markLot)
    .where(
      and(
        eq(markLot.organizationId, ctx.org),
        eq(markLot.authorizationId, authorizationId),
        eq(markLot.markType, markType),
        eq(markLot.tracking, "count"),
        sql`${markLot.remaining} > 0`,
      ),
    )
    .orderBy(asc(markLot.receivedOn), asc(markLot.id))
    .limit(1)
    .for("update");
  if (!lot || lot.remaining === null) {
    throw conflict("mark_stock_empty", "Não há marcas deste tipo em estoque");
  }
  await ctx.o
    .update(markLot)
    .set({ remaining: lot.remaining - 1 })
    .where(and(eq(markLot.id, lot.id), eq(markLot.organizationId, ctx.org)));
  return lot.id;
}

async function performerOf(
  o: Reader,
  memberData: MemberData,
  entry: MarkEntryInput,
): Promise<string> {
  const performer = entry.performedByUserId ?? memberData.userId;
  if (performer !== memberData.userId && !isManager(memberData)) {
    throw forbidden(
      "forbidden",
      "Só o gestor registra marcas em nome de outro técnico",
    );
  }
  return performer;
}

async function recordOne(
  ctx: MarkWriteContext,
  memberData: MemberData,
  context: JobContext,
  entry: MarkEntryInput,
  origin: EntryOrigin,
  result: RecordResult,
) {
  const authorization = context.authorization;
  if (!authorization) {
    throw invalid(
      "mark_job_not_applicable",
      "Este serviço não leva marcas de metrologia legal",
    );
  }
  if (!authorizationKindHasMarkType(authorization.dto.kind, entry.markType)) {
    throw invalid(
      "mark_type_not_in_authorization",
      "Este tipo de marca não pertence a esta autorização",
    );
  }
  const info = MARK_TYPE_REGISTRY[entry.markType];
  const performer = await performerOf(ctx.o, memberData, entry);
  const canonical = entry.numberText
    ? canonicalOf(entry.markType, entry.numberText)
    : null;
  let markRow: typeof mark.$inferSelect | null = null;
  let entryOrigin: "own_stock" | "own_unlisted" | "other" = "other";
  let lotId: number | null = null;
  let conflictReason: string | null = null;
  if (entry.action === "applied") {
    if (!canApply(memberData)) {
      throw forbidden("forbidden", "Você não pode apor marcas");
    }
    entryOrigin = "own_stock";
    if (
      !entry.pendingSupply &&
      info.stocked &&
      info.tracking === "serial" &&
      canonical
    ) {
      markRow = await lockMarkByNumber(ctx.o, entry.markType, canonical);
      const refusal =
        markRow === null
          ? "mark_not_found"
          : markRow.status === "available"
            ? "mark_not_distributed"
            : markRow.status !== "with_technician"
              ? "mark_not_available"
              : markRow.holderUserId !== performer
                ? "mark_held_by_other"
                : null;
      if (refusal !== null) {
        if (origin === "desktop") {
          conflictReason = refusal;
          markRow = null;
          entryOrigin = "own_unlisted";
        } else if (refusal === "mark_not_distributed") {
          throw conflict(
            "mark_not_distributed",
            "Esta marca ainda não foi distribuída a um técnico",
          );
        } else if (refusal === "mark_held_by_other") {
          throw conflict(
            "mark_held_by_other",
            "Esta marca está com outro técnico",
          );
        } else {
          throw conflict(
            "mark_not_available",
            "Esta marca não está disponível para ser aposta",
          );
        }
      }
    } else if (
      !entry.pendingSupply &&
      info.stocked &&
      info.tracking === "count"
    ) {
      lotId = await takeFromCountLot(ctx, authorization.row.id, entry.markType);
    }
  } else if (canonical && info.tracking === "serial") {
    const own = await lockMarkByNumber(ctx.o, entry.markType, canonical);
    if (own && own.status === "applied") {
      markRow = own;
      entryOrigin = "own_stock";
    }
  }
  const [created] = await ctx.o
    .insert(markEntry)
    .values({
      organizationId: ctx.org,
      clientEntryId: entry.clientEntryId,
      assetId: context.asset.id,
      ...jobIds(context.job.ref),
      action: entry.action,
      origin: entryOrigin,
      markType: entry.markType,
      markId: markRow?.id ?? null,
      lotId: markRow?.lotId ?? lotId,
      numberText: markRow?.displayNumber ?? entry.numberText,
      numberMissingReason: entry.numberText ? null : entry.numberMissingReason,
      sealingPointId: entry.sealingPointId,
      sealingPointText: entry.sealingPointText,
      foundCondition: entry.action === "removed" ? entry.foundCondition : null,
      irregularitySuspected: entry.irregularitySuspected,
      controlStubOn:
        info.hasControlStub && entry.action === "applied"
          ? entry.controlStubOn
          : null,
      pendingSupply: entry.action === "applied" && entry.pendingSupply,
      performedByUserId: performer,
      performedAt: entry.performedAt ? new Date(entry.performedAt) : new Date(),
      photoAttachmentId: entry.photoAttachmentId,
      source: origin,
    })
    .onConflictDoNothing({
      target: [markEntry.organizationId, markEntry.clientEntryId],
    })
    .returning();
  if (!created) return null;
  result.created += 1;
  if (conflictReason !== null) {
    result.conflicts.push({
      clientEntryId: entry.clientEntryId,
      numberText: entry.numberText,
      reason: conflictReason,
    });
  }
  if (markRow) {
    const command =
      entry.action === "applied"
        ? "apply"
        : entry.foundCondition === "intact"
          ? "remove"
          : "find_broken";
    const to = MARK_MACHINE.requireTransition(
      markRow.status,
      command,
      MARK_MACHINE.requireTargetOf(markRow.status, command),
    );
    const moved = await ctx.o
      .update(mark)
      .set(
        entry.action === "applied"
          ? { status: to, appliedEntryId: created.id }
          : { status: to, removedEntryId: created.id },
      )
      .where(
        and(
          eq(mark.id, markRow.id),
          eq(mark.organizationId, ctx.org),
          eq(mark.status, markRow.status),
        ),
      )
      .returning({ id: mark.id });
    if (moved.length !== 1) {
      throw conflict(
        "status_transition_conflict",
        "A marca mudou de situação. Tente de novo.",
      );
    }
    await writeMarkEvents(ctx.o, performer, [
      {
        markId: markRow.id,
        command,
        fromStatus: markRow.status,
        toStatus: to,
        ...jobIds(context.job.ref),
      },
    ]);
  }
  for (const kind of noticeKindsFor(entry)) {
    const [notice] = await ctx.o
      .insert(markNotice)
      .values({
        organizationId: ctx.org,
        ...jobIds(context.job.ref),
        entryId: created.id,
        kind,
        status: MARK_NOTICE_MACHINE.requireTargetOf(null, "open"),
      })
      .onConflictDoNothing()
      .returning({ id: markNotice.id });
    if (notice) {
      await writeMarkEvents(ctx.o, performer, [
        {
          noticeId: notice.id,
          command: "open",
          toStatus: "pending",
          ...jobIds(context.job.ref),
        },
      ]);
    }
  }
  return created;
}

export async function recordEntries(
  ctx: MarkWriteContext,
  memberData: MemberData,
  input: RecordMarkEntriesInput,
  origin: EntryOrigin,
): Promise<RecordResult> {
  const ref = jobRefOf(input);
  const context = await jobContext(ctx.o, memberData, ref);
  if (!context.authorization) {
    throw invalid(
      "mark_job_not_applicable",
      "Este serviço não leva marcas de metrologia legal",
    );
  }
  const existing = new Set(
    (
      await ctx.o
        .select({ clientEntryId: markEntry.clientEntryId })
        .from(markEntry)
        .where(
          and(
            eq(markEntry.organizationId, ctx.org),
            inArray(
              markEntry.clientEntryId,
              input.entries.length > 0
                ? input.entries.map((e) => e.clientEntryId)
                : [""],
            ),
          ),
        )
    ).map((row) => row.clientEntryId),
  );
  const result: RecordResult = { created: 0, conflicts: [] };
  const fresh = input.entries.filter(
    (entry) => !existing.has(entry.clientEntryId),
  );
  for (const entry of fresh) {
    await recordOne(ctx, memberData, context, entry, origin, result);
  }
  const touched =
    fresh.length > 0 ||
    input.noSealRemovedDeclared !== null ||
    input.serviceNotPerformed !== null;
  if (touched) {
    const firstAt = fresh
      .map((entry) =>
        entry.performedAt ? new Date(entry.performedAt) : new Date(),
      )
      .sort((a, b) => a.getTime() - b.getTime())[0];
    await openAccountability(
      ctx,
      memberData,
      context,
      dayKeyOf(firstAt ?? new Date(), memberData),
      {
        noSealRemovedDeclared: input.noSealRemovedDeclared,
        servicePerformed:
          input.serviceNotPerformed === null
            ? null
            : !input.serviceNotPerformed,
      },
    );
    await syncLegacyColumns(ctx, ref);
  }
  return result;
}

export async function revertEntry(
  ctx: MarkWriteContext,
  memberData: MemberData,
  entryId: number,
  reason: string,
): Promise<JobRef> {
  const [entry] = await ctx.o
    .select()
    .from(markEntry)
    .where(
      and(eq(markEntry.id, entryId), eq(markEntry.organizationId, ctx.org)),
    )
    .limit(1)
    .for("update");
  if (!entry || entry.action !== "applied" || entry.revertedAt !== null) {
    throw notFound("not_found", "Marca aposta não encontrada");
  }
  const ref = jobRefOf(entry);
  await resolveJob(ctx.o, memberData, ref);
  if (entry.performedByUserId !== memberData.userId && !isManager(memberData)) {
    throw forbidden(
      "forbidden",
      "Só quem apôs a marca ou o gestor pode desfazer",
    );
  }
  const account = await accountabilityOf(ctx.o, ref);
  if (account && account.status !== "pending") {
    throw conflict(
      "mark_already_reported",
      "A prestação de contas deste serviço já foi lançada",
    );
  }
  await ctx.o
    .update(markEntry)
    .set({
      revertedAt: new Date(),
      revertedBy: memberData.userId,
      revertReason: reason,
    })
    .where(
      and(eq(markEntry.id, entry.id), eq(markEntry.organizationId, ctx.org)),
    );
  if (entry.markId !== null) {
    const [row] = await ctx.o
      .select()
      .from(mark)
      .where(and(eq(mark.id, entry.markId), eq(mark.organizationId, ctx.org)))
      .limit(1)
      .for("update");
    if (row && row.status === "applied") {
      const to = MARK_MACHINE.requireTargetOf(row.status, "revert_application");
      await ctx.o
        .update(mark)
        .set({ status: to, appliedEntryId: null })
        .where(
          and(
            eq(mark.id, row.id),
            eq(mark.organizationId, ctx.org),
            eq(mark.status, row.status),
          ),
        );
      await writeMarkEvents(ctx.o, memberData.userId, [
        {
          markId: row.id,
          command: "revert_application",
          fromStatus: row.status,
          toStatus: to,
          note: reason,
          ...jobIds(ref),
        },
      ]);
    }
  } else if (entry.lotId !== null && !entry.pendingSupply) {
    await ctx.o
      .update(markLot)
      .set({ remaining: sql`${markLot.remaining} + 1` })
      .where(
        and(
          eq(markLot.id, entry.lotId),
          eq(markLot.organizationId, ctx.org),
          eq(markLot.tracking, "count"),
        ),
      );
  }
  await syncLegacyColumns(ctx, ref);
  return ref;
}

export async function deliveryMarkWarnings(
  o: Reader,
  memberData: MemberData | null,
  serviceOrderId: number,
): Promise<{ warnings: MarkDeliveryWarning[]; dueOn: string | null }> {
  const ref: JobRef = { kind: "service_order", id: serviceOrderId };
  const context = await jobContext(o, memberData, ref);
  if (!context.authorization) return { warnings: [], dueOn: null };
  const [entries, account] = await Promise.all([
    entriesOf(o, ref),
    accountabilityOf(o, ref),
  ]);
  const warnings = warningsFor(
    context,
    entries,
    account?.noSealRemovedDeclared ?? false,
  );
  return {
    warnings,
    dueOn: account?.dueOn ? account.dueOn.toISOString().slice(0, 10) : null,
  };
}

export async function saveSealingPoints(
  ctx: MarkWriteContext,
  memberData: MemberData,
  assetId: number,
  input: SealingPointsInput,
): Promise<SealingPointDto[]> {
  const [row] = await ctx.o
    .select()
    .from(asset)
    .where(
      and(
        eq(asset.id, assetId),
        eq(asset.labOrganizationId, ctx.org),
        buildUnitScopeCondition(asset.unitId, memberData),
      ),
    )
    .limit(1);
  if (!row) throw notFound("asset_not_found", "Instrumento não encontrado");
  const modelKey = modelKeyOf(row);
  if (!modelKey) {
    throw invalid(
      "invalid_request",
      "Informe o modelo do instrumento antes de confirmar os pontos de selagem",
    );
  }
  const plan = await catalogPlan(ctx.o, row.modelId);
  const fromPlan = (label: string) =>
    plan?.points.some(
      (point) => normalizeModelPart(point.label) === normalizeModelPart(label),
    ) ?? false;
  await ctx.o
    .update(markEntry)
    .set({ sealingPointId: null })
    .where(
      and(
        eq(markEntry.organizationId, ctx.org),
        inArray(
          markEntry.sealingPointId,
          ctx.o
            .select({ id: assetModelSealingPoint.id })
            .from(assetModelSealingPoint)
            .where(
              and(
                eq(assetModelSealingPoint.organizationId, ctx.org),
                eq(assetModelSealingPoint.modelKey, modelKey),
              ),
            ),
        ),
      ),
    );
  await ctx.o
    .delete(assetModelSealingPoint)
    .where(
      and(
        eq(assetModelSealingPoint.organizationId, ctx.org),
        eq(assetModelSealingPoint.modelKey, modelKey),
      ),
    );
  if (input.points.length > 0) {
    await ctx.o.insert(assetModelSealingPoint).values(
      input.points.map((point, position) => ({
        organizationId: ctx.org,
        modelKey,
        modelId: row.modelId,
        code: point.code,
        label: point.label,
        position,
        source: fromPlan(point.label)
          ? ("approval" as const)
          : ("laboratory" as const),
        confirmedBy: memberData.userId,
      })),
    );
  }
  return sealingPoints(ctx.o, modelKey);
}

export async function jobCustomerName(
  o: Reader,
  ref: JobRef,
): Promise<string | null> {
  const table = ref.kind === "service_order" ? serviceOrder : calibrationJob;
  const [row] = await o
    .select({ name: customer.name })
    .from(table)
    .innerJoin(customer, eq(customer.id, table.customerId))
    .where(
      and(eq(table.id, ref.id), eq(table.organizationId, o.organizationId)),
    )
    .limit(1);
  return row?.name ?? null;
}

export async function recordIntakeRemovedMark(
  tx: Pick<OrgDb, "insert" | "select">,
  input: {
    organizationId: string;
    serviceOrderId: number;
    assetId: number;
    numberText: string | null | undefined;
    userId: string;
  },
): Promise<void> {
  const numberText = input.numberText?.trim();
  if (!numberText) return;
  const [authorization] = await tx
    .select({ kind: legalMetrologyAuthorization.kind })
    .from(legalMetrologyAuthorization)
    .where(eq(legalMetrologyAuthorization.organizationId, input.organizationId))
    .orderBy(asc(legalMetrologyAuthorization.id))
    .limit(1);
  if (!authorization) return;
  const kind = authorization.kind;
  const types = markTypesOfKind(kind);
  const markType =
    types.find((id) => MARK_TYPE_REGISTRY[id].role === "sealing") ?? null;
  if (!markType) return;
  await tx
    .insert(markEntry)
    .values({
      organizationId: input.organizationId,
      clientEntryId: `intake:service_order:${input.serviceOrderId}`,
      assetId: input.assetId,
      serviceOrderId: input.serviceOrderId,
      action: "removed",
      origin: "other",
      markType,
      numberText,
      performedByUserId: input.userId,
      source: "cloud",
    })
    .onConflictDoNothing();
}

function markTypesOfKind(kind: string): MarkTypeId[] {
  return isLegalMetrologyAuthorizationKind(kind)
    ? [...marksForAuthorizationKind(kind).types]
    : [];
}
