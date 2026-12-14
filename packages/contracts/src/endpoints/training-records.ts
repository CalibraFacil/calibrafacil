import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  CreateTrainingRecordSchema,
  ListTrainingRecordsQuerySchema,
  TrainingTypeSchema,
} from "@calibra-facil/schemas";
import { TRAINING_STATUSES } from "@calibra-facil/schemas/machines";

import { nullableNumber, nullableString, paginationSchema } from "../common";
import { endpoint, type EndpointGroup } from "./define";

const trainingTypeSchema = TrainingTypeSchema;
export type TrainingType = z.infer<typeof trainingTypeSchema>;

const trainingStatusSchema = z.enum(TRAINING_STATUSES);

export const trainingRecordRowSchema = z.object({
  id: z.number(),
  organizationId: z.string(),
  userId: nullableString,
  competenceId: nullableNumber,
  title: z.string(),
  type: trainingTypeSchema,
  status: trainingStatusSchema,
  provider: nullableString,
  description: nullableString,
  startDate: z.string(),
  endDate: nullableString,
  hoursCompleted: nullableNumber,
  certificateR2Key: nullableString,
  certificateFileName: nullableString,
  score: nullableNumber,
  passingScore: nullableNumber,
  passed: z.boolean().nullable(),
  createdBy: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: nullableString,
});
export type TrainingRecordRow = z.infer<typeof trainingRecordRowSchema>;

const trainingRecordListItemSchema = z.object({
  id: z.number(),
  userId: nullableString,
  userName: z.string(),
  competenceId: nullableNumber,
  title: z.string(),
  type: trainingTypeSchema,
  status: trainingStatusSchema,
  provider: nullableString,
  startDate: z.string(),
  endDate: nullableString,
  hoursCompleted: nullableNumber,
  score: nullableNumber,
  passingScore: nullableNumber,
  passed: z.boolean().nullable(),
  createdAt: z.string(),
});
export type TrainingRecordListItem = z.infer<
  typeof trainingRecordListItemSchema
>;

export const trainingRecordsListResponseSchema = z.object({
  data: z.array(trainingRecordListItemSchema),
  pagination: paginationSchema,
});
export type TrainingRecordsListResponse = z.infer<
  typeof trainingRecordsListResponseSchema
>;

const DESKTOP_LABEL = "Registros de treinamento";

export const trainingRecordEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/training-records",
    query: ListTrainingRecordsQuerySchema,
    response: trainingRecordsListResponseSchema,
    failure: uiText("Falha ao carregar treinamentos"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/training-records",
    body: CreateTrainingRecordSchema,
    response: trainingRecordRowSchema,
    status: 201,
    failure: uiText("Erro ao criar registro de treinamento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["create"] },
  }),
} as const satisfies EndpointGroup;
