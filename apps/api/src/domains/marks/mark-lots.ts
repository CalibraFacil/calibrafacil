import type {
  MarkDeclarationDto,
  MarkLotDetailDto,
  MarkLotSummaryDto,
  MarkOverviewDto,
  MarkRowDto,
} from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  calibrationJob,
  legalMetrologyAuthorization,
  mark,
  markAccountability,
  markEntry,
  markEvent,
  markLot,
  markNotice,
  member,
  organization,
  serviceOrder,
  user,
} from "@calibra-facil/db/schema";
import type {
  CloseMarksInput,
  CollectMarksInput,
  DistributeMarksInput,
  ReceiveMarkLotInput,
  ReinstateMarksInput,
} from "@calibra-facil/schemas/marks";
import { MARK_MACHINE } from "@calibra-facil/schemas/machines/marks";
import {
  MARK_TYPE_REGISTRY,
  authorizationKindHasMarkType,
  expandMarkRange,
  isMarkNumberScheme,
  isMarkTypeId,
  isSupplyModelAllowed,
  parseMarkNumber,
  parseMarkRange,
  resolveSupplyModel,
  stockedMarkTypes,
  type MarkTypeId,
} from "@calibra-facil/shared/country/marks";
import { isLegalMetrologyAuthorizationKind } from "@calibra-facil/shared/country/legal-metrology";
import type { MarkStatus } from "@calibra-facil/shared/marks";
import {
  STOCK_FORECAST_WINDOW_DAYS,
  stockForecast,
} from "@calibra-facil/shared/mark-reporting";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import {
  conflict,
  forbidden,
  invalid,
  notFound,
} from "../../lib/domain-errors";
import type { OrgContext } from "../../lib/org-context";
import type { MemberData } from "../../middleware/permission";
import {
  dayFromKey,
  dayOrNull,
  isManager,
  loadAuthorizations,
  optionalDay,
  requireLabMember,
  statusConflict,
  todayKey,
  userNames,
  writeMarkEvents,
  type MarkEventInput,
  type Reader,
} from "./mark-common";

function numberRefusal(reason: string, field: string): never {
  if (reason === "check_digit") {
    throw invalid(
      "mark_number_check_digit",
      "O dígito verificador não confere com o número",
      { details: { field } },
    );
  }
  if (reason === "range_quantity_mismatch") {
    throw invalid(
      "mark_range_quantity_mismatch",
      "A faixa não tem a quantidade informada",
      { details: { field } },
    );
  }
  if (reason === "range_too_large") {
    throw invalid(
      "mark_range_too_large",
      "Uma faixa tem no máximo 5.000 números",
      { details: { field } },
    );
  }
  throw invalid("mark_number_format", "Número em formato não reconhecido", {
    details: { field },
  });
}

async function requireAuthorization(o: Reader, id: number) {
  const [row] = await o
    .select()
    .from(legalMetrologyAuthorization)
    .where(
      and(
        eq(legalMetrologyAuthorization.id, id),
        eq(legalMetrologyAuthorization.organizationId, o.organizationId),
      ),
    )
    .limit(1);
  if (!row || !isLegalMetrologyAuthorizationKind(row.kind)) {
    throw notFound("not_found", "Autorização não encontrada");
  }
  return { row, kind: row.kind };
}

