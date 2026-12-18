import { getSystemDb } from "@calibra-facil/db";
import { organization, portalUser, user } from "@calibra-facil/db/schema";
import {
  acceptLanguageLocale,
  labEmailLocale,
  storedEmailLocale,
  type EmailLocale,
  type LabLanguageSignals,
} from "@calibra-facil/email";
import { eq } from "drizzle-orm";
import { toRecord } from "@calibra-facil/shared/record";

function headerOf(ctx: unknown, name: string): string | null {
  const record = toRecord(ctx);
  const headers = record.headers ?? toRecord(record.request).headers;
  return headers instanceof Headers ? headers.get(name) : null;
}

export function requestEmailLocale(ctx: unknown): EmailLocale | null {
  return acceptLanguageLocale(headerOf(ctx, "accept-language"));
}

export async function labUserEmailLocale(
  email: string,
): Promise<EmailLocale | null> {
  const [row] = await getSystemDb()
    .select({ locale: user.locale })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);
  return storedEmailLocale(row?.locale);
}

export async function portalUserEmailLocale(
  email: string,
): Promise<EmailLocale | null> {
  const [row] = await getSystemDb()
    .select({ locale: portalUser.locale })
    .from(portalUser)
    .where(eq(portalUser.email, email))
    .limit(1);
  return storedEmailLocale(row?.locale);
}

export async function laboratoryLanguage(
  organizationId: string,
): Promise<LabLanguageSignals> {
  const [row] = await getSystemDb()
    .select({
      certificateLanguage: organization.certificateLanguage,
      country: organization.country,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return {
    labCertificateLanguage: row?.certificateLanguage,
    labCountry: row?.country,
  };
}

export async function laboratoryEmailLocale(
  organizationId: string,
): Promise<EmailLocale> {
  return labEmailLocale(await laboratoryLanguage(organizationId));
}

export async function rememberUserLocale(
  surface: "lab" | "portal",
  userId: string,
  ctx: unknown,
): Promise<void> {
  const locale = requestEmailLocale(ctx);
  if (!locale) return;
  if (surface === "lab") {
    await getSystemDb().update(user).set({ locale }).where(eq(user.id, userId));
    return;
  }
  await getSystemDb()
    .update(portalUser)
    .set({ locale })
    .where(eq(portalUser.id, userId));
}
