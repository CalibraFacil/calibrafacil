import type { Address } from "@calibra-facil/shared/address";
import type { PostalAddress } from "@calibra-facil/shared/country/types";
import { z } from "zod";
import { CountryCodeSchema } from "./parties";

export const AddressSchema = z.object({
  cep: z.string().optional(),
  number: z.string().optional(),
  street: z.string().optional(),
  complement: z.string().optional(),
  neighbourhood: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: CountryCodeSchema.optional(),
  unit: z.string().max(64).optional(),
  locality: z.string().max(120).optional(),
  cityCode: z.string().max(16).optional(),
  subdivision: z.string().max(16).optional(),
  postalCode: z.string().max(16).optional(),
  addressLanguage: z.enum(["nl", "fr", "de"]).optional(),
}) satisfies z.ZodType<Address & PostalAddress>;