export async function receiveLot(
  ctx: OrgContext,
  memberData: MemberData,
  input: ReceiveMarkLotInput,
): Promise<MarkLotSummaryDto> {
  const { row: authorization, kind } = await requireAuthorization(
    ctx.o,
    input.authorizationId,
  );
  if (!authorizationKindHasMarkType(kind, input.markType)) {
    throw invalid(
      "mark_type_not_in_authorization",
      "Este tipo de marca não pertence a esta autorização",
    );
  }
  const info = MARK_TYPE_REGISTRY[input.markType];
  if (
    !info.stocked ||
    !isSupplyModelAllowed(input.markType, input.supplyModel)
  ) {
    throw invalid(
      "mark_supply_model_not_allowed",
      "Esta origem não é permitida para este tipo de marca",
    );
  }
  const serial = info.tracking === "serial";
  let numbers: ReturnType<typeof expandMarkRange> = [];
  let scheme: string | null = null;
  if (serial) {
    if (!info.numberScheme) {
      throw invalid("mark_number_format", "Tipo de marca sem numeração");
    }
    const range = parseMarkRange(
      info.numberScheme,
      input.firstNumber ?? "",
      input.lastNumber ?? "",
      input.quantity,
    );
    if (!range.valid) numberRefusal(range.reason, range.field);
    scheme = range.scheme;
    numbers = expandMarkRange(range.first, range.last);
    const taken = await ctx.o
      .select({ number: mark.number })
      .from(mark)
      .where(
        and(
          eq(mark.organizationId, ctx.org),
          eq(mark.markType, input.markType),
          inArray(
            mark.number,
            numbers.map((n) => n.canonical),
          ),
        ),
      )
      .limit(1);
    if (taken.length > 0) {
      throw conflict(
        "mark_range_overlap",
        "Parte desta faixa já foi recebida",
        { details: { number: taken[0]?.number ?? null } },
      );
    }
  }
  const periodBound = info.periodBound;
  const [lot] = await ctx.o
    .insert(markLot)
    .values({
      organizationId: ctx.org,
      unitId: authorization.unitId,
      authorizationId: authorization.id,
      markType: input.markType,
      tracking: serial ? "serial" : "count",
      numberScheme: scheme,
      firstNumber: numbers[0]?.canonical ?? null,
      lastNumber: numbers.at(-1)?.canonical ?? null,
      quantity: input.quantity,
      remaining: serial ? null : input.quantity,
      supplyModel: input.supplyModel,
      authorityRequestRef: input.authorityRequestRef,
      authorityRequestDate: optionalDay(input.authorityRequestDate),
      authorityRequestQuantity: input.authorityRequestQuantity,
      feeSlipNumber: input.feeSlipNumber,
      feeAmountCents: input.feeAmountCents,
      feePaidOn: optionalDay(input.feePaidOn),
      feeProofAttachmentId: input.feeProofAttachmentId,
      handoverMethod: input.handoverMethod,
      handoverOn: optionalDay(input.handoverOn),
      handoverBy: input.handoverBy,
      handoverTrackingCode: input.handoverTrackingCode,
      handoverReceiptAttachmentId: input.handoverReceiptAttachmentId,
      supplierName: input.supplierName,
      supplierTaxId: input.supplierTaxId,
      invoiceNumber: input.invoiceNumber,
      invoiceDate: optionalDay(input.invoiceDate),
      invoiceAttachmentId: input.invoiceAttachmentId,
      invoiceFiledWithAuthorityOn: optionalDay(
        input.invoiceFiledWithAuthorityOn,
      ),
      packLotCode: input.packLotCode,
      conformityReportAttachmentId: input.conformityReportAttachmentId,
      validFrom: periodBound ? optionalDay(input.validFrom) : null,
      validUntil: periodBound ? optionalDay(input.validUntil) : null,
      receivedOn: dayFromKey(input.receivedOn),
      receivedBy: memberData.userId,
      notes: input.notes,
    })
    .returning();
  if (!lot) throw new Error("mark lot insert returned no row");
  const holder = input.distributeToUserId;
  if (holder) await requireLabMember(ctx.o, holder);
  for (let start = 0; start < numbers.length; start += 500) {
    await ctx.o.insert(mark).values(
      numbers.slice(start, start + 500).map((n) => ({
        organizationId: ctx.org,
        lotId: lot.id,
        markType: input.markType,
        number: n.canonical,
        displayNumber: n.display,
        checkDigit: n.checkDigit,
      })),
    );
  }
  await writeMarkEvents(ctx.o, memberData.userId, [
    { lotId: lot.id, command: "receive", toStatus: "available" },
  ]);
  if (input.rememberSupplyModel) {
    await ctx.o
      .update(legalMetrologyAuthorization)
      .set({
        markSupply: {
          ...authorization.markSupply,
          [input.markType]: input.supplyModel,
        },
      })
      .where(
        and(
          eq(legalMetrologyAuthorization.id, authorization.id),
          eq(legalMetrologyAuthorization.organizationId, ctx.org),
        ),
      );
  }
  if (holder && serial) {
    const ids = await ctx.o
      .select({ id: mark.id })
      .from(mark)
      .where(and(eq(mark.organizationId, ctx.org), eq(mark.lotId, lot.id)));
    await distributeMarks(ctx, memberData, {
      markIds: ids.map((row) => row.id),
      holderUserId: holder,
      on: input.receivedOn,
    });
  }
  const [summary] = await lotSummaries(ctx.o, { lotIds: [lot.id] });
  if (!summary) throw new Error("mark lot summary missing");
  return summary;
}

