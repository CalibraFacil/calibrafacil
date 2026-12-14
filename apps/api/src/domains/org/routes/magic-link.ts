import { createRouter } from "../../../server/router";
import { magicLinkVerificationIdentifier } from "@calibra-facil/auth/surfaces";
import {
  findLiveVerificationValue,
  findUserByExactEmail,
  findUserPrimaryOrganization,
} from "../identity";

export const magicLinkRouter = createRouter().get("/preview", async (c) => {
  const token = c.req.query("token");
  if (!token || token.length < 16) {
    return c.json({ found: false });
  }

  const surface = c.req.query("surface") === "portal" ? "portal" : "lab";
  const organizationType = surface === "portal" ? "CLIENT" : "LAB";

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

  const account = await findUserByExactEmail(email);
  if (!account) {
    return c.json({ found: false });
  }

  const org = await findUserPrimaryOrganization(account.id, organizationType);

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
