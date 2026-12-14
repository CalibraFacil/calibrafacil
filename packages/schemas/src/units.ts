import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { isValidCnpj, normalizeCnpj } from "@calibra-facil/shared/cnpj";
import { CountryCodeSchema, PartyIdentifiersInputSchema } from "./parties";

export const CreateUnitSchema = z.object({
  name: z.string().trim().min(2, uiText("Nome da unidade é obrigatório")),
});

const bodyText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullable()
    .optional();

export const CalibratingBodySchema = z.object({
  legalName: bodyText(200),
  cnpj: bodyText(32)
    .refine((value) => !value || isValidCnpj(value), {
      message: uiText("CNPJ inválido"),
    })
    .transform((value) => (value ? normalizeCnpj(value) : value)),
  street: bodyText(200),
  number: bodyText(30),
  complement: bodyText(120),
  neighbourhood: bodyText(120),
  city: bodyText(120),
  state: bodyText(2),
  cep: bodyText(20),
  country: CountryCodeSchema.nullable().optional(),
  postalCode: bodyText(16),
  subdivision: bodyText(16),
  locality: bodyText(120),
  cityCode: bodyText(16),
  unitDetail: bodyText(64),
  identifiers: PartyIdentifiersInputSchema.optional(),
});

export const UpdateUnitSchema = z.object({
  name: z.string().trim().min(2).optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
  calibratingBody: CalibratingBodySchema.optional(),
});

export const UnitAssignmentRoleSchema = z.enum([
  "member",
  "technician",
  "unit_admin",
]);

export const UpdateAssignmentsSchema = z.object({
  assignments: z.array(
    z.object({
      unitId: z.coerce.number().int().positive(),
      role: UnitAssignmentRoleSchema,
    }),
  ),
});

export const UpdateMemberRoleSchema = z.object({
  role: z.enum(["member", "operator", "technician", "admin"]),
});
