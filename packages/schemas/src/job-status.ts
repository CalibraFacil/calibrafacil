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
  DRAFT: { label: uiText("Rascunho"), tone: "neutral", glyph: "planned" },
  IN_PROGRESS: {
    label: uiText("Em execução"),
    tone: "info",
    glyph: "progress",
  },
  REVIEW: { label: uiText("Em revisão"), tone: "warning", glyph: "review" },
  GENERATING_PDF: {
    label: uiText("Gerando PDF"),
    tone: "info",
    glyph: "waiting",
  },
  RENDER_FAILED: {
    label: uiText("Falha na emissão"),
    tone: "critical",
    glyph: "failed",
  },
  APPROVED: { label: uiText("Aprovada"), tone: "ok", glyph: "done" },
  REJECTED: { label: uiText("Devolvida"), tone: "critical", glyph: "returned" },
  CANCELED: { label: uiText("Cancelada"), tone: "neutral", glyph: "canceled" },
  SUPERSEDED: { label: uiText("Retificada"), tone: "neutral", glyph: "done" },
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
