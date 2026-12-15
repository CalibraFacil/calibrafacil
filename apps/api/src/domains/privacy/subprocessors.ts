import {
  readEmailConfig,
  readRenderingConfig,
  readStorageConfig,
} from "@calibra-facil/config";
import type { Subprocessor } from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { organizationIntegration } from "@calibra-facil/db/schema";
import { ne } from "drizzle-orm";

type ProviderRule = { match: RegExp; provider: string };

const STORAGE_PROVIDERS: readonly ProviderRule[] = [
  { match: /r2\.cloudflarestorage\.com$/, provider: "Cloudflare R2" },
  { match: /amazonaws\.com$/, provider: "Amazon S3" },
  { match: /backblazeb2\.com$/, provider: "Backblaze B2" },
  { match: /digitaloceanspaces\.com$/, provider: "DigitalOcean Spaces" },
  { match: /wasabisys\.com$/, provider: "Wasabi" },
  { match: /storage\.googleapis\.com$/, provider: "Google Cloud Storage" },
];

const EMAIL_PROVIDERS: readonly ProviderRule[] = [
  {
    match: /(^|\.)gmail\.com$|googlemail\.com$|google\.com$/,
    provider: "Google",
  },
  { match: /office365\.com$|outlook\.com$/, provider: "Microsoft" },
  { match: /amazonaws\.com$/, provider: "Amazon SES" },
  { match: /sendgrid\.net$/, provider: "SendGrid" },
  { match: /mailgun\.org$/, provider: "Mailgun" },
  { match: /postmarkapp\.com$/, provider: "Postmark" },
  { match: /resend\.com$/, provider: "Resend" },
  { match: /brevo\.com$|sendinblue\.com$/, provider: "Brevo" },
  { match: /zoho\.(com|eu|in)$/, provider: "Zoho" },
];

const ERP_PROVIDERS: Record<string, string> = {
  conta_azul: "Conta Azul",
  omie: "Omie",
};

export function isPrivateHost(host: string): boolean {
  const name = host.toLowerCase();
  if (!name.includes(".")) return true;
  if (/^(localhost|127\.|10\.|192\.168\.|0\.0\.0\.0)/.test(name)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(name)) return true;
  return /\.(local|internal|lan|home\.arpa)$/.test(name);
}

function hostOf(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname || null;
  } catch {
    return null;
  }
}

function providerFor(
  host: string,
  rules: readonly ProviderRule[],
  fallback: string,
): string {
  return rules.find((rule) => rule.match.test(host))?.provider ?? fallback;
}

export function configuredSubprocessors(
  env?: Record<string, string | undefined>,
): Subprocessor[] {
  const rows: Subprocessor[] = [];
  const storage = readStorageConfig(env);
  const storageHost =
    hostOf(storage.endpoint) ??
    (storage.accountId
      ? `${storage.accountId}.r2.cloudflarestorage.com`
      : null);
  if (storageHost) {
    const selfHosted = isPrivateHost(storageHost);
    rows.push({
      key: "object_storage",
      service: "S3",
      purpose: "object_storage",
      provider: selfHosted
        ? "S3-compatible"
        : providerFor(storageHost, STORAGE_PROVIDERS, storageHost),
      host: storageHost,
      selfHosted,
    });
  }
  const email = readEmailConfig(env).transport;
  if (email?.kind === "smtp") {
    const selfHosted = isPrivateHost(email.host);
    rows.push({
      key: "email",
      service: "SMTP",
      purpose: "email",
      provider: selfHosted
        ? "SMTP"
        : providerFor(email.host, EMAIL_PROVIDERS, email.host),
      host: email.host,
      selfHosted,
    });
  } else if (email?.kind === "resend") {
    rows.push({
      key: "email",
      service: "Resend API",
      purpose: "email",
      provider: "Resend",
      host: "api.resend.com",
      selfHosted: false,
    });
  }
  const gotenbergHost = hostOf(readRenderingConfig(env).gotenbergUrl);
  if (gotenbergHost) {
    rows.push({
      key: "pdf_rendering",
      service: "Gotenberg",
      purpose: "pdf_rendering",
      provider: "Gotenberg",
      host: gotenbergHost,
      selfHosted: isPrivateHost(gotenbergHost),
    });
  }
  return rows;
}

export async function detectSubprocessors(
  o: Pick<OrgDb, "select">,
): Promise<Subprocessor[]> {
  const integrations = await o
    .select({
      id: organizationIntegration.id,
      provider: organizationIntegration.provider,
      name: organizationIntegration.name,
    })
    .from(organizationIntegration)
    .where(ne(organizationIntegration.status, "DISABLED"));
  return [
    ...configuredSubprocessors(),
    ...integrations.map((integration) => ({
      key: `erp:${integration.id}`,
      service: integration.name,
      purpose: "erp" as const,
      provider: ERP_PROVIDERS[integration.provider] ?? integration.name,
      host: null,
      selfHosted: false,
    })),
  ];
}
