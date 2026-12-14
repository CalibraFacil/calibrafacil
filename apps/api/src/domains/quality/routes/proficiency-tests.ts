import { createRouter } from "../../../server/router";
import { proficiencyTestEndpoints } from "@calibra-facil/contracts";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  proficiencyTest,
  proficiencyTestAuditLog,
  ptPlanItem,
  referenceStandard,
  user,
  type PtOverallStatus,
  type PtResultPoint,
  type PtScoreVerdict,
} from "@calibra-facil/db/schema";
import { type PtResultPointInput } from "@calibra-facil/schemas";
import {
  classifyScore,
  enScore,
  zetaScore,
  zPrimeScore,
  zScore,
} from "@calibra-facil/interval-analysis";
import {
  type AuthVariables,
  memberTimeZone,
} from "../../../middleware/permission";
import {
  calendarDateFromInput,
  calendarDaysBetween,
  isCalendarDatePast,
  labToday,
  toCalendarDate,
} from "@calibra-facil/shared/calendar-date";
import { createCorrectiveActionRecord } from "../corrective-actions";
import { resolveAccessibleUnitContext } from "../../org";
import { eq, and, or, ilike, desc, asc, count } from "drizzle-orm";
import { PT_OVERALL_MACHINE } from "@calibra-facil/schemas/machines";
import { notFound } from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { requestActor } from "../../../middleware/request-actor";

/**
 * Proficiency Testing Router - ISO/IEC 17025 §7.7.2
 *
 * PT register (rounds + provider reports scored per ISO 13528) and the
 * risk-based participation plan (NIT-DICLA-026 §9.4, 4-year default cycle).
 * Unsatisfactory results auto-open a CAPA (§7.7.3).
 */

function computeResultPoint(point: PtResultPointInput): PtResultPoint {
  let score: number | null = null;
  if (point.scoreType === "en") {
    score = enScore(
      point.labValue,
      point.refValue,
      point.labUncertainty ?? 0,
      point.refUncertainty ?? 0,
    );
  } else if (point.scoreType === "z") {
    score = zScore(point.labValue, point.refValue, point.sigmaPt ?? 0);
  } else if (point.scoreType === "z_prime") {
    score = zPrimeScore(
      point.labValue,
      point.refValue,
      point.sigmaPt ?? 0,
      point.refUncertainty ?? 0,
    );
  } else {
    score = zetaScore(
      point.labValue,
      point.refValue,
      point.labUncertainty ?? 0,
      point.refUncertainty ?? 0,
    );
  }
  // An uncomputable score must never read as a pass (§7.7.3).
  const verdict: PtScoreVerdict =
    score === null ? "unsatisfactory" : classifyScore(point.scoreType, score);
  return {
    label: point.label,
    unit: point.unit ?? null,
    labValue: point.labValue,
    labUncertainty: point.labUncertainty ?? null,
    refValue: point.refValue,
    refUncertainty: point.refUncertainty ?? null,
    sigmaPt: point.sigmaPt ?? null,
    scoreType: point.scoreType,
    score,
    verdict,
  };
}

function overallStatusFromResults(results: PtResultPoint[]): PtOverallStatus {
  if (results.some((r) => r.verdict === "unsatisfactory")) {
    return "unsatisfactory";
  }
  if (results.some((r) => r.verdict === "questionable")) {
    return "questionable";
  }
  return "satisfactory";
}

/**
 * A calendar date (UTC midnight) `months` later, clamped to the last day of a
 * shorter month; zone-proof (it never reads the process's zone).
 */
function addCalendarMonths(day: Date, months: number): Date {
  const absolute = day.getUTCMonth() + months;
  const year = day.getUTCFullYear() + Math.floor(absolute / 12);
  const month = ((absolute % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day.getUTCDate(), lastDay)));
}

/** The next PT due DAY: the laboratory day of the last satisfactory one + the frequency. */
function nextPtDueDay(
  lastSatisfactoryAt: Date,
  frequencyMonths: number,
  timeZone: string,
): Date {
  return addCalendarMonths(
    toCalendarDate(lastSatisfactoryAt, timeZone),
    frequencyMonths,
  );
}

