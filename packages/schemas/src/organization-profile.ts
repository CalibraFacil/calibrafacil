import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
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

export const UpdateOrganizationProfileSchema = z.object({
  street: profileText(200),
  number: profileText(32),
  complement: profileText(120),
  city: profileText(120),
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
});
