import { SCOPE_VERDICTS } from "@calibra-facil/shared/accreditation";
import { z } from "zod";

export const nullableString = z.string().nullable();
export const nullableNumber = z.number().nullable();

export const scopeVerdictSchema = z.enum(SCOPE_VERDICTS);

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
