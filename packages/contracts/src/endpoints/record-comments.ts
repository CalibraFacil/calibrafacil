import {
  RECORD_COMMENT_MAX_LENGTH,
  RECORD_COMMENT_TYPES,
} from "@calibra-facil/shared/record-comments";
import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, routeId, type EndpointGroup } from "./define";

export const recordCommentTypeSchema = z.enum(RECORD_COMMENT_TYPES);

export const recordCommentSchema = z.object({
  id: z.number(),
  recordType: recordCommentTypeSchema,
  recordId: z.number(),
  body: z.string(),
  author: z.object({ id: z.string(), name: z.string().nullable() }),
  createdAt: z.string(),
});
export type RecordComment = z.infer<typeof recordCommentSchema>;

export const recordCommentsResponseSchema = z.object({
  data: z.array(recordCommentSchema),
});
export type RecordCommentsResponse = z.infer<
  typeof recordCommentsResponseSchema
>;

export const createRecordCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, { error: () => uiText("Escreva o comentário") })
    .max(RECORD_COMMENT_MAX_LENGTH, {
      error: () => uiText("O comentário passou do limite de 4000 caracteres"),
    }),
});
export type CreateRecordCommentInput = z.infer<
  typeof createRecordCommentSchema
>;

export const recordCommentCreatedSchema = z.object({
  comment: recordCommentSchema,
});

const recordParams = z.object({
  recordType: recordCommentTypeSchema,
  recordId: routeId,
});

const DESKTOP_LABEL = "Comentários";

export const recordCommentEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/records/:recordType/:recordId/comments",
    params: recordParams,
    response: recordCommentsResponseSchema,
    failure: uiText("Falha ao carregar os comentários"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  create: endpoint({
    method: "post",
    path: "/api/records/:recordType/:recordId/comments",
    params: recordParams,
    body: createRecordCommentSchema,
    response: recordCommentCreatedSchema,
    status: 201,
    failure: uiText("Não foi possível publicar o comentário"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;
