import { uiText } from "@calibra-facil/shared/ui-text";

export const BACKDATE_REASON_THRESHOLD_DAYS = 7;

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export type ExecutionPerformedAtResolution =
  | {
      ok: true;
      performedAt: Date;
      backdateDays: number;
      backdateReason: string | null;
    }
  | { ok: false; code: "invalid" | "future"; message: string }
  | {
      ok: false;
      code: "reason_required";
      message: string;
      backdateDays: number;
    };

export function resolveExecutionPerformedAt(input: {
  performedAt?: string | null;
  backdateReason?: string | null;
  now?: Date;
}): ExecutionPerformedAtResolution {
  const now = input.now ?? new Date();
  const performedAt = input.performedAt ? new Date(input.performedAt) : now;

  if (Number.isNaN(performedAt.getTime())) {
    return {
      ok: false,
      code: "invalid",
      message: uiText("Data de execução inválida"),
    };
  }

  if (performedAt.getTime() > now.getTime()) {
    return {
      ok: false,
      code: "future",
      message: uiText("A data de execução não pode estar no futuro"),
    };
  }

  const backdateDays = Math.floor(
    (now.getTime() - performedAt.getTime()) / MS_PER_DAY,
  );
  if (backdateDays <= BACKDATE_REASON_THRESHOLD_DAYS) {
    return { ok: true, performedAt, backdateDays, backdateReason: null };
  }

  const backdateReason = input.backdateReason?.trim();
  if (!backdateReason) {
    return {
      ok: false,
      code: "reason_required",
      message: `Motivo obrigatório para lançamentos com mais de ${BACKDATE_REASON_THRESHOLD_DAYS} dias`,
      backdateDays,
    };
  }

  return { ok: true, performedAt, backdateDays, backdateReason };
}