/** The laboratory's PT round, or a 404. */
async function requireProficiencyTest(
  id: number,
  organizationId: string,
  executor: Pick<OrgExecutor, "select">,
) {
  const [round] = await executor
    .select()
    .from(proficiencyTest)
    .where(
      and(
        eq(proficiencyTest.id, id),
        eq(proficiencyTest.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!round) {
    throw notFound(
      "proficiency_test_not_found",
      "Ensaio de proficiência não encontrado",
    );
  }
  return round;
}

/** A reference standard of the laboratory, or a 404. */
async function requireLabStandard(
  standardId: number,
  organizationId: string,
  executor: Pick<OrgExecutor, "select">,
) {
  const [standard] = await executor
    .select({ id: referenceStandard.id })
    .from(referenceStandard)
    .where(
      and(
        eq(referenceStandard.id, standardId),
        eq(referenceStandard.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!standard) {
    throw notFound("standard_not_found", "Padrão de referência não encontrado");
  }
}

const PREFIX = "/api/proficiency-tests";

export const proficiencyTestsRouter = createRouter<{
  Variables: AuthVariables;
}>();

mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.list,
  async (
    c,
    { query: { page, limit, query, status, activityType, scopePart } },
  ) => {
    const member = c.get("member");
    const offset = (page - 1) * limit;

    const conditions = [
      eq(proficiencyTest.organizationId, member.organizationId),
    ];
    if (query) {
      conditions.push(
        or(
          ilike(proficiencyTest.ptRound, `%${query}%`),
          ilike(proficiencyTest.provider, `%${query}%`),
          ilike(proficiencyTest.scopePart, `%${query}%`),
        )!,
      );
    }
    if (status) {
      conditions.push(eq(proficiencyTest.overallStatus, status));
    }
    if (activityType) {
      conditions.push(eq(proficiencyTest.activityType, activityType));
    }
    if (scopePart) {
      conditions.push(eq(proficiencyTest.scopePart, scopePart));
    }
    const whereCondition = and(...conditions);

    return await orgDb(member.organizationId).transaction(async (tx) => {
      const [countResult] = await tx
        .select({ total: count() })
        .from(proficiencyTest)
        .where(whereCondition);

      const rounds = await tx
        .select({
          id: proficiencyTest.id,
          activityType: proficiencyTest.activityType,
          provider: proficiencyTest.provider,
          providerAccreditation: proficiencyTest.providerAccreditation,
          ptRound: proficiencyTest.ptRound,
          scopePart: proficiencyTest.scopePart,
          metrologyKind: proficiencyTest.metrologyKind,
          standardId: proficiencyTest.standardId,
          standardName: referenceStandard.name,
          registrationDate: proficiencyTest.registrationDate,
          participationDate: proficiencyTest.participationDate,
          resultReportedAt: proficiencyTest.resultReportedAt,
          overallStatus: proficiencyTest.overallStatus,
          capaId: proficiencyTest.capaId,
          createdAt: proficiencyTest.createdAt,
          updatedAt: proficiencyTest.updatedAt,
        })
        .from(proficiencyTest)
        .leftJoin(
          referenceStandard,
          eq(proficiencyTest.standardId, referenceStandard.id),
        )
        .where(whereCondition)
        .orderBy(desc(proficiencyTest.createdAt))
        .limit(limit)
        .offset(offset);

      return {
        data: rounds,
        pagination: {
          page,
          limit,
          total: countResult?.total ?? 0,
          totalPages: Math.ceil((countResult?.total ?? 0) / limit),
        },
      };
    });
  },
);

mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.summary,
  async (c) => {
    const member = c.get("member");
    const orgScope = eq(proficiencyTest.organizationId, member.organizationId);

    return await orgDb(member.organizationId).transaction(async (tx) => {
      const [rows, planItems] = await Promise.all([
        tx
          .select({
            overallStatus: proficiencyTest.overallStatus,
            total: count(),
          })
          .from(proficiencyTest)
          .where(orgScope)
          .groupBy(proficiencyTest.overallStatus),
        tx
          .select({
            id: ptPlanItem.id,
            nextDueAt: ptPlanItem.nextDueAt,
          })
          .from(ptPlanItem)
          .where(eq(ptPlanItem.organizationId, member.organizationId)),
      ]);

      const byStatus: Record<string, number> = {};
      for (const row of rows) {
        byStatus[row.overallStatus] = row.total;
      }
      // next_due_at is a calendar day: overdue once the laboratory's day is
      // past it, due soon within three months of today.
      const timeZone = memberTimeZone(member);
      const today = labToday(new Date(), timeZone);
      const soon = addCalendarMonths(today, 3);
      let planOverdue = 0;
      let planDueSoon = 0;
      for (const item of planItems) {
        if (!item.nextDueAt) continue;
        if (isCalendarDatePast(item.nextDueAt, today, timeZone))
          planOverdue += 1;
        else if (calendarDaysBetween(item.nextDueAt, soon, timeZone) >= 0)
          planDueSoon += 1;
      }

      return {
        total: rows.reduce((acc, row) => acc + row.total, 0),
        pending: byStatus["pending"] ?? 0,
        satisfactory: byStatus["satisfactory"] ?? 0,
        questionable: byStatus["questionable"] ?? 0,
        unsatisfactory: byStatus["unsatisfactory"] ?? 0,
        planItems: planItems.length,
        planOverdue,
        planDueSoon,
      };
    });
  },
);

// =========================================================================
// GET /plan - Participation plan (NIT-DICLA-026 §9.4)
// =========================================================================
mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.listPlan,
  async (c) => {
    const member = c.get("member");
    return await orgDb(member.organizationId).transaction(async (tx) => {
      const items = await tx
        .select({
          id: ptPlanItem.id,
          scopePart: ptPlanItem.scopePart,
          riskJustification: ptPlanItem.riskJustification,
          frequencyMonths: ptPlanItem.frequencyMonths,
          lastSatisfactoryAt: ptPlanItem.lastSatisfactoryAt,
          nextDueAt: ptPlanItem.nextDueAt,
          createdAt: ptPlanItem.createdAt,
          updatedAt: ptPlanItem.updatedAt,
        })
        .from(ptPlanItem)
        .where(eq(ptPlanItem.organizationId, member.organizationId))
        .orderBy(asc(ptPlanItem.nextDueAt), asc(ptPlanItem.scopePart));
      return { data: items };
    });
  },
);

mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.createPlanItem,
  async (c, { body: input }) => {
    const member = c.get("member");

    // A body-supplied unit must be one the caller can access (403 otherwise).
    const planUnitId =
      input.unitId == null
        ? null
        : resolveAccessibleUnitContext(member, input.unitId).unitId;

    // The day of the last satisfactory round (a calendar day from the form).
    const lastSatisfactoryAt = calendarDateFromInput(
      input.lastSatisfactoryAt,
      memberTimeZone(member),
    );
    const created = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [item] = await ctx.o
          .insert(ptPlanItem)
          .values({
            organizationId: member.organizationId,
            unitId: planUnitId,
            scopePart: input.scopePart,
            riskJustification: input.riskJustification ?? null,
            frequencyMonths: input.frequencyMonths,
            lastSatisfactoryAt,
            nextDueAt: lastSatisfactoryAt
              ? nextPtDueDay(
                  lastSatisfactoryAt,
                  input.frequencyMonths,
                  memberTimeZone(member),
                )
              : labToday(new Date(), memberTimeZone(member)),
            createdBy: ctx.actor.userId,
          })
          .returning();
        return item;
      },
    );

    if (!created) throw new Error("Falha ao criar item do plano");
    return created;
  },
);

mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.updatePlanItem,
  async (c, { params, body: input }) => {
    const member = c.get("member");
    const id = params.id;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [existing] = await ctx.o
          .select()
          .from(ptPlanItem)
          .where(
            and(
              eq(ptPlanItem.id, id),
              eq(ptPlanItem.organizationId, member.organizationId),
            ),
          )
          .limit(1);
        if (!existing) {
          throw notFound(
            "pt_plan_item_not_found",
            "Item do plano não encontrado",
          );
        }

        const frequencyMonths =
          input.frequencyMonths ?? existing.frequencyMonths;
        const lastSatisfactoryAt =
          input.lastSatisfactoryAt === undefined
            ? existing.lastSatisfactoryAt
            : calendarDateFromInput(
                input.lastSatisfactoryAt,
                memberTimeZone(member),
              );

        const [item] = await ctx.o
          .update(ptPlanItem)
          .set({
            scopePart: input.scopePart ?? existing.scopePart,
            riskJustification:
              input.riskJustification === undefined
                ? existing.riskJustification
                : input.riskJustification,
            frequencyMonths,
            lastSatisfactoryAt,
            nextDueAt: lastSatisfactoryAt
              ? nextPtDueDay(
                  lastSatisfactoryAt,
                  frequencyMonths,
                  memberTimeZone(member),
                )
              : existing.nextDueAt,
          })
          .where(
            and(
              eq(ptPlanItem.id, id),
              eq(ptPlanItem.organizationId, member.organizationId),
            ),
          )
          .returning();
        return item;
      },
    );

    if (!updated)
      throw notFound("pt_plan_item_not_found", "Item do plano não encontrado");
    return updated;
  },
);

mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.removePlanItem,
  async (c, { params }) => {
    const member = c.get("member");
    const id = params.id;
    await withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const deleted = await ctx.o
        .delete(ptPlanItem)
        .where(
          and(
            eq(ptPlanItem.id, id),
            eq(ptPlanItem.organizationId, member.organizationId),
          ),
        )
        .returning();
      if (deleted.length === 0) {
        throw notFound(
          "pt_plan_item_not_found",
          "Item do plano não encontrado",
        );
      }
    });
    return { message: "Item removido" };
  },
);

mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.get,
  async (c, { params }) => {
    const member = c.get("member");
    const id = params.id;

    return await orgDb(member.organizationId).transaction(async (tx) => {
      const [round] = await tx
        .select({
          id: proficiencyTest.id,
          activityType: proficiencyTest.activityType,
          provider: proficiencyTest.provider,
          providerAccreditation: proficiencyTest.providerAccreditation,
          ptRound: proficiencyTest.ptRound,
          scopePart: proficiencyTest.scopePart,
          metrologyKind: proficiencyTest.metrologyKind,
          standardId: proficiencyTest.standardId,
          standardName: referenceStandard.name,
          registrationDate: proficiencyTest.registrationDate,
          participationDate: proficiencyTest.participationDate,
          resultReportedAt: proficiencyTest.resultReportedAt,
          results: proficiencyTest.results,
          overallStatus: proficiencyTest.overallStatus,
          capaId: proficiencyTest.capaId,
          notes: proficiencyTest.notes,
          createdBy: proficiencyTest.createdBy,
          createdByName: user.name,
          createdAt: proficiencyTest.createdAt,
          updatedAt: proficiencyTest.updatedAt,
        })
        .from(proficiencyTest)
        .leftJoin(
          referenceStandard,
          eq(proficiencyTest.standardId, referenceStandard.id),
        )
        .leftJoin(user, eq(proficiencyTest.createdBy, user.id))
        .where(
          and(
            eq(proficiencyTest.id, id),
            eq(proficiencyTest.organizationId, member.organizationId),
          ),
        )
        .limit(1);

      if (!round) {
        throw notFound(
          "proficiency_test_not_found",
          "Ensaio de proficiência não encontrado",
        );
      }
      return round;
    });
  },
);

mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.auditLog,
  async (c, { params }) => {
    const member = c.get("member");
    const id = params.id;

    // Tenant check before exposing the (FK-less) audit trail
    return await orgDb(member.organizationId).transaction(async (tx) => {
      await requireProficiencyTest(id, member.organizationId, tx);

      const entries = await tx
        .select({
          id: proficiencyTestAuditLog.id,
          action: proficiencyTestAuditLog.action,
          changes: proficiencyTestAuditLog.changes,
          performedBy: proficiencyTestAuditLog.performedBy,
          performedByName: user.name,
          performedAt: proficiencyTestAuditLog.performedAt,
          reason: proficiencyTestAuditLog.reason,
        })
        .from(proficiencyTestAuditLog)
        .leftJoin(user, eq(proficiencyTestAuditLog.performedBy, user.id))
        .where(eq(proficiencyTestAuditLog.proficiencyTestId, id))
        .orderBy(desc(proficiencyTestAuditLog.performedAt));

      return { data: entries };
    });
  },
);

mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.create,
  async (c, { body: input }) => {
    const member = c.get("member");

    const created = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        if (input.standardId) {
          await requireLabStandard(
            input.standardId,
            member.organizationId,
            ctx.o,
          );
        }

        // A body-supplied unit must be one the caller can access (403 otherwise).
        const testUnitId =
          input.unitId == null
            ? null
            : resolveAccessibleUnitContext(member, input.unitId).unitId;

        const [round] = await ctx.o
          .insert(proficiencyTest)
          .values({
            organizationId: member.organizationId,
            unitId: testUnitId,
            activityType: input.activityType,
            provider: input.provider,
            providerAccreditation: input.providerAccreditation ?? null,
            ptRound: input.ptRound,
            scopePart: input.scopePart,
            metrologyKind: input.metrologyKind ?? null,
            standardId: input.standardId ?? null,
            // Calendar days, read in the laboratory's zone.
            registrationDate: calendarDateFromInput(
              input.registrationDate,
              memberTimeZone(member),
            ),
            participationDate: calendarDateFromInput(
              input.participationDate,
              memberTimeZone(member),
            ),
            overallStatus: "pending",
            notes: input.notes ?? null,
            createdBy: ctx.actor.userId,
          })
          .returning();

        if (!round) {
          throw new Error("Falha ao registrar ensaio");
        }

        await ctx.audit("proficiencyTest", round.id, {
          action: "create",
          changes: { initial: input },
        });

        return round;
      },
    );
    return created;
  },
);

// =========================================================================
// PUT /:id - Update a PT round (metadata only; results via /:id/results)
// =========================================================================
mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.update,
  async (c, { params, body: input }) => {
    const member = c.get("member");
    const id = params.id;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireProficiencyTest(
          id,
          member.organizationId,
          ctx.o,
        );

        if (input.standardId) {
          await requireLabStandard(
            input.standardId,
            member.organizationId,
            ctx.o,
          );
        }

        const [round] = await ctx.o
          .update(proficiencyTest)
          .set({
            activityType: input.activityType ?? existing.activityType,
            provider: input.provider ?? existing.provider,
            providerAccreditation:
              input.providerAccreditation === undefined
                ? existing.providerAccreditation
                : input.providerAccreditation,
            ptRound: input.ptRound ?? existing.ptRound,
            scopePart: input.scopePart ?? existing.scopePart,
            metrologyKind:
              input.metrologyKind === undefined
                ? existing.metrologyKind
                : input.metrologyKind,
            standardId:
              input.standardId === undefined
                ? existing.standardId
                : input.standardId,
            registrationDate:
              input.registrationDate === undefined
                ? existing.registrationDate
                : calendarDateFromInput(
                    input.registrationDate,
                    memberTimeZone(member),
                  ),
            participationDate:
              input.participationDate === undefined
                ? existing.participationDate
                : calendarDateFromInput(
                    input.participationDate,
                    memberTimeZone(member),
                  ),
            notes: input.notes === undefined ? existing.notes : input.notes,
          })
          .where(
            and(
              eq(proficiencyTest.id, id),
              eq(proficiencyTest.organizationId, member.organizationId),
            ),
          )
          .returning();

        await ctx.audit("proficiencyTest", id, {
          action: "update",
          changes: { input },
        });

        return round;
      },
    );
    if (!updated)
      throw notFound(
        "proficiency_test_not_found",
        "Ensaio de proficiência não encontrado",
      );
    return updated;
  },
);