async function lockMarks(o: OrgDb, markIds: readonly number[]) {
  const rows = await o
    .select()
    .from(mark)
    .where(
      and(
        eq(mark.organizationId, o.organizationId),
        inArray(mark.id, [...markIds]),
      ),
    )
    .orderBy(asc(mark.id))
    .for("update");
  if (rows.length !== new Set(markIds).size) {
    throw notFound("mark_not_found", "Marca não encontrada");
  }
  return rows;
}

const DAY_MS = 24 * 60 * 60 * 1000;

type MarkCommand = Parameters<typeof MARK_MACHINE.targetOf>[1];

function batchEvents(
  rows: ReadonlyArray<
    Pick<typeof mark.$inferSelect, "id" | "lotId" | "status">
  >,
  command: MarkCommand,
  note: string | null,
): MarkEventInput[] {
  const groups = new Map<
    string,
    { lotId: number; from: MarkStatus; ids: number[] }
  >();
  for (const row of rows) {
    const key = `${row.lotId}:${row.status}`;
    const group = groups.get(key) ?? {
      lotId: row.lotId,
      from: row.status,
      ids: [],
    };
    group.ids.push(row.id);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({
    lotId: group.lotId,
    markId: group.ids.length === 1 ? (group.ids[0] ?? null) : null,
    markIds: [...group.ids].toSorted((a, b) => a - b),
    command,
    fromStatus: group.from,
    toStatus: MARK_MACHINE.requireTargetOf(group.from, command),
    note,
  }));
}

async function moveMarks(
  ctx: OrgContext,
  rows: ReadonlyArray<typeof mark.$inferSelect>,
  command: MarkCommand,
  set: Partial<typeof mark.$inferInsert>,
  note: string | null,
): Promise<number> {
  for (const row of rows) {
    if (MARK_MACHINE.targetOf(row.status, command) === null) statusConflict();
  }
  const byStatus = new Map<MarkStatus, number[]>();
  for (const row of rows) {
    byStatus.set(row.status, [...(byStatus.get(row.status) ?? []), row.id]);
  }
  let moved = 0;
  for (const [from, ids] of byStatus) {
    const to = MARK_MACHINE.requireTargetOf(from, command);
    const updated = await ctx.o
      .update(mark)
      .set({ ...set, status: to })
      .where(
        and(
          eq(mark.organizationId, ctx.org),
          inArray(mark.id, ids),
          eq(mark.status, from),
        ),
      )
      .returning({ id: mark.id });
    if (updated.length !== ids.length) statusConflict();
    moved += updated.length;
  }
  await writeMarkEvents(
    ctx.o,
    ctx.actor.userId,
    batchEvents(rows, command, note),
  );
  return moved;
}

export async function distributeMarks(
  ctx: OrgContext,
  memberData: MemberData,
  input: DistributeMarksInput,
): Promise<number> {
  await requireLabMember(ctx.o, input.holderUserId);
  const rows = await lockMarks(ctx.o, input.markIds);
  return moveMarks(
    ctx,
    rows,
    "distribute",
    {
      holderUserId: input.holderUserId,
      heldSince: dayFromKey(input.on ?? todayKey(memberData)),
    },
    null,
  );
}

export async function collectMarks(
  ctx: OrgContext,
  input: CollectMarksInput,
): Promise<number> {
  const rows = await lockMarks(ctx.o, input.markIds);
  return moveMarks(
    ctx,
    rows,
    "collect",
    { holderUserId: null, heldSince: null },
    null,
  );
}

