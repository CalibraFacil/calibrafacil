import { uiText } from "@calibra-facil/shared/ui-text";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { z } from "zod";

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

export const OPEN_JOB_STATUSES = [
  "DRAFT",
  "IN_PROGRESS",
  "REVIEW",
] as const satisfies readonly JobStatus[];

export const IN_FLIGHT_JOB_STATUSES = [
  ...OPEN_JOB_STATUSES,
  "GENERATING_PDF",
  "RENDER_FAILED",
] as const satisfies readonly JobStatus[];

export const CERTIFICATE_ISSUED_JOB_STATUSES = [
  "APPROVED",
  "SUPERSEDED",
] as const satisfies readonly JobStatus[];
