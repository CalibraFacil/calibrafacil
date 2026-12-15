import {
  X509Certificate,
  constants,
  createCipheriv,
  createHash,
  publicEncrypt,
  randomBytes,
  type KeyObject,
} from "node:crypto";
import { ksefVerificationUrl } from "@calibra-facil/shared/clearance";
import type { KsefConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import {
  arrayField,
  dateField,
  providerRequest,
  recordField,
  requireSecret,
  stringField,
  type ProviderErrorReading,
} from "../http";
import {
  DeliveryError,
  NO_CHANGE,
  type DeliveryAdapter,
  type DeliveryContext,
  type OutgoingDocument,
  type RemoteStatus,
  type SendResult,
} from "../types";
import { FA3_FORM_CODE } from "./fa3";

const KSEF_BASE_URLS = {
  sandbox: "https://api-demo.ksef.mf.gov.pl/v2",
  production: "https://api.ksef.mf.gov.pl/v2",
} as const;

type Context = DeliveryContext<KsefConnectionConfig>;

const AUTH_POLL_ATTEMPTS = 10;
const AUTH_POLL_MS = 1_000;

export const KSEF_INVOICE_STATUS_TEXT: Readonly<Record<string, string>> = {
  "100": "Faktura przyjęta do dalszego przetwarzania",
  "150": "Trwa przetwarzanie",
  "200": "Sukces",
  "405": "Przetwarzanie anulowane z powodu błędu sesji",
  "410": "Nieprawidłowy zakres uprawnień",
  "415": "Brak możliwości wysyłania faktury z załącznikiem",
  "430": "Błąd weryfikacji pliku faktury",
  "435": "Błąd odszyfrowania pliku",
  "440": "Duplikat faktury",
  "450": "Błąd weryfikacji semantyki dokumentu faktury",
  "500": "Nieznany błąd",
  "550": "Operacja została anulowana przez system",
};

function readKsefError(json: unknown): ProviderErrorReading {
  const [problem] = arrayField(json, "errors");
  if (problem) {
    const details = arrayField(problem, "details")
      .filter((entry) => typeof entry === "string")
      .join(" ");
    const description = stringField(problem, "description");
    return {
      providerCode: stringField(problem, "code"),
      message: [description, details].filter(Boolean).join(" — ") || null,
    };
  }
  const exception = recordField(json, "exception");
  const [detail] = arrayField(exception, "exceptionDetailList");
  if (detail) {
    const details = arrayField(detail, "details")
      .filter((entry) => typeof entry === "string")
      .join(" ");
    return {
      providerCode: stringField(detail, "exceptionCode"),
      message:
        [stringField(detail, "exceptionDescription"), details]
          .filter(Boolean)
          .join(" — ") || null,
    };
  }
  return {
    providerCode: null,
    message: stringField(json, "detail") ?? stringField(json, "title"),
  };
}

function base(context: Context): string {
  return KSEF_BASE_URLS[context.environment];
}

async function call(
  context: Context,
  path: string,
  init: RequestInit & { bearer?: string },
  options: { allow?: readonly number[] } = {},
) {
  const headers = new Headers(init.headers);
  headers.set("x-error-format", "problem-details");
  if (init.bearer) headers.set("authorization", `Bearer ${init.bearer}`);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  return providerRequest(
    context.fetch,
    `${base(context)}${path}`,
    { ...init, headers },
    readKsefError,
    options,
  );
}

type PublicKeys = { token: KeyObject; symmetric: KeyObject };

async function publicKeys(context: Context): Promise<PublicKeys> {
  const response = await call(context, "/security/public-key-certificates", {
    method: "GET",
  });
  const entries = Array.isArray(response.json) ? response.json : [];
  const now = (context.now ?? (() => new Date()))().getTime();
  const pick = (usage: string): KeyObject => {
    const entry = entries.find((candidate) => {
      const usages = arrayField(candidate, "usage");
      const validTo = dateField(candidate, "validTo");
      return usages.includes(usage) && (!validTo || validTo.getTime() > now);
    });
    const certificate = stringField(entry, "certificate");
    if (!certificate) {
      throw new DeliveryError({
        code: "unknown",
        message: `KSeF published no public key for ${usage}.`,
      });
    }
    return new X509Certificate(Buffer.from(certificate, "base64")).publicKey;
  };
  return {
    token: pick("KsefTokenEncryption"),
    symmetric: pick("SymmetricKeyEncryption"),
  };
}

function oaep(key: KeyObject, data: Uint8Array): string {
  return publicEncrypt(
    { key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    data,
  ).toString("base64");
}

function wait(context: Context, ms: number): Promise<void> {
  if (context.sleep) return context.sleep(ms);
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type KsefSession = { accessToken: string; keys: PublicKeys };

async function authenticate(context: Context): Promise<KsefSession> {
  const token = requireSecret(context.secret);
  const challenge = await call(context, "/auth/challenge", {
    method: "POST",
    body: "{}",
  });
  const challengeValue = stringField(challenge.json, "challenge");
  const timestampMs = stringField(challenge.json, "timestampMs");
  if (!challengeValue || !timestampMs) {
    throw new DeliveryError({
      code: "unknown",
      message: "KSeF answered the challenge without a challenge.",
    });
  }
  const keys = await publicKeys(context);
  const started = await call(context, "/auth/ksef-token", {
    method: "POST",
    body: JSON.stringify({
      challenge: challengeValue,
      contextIdentifier: { type: "Nip", value: context.config.nip },
      encryptedToken: oaep(
        keys.token,
        new TextEncoder().encode(`${token.trim()}|${timestampMs}`),
      ),
    }),
  });
  const reference = stringField(started.json, "referenceNumber");
  const operationToken = stringField(
    recordField(started.json, "authenticationToken"),
    "token",
  );
  if (!reference || !operationToken) {
    throw new DeliveryError({
      code: "unknown",
      message: "KSeF started no authentication operation.",
    });
  }
  for (let attempt = 0; attempt < AUTH_POLL_ATTEMPTS; attempt += 1) {
    const progress = await call(context, `/auth/${reference}`, {
      method: "GET",
      bearer: operationToken,
    });
    const info = recordField(progress.json, "status");
    const code = stringField(info, "code");
    if (code === "200") {
      const redeemed = await call(context, "/auth/token/redeem", {
        method: "POST",
        bearer: operationToken,
      });
      const accessToken = stringField(
        recordField(redeemed.json, "accessToken"),
        "token",
      );
      if (!accessToken) {
        throw new DeliveryError({
          code: "unknown",
          message: "KSeF redeemed no access token.",
        });
      }
      return { accessToken, keys };
    }
    if (code && code !== "100") {
      const details = arrayField(info, "details")
        .filter((entry) => typeof entry === "string")
        .join(" ");
      throw new DeliveryError({
        code:
          code === "500" || code === "550"
            ? "provider_unavailable"
            : "credentials_rejected",
        providerCode: `KSeF ${code}`,
        message:
          [stringField(info, "description"), details]
            .filter(Boolean)
            .join(" — ") || `Authentication ended with ${code}.`,
      });
    }
    await wait(context, AUTH_POLL_MS);
  }
  throw new DeliveryError({
    code: "provider_unavailable",
    providerCode: "KSeF 100",
    message: "KSeF is still verifying the authentication.",
  });
}

function sha256Base64(data: Uint8Array): string {
  return createHash("sha256").update(data).digest("base64");
}

function issueDateOf(xml: string): string | null {
  return /<P_1>(\d{4}-\d{2}-\d{2})<\/P_1>/.exec(xml)?.[1] ?? null;
}

function splitReference(
  reference: string,
): { session: string; invoice: string } | null {
  const [session, invoice] = reference.split("/");
  return session && invoice ? { session, invoice } : null;
}

async function send(
  context: Context,
  document: OutgoingDocument,
): Promise<SendResult> {
  const session = await authenticate(context);
  const key = randomBytes(32);
  const iv = randomBytes(16);
  const opened = await call(context, "/sessions/online", {
    method: "POST",
    bearer: session.accessToken,
    body: JSON.stringify({
      formCode: FA3_FORM_CODE,
      encryption: {
        encryptedSymmetricKey: oaep(session.keys.symmetric, key),
        initializationVector: iv.toString("base64"),
      },
    }),
  });
  const sessionReference = stringField(opened.json, "referenceNumber");
  if (!sessionReference) {
    throw new DeliveryError({
      code: "unknown",
      message: "KSeF opened no session.",
    });
  }
  const invoice = new TextEncoder().encode(document.payload);
  const cipher = createCipheriv("aes-256-cbc", key, iv);
  const encrypted = Buffer.concat([cipher.update(invoice), cipher.final()]);
  const invoiceHash = sha256Base64(invoice);
  const sent = await call(
    context,
    `/sessions/online/${sessionReference}/invoices`,
    {
      method: "POST",
      bearer: session.accessToken,
      body: JSON.stringify({
        invoiceHash,
        invoiceSize: invoice.byteLength,
        encryptedInvoiceHash: sha256Base64(encrypted),
        encryptedInvoiceSize: encrypted.byteLength,
        encryptedInvoiceContent: encrypted.toString("base64"),
        offlineMode: false,
      }),
    },
  );
  const invoiceReference = stringField(sent.json, "referenceNumber");
  if (!invoiceReference) {
    throw new DeliveryError({
      code: "unknown",
      message: "KSeF accepted the invoice without a reference number.",
    });
  }
  await call(context, `/sessions/online/${sessionReference}/close`, {
    method: "POST",
    bearer: session.accessToken,
  }).catch(() => null);
  const issueDate = issueDateOf(document.payload);
  return {
    reference: `${sessionReference}/${invoiceReference}`,
    status: "SUBMITTED",
    providerStatus: KSEF_INVOICE_STATUS_TEXT["100"] ?? null,
    payloadAsSent: document.payload,
    clearance: {
      number: null,
      at: null,
      receipt: null,
      verificationUrl: issueDate
        ? ksefVerificationUrl({
            environment: context.environment,
            sellerNip: context.config.nip,
            issueDate,
            sha256Base64: invoiceHash,
          })
        : null,
    },
  };
}

async function status(
  context: Context,
  reference: string,
): Promise<RemoteStatus> {
  const parts = splitReference(reference);
  if (!parts) {
    throw new DeliveryError({
      code: "not_found",
      message: "The KSeF reference has no session.",
    });
  }
  const session = await authenticate(context);
  const response = await call(
    context,
    `/sessions/${parts.session}/invoices/${parts.invoice}`,
    { method: "GET", bearer: session.accessToken },
  );
  const info = recordField(response.json, "status");
  const code = stringField(info, "code") ?? "";
  const description =
    stringField(info, "description") ?? KSEF_INVOICE_STATUS_TEXT[code] ?? code;
  const details = arrayField(info, "details")
    .filter((entry) => typeof entry === "string")
    .join(" ");
  if (code === "100" || code === "150") {
    return {
      ...NO_CHANGE,
      providerStatus: description,
      providerStatusCode: code,
    };
  }
  if (code === "200") {
    const ksefNumber = stringField(response.json, "ksefNumber");
    const upo = await call(
      context,
      `/sessions/${parts.session}/invoices/${parts.invoice}/upo`,
      {
        method: "GET",
        bearer: session.accessToken,
        headers: { accept: "application/xml" },
      },
    );
    const at =
      dateField(response.json, "acquisitionDate") ??
      dateField(response.json, "invoicingDate");
    return {
      status: "CLEARED",
      providerStatus: description,
      providerStatusCode: code,
      reason: null,
      at,
      clearance: {
        number: ksefNumber,
        at,
        receipt: upo.text || null,
        verificationUrl: null,
      },
    };
  }
  if (code === "440") {
    const extensions = recordField(info, "extensions");
    const original = stringField(extensions, "originalKsefNumber");
    if (original) {
      return {
        status: "CLEARED",
        providerStatus: description,
        providerStatusCode: code,
        reason: details || null,
        at: null,
        clearance: {
          number: original,
          at: null,
          receipt: null,
          verificationUrl: null,
        },
      };
    }
  }
  return {
    status: "FAILED",
    providerStatus: description,
    providerStatusCode: `KSeF ${code}`,
    reason: [description, details].filter(Boolean).join(" — "),
    at: null,
  };
}

export const ksefAdapter: DeliveryAdapter<KsefConnectionConfig> = {
  provider: "ksef",
  async verify(context) {
    await authenticate(context);
    return { accountName: `NIP ${context.config.nip}` };
  },
  lookup: () => Promise.resolve(null),
  send,
  status: (context, reference) => status(context, reference),
  lifecycle: () => Promise.resolve(null),
};
