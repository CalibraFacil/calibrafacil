import type {
  MarkAccountabilityDetailDto,
  MarkAccountabilityItemDto,
  MarkNoticeDto,
} from "@calibra-facil/contracts";
import {
  asset,
  calibrationJob,
  customer,
  legalMetrologyAuthorization,
  mark,
  markAccountability,
  markEntry,
  markEvent,
  markNotice,
  partyIdentifier,
  serviceOrder,
} from "@calibra-facil/db/schema";
import {
  MARK_ACCOUNTABILITY_MACHINE,
  MARK_NOTICE_MACHINE,
} from "@calibra-facil/schemas/machines/marks";
import { isLegalMetrologyAuthorizationKind } from "@calibra-facil/shared/country/legal-metrology";
import {
  MARK_TYPE_REGISTRY,
  isMarkTypeId,
} from "@calibra-facil/shared/country/marks";
import type {
  MarkAccountabilityStatus,
  MarkNoticeStatus,
} from "@calibra-facil/shared/marks";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import {
  MARK_ACCOUNTABILITY_STATUS,
  MARK_STATUS,
} from "@calibra-facil/shared/mark-labels";
import {
  capacityWithUnit,
  instrumentAuthorityNumber,
} from "@calibra-facil/shared/mark-reporting";
import { translateUiText } from "@calibra-facil/shared/ui-text";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import { conflict, notFound } from "../../lib/domain-errors";
import type { OrgContext } from "../../lib/org-context";
import type { MemberData } from "../../middleware/permission";
import {
  dayFromKey,
  dayOrNull,
  todayKey,
  userNames,
  writeMarkEvents,
  type Reader,
} from "./mark-common";
import { subdivisionShort } from "@calibra-facil/shared/country";

type JobLink = MarkAccountabilityItemDto["job"];

function jobLink(row: {
  soPublicId: string | null;
  soNumber: string | null;
  jobPublicId: string | null;
  jobNumber: string | null;
}): JobLink {
  return row.soPublicId
    ? {
        kind: "service_order",
        publicId: row.soPublicId,
        label: row.soNumber ?? "",
      }
    : {
        kind: "calibration_job",
        publicId: row.jobPublicId ?? "",
        label: row.jobNumber ?? "",
      };
}

const jobColumns = {
  soPublicId: serviceOrder.publicId,
  soNumber: serviceOrder.serviceOrderNumber,
  jobPublicId: calibrationJob.publicId,
  jobNumber: calibrationJob.jobId,
};

