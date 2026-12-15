import { z } from "zod";

import { nullableString } from "./common";

export const portalBrandingResponseSchema = z.object({
  name: nullableString,
  logo: nullableString,
});
export type PortalBrandingResponse = z.infer<
  typeof portalBrandingResponseSchema
>;

export const portalPrivacyResponseSchema = z.object({
  labName: nullableString,
  officer: z
    .object({
      name: nullableString,
      title: nullableString,
      email: nullableString,
      phone: nullableString,
    })
    .nullable(),
  notice: nullableString,
  noticeUpdatedAt: nullableString,
});
export type PortalPrivacyResponse = z.infer<typeof portalPrivacyResponseSchema>;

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
