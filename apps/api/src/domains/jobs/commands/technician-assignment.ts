import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  member,
  personnelCompetence,
  service,
  user,
} from "@calibra-facil/db/schema";
import { and, count, eq, isNull } from "drizzle-orm";
import { invalid } from "../../../lib/domain-errors";
import { readLabTimeZone } from "../../../lib/lab-time-zone";
import {
  calendarDateKey,
  labCalendarDayKey,
} from "@calibra-facil/shared/calendar-date";
import { isAssignableTechnician } from "../../../lib/tenant-refs";

type Reader = Pick<OrgExecutor, "select">;

export async function findAssignableTechnician(
  params: {
    organizationId: string;
    userId: string;
    unitId: number | null;
  },
  executor: Reader,
): Promise<{ userId: string; name: string } | null> {
  if (!(await isAssignableTechnician(params, executor))) return null;
  const [found] = await executor
    .select({ userId: member.userId, name: user.name })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(
      and(
        eq(member.userId, params.userId),
        eq(member.organizationId, params.organizationId),
      ),
    )
    .limit(1);
  return found ?? null;
}

export function technicianHasCompetence(
  params: {
    organizationId: string;
    technicianId: string | null;
    assetTypeId: number;
    performedAt: Date;
  },
  executor: Reader,
): Promise<boolean> {
  if (!params.technicianId) return Promise.resolve(true);
  const technicianId = params.technicianId;

  return competenceHeld(executor, { ...params, technicianId });
}

async function competenceHeld(
  reader: Reader,
  params: {
    organizationId: string;
    technicianId: string;
    assetTypeId: number;
    performedAt: Date;
  },
): Promise<boolean> {
  const [competenceCount] = await reader
    .select({ total: count() })
    .from(personnelCompetence)
    .where(
      and(
        eq(personnelCompetence.organizationId, params.organizationId),
        isNull(personnelCompetence.deletedAt),
      ),
    );
  if ((competenceCount?.total ?? 0) === 0) return true;

  const [active] = await reader
    .select({
      id: personnelCompetence.id,
      expiresAt: personnelCompetence.expiresAt,
    })
    .from(personnelCompetence)
    .where(
      and(
        eq(personnelCompetence.userId, params.technicianId),
        eq(personnelCompetence.organizationId, params.organizationId),
        eq(personnelCompetence.assetTypeId, params.assetTypeId),
        eq(personnelCompetence.status, "ACTIVE"),
        isNull(personnelCompetence.deletedAt),
      ),
    )
    .limit(1);

  if (!active) return false;
  if (!active.expiresAt) return true;
  const timeZone = await readLabTimeZone(reader, params.organizationId);
  return (
    calendarDateKey(active.expiresAt, timeZone) >=
    labCalendarDayKey(params.performedAt, timeZone)
  );
}

export async function technicianCompetentForJobService(
  params: {
    organizationId: string;
    technicianId: string;
    serviceId: number;
  },
  executor: Reader,
): Promise<boolean> {
  const [jobService] = await executor
    .select({ assetTypeId: service.assetTypeId })
    .from(service)
    .where(
      and(
        eq(service.id, params.serviceId),
        eq(service.organizationId, params.organizationId),
      ),
    )
    .limit(1);
  if (!jobService?.assetTypeId) return true;
  return technicianHasCompetence(
    {
      organizationId: params.organizationId,
      technicianId: params.technicianId,
      assetTypeId: jobService.assetTypeId,
      performedAt: new Date(),
    },
    executor,
  );
}

export function technicianCompetenceMissing() {
  return invalid(
    "technician_competence_missing",
    "Técnico não possui competência ativa para este tipo de instrumento",
  );
}

export function technicianNotFound() {
  return invalid(
    "technician_not_found",
    "Tecnico nao encontrado ou sem permissao",
  );
}