export async function closeMarks(
  ctx: OrgContext,
  memberData: MemberData,
  input: CloseMarksInput,
): Promise<MarkDeclarationDto> {
  const rows = await lockMarks(ctx.o, input.markIds);
  if (!isManager(memberData)) {
    const ownSpoil =
      input.command === "spoil" &&
      rows.every((row) => row.holderUserId === memberData.userId);
    if (!ownSpoil) {
      throw forbidden(
        "forbidden",
        "Você só pode inutilizar as marcas que estão com você",
      );
    }
  }
  const reason = input.command === "spoil" ? input.spoilReason : input.reason;
  await moveMarks(
    ctx,
    rows,
    input.command,
    {
      closedReason: reason,
      closedNote: input.command === "spoil" ? input.reason : null,
      closedOn: dayFromKey(input.on),
      closedBy: memberData.userId,
      evidenceAttachmentId: input.evidenceAttachmentId,
      policeReportNumber:
        input.command === "lose" || input.command === "report_stolen"
          ? input.policeReportNumber
          : null,
      sentToAuthorityOn:
        input.command === "spoil" || input.command === "return_to_authority"
          ? optionalDay(input.sentToAuthorityOn)
          : null,
    },
    input.reason,
  );
  const [lab] = await ctx.o
    .select({ name: organization.name })
    .from(organization)
    .where(eq(organization.id, ctx.org))
    .limit(1);
  const lotIds = [...new Set(rows.map((row) => row.lotId))];
  const authorizations = await ctx.o
    .select({ number: legalMetrologyAuthorization.number })
    .from(markLot)
    .innerJoin(
      legalMetrologyAuthorization,
      eq(legalMetrologyAuthorization.id, markLot.authorizationId),
    )
    .where(
      and(eq(markLot.organizationId, ctx.org), inArray(markLot.id, lotIds)),
    )
    .limit(1);
  return {
    command: input.command,
    on: input.on,
    reason,
    policeReportNumber: input.policeReportNumber,
    laboratoryName: lab?.name ?? "",
    authorizationNumber: authorizations[0]?.number ?? null,
    marks: rows.flatMap((row) =>
      isMarkTypeId(row.markType)
        ? [{ markType: row.markType, displayNumber: row.displayNumber, reason }]
        : [],
    ),
  };
}

export async function reinstateMarks(
  ctx: OrgContext,
  input: ReinstateMarksInput,
): Promise<number> {
  const rows = await lockMarks(ctx.o, input.markIds);
  return moveMarks(
    ctx,
    rows,
    "reinstate",
    {
      holderUserId: null,
      heldSince: null,
      closedReason: null,
      closedNote: null,
      closedOn: null,
      closedBy: null,
      policeReportNumber: null,
      sentToAuthorityOn: null,
    },
    input.reason,
  );
}

export async function lotSummaries(
  o: Reader,
  filter: { lotIds?: number[]; markType?: MarkTypeId },
): Promise<MarkLotSummaryDto[]> {
  const conditions = [eq(markLot.organizationId, o.organizationId)];
  if (filter.lotIds) conditions.push(inArray(markLot.id, filter.lotIds));
  if (filter.markType) conditions.push(eq(markLot.markType, filter.markType));
  const lots = await o
    .select()
    .from(markLot)
    .where(and(...conditions))
    .orderBy(desc(markLot.receivedOn), desc(markLot.id));
  if (lots.length === 0) return [];
  const counts = await o
    .select({ lotId: mark.lotId, status: mark.status, n: count() })
    .from(mark)
    .where(
      and(
        eq(mark.organizationId, o.organizationId),
        inArray(
          mark.lotId,
          lots.map((lot) => lot.id),
        ),
        inArray(mark.status, ["available", "with_technician"]),
      ),
    )
    .groupBy(mark.lotId, mark.status);
  return lots.flatMap((lot) => {
    if (!isMarkTypeId(lot.markType)) return [];
    const of = (status: MarkStatus) =>
      counts.find((row) => row.lotId === lot.id && row.status === status)?.n ??
      0;
    const scheme = isMarkNumberScheme(lot.numberScheme)
      ? lot.numberScheme
      : null;
    const display = (value: string | null) => {
      if (!value || !scheme) return value;
      const parsed = parseMarkNumber(scheme, value);
      return parsed.valid ? parsed.display : value;
    };
    return [
      {
        id: lot.id,
        publicId: lot.publicId,
        authorizationId: lot.authorizationId,
        markType: lot.markType,
        tracking: lot.tracking === "count" ? "count" : "serial",
        numberScheme: scheme,
        firstNumber: lot.firstNumber,
        lastNumber: lot.lastNumber,
        firstDisplay: display(lot.firstNumber),
        lastDisplay: display(lot.lastNumber),
        quantity: lot.quantity,
        remaining: lot.remaining,
        available:
          lot.tracking === "count" ? (lot.remaining ?? 0) : of("available"),
        withTechnicians: of("with_technician"),
        supplyModel: lot.supplyModel,
        receivedOn: calendarDateKey(lot.receivedOn),
      },
    ];
  });
}

