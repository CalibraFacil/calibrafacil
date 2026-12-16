import { createRouter } from "../../../server/router";
import { magicLinkVerificationIdentifier } from "@calibra-facil/auth/surfaces";
import { listPortalAccesses } from "../../../lib/portal-access";
import {
  findLiveVerificationValue,
  findPendingPortalInvitationTarget,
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
    const company = await portalPreviewCompany({
      portalUserId: person.id,
      email,
      invitationId: c.req.query("invitation"),
    });
    return c.json({
      found: true,
      name: person.name,
      email: person.email,
      image: person.image,
      organizationName: company?.name ?? null,
      organizationLogo: company?.logo ?? null,
    });
  }

  const account = await findUserByExactEmail(email);
  if (!account) {
    return c.json({ found: false });
  }

  const org = await findUserPrimaryOrganization(account.id);

  return c.json({
    found: true,
    name: account.name,
    email: account.email,
    image: account.image,
    organizationName: org?.name ?? null,
    organizationLogo: org?.logo ?? null,
  });
});

async function portalPreviewCompany(params: {
  portalUserId: string;
  email: string;
  invitationId: string | undefined;
}): Promise<{ name: string; logo: string | null } | null> {
  if (params.invitationId) {
    return findPendingPortalInvitationTarget({
      invitationId: params.invitationId,
      email: params.email,
    });
  }
  const [access] = await listPortalAccesses({
    portalUserId: params.portalUserId,
    labScope: null,
  });
  return access ? { name: access.name, logo: access.labLogo } : null;
}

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
