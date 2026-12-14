import { createRouter } from "../../../server/router";
import { magicLinkVerificationIdentifier } from "@calibra-facil/auth/surfaces";
import { listPortalAccesses } from "../../../lib/portal-access";
import {
  findLiveVerificationValue,
  findPortalUserByExactEmail,
  findUserByExactEmail,
  findUserPrimaryOrganization,
} from "../identity";

export const magicLinkRouter = createRouter().get("/preview", async (c) => {
  const token = c.req.query("token");
  if (!token || token.length < 16) {
    return c.json({ found: false });
  }

  const surface = c.req.query("surface") === "portal" ? "portal" : "lab";

  const value = await findLiveVerificationValue(
    surface,
    magicLinkVerificationIdentifier(token),
  );
  if (value === null) {
    return c.json({ found: false });
  }

  const email = parseTokenEmail(value);
  if (!email) {
    return c.json({ found: false });
  }

  if (surface === "portal") {
    const person = await findPortalUserByExactEmail(email);
    if (!person) {
      return c.json({ found: false });
    }
    const [access] = await listPortalAccesses({
      portalUserId: person.id,
      labScope: null,
    });
    return c.json({
      found: true,
      name: person.name,
      email: person.email,
      image: person.image,
      organizationName: access?.name ?? null,
      organizationLogo: access?.labLogo ?? null,
    });
  }

  const account = await findUserByExactEmail(email);
  if (!account) {
    return c.json({ found: false });
  }

  const org = await findUserPrimaryOrganization(account.id, "LAB");

  return c.json({
    found: true,
    name: account.name,
    email: account.email,
    image: account.image,
    organizationName: org?.name ?? null,
    organizationLogo: org?.logo ?? null,
  });
});

function parseTokenEmail(value: string): string | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "email" in parsed &&
      typeof parsed.email === "string"
    ) {
      return parsed.email;
    }
  } catch {}
  return null;
}