async function appliedJobs(
  o: Reader,
  entryIds: number[],
): Promise<Map<number, MarkRowDto["appliedJob"]>> {
  if (entryIds.length === 0) return new Map();
  const rows = await o
    .select({
      id: markEntry.id,
      soPublicId: serviceOrder.publicId,
      soNumber: serviceOrder.serviceOrderNumber,
      jobPublicId: calibrationJob.publicId,
      jobNumber: calibrationJob.jobId,
    })
    .from(markEntry)
    .leftJoin(serviceOrder, eq(serviceOrder.id, markEntry.serviceOrderId))
    .leftJoin(calibrationJob, eq(calibrationJob.id, markEntry.calibrationJobId))
    .where(
      and(
        eq(markEntry.organizationId, o.organizationId),
        inArray(markEntry.id, entryIds),
      ),
    );
  return new Map(
    rows.map((row) => [
      row.id,
      row.soPublicId
        ? {
            kind: "service_order" as const,
            publicId: row.soPublicId,
            label: row.soNumber ?? "",
          }
        : {
            kind: "calibration_job" as const,
            publicId: row.jobPublicId ?? "",
            label: row.jobNumber ?? "",
          },
    ]),
  );
}

function markSpan(
  marks: ReadonlyArray<Pick<typeof mark.$inferSelect, "id" | "displayNumber">>,
  ids: readonly number[],
): { first: string; last: string; count: number } | null {
  const wanted = new Set(ids);
  const inLot = marks.filter((row) => wanted.has(row.id));
  const first = inLot[0];
  const last = inLot[inLot.length - 1];
  if (!first || !last) return null;
  return {
    first: first.displayNumber,
    last: last.displayNumber,
    count: inLot.length,
  };
}

