import { db } from "@calibra-facil/db";
import { customer, portalUser } from "@calibra-facil/db/schema";
import {
  customerEmailLocale,
  firstEmailLocale,
  storedEmailLocale,
  type EmailLocale,
} from "@calibra-facil/email";
import { eq } from "drizzle-orm";
import { labEmailSettingsOf } from "./delivery";
import { inOrg } from "./lab-scope";

export async function customerRecipientLocale(input: {
  organizationId: string;
  customerId: number | null;
  email: string | null | undefined;
}): Promise<EmailLocale> {
  const email = input.email?.trim().toLowerCase();
  const [portal] = email
    ? await db
        .select({ locale: portalUser.locale })
        .from(portalUser)
        .where(eq(portalUser.email, email))
        .limit(1)
    : [];
  const lab = await labEmailSettingsOf(input.organizationId);
  const customerId = input.customerId;
  const [customerRow] =
    customerId === null
      ? []
      : await inOrg(input.organizationId, (o) =>
          o
            .select({ certificateLanguage: customer.certificateLanguage })
            .from(customer)
            .where(eq(customer.id, customerId))
            .limit(1),
        );
  return firstEmailLocale(
    storedEmailLocale(portal?.locale),
    customerEmailLocale({
      customerCertificateLanguage: customerRow?.certificateLanguage,
      ...lab.language,
    }),
  );
}
