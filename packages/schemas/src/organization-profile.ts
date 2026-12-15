import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { isValidCnpj } from "@calibra-facil/shared/cnpj";
import {
  ACCREDITATION_BODY_NAME_MAX_LENGTH,
  ACCREDITATION_NUMBER_MAX_LENGTH,
  accreditationNumberProblem,
  isAccreditationBodyCode,
  type AccreditationBodyCode,
} from "@calibra-facil/shared/accreditation";
import { isSupportedTimeZone } from "@calibra-facil/shared/calendar-date";
import {
  CountryCodeSchema,
  CountryModuleSchema,
  PartyIdentifiersInputSchema,
} from "./parties";

const profileText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null));

const validEmail = z.email();

function isWebsite(value: string): boolean {
  try {
    const url = new URL(
      /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`,
    );
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname.includes(".")
    );
  } catch {
    return false;
  }
}

const accreditationBodyCode = z
  .string()
  .trim()
  .nullish()
  .refine(
    (value) => !value || isAccreditationBodyCode(value),
    uiText("Organismo de acreditação desconhecido"),
  )
  .transform((value): AccreditationBodyCode | null | undefined =>
    value === undefined
      ? undefined
      : value && isAccreditationBodyCode(value)
        ? value
        : null,
  );

const profileInstant = z
  .string()
  .trim()
  .nullish()
  .refine(
    (value) => !value || !Number.isNaN(new Date(value).getTime()),
    uiText("Data inválida"),
  )
  .transform((value) => (value === undefined ? undefined : value || null));

export const UpdateOrganizationProfileSchema = z
  .object({
    cnpj: profileText(32).refine(
      (value) => !value || isValidCnpj(value),
      uiText("CNPJ inválido"),
    ),
    accreditationNumber: profileText(ACCREDITATION_NUMBER_MAX_LENGTH).refine(
      (value) => !value || accreditationNumberProblem(value) === null,
      uiText(
        "O número de acreditação aceita letras, números, espaços e os separadores . , - / ( ) # :",
      ),
    ),
    accreditationBodyCode,
    accreditationBody: profileText(ACCREDITATION_BODY_NAME_MAX_LENGTH),
    accreditationActive: z.boolean().optional(),
    accreditationValidFrom: profileInstant,
    accreditationValidUntil: profileInstant,
    permissionariaAuthorizationNumber: profileText(64),
    permissionariaAuthorizationState: profileText(2),
    street: profileText(200),
    number: profileText(32),
    complement: profileText(120),
    neighbourhood: profileText(120),
    city: profileText(120),
    state: profileText(64),
    cep: profileText(16),
    country: CountryCodeSchema.optional(),
    confirmCountry: z.boolean().optional(),
    postalCode: profileText(16),
    subdivision: profileText(16),
    locality: profileText(120),
    cityCode: profileText(16),
    unitDetail: profileText(64),
    identifiers: PartyIdentifiersInputSchema.optional(),
    enabledModules: z.array(CountryModuleSchema).max(10).optional(),
    phone: profileText(40),
    email: profileText(254).refine(
      (value) => !value || validEmail.safeParse(value).success,
      uiText("E-mail inválido"),
    ),
    website: profileText(254).refine(
      (value) => !value || isWebsite(value),
      uiText("Endereço do site inválido"),
    ),
    technicalManagerName: profileText(160),
    technicalManagerTitle: profileText(160),
    timeZone: z
      .string()
      .trim()
      .refine(isSupportedTimeZone, uiText("Fuso horário inválido"))
      .optional(),
    paperSize: z.enum(["A4", "Letter"]).nullish(),
  })
  .refine(
    (value) =>
      !value.accreditationValidFrom ||
      !value.accreditationValidUntil ||
      new Date(value.accreditationValidFrom).getTime() <=
        new Date(value.accreditationValidUntil).getTime(),
    {
      message: uiText("O início da vigência não pode ser posterior ao fim"),
      path: ["accreditationValidUntil"],
    },
  );