export async function getLot(
  o: Reader,
  publicId: string,
): Promise<MarkLotDetailDto> {
  const [lot] = await o
    .select()
    .from(markLot)
    .where(
      and(
        eq(markLot.organizationId, o.organizationId),
        eq(markLot.publicId, publicId),
      ),
    )
    .limit(1);
  const [summary] = lot ? await lotSummaries(o, { lotIds: [lot.id] }) : [];
  if (!lot || !summary) {
    throw notFound("not_found", "Cartela ou pacote não encontrado");
  }
  const marks = await o
    .select()
    .from(mark)
    .where(
      and(eq(mark.organizationId, o.organizationId), eq(mark.lotId, lot.id)),
    )
    .orderBy(asc(mark.number));
  const events = await o
    .select({
      id: markEvent.id,
      command: markEvent.command,
      fromStatus: markEvent.fromStatus,
      toStatus: markEvent.toStatus,
      actorUserId: markEvent.actorUserId,
      occurredAt: markEvent.occurredAt,
      note: markEvent.note,
      markId: markEvent.markId,
      markIds: markEvent.markIds,
    })
    .from(markEvent)
    .leftJoin(mark, eq(mark.id, markEvent.markId))
    .where(
      and(
        eq(markEvent.organizationId, o.organizationId),
        or(eq(markEvent.lotId, lot.id), eq(mark.lotId, lot.id)),
      ),
    )
    .orderBy(desc(markEvent.occurredAt), desc(markEvent.id))
    .limit(300);
  const names = await userNames(o, [
    ...marks.map((row) => row.holderUserId),
    ...events.map((row) => row.actorUserId),
    lot.receivedBy,
  ]);
  const jobs = await appliedJobs(
    o,
    marks.flatMap((row) => (row.appliedEntryId ? [row.appliedEntryId] : [])),
  );
  const attachments = [
    ["fee_proof", lot.feeProofAttachmentId],
    ["handover_receipt", lot.handoverReceiptAttachmentId],
    ["invoice", lot.invoiceAttachmentId],
    ["conformity_report", lot.conformityReportAttachmentId],
  ] as const;
  return {
    ...summary,
    authorityRequestRef: lot.authorityRequestRef,
    authorityRequestDate: dayOrNull(lot.authorityRequestDate),
    authorityRequestQuantity: lot.authorityRequestQuantity,
    feeSlipNumber: lot.feeSlipNumber,
    feeAmountCents: lot.feeAmountCents,
    feePaidOn: dayOrNull(lot.feePaidOn),
    handoverMethod: lot.handoverMethod,
    handoverOn: dayOrNull(lot.handoverOn),
    handoverBy: lot.handoverBy,
    handoverTrackingCode: lot.handoverTrackingCode,
    supplierName: lot.supplierName,
    supplierTaxId: lot.supplierTaxId,
    invoiceNumber: lot.invoiceNumber,
    invoiceDate: dayOrNull(lot.invoiceDate),
    invoiceFiledWithAuthorityOn: dayOrNull(lot.invoiceFiledWithAuthorityOn),
    packLotCode: lot.packLotCode,
    validFrom: dayOrNull(lot.validFrom),
    validUntil: dayOrNull(lot.validUntil),
    returnDueOn: dayOrNull(lot.returnDueOn),
    receivedByName: lot.receivedBy ? (names.get(lot.receivedBy) ?? null) : null,
    notes: lot.notes,
    attachments: attachments.flatMap(([role, id]) =>
      id ? [{ id, role, filename: role }] : [],
    ),
    marks: marks.map((row) => ({
      id: row.id,
      number: row.number,
      displayNumber: row.displayNumber,
      status: row.status,
      holderUserId: row.holderUserId,
      holderName: row.holderUserId
        ? (names.get(row.holderUserId) ?? null)
        : null,
      heldSince: dayOrNull(row.heldSince),
      closedReason: row.closedReason,
      closedOn: dayOrNull(row.closedOn),
      sentToAuthorityOn: dayOrNull(row.sentToAuthorityOn),
      appliedJob: row.appliedEntryId
        ? (jobs.get(row.appliedEntryId) ?? null)
        : null,
    })),
    events: events.map((row) => ({
      id: row.id,
      command: row.command,
      fromStatus: row.fromStatus,
      toStatus: row.toStatus,
      actorName: row.actorUserId ? (names.get(row.actorUserId) ?? null) : null,
      occurredAt: row.occurredAt.toISOString(),
      note: row.note,
      marks: markSpan(
        marks,
        row.markIds ?? (row.markId === null ? [] : [row.markId]),
      ),
    })),
  };
}

