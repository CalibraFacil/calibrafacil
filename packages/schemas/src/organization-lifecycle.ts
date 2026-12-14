import { z } from "zod";

export const SOFT_DELETE_REASON_MIN_LENGTH = 10;
const SOFT_DELETE_REASON_MAX_LENGTH = 500;

export const SoftDeleteOrganizationSchema = z.object({
  confirmName: z.string().trim().min(1).max(200),
  reason: z
    .string()
    .trim()
    .min(SOFT_DELETE_REASON_MIN_LENGTH)
    .max(SOFT_DELETE_REASON_MAX_LENGTH),
});

export type SoftDeleteOrganizationInput = z.infer<
  typeof SoftDeleteOrganizationSchema
>;

export function confirmationMatchesOrganizationName(
  confirmation: string,
  organizationName: string,
): boolean {
  return confirmation.trim() === organizationName.trim();
}