// =========================================================================
// POST /:id/results - Enter the provider's final report.
// Scores + verdicts are computed server-side (ISO 13528); unsatisfactory
// results auto-open a CAPA (§7.7.3) and a satisfactory round advances the
// participation-plan clock for its scope part.
// =========================================================================
mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.recordResults,
  async (c, { params, body: input }) => {
    const member = c.get("member");
    const id = params.id;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireProficiencyTest(
          id,
          member.organizationId,
          ctx.o,
        );

        const results = input.results.map(computeResultPoint);
        const overallStatus = overallStatusFromResults(results);
        const resultReportedAt = new Date(input.resultReportedAt);

        // §7.7.3 auto-escalation — guarded against double-escalation like the
        // NC escalate-to-capa flow.
        let capaId = existing.capaId;
        if (overallStatus === "unsatisfactory" && !existing.capaId) {
          const failedPoints = results
            .filter((r) => r.verdict === "unsatisfactory")
            .map(
              (r) =>
                `${r.label}: ${r.scoreType} = ${r.score == null ? "n/d" : r.score.toFixed(2)}`,
            )
            .join("; ");
          const newCapa = await createCorrectiveActionRecord(
            {
              organizationId: member.organizationId,
              actorUserId: ctx.actor.userId,
              source: "proficiency_test",
              sourceReference: `${existing.ptRound} (${existing.provider})`,
              title: `Resultado insatisfatório no EP ${existing.ptRound}`,
              description: `Ensaio de proficiência "${existing.ptRound}" (${existing.provider}) com resultado insatisfatório no escopo "${existing.scopePart}". Pontos reprovados: ${failedPoints}.`,
              detectionDate: resultReportedAt,
              severity: "major",
              category: "method",
              ipAddress: ctx.actor.ipAddress,
            },
            ctx.o,
          );
          capaId = newCapa.id;
        }

        const [round] = await ctx.o
          .update(proficiencyTest)
          .set({
            results,
            overallStatus: PT_OVERALL_MACHINE.requireTransition(
              existing.overallStatus,
              "record_results",
              overallStatus,
            ),
            resultReportedAt,
            capaId,
          })
          .where(
            and(
              eq(proficiencyTest.id, id),
              eq(proficiencyTest.organizationId, member.organizationId),
              eq(proficiencyTest.overallStatus, existing.overallStatus),
            ),
          )
          .returning();

        await ctx.audit("proficiencyTest", id, {
          action: capaId !== existing.capaId ? "escalate" : "record_results",
          changes: {
            overallStatus: {
              old: existing.overallStatus,
              new: overallStatus,
            },
            points: results.length,
            ...(capaId !== existing.capaId ? { capaId } : {}),
          },
        });

        // Advance the 4-year compliance clock for this scope part
        if (overallStatus === "satisfactory") {
          const [planItem] = await ctx.o
            .select()
            .from(ptPlanItem)
            .where(
              and(
                eq(ptPlanItem.organizationId, member.organizationId),
                eq(ptPlanItem.scopePart, existing.scopePart),
              ),
            )
            .limit(1);
          if (
            planItem &&
            (!planItem.lastSatisfactoryAt ||
              planItem.lastSatisfactoryAt < resultReportedAt)
          ) {
            await ctx.o
              .update(ptPlanItem)
              .set({
                lastSatisfactoryAt: resultReportedAt,
                nextDueAt: nextPtDueDay(
                  resultReportedAt,
                  planItem.frequencyMonths,
                  memberTimeZone(member),
                ),
              })
              .where(eq(ptPlanItem.id, planItem.id));
          }
        }

        return round;
      },
    );
    if (!updated)
      throw notFound(
        "proficiency_test_not_found",
        "Ensaio de proficiência não encontrado",
      );
    return updated;
  },
);

mount(
  proficiencyTestsRouter,
  PREFIX,
  proficiencyTestEndpoints.remove,
  async (c, { params }) => {
    const member = c.get("member");
    const id = params.id;

    await withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const deleted = await ctx.o
        .delete(proficiencyTest)
        .where(
          and(
            eq(proficiencyTest.id, id),
            eq(proficiencyTest.organizationId, member.organizationId),
          ),
        )
        .returning();
      if (deleted.length === 0) {
        throw notFound(
          "proficiency_test_not_found",
          "Ensaio de proficiência não encontrado",
        );
      }

      // Audit rows are FK-less on purpose — the trail survives the delete.
      await ctx.audit("proficiencyTest", id, { action: "delete" });
    });
    return { message: "Ensaio removido" };
  },
);