export async function getOverview(
  o: Reader,
  memberData: MemberData,
): Promise<MarkOverviewDto> {
  const today = todayKey(memberData);
  const authorizations = await loadAuthorizations(o);
  const statusCounts = await o
    .select({
      authorizationId: markLot.authorizationId,
      markType: mark.markType,
      status: mark.status,
      holder: mark.holderUserId,
      n: count(),
    })
    .from(mark)
    .innerJoin(markLot, eq(markLot.id, mark.lotId))
    .where(
      and(
        eq(mark.organizationId, o.organizationId),
        inArray(mark.status, ["available", "with_technician"]),
      ),
    )
    .groupBy(
      markLot.authorizationId,
      mark.markType,
      mark.status,
      mark.holderUserId,
    );
  const countLots = await o
    .select({
      authorizationId: markLot.authorizationId,
      markType: markLot.markType,
      remaining: sql<number>`coalesce(sum(${markLot.remaining}), 0)::int`,
      lots: sql<number>`count(*) filter (where ${markLot.remaining} > 0)::int`,
    })
    .from(markLot)
    .where(
      and(
        eq(markLot.organizationId, o.organizationId),
        eq(markLot.tracking, "count"),
      ),
    )
    .groupBy(markLot.authorizationId, markLot.markType);
  const serialLots = await o
    .select({
      authorizationId: markLot.authorizationId,
      markType: markLot.markType,
      lots: sql<number>`count(distinct ${markLot.id})::int`,
    })
    .from(markLot)
    .innerJoin(mark, eq(mark.lotId, markLot.id))
    .where(
      and(
        eq(markLot.organizationId, o.organizationId),
        inArray(mark.status, ["available", "with_technician"]),
      ),
    )
    .groupBy(markLot.authorizationId, markLot.markType);
  const now = Date.now();
  const since = new Date(now - STOCK_FORECAST_WINDOW_DAYS * DAY_MS);
  const usage = await o
    .select({
      markType: markEntry.markType,
      n: sql<number>`(count(*) filter (where ${gte(markEntry.performedAt, since)}))::int`,
      firstUse: sql<Date | string | null>`min(${markEntry.performedAt})`,
    })
    .from(markEntry)
    .where(
      and(
        eq(markEntry.organizationId, o.organizationId),
        eq(markEntry.action, "applied"),
        isNull(markEntry.revertedAt),
      ),
    )
    .groupBy(markEntry.markType);
  const stock: MarkOverviewDto["stock"] = [];
  for (const { row, dto } of authorizations) {
    for (const info of stockedMarkTypes(dto.kind)) {
      const ofType = statusCounts.filter(
        (c) => c.authorizationId === row.id && c.markType === info.id,
      );
      const countLot = countLots.find(
        (c) => c.authorizationId === row.id && c.markType === info.id,
      );
      const available =
        info.tracking === "serial"
          ? ofType
              .filter((c) => c.status === "available")
              .reduce((s, c) => s + c.n, 0)
          : (countLot?.remaining ?? 0);
      const withTechnicians = ofType
        .filter((c) => c.status === "with_technician")
        .reduce((s, c) => s + c.n, 0);
      const use = usage.find((u) => u.markType === info.id);
      const used = use?.n ?? 0;
      const firstUse = use?.firstUse ? new Date(use.firstUse) : null;
      const total = available + withTechnicians;
      stock.push({
        authorizationId: row.id,
        markType: info.id,
        supplyModel: resolveSupplyModel(info.id, row.markSupply),
        available,
        withTechnicians,
        openLots:
          info.tracking === "serial"
            ? (serialLots.find(
                (c) => c.authorizationId === row.id && c.markType === info.id,
              )?.lots ?? 0)
            : (countLot?.lots ?? 0),
        usedLast90Days: used,
        forecast: stockForecast({
          inStock: total,
          usedInWindow: used,
          daysSinceFirstUse: firstUse
            ? Math.floor((now - firstUse.getTime()) / DAY_MS)
            : null,
        }),
      });
    }
  }
  const members = await o
    .select({ userId: member.userId, name: user.name })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, o.organizationId));
  const memberIds = new Set(members.map((m) => m.userId));
  const holderIds = [
    ...new Set(
      statusCounts.flatMap((c) =>
        c.status === "with_technician" && c.holder ? [c.holder] : [],
      ),
    ),
  ];
  const technicians = members.filter((m) => holderIds.includes(m.userId));
  const nextRepair = await o
    .select({
      holder: mark.holderUserId,
      display: sql<string>`min(${mark.displayNumber})`,
    })
    .from(mark)
    .where(
      and(
        eq(mark.organizationId, o.organizationId),
        eq(mark.status, "with_technician"),
        inArray(mark.markType, ["BR_REPAIR_MARK", "GENERIC_REPAIR_MARK"]),
      ),
    )
    .groupBy(mark.holderUserId);
  const holders: MarkOverviewDto["holders"] = [
    ...technicians.map((m) => ({
      userId: m.userId,
      name: m.name,
      active: true,
    })),
    ...holderIds
      .filter((id) => !memberIds.has(id))
      .map((id) => ({ userId: id, name: "", active: false })),
  ].map((holder) => ({
    ...holder,
    counts: statusCounts
      .filter(
        (c) => c.status === "with_technician" && c.holder === holder.userId,
      )
      .flatMap((c) =>
        isMarkTypeId(c.markType) ? [{ markType: c.markType, count: c.n }] : [],
      ),
    nextRepairMark:
      nextRepair.find((n) => n.holder === holder.userId)?.display ?? null,
  }));
  const todayDay = dayFromKey(today);
  const soonDay = dayFromKey(
    calendarDateKey(new Date(todayDay.getTime() + 5 * 24 * 60 * 60 * 1000)),
  );
  const [reports] = await o
    .select({
      overdue: sql<number>`count(*) filter (where ${markAccountability.dueOn} < ${calendarDateKey(todayDay)}::date)::int`,
      dueSoon: sql<number>`count(*) filter (where ${markAccountability.dueOn} >= ${calendarDateKey(todayDay)}::date and ${markAccountability.dueOn} <= ${calendarDateKey(soonDay)}::date)::int`,
      total: count(),
    })
    .from(markAccountability)
    .where(
      and(
        eq(markAccountability.organizationId, o.organizationId),
        eq(markAccountability.status, "pending"),
      ),
    );
  const [firstOverdue] = await o
    .select({
      id: markAccountability.id,
      publicId: markAccountability.publicId,
      dueOn: markAccountability.dueOn,
      soNumber: serviceOrder.serviceOrderNumber,
      jobNumber: calibrationJob.jobId,
    })
    .from(markAccountability)
    .leftJoin(
      serviceOrder,
      eq(serviceOrder.id, markAccountability.serviceOrderId),
    )
    .leftJoin(
      calibrationJob,
      eq(calibrationJob.id, markAccountability.calibrationJobId),
    )
    .where(
      and(
        eq(markAccountability.organizationId, o.organizationId),
        eq(markAccountability.status, "pending"),
        lt(markAccountability.dueOn, todayDay),
      ),
    )
    .orderBy(asc(markAccountability.dueOn))
    .limit(1);
  const [notices] = await o
    .select({ n: count() })
    .from(markNotice)
    .where(
      and(
        eq(markNotice.organizationId, o.organizationId),
        eq(markNotice.status, "pending"),
      ),
    );
  const [firstNotice] = await o
    .select({
      id: markNotice.id,
      publicId: markNotice.publicId,
      soNumber: serviceOrder.serviceOrderNumber,
      jobNumber: calibrationJob.jobId,
    })
    .from(markNotice)
    .leftJoin(serviceOrder, eq(serviceOrder.id, markNotice.serviceOrderId))
    .leftJoin(
      calibrationJob,
      eq(calibrationJob.id, markNotice.calibrationJobId),
    )
    .where(
      and(
        eq(markNotice.organizationId, o.organizationId),
        eq(markNotice.status, "pending"),
      ),
    )
    .orderBy(asc(markNotice.createdAt))
    .limit(1);
  const spoiled = await o
    .select({ id: mark.id, displayNumber: mark.displayNumber })
    .from(mark)
    .where(
      and(
        eq(mark.organizationId, o.organizationId),
        eq(mark.status, "spoiled"),
        isNull(mark.sentToAuthorityOn),
      ),
    )
    .orderBy(asc(mark.id))
    .limit(20);
  const [returns] = await o
    .select({ n: count() })
    .from(markLot)
    .where(
      and(
        eq(markLot.organizationId, o.organizationId),
        isNotNull(markLot.returnDueOn),
        lt(markLot.returnDueOn, soonDay),
      ),
    );
  const expiredIds = new Set(
    authorizations
      .filter(({ row }) => row.validUntil !== null && row.validUntil < todayDay)
      .map(({ row }) => row.id),
  );
  const expiredWithMarks = stock.filter(
    (s) =>
      expiredIds.has(s.authorizationId) && s.available + s.withTechnicians > 0,
  ).length;
  const jobLabel = (row: {
    soNumber: string | null;
    jobNumber: string | null;
  }) => row.soNumber ?? row.jobNumber ?? "";
  return {
    authorizations: authorizations.map(({ dto }) => dto),
    stock,
    holders,
    pending: {
      overdueReports: reports?.overdue ?? 0,
      dueSoonReports: reports?.dueSoon ?? 0,
      firstOverdue: firstOverdue
        ? {
            id: firstOverdue.id,
            publicId: firstOverdue.publicId,
            jobLabel: jobLabel(firstOverdue),
            customerName: null,
            dueOn: dayOrNull(firstOverdue.dueOn),
          }
        : null,
      pendingNotices: notices?.n ?? 0,
      firstNotice: firstNotice
        ? {
            id: firstNotice.id,
            publicId: firstNotice.publicId,
            jobLabel: jobLabel(firstNotice),
            customerName: null,
          }
        : null,
      spoiledNotSent: spoiled,
      heldByFormerMembers: holders.filter((h) => !h.active).length,
      authorizationsExpiredWithMarks: expiredWithMarks,
      returnsDueSoon: returns?.n ?? 0,
    },
    pendingReportCount: reports?.total ?? 0,
  };
}