async function accountabilityRows(o: Reader, where: ReturnType<typeof and>) {
  return o
    .select({
      item: markAccountability,
      ...jobColumns,
      customerName: customer.name,
      assetName: asset.name,
      assetSerial: asset.serialNumber,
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
    .leftJoin(asset, eq(asset.id, markAccountability.assetId))
    .leftJoin(
      customer,
      or(
        eq(customer.id, serviceOrder.customerId),
        eq(customer.id, calibrationJob.customerId),
      ),
    )
    .where(where)
    .orderBy(asc(markAccountability.dueOn), asc(markAccountability.id));
}

function toItem(
  row: Awaited<ReturnType<typeof accountabilityRows>>[number],
  today: string,
  names: Map<string, string>,
): MarkAccountabilityItemDto {
  const due = dayOrNull(row.item.dueOn);
  return {
    id: row.item.id,
    publicId: row.item.publicId,
    status: row.item.status,
    serviceDate: calendarDateKey(row.item.serviceDate),
    dueOn: due,
    overdue: row.item.status === "pending" && due !== null && due < today,
    job: jobLink(row),
    customerName: row.customerName,
    assetLabel: row.assetName
      ? `${row.assetName} · ${row.assetSerial ?? ""}`.trim()
      : null,
    reportedAt: row.item.reportedAt?.toISOString() ?? null,
    reportedByName: row.item.reportedBy
      ? (names.get(row.item.reportedBy) ?? null)
      : null,
    authorityRef: row.item.authorityRef,
    unavailableNotedAt: row.item.unavailableNotedAt?.toISOString() ?? null,
  };
}

export async function listAccountability(
  o: Reader,
  memberData: MemberData,
  status: MarkAccountabilityStatus | undefined,
): Promise<MarkAccountabilityItemDto[]> {
  const rows = await accountabilityRows(
    o,
    and(
      eq(markAccountability.organizationId, o.organizationId),
      status ? eq(markAccountability.status, status) : undefined,
    ),
  );
  const names = await userNames(
    o,
    rows.map((row) => row.item.reportedBy),
  );
  const today = todayKey(memberData);
  return rows.map((row) => toItem(row, today, names));
}

async function requireItem(o: Reader, where: ReturnType<typeof eq>) {
  const [row] = await accountabilityRows(
    o,
    and(eq(markAccountability.organizationId, o.organizationId), where),
  );
  if (!row) {
    throw notFound(
      "not_found",
      "Serviço não encontrado na prestação de contas",
    );
  }
  return row;
}

function specValue(
  specs: Record<string, unknown> | null,
  keys: string[],
): string | null {
  for (const key of keys) {
    const value = specs?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return null;
}

export async function getAccountability(
  o: Reader,
  memberData: MemberData,
  publicId: string,
): Promise<MarkAccountabilityDetailDto> {
  const row = await requireItem(o, eq(markAccountability.publicId, publicId));
  const item = row.item;
  const [authorization] = item.authorizationId
    ? await o
        .select({ kind: legalMetrologyAuthorization.kind })
        .from(legalMetrologyAuthorization)
        .where(
          and(
            eq(legalMetrologyAuthorization.id, item.authorizationId),
            eq(legalMetrologyAuthorization.organizationId, o.organizationId),
          ),
        )
        .limit(1)
    : [];
  const entries = await o
    .select()
    .from(markEntry)
    .where(
      and(
        eq(markEntry.organizationId, o.organizationId),
        isNull(markEntry.revertedAt),
        item.serviceOrderId
          ? eq(markEntry.serviceOrderId, item.serviceOrderId)
          : eq(markEntry.calibrationJobId, item.calibrationJobId ?? 0),
      ),
    )
    .orderBy(asc(markEntry.performedAt), asc(markEntry.id));
  const [assetRow] = item.assetId
    ? await o
        .select()
        .from(asset)
        .where(
          and(
            eq(asset.id, item.assetId),
            eq(asset.labOrganizationId, o.organizationId),
          ),
        )
        .limit(1)
    : [];
  const customerId = assetRow?.customerId ?? null;
  const [customerRow] = customerId
    ? await o
        .select()
        .from(customer)
        .where(
          and(
            eq(customer.id, customerId),
            eq(customer.labOrganizationId, o.organizationId),
          ),
        )
        .limit(1)
    : [];
  const [identifier] = customerId
    ? await o
        .select({ display: partyIdentifier.display })
        .from(partyIdentifier)
        .where(
          and(
            eq(partyIdentifier.organizationId, o.organizationId),
            eq(partyIdentifier.customerId, customerId),
          ),
        )
        .orderBy(desc(partyIdentifier.isPrimary))
        .limit(1)
    : [];
  const [order] = item.serviceOrderId
    ? await o
        .select({ claimedDefect: serviceOrder.claimedDefect })
        .from(serviceOrder)
        .where(
          and(
            eq(serviceOrder.id, item.serviceOrderId),
            eq(serviceOrder.organizationId, o.organizationId),
          ),
        )
        .limit(1)
    : [];
  const roleOf = (type: string) =>
    isMarkTypeId(type) ? MARK_TYPE_REGISTRY[type].role : null;
  const repair = entries.find(
    (e) => e.action === "applied" && roleOf(e.markType) === "repair",
  );
  const names = await userNames(o, [
    item.reportedBy,
    ...entries.map((entry) => entry.performedByUserId),
  ]);
  const specs = assetRow?.specifications ?? null;
  const place = customerRow?.address ?? null;
  const address = place
    ? [
        place.street,
        place.number,
        place.locality,
        place.city,
        place.subdivision ? subdivisionShort(place.subdivision) : null,
        place.postalCode,
      ]
        .filter((part): part is string => Boolean(part && part.trim()))
        .join(", ") || null
    : null;
  const fields = [
    { key: "owner", value: customerRow?.name ?? null, authorityWord: null },
    {
      key: "owner_id",
      value: identifier?.display ?? null,
      authorityWord: "CNPJ/CPF",
    },
    { key: "address", value: address, authorityWord: null },
    {
      key: "service_date",
      value: calendarDateKey(item.serviceDate),
      authorityWord: null,
    },
    { key: "make", value: assetRow?.manufacturer ?? null, authorityWord: null },
    { key: "model", value: assetRow?.model ?? null, authorityWord: null },
    {
      key: "serial_number",
      value: assetRow?.serialNumber ?? null,
      authorityWord: null,
    },
    {
      key: "authority_instrument_number",
      value: instrumentAuthorityNumber(specs),
      authorityWord: null,
    },
    {
      key: "max_capacity",
      value: capacityWithUnit(
        specValue(specs, ["maxCapacity", "capacity", "max"]),
        assetRow?.baseMeasurementUnit ?? null,
      ),
      authorityWord: null,
    },
    {
      key: "repair_mark",
      value: repair?.numberText ?? null,
      authorityWord: null,
    },
    {
      key: "technician",
      value: repair?.performedByUserId
        ? (names.get(repair.performedByUserId) ?? null)
        : null,
      authorityWord: null,
    },
    {
      key: "service_order",
      value: row.soNumber ?? row.jobNumber ?? null,
      authorityWord: null,
    },
    {
      key: "service_description",
      value: order?.claimedDefect ?? null,
      authorityWord: null,
    },
  ];
  const events = await o
    .select()
    .from(markEvent)
    .where(
      and(
        eq(markEvent.organizationId, o.organizationId),
        eq(markEvent.accountabilityId, item.id),
      ),
    )
    .orderBy(desc(markEvent.occurredAt));
  const eventNames = await userNames(
    o,
    events.map((event) => event.actorUserId),
  );
  return {
    ...toItem(row, todayKey(memberData), names),
    authorizationKind:
      authorization && isLegalMetrologyAuthorizationKind(authorization.kind)
        ? authorization.kind
        : null,
    servicePerformed: item.servicePerformed,
    noSealRemovedDeclared: item.noSealRemovedDeclared,
    waiveReason: item.waiveReason,
    unavailableNote: item.unavailableNote,
    fields,
    seals: entries.flatMap((entry) =>
      isMarkTypeId(entry.markType) && roleOf(entry.markType) === "sealing"
        ? [
            {
              action: entry.action,
              markType: entry.markType,
              number: entry.numberText,
              missingReason: entry.numberMissingReason,
              sealingPoint: entry.sealingPointText,
            },
          ]
        : [],
    ),
    events: events.map((event) => ({
      id: event.id,
      command: event.command,
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      actorName: event.actorUserId
        ? (eventNames.get(event.actorUserId) ?? null)
        : null,
      occurredAt: event.occurredAt.toISOString(),
      note: event.note,
      marks: null,
    })),
  };
}

type AccountabilityCommand = "mark_reported" | "waive" | "reopen";

export async function moveAccountability(
  ctx: OrgContext,
  memberData: MemberData,
  id: number,
  command: AccountabilityCommand,
  set: Partial<typeof markAccountability.$inferInsert>,
  note: string | null,
): Promise<MarkAccountabilityItemDto> {
  const [current] = await ctx.o
    .select()
    .from(markAccountability)
    .where(
      and(
        eq(markAccountability.id, id),
        eq(markAccountability.organizationId, ctx.org),
      ),
    )
    .limit(1)
    .for("update");
  if (!current) {
    throw notFound(
      "not_found",
      "Serviço não encontrado na prestação de contas",
    );
  }
  const to = MARK_ACCOUNTABILITY_MACHINE.targetOf(current.status, command);
  if (to === null) {
    throw conflict(
      "status_transition_conflict",
      "Este lançamento mudou de situação. Atualize a página.",
    );
  }
  const updated = await ctx.o
    .update(markAccountability)
    .set({ ...set, status: to })
    .where(
      and(
        eq(markAccountability.id, id),
        eq(markAccountability.organizationId, ctx.org),
        eq(markAccountability.status, current.status),
      ),
    )
    .returning({ id: markAccountability.id });
  if (updated.length !== 1) {
    throw conflict(
      "status_transition_conflict",
      "Este lançamento mudou de situação. Atualize a página.",
    );
  }
  await writeMarkEvents(ctx.o, memberData.userId, [
    {
      accountabilityId: id,
      command,
      fromStatus: current.status,
      toStatus: to,
      serviceOrderId: current.serviceOrderId,
      calibrationJobId: current.calibrationJobId,
      note,
    },
  ]);
  const row = await requireItem(ctx.o, eq(markAccountability.id, id));
  const names = await userNames(ctx.o, [row.item.reportedBy]);
  return toItem(row, todayKey(memberData), names);
}

export async function noteAuthorityUnavailable(
  ctx: OrgContext,
  memberData: MemberData,
  id: number,
  input: { evidenceAttachmentId: number | null; note: string | null },
): Promise<MarkAccountabilityItemDto> {
  const updated = await ctx.o
    .update(markAccountability)
    .set({
      unavailableNotedAt: new Date(),
      unavailableEvidenceAttachmentId: input.evidenceAttachmentId,
      unavailableNote: input.note,
    })
    .where(
      and(
        eq(markAccountability.id, id),
        eq(markAccountability.organizationId, ctx.org),
        eq(markAccountability.status, "pending"),
      ),
    )
    .returning({ id: markAccountability.id });
  if (updated.length !== 1) {
    throw notFound(
      "not_found",
      "Serviço não encontrado na prestação de contas",
    );
  }
  await writeMarkEvents(ctx.o, memberData.userId, [
    {
      accountabilityId: id,
      command: "note_authority_unavailable",
      note: input.note,
    },
  ]);
  const row = await requireItem(ctx.o, eq(markAccountability.id, id));
  return toItem(
    row,
    todayKey(memberData),
    await userNames(ctx.o, [row.item.reportedBy]),
  );
}

async function noticeRows(o: Reader, where: ReturnType<typeof and>) {
  return o
    .select({
      notice: markNotice,
      entry: markEntry,
      ...jobColumns,
      customerName: customer.name,
      assetName: asset.name,
      assetSerial: asset.serialNumber,
    })
    .from(markNotice)
    .innerJoin(markEntry, eq(markEntry.id, markNotice.entryId))
    .leftJoin(serviceOrder, eq(serviceOrder.id, markNotice.serviceOrderId))
    .leftJoin(
      calibrationJob,
      eq(calibrationJob.id, markNotice.calibrationJobId),
    )
    .leftJoin(asset, eq(asset.id, markEntry.assetId))
    .leftJoin(customer, eq(customer.id, asset.customerId))
    .where(where)
    .orderBy(desc(markNotice.createdAt));
}

async function toNotices(
  o: Reader,
  rows: Awaited<ReturnType<typeof noticeRows>>,
): Promise<MarkNoticeDto[]> {
  const names = await userNames(
    o,
    rows.map((row) => row.notice.communicatedBy),
  );
  return rows.flatMap((row) =>
    isMarkTypeId(row.entry.markType)
      ? [
          {
            id: row.notice.id,
            publicId: row.notice.publicId,
            kind: row.notice.kind,
            status: row.notice.status,
            entryId: row.notice.entryId,
            channel: row.notice.channel,
            communicatedOn: dayOrNull(row.notice.communicatedOn),
            communicatedByName: row.notice.communicatedBy
              ? (names.get(row.notice.communicatedBy) ?? null)
              : null,
            dismissReason: row.notice.dismissReason,
            createdAt: row.notice.createdAt.toISOString(),
            job: jobLink(row),
            customerName: row.customerName,
            assetLabel: row.assetName
              ? `${row.assetName} · ${row.assetSerial ?? ""}`
              : null,
            markType: row.entry.markType,
            numberText: row.entry.numberText,
            foundCondition: row.entry.foundCondition,
            photoAttachmentIds: row.entry.photoAttachmentId
              ? [row.entry.photoAttachmentId]
              : [],
          },
        ]
      : [],
  );
}

export async function listNotices(
  o: Reader,
  status: MarkNoticeStatus | undefined,
): Promise<MarkNoticeDto[]> {
  const rows = await noticeRows(
    o,
    and(
      eq(markNotice.organizationId, o.organizationId),
      status ? eq(markNotice.status, status) : undefined,
    ),
  );
  return toNotices(o, rows);
}

export async function moveNotice(
  ctx: OrgContext,
  memberData: MemberData,
  id: number,
  command: "mark_communicated" | "dismiss",
  set: Partial<typeof markNotice.$inferInsert>,
  note: string | null,
): Promise<MarkNoticeDto> {
  const [current] = await ctx.o
    .select()
    .from(markNotice)
    .where(and(eq(markNotice.id, id), eq(markNotice.organizationId, ctx.org)))
    .limit(1)
    .for("update");
  if (!current) throw notFound("not_found", "Comunicação não encontrada");
  const to = MARK_NOTICE_MACHINE.targetOf(current.status, command);
  if (to === null) {
    throw conflict(
      "status_transition_conflict",
      "Esta comunicação mudou de situação. Atualize a página.",
    );
  }
  await ctx.o
    .update(markNotice)
    .set({ ...set, status: to })
    .where(
      and(
        eq(markNotice.id, id),
        eq(markNotice.organizationId, ctx.org),
        eq(markNotice.status, current.status),
      ),
    );
  await writeMarkEvents(ctx.o, memberData.userId, [
    {
      noticeId: id,
      command,
      fromStatus: current.status,
      toStatus: to,
      serviceOrderId: current.serviceOrderId,
      calibrationJobId: current.calibrationJobId,
      note,
    },
  ]);
  const [notice] = await toNotices(
    ctx.o,
    await noticeRows(
      ctx.o,
      and(eq(markNotice.organizationId, ctx.org), eq(markNotice.id, id)),
    ),
  );
  if (!notice) throw notFound("not_found", "Comunicação não encontrada");
  return notice;
}

function csvCell(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\n,]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export async function exportAccountability(
  o: Reader,
  memberData: MemberData,
  query: { from: string; to: string; authorizationId?: number },
): Promise<string> {
  const from = dayFromKey(query.from);
  const to = dayFromKey(query.to);
  const rows = await accountabilityRows(
    o,
    and(
      eq(markAccountability.organizationId, o.organizationId),
      gte(markAccountability.serviceDate, from),
      lte(markAccountability.serviceDate, to),
      query.authorizationId
        ? eq(markAccountability.authorizationId, query.authorizationId)
        : undefined,
    ),
  );
  const lines = [
    [
      "proprietario",
      "endereco",
      "cnpj_cpf",
      "data_do_servico",
      "marca",
      "modelo",
      "numero_de_serie",
      "numero_do_orgao",
      "capacidade_maxima",
      "marca_de_reparo",
      "situacao",
      "referencia_do_lancamento",
      "ordem_de_servico",
    ].join(";"),
  ];
  for (const row of rows) {
    const detail = await getAccountability(o, memberData, row.item.publicId);
    const value = (key: string) =>
      detail.fields.find((field) => field.key === key)?.value ?? null;
    lines.push(
      [
        value("owner"),
        value("address"),
        value("owner_id"),
        value("service_date"),
        value("make"),
        value("model"),
        value("serial_number"),
        value("authority_instrument_number"),
        value("max_capacity"),
        value("repair_mark"),
        MARK_ACCOUNTABILITY_STATUS.label(row.item.status),
        row.item.authorityRef,
        value("service_order"),
      ]
        .map(csvCell)
        .join(";"),
    );
  }
  const closed = await o
    .select({
      markType: mark.markType,
      displayNumber: mark.displayNumber,
      status: mark.status,
      closedOn: mark.closedOn,
      closedReason: mark.closedReason,
      policeReportNumber: mark.policeReportNumber,
    })
    .from(mark)
    .where(
      and(
        eq(mark.organizationId, o.organizationId),
        inArray(mark.status, [
          "spoiled",
          "lost",
          "stolen",
          "returned",
          "cancelled",
        ]),
        gte(mark.closedOn, from),
        lte(mark.closedOn, to),
      ),
    )
    .orderBy(asc(mark.closedOn), asc(mark.number));
  lines.push("");
  lines.push(
    [
      "tipo",
      "numero",
      "situacao",
      "data",
      "motivo",
      "boletim_de_ocorrencia",
    ].join(";"),
  );
  for (const row of closed) {
    lines.push(
      [
        isMarkTypeId(row.markType)
          ? translateUiText(MARK_TYPE_REGISTRY[row.markType].label)
          : row.markType,
        row.displayNumber,
        MARK_STATUS.label(row.status),
        dayOrNull(row.closedOn),
        row.closedReason,
        row.policeReportNumber,
      ]
        .map(csvCell)
        .join(";"),
    );
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}
