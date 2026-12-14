import { JOB_TRANSITIONS, type JobStatus } from "@calibra-facil/schemas";

export const JOB_TRANSITIONS_SQL_BEGIN =
  "-- BEGIN generated: calibra_calibration_job_status_guard";
export const JOB_TRANSITIONS_SQL_END =
  "-- END generated: calibra_calibration_job_status_guard";

const JOB_TRANSITION_SQLSTATE = "CF001";

const JOB_STATUS_REPAIR_SETTING = "calibra.allow_status_repair";

type StatusPair = readonly [from: JobStatus, to: JobStatus];

export function allowedStatusPairs(): StatusPair[] {
  const seen = new Set<string>();
  const pairs: StatusPair[] = [];
  for (const { from, to } of JOB_TRANSITIONS) {
    if (from === null || from === to) continue;
    const key = `${from}>${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push([from, to]);
  }
  return pairs;
}

export function creationStatuses(): JobStatus[] {
  const statuses: JobStatus[] = [];
  for (const { from, to } of JOB_TRANSITIONS) {
    if (from === null && !statuses.includes(to)) statuses.push(to);
  }
  return statuses;
}

function literal(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

export function jobTransitionsSqlBlock(): string {
  const pairs = allowedStatusPairs()
    .map(([from, to]) => `    (${literal(from)}, ${literal(to)})`)
    .join(",\n");
  const creation = creationStatuses().map(literal).join(", ");
  return `${JOB_TRANSITIONS_SQL_BEGIN}
CREATE OR REPLACE FUNCTION calibra_calibration_job_status_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF calibra_history_rewrite_allowed()
     OR (calibra_session_is_owner()
         AND coalesce(current_setting('${JOB_STATUS_REPAIR_SETTING}', true), '') = 'on') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status IN (${creation}) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal job creation status %', NEW.status
      USING ERRCODE = '${JOB_TRANSITION_SQLSTATE}',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A calibration job is created in DRAFT and walks the state machine.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
${pairs}
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal job transition % -> %', OLD.status, NEW.status
    USING ERRCODE = '${JOB_TRANSITION_SQLSTATE}',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the job with the lifecycle commands (packages/schemas job-transitions.ts); an audited repair sets ${JOB_STATUS_REPAIR_SETTING} = on for one transaction.';
END
$$;
${JOB_TRANSITIONS_SQL_END}`;
}

export const JOB_STATUS_TRIGGER_SQL = `DROP TRIGGER IF EXISTS calibration_job_status_transition_guard ON public.calibration_job;
CREATE TRIGGER calibration_job_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.calibration_job
  FOR EACH ROW EXECUTE FUNCTION calibra_calibration_job_status_guard();`;
