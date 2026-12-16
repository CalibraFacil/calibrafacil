import { SCOPE_VERDICTS } from "@calibra-facil/shared/scope-verdict";
import { SUBJECT_IDENTIFIER_SCHEMES } from "@calibra-facil/shared/subject-identifier";
import { z } from "zod";

export const nullableString = z.string().nullable();
export const nullableNumber = z.number().nullable();

export const scopeVerdictSchema = z.enum(SCOPE_VERDICTS);

export const subjectIdentifierSchema = z.object({
  scheme: z.enum(SUBJECT_IDENTIFIER_SCHEMES),
  value: z.string(),
  country: nullableString,
});

export const jsonRecordSchema = z.record(z.string(), z.unknown());

export const paginationSchema = z.object({
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  totalPages: z.number(),
});

export const unitContextSchema = z.object({
  unitId: z.number().nullable(),
  unitName: nullableString,
});
