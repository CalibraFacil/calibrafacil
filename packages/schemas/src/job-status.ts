import { uiText } from "@calibra-facil/shared/ui-text";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { z } from "zod";

// Lives in its own module so job-transitions.ts can import it without a cycle
// through index.ts.
export const JobStatusSchema = z.enum([
  "DRAFT",
  "IN_PROGRESS",
  "REVIEW",
  "GENERATING_PDF",
  "RENDER_FAILED",
  "APPROVED",
  "REJECTED",
  "CANCELED",
  "SUPERSEDED",
]);

export type JobStatus = z.infer<typeof JobStatusSchema>;

// One calibração's state: feminine, agreeing with the noun and with the list
// views that name the rows ("Aprovadas", "Devolvidas").
export const JOB_STATUS = defineStatusVocabulary(JobStatusSchema.options, {
  DRAFT: { label: uiText("Rascunho"), tone: "neutral" },
  IN_PROGRESS: { label: uiText("Em execução"), tone: "info" },
  REVIEW: { label: uiText("Em revisão"), tone: "warning" },
  GENERATING_PDF: { label: uiText("Gerando PDF"), tone: "info" },
  RENDER_FAILED: { label: uiText("Falha na emissão"), tone: "critical" },
  APPROVED: { label: uiText("Aprovada"), tone: "ok" },
  REJECTED: { label: uiText("Devolvida"), tone: "critical" },
  CANCELED: { label: uiText("Cancelada"), tone: "neutral" },
  SUPERSEDED: { label: uiText("Retificada"), tone: "neutral" },
});

/** Not yet released: the job can still change before a certificate exists. */
export const OPEN_JOB_STATUSES = [
  "DRAFT",
  "IN_PROGRESS",
  "REVIEW",
] as const satisfies readonly JobStatus[];

/** Still in the laboratory's pipeline (open, or its certificate is being rendered). */
export const IN_FLIGHT_JOB_STATUSES = [
  ...OPEN_JOB_STATUSES,
  "GENERATING_PDF",
  "RENDER_FAILED",
] as const satisfies readonly JobStatus[];

/** A certificate was issued for the job (the current one, or one an amendment replaced). */
export const CERTIFICATE_ISSUED_JOB_STATUSES = [
  "APPROVED",
  "SUPERSEDED",
] as const satisfies readonly JobStatus[];
