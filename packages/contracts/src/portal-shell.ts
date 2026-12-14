import { z } from "zod";

import { nullableString } from "./common";

export const portalBrandingResponseSchema = z.object({
  name: nullableString,
  logo: nullableString,
});
export type PortalBrandingResponse = z.infer<
  typeof portalBrandingResponseSchema
>;

export const portalAccessesResponseSchema = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
    kind: z.enum(["unit", "group"]),
    labOrganizationId: z.string(),
    labName: z.string(),
    labLogo: nullableString,
    labTimeZone: z.string(),
    active: z.boolean(),
  }),
);
export type PortalAccessesResponse = z.infer<
  typeof portalAccessesResponseSchema
>;

export const portalSetActiveAccessRequestSchema = z.object({
  accessId: z.number().int().positive(),
});
