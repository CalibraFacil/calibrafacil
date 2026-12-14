import { createHash } from "node:crypto";
import { readNfseConfig } from "@calibra-facil/config";
import {
  NfseProviderError,
  compareNoteWithDps,
  createNationalNfseProvider,
  openNfseCredential,
  parseNfseXml,
  type NfseCredential,
  type NfseProvider,
  type NfseProviderMessage,
  type ParsedNfse,
} from "@calibra-facil/nfse";
import type {
  NfseEnvironment,
  NfseIssueBackgroundJobMessage,
} from "@calibra-facil/schemas";
import { ISSUED_BILLING_DOCUMENT_STATUSES } from "@calibra-facil/shared";
import { nfseDocumentKey } from "@calibra-facil/shared/storage-keys";
import {
  openSigningCredential,
  signingKeyringFromEnv,
} from "@calibra-facil/signing";
import { log } from "./log";
import { renderAndStoreDanfse } from "./nfse-danfse.js";
import { withOrgSession, type OrgSession } from "./pdf-render.js";
import {
  isFinalDelivery,
  type DeliveryAttempt,
  type Env,
} from "./runtime-types.js";

export type NfseIssueDeps = {
  providerFor(credential: NfseCredential): NfseProvider;
};

const defaultNfseIssueDeps: NfseIssueDeps = {
  providerFor(credential) {
    const config = readNfseConfig();
    return createNationalNfseProvider({
      credential,
      baseUrls: {
        ...(config.productionUrl ? { production: config.productionUrl } : {}),
        ...(config.restrictedUrl
          ? { restricted_production: config.restrictedUrl }
          : {}),
      },
    });
  },
};

type RecordRow = {
  id: number;
  status: string;
  unit_id: number;
  environment: NfseEnvironment | null;
  dps_id: string | null;
  dps_xml: string | null;
  dps_series: number | null;
  dps_number: number | null;
  billing_status: string;
  org_slug: string | null;
};

type CertificateRow = {
  encrypted_p12: string;
  encrypted_password: string;
  password_iv: string;
  kek_id: string | null;
  custody_format_version: number;
  serial_number: string;
  is_active: boolean;
  revoked_at: Date | null;
  valid_until: Date;
};

async function loadRecord(
  session: OrgSession,
  id: number,
): Promise<RecordRow | null> {
  const result = await session.query<RecordRow>(
    `select d.id, d.status, d.unit_id, d.environment, d.dps_id, d.dps_xml,
            d.dps_series, d.dps_number, b.status as billing_status,
            o.slug as org_slug
       from nfse_document d
       join organization o on o.id = d.organization_id
       join billing_document b
         on b.id = d.billing_document_id
        and b.organization_id = d.organization_id
      where d.id = $1 and d.organization_id = $2`,
    [id, session.organizationId],
  );
  return result.rows[0] ?? null;
}

async function openUnitCredential(
  env: Env,
  session: OrgSession,
  unitId: number,
): Promise<{ credential: NfseCredential } | { problem: string }> {
  const result = await session.query<CertificateRow>(
    `select c.encrypted_p12, c.encrypted_password, c.password_iv, c.kek_id,
            c.custody_format_version, c.serial_number, c.is_active,
            c.revoked_at, c.valid_until
       from nfse_fiscal_profile p
       join organization_signing_certificate c
         on c.id = p.signing_certificate_id
        and c.organization_id = p.organization_id
      where p.unit_id = $1 and p.organization_id = $2`,
    [unitId, session.organizationId],
  );
  const row = result.rows[0];
  if (!row) {
    return {
      problem:
        "A unidade não tem mais um certificado escolhido para a NFS-e. Escolha um em Configurações → NFS-e e envie de novo.",
    };
  }
  if (!row.is_active || row.revoked_at !== null) {
    return {
      problem:
        "O certificado escolhido para a NFS-e foi desativado. Escolha outro em Configurações → NFS-e e envie de novo.",
    };
  }
  if (row.valid_until.getTime() <= Date.now()) {
    return {
      problem:
        "O certificado escolhido para a NFS-e venceu. Cadastre o novo em Configurações → NFS-e e envie de novo.",
    };
  }
  const keyring = env.SIGNING_MASTER_KEY ? signingKeyringFromEnv(env) : null;
  if (!keyring) {
    return {
      problem:
        "A chave de custódia dos certificados (SIGNING_MASTER_KEY) não está configurada no servidor.",
    };
  }
  try {
    const opened = openSigningCredential(
      {
        encryptedP12: row.encrypted_p12,
        encryptedPassword: row.encrypted_password,
        passwordIv: row.password_iv,
        kekId: row.kek_id,
        formatVersion: row.custody_format_version,
      },
      {
        organizationId: session.organizationId,
        unitId,
        serialNumber: row.serial_number,
      },
      keyring,
    );
    return { credential: openNfseCredential(opened.p12, opened.password) };
  } catch (error) {
    log.error("[NFS-e] the unit's certificate could not be opened", { error });
    return {
      problem:
        "O certificado da NFS-e não pôde ser aberto com a chave de custódia do servidor.",
    };
  }
}

async function hold(
  session: OrgSession,
  id: number,
  reason: string,
  heldNoteAccessKey: string | null = null,
) {
  await session.query(
    `update nfse_document
        set last_error = $3,
            held_note_access_key = coalesce($4, held_note_access_key),
            updated_at = now()
      where id = $1 and organization_id = $2 and status = 'SENT'`,
    [id, session.organizationId, reason.slice(0, 2000), heldNoteAccessKey],
  );
}

async function audit(
  client: { query(text: string, values?: unknown[]): Promise<unknown> },
  session: OrgSession,
  entry: { id: number; action: string; changes: unknown; userId: string },
) {
  await client.query(
    `insert into financial_audit_log
            (organization_id, entity_type, entity_id, action, changes, performed_by)
     values ($1, 'nfse_document', $2, $3, $4::jsonb, $5)`,
    [
      session.organizationId,
      String(entry.id),
      entry.action,
      JSON.stringify(entry.changes),
      entry.userId,
    ],
  );
}

function instantOrNull(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    Reflect.get(error, "code") === "23505"
  );
}

async function settleAuthorized(
  env: Env,
  session: OrgSession,
  row: RecordRow,
  nfseXml: string,
  userId: string,
): Promise<"settled" | { problem: string; heldNoteAccessKey?: string }> {
  const parsed = parseNfseXml(nfseXml);
  if (!parsed.ok) {
    return {
      problem:
        "O sistema nacional respondeu com um documento que não é uma NFS-e legível. Use Reenviar para consultar de novo.",
    };
  }
  const note: ParsedNfse = parsed.nfse;
  if (note.dps.id && row.dps_id && note.dps.id !== row.dps_id) {
    return {
      problem: `O sistema nacional respondeu com a NFS-e de outra declaração (${note.dps.id}). Nada foi alterado.`,
    };
  }
  const mismatches = compareNoteWithDps(note, row.dps_xml ?? "");
  if (mismatches.length > 0) {
    return {
      problem: `A série ${row.dps_series ?? "?"} e o número ${row.dps_number ?? "?"} desta declaração já pertencem a outra NFS-e deste CNPJ no sistema nacional (chave ${note.accessKey}), emitida por outro sistema: ela não confere com esta declaração (${mismatches.join(", ")}). Esta nota NÃO foi emitida e nada foi alterado. Em Configurações → NFS-e, escolha uma série usada só por este sistema; depois, o proprietário ou um administrador pode encerrar este registro para liberar as linhas.`,
      heldNoteAccessKey: note.accessKey,
    };
  }

  const body = Buffer.from(nfseXml, "utf8");
  const xmlObjectKey = nfseDocumentKey({
    org: { id: session.organizationId, slug: row.org_slug ?? "" },
    accessKey: note.accessKey,
    kind: "xml",
  }).key;
  await env.CERTIFICATES_BUCKET.put(xmlObjectKey, body, {
    contentType: "application/xml",
  });
  const xmlSha256 = createHash("sha256").update(body).digest("hex");

  try {
    await session.transaction(async (client) => {
      const updated = await client.query(
        `update nfse_document
            set status = 'AUTHORIZED', access_key = $3, nfse_number = $4,
                issued_at = coalesce($5, now()),
                service_amount_cents = coalesce($6, service_amount_cents),
                net_amount_cents = coalesce($7, net_amount_cents),
                iss_amount_cents = $8, xml_object_key = $9, xml_sha256 = $10,
                verified_at = now(), last_error = null,
                held_note_access_key = null, updated_at = now()
          where id = $1 and organization_id = $2 and status = 'SENT'`,
        [
          row.id,
          session.organizationId,
          note.accessKey,
          note.nfseNumber,
          instantOrNull(note.processedAt),
          note.amounts.serviceCents,
          note.amounts.netCents,
          note.amounts.issCents,
          xmlObjectKey,
          xmlSha256,
        ],
      );
      if (updated.rowCount !== 1) return;
      await audit(client, session, {
        id: row.id,
        action: "nfse.authorized",
        changes: {
          accessKey: note.accessKey,
          nfseNumber: note.nfseNumber,
          dpsId: row.dps_id,
          xmlSha256,
        },
        userId,
      });
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return {
      problem: `A NFS-e foi autorizada (chave ${note.accessKey}), mas já existe outro registro com essa chave neste laboratório. Remova o registro vinculado à mão e use Reenviar.`,
    };
  }
  return "settled";
}

async function settleRejected(
  session: OrgSession,
  row: RecordRow,
  messages: NfseProviderMessage[],
  userId: string,
) {
  await session.transaction(async (client) => {
    const updated = await client.query(
      `update nfse_document
          set status = 'REJECTED', rejections = $3::jsonb, last_error = null,
              updated_at = now()
        where id = $1 and organization_id = $2 and status = 'SENT'`,
      [row.id, session.organizationId, JSON.stringify(messages)],
    );
    if (updated.rowCount !== 1) return;
    await client.query(
      `update nfse_document_line
          set released_at = now()
        where nfse_document_id = $1 and organization_id = $2
          and released_at is null`,
      [row.id, session.organizationId],
    );
    await audit(client, session, {
      id: row.id,
      action: "nfse.rejected",
      changes: { dpsId: row.dps_id, rejections: messages },
      userId,
    });
  });
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

type NoteLookup =
  | { kind: "found"; nfseXml: string }
  | { kind: "absent" }
  | { kind: "unreadable" };

async function lookupNoteOfDps(
  provider: NfseProvider,
  environment: NfseEnvironment,
  dpsId: string,
): Promise<NoteLookup> {
  const lookup = await provider.findByDpsId({ environment, dpsId });
  if (lookup.kind !== "found") return { kind: "absent" };
  const note = await provider.fetchByAccessKey({
    environment,
    accessKey: lookup.accessKey,
  });
  return note.kind === "found"
    ? { kind: "found", nfseXml: note.nfseXml }
    : { kind: "unreadable" };
}

function noteNotReadableYet(): NfseProviderError {
  return new NfseProviderError({
    failure: "unavailable",
    retryable: true,
    message:
      "O sistema nacional informa que esta declaração já gerou uma NFS-e, mas a nota ainda não pôde ser consultada.",
  });
}

const VOIDED_BEFORE_SENDING: NfseProviderMessage = {
  code: "",
  message:
    "O documento de cobrança deixou de estar emitido antes do envio. A declaração não foi transmitida e nenhuma NFS-e foi gerada.",
};

export async function processNfseIssue(
  env: Env,
  message: NfseIssueBackgroundJobMessage,
  delivery?: DeliveryAttempt,
  deps: NfseIssueDeps = defaultNfseIssueDeps,
): Promise<void> {
  await withOrgSession(env, message.organizationId, async (session) => {
    const row = await loadRecord(session, message.nfseDocumentId);
    if (!row) {
      log.warn(
        `[NFS-e] record ${message.nfseDocumentId} no longer exists; nothing to send`,
      );
      return;
    }
    if (row.status !== "SENT") return;
    if (!row.dps_xml || !row.dps_id || !row.environment) {
      await hold(
        session,
        row.id,
        "O registro não tem a declaração assinada; ele não pode ser enviado.",
      );
      return;
    }
    const { dps_xml: dpsXml, dps_id: dpsId, environment } = row;
    const billable = ISSUED_BILLING_DOCUMENT_STATUSES.some(
      (status) => status === row.billing_status,
    );

    const opened = await openUnitCredential(env, session, row.unit_id);
    if ("problem" in opened) {
      await hold(session, row.id, opened.problem);
      return;
    }
    const provider = deps.providerFor(opened.credential);

    if (billable) {
      await session.query(
        `update nfse_document
            set send_attempts = send_attempts + 1, updated_at = now()
          where id = $1 and organization_id = $2 and status = 'SENT'`,
        [row.id, session.organizationId],
      );
    }

    const settle = async (nfseXml: string) => {
      const result = await settleAuthorized(
        env,
        session,
        row,
        nfseXml,
        message.userId,
      );
      if (result !== "settled") {
        await hold(
          session,
          row.id,
          result.problem,
          result.heldNoteAccessKey ?? null,
        );
        return;
      }
      try {
        await renderAndStoreDanfse(env, session, row.id);
      } catch (error) {
        log.warn(`[NFS-e] DANFSe of record ${row.id} not drawn`, { error });
      }
    };

    try {
      if (!billable) {
        const existing = await lookupNoteOfDps(provider, environment, dpsId);
        if (existing.kind === "found") {
          await settle(existing.nfseXml);
          return;
        }
        if (existing.kind === "unreadable") throw noteNotReadableYet();
        await settleRejected(
          session,
          row,
          [VOIDED_BEFORE_SENDING],
          message.userId,
        );
        return;
      }

      const outcome = await provider.issue({ environment, dpsXml });
      if (outcome.kind === "authorized") {
        await settle(outcome.nfseXml);
        return;
      }
      const existing = await lookupNoteOfDps(provider, environment, dpsId);
      if (existing.kind === "found") {
        await settle(existing.nfseXml);
        return;
      }
      if (existing.kind === "unreadable" || outcome.kind === "duplicate") {
        throw noteNotReadableYet();
      }
      await settleRejected(session, row, outcome.messages, message.userId);
      return;
    } catch (error) {
      if (!(error instanceof NfseProviderError)) throw error;

      if (error.failure === "unexpected_response") {
        const existing = await lookupNoteOfDps(
          provider,
          environment,
          dpsId,
        ).catch(() => null);
        if (existing?.kind === "found") {
          await settle(existing.nfseXml);
          return;
        }
      }

      const final = !error.retryable || isFinalDelivery(delivery);
      await hold(
        session,
        row.id,
        final && error.retryable
          ? `${error.message} As tentativas automáticas terminaram; use Reenviar.`
          : error.message,
      );
      log.warn(`[NFS-e] record ${row.id} not settled: ${describe(error)}`, {
        failure: error.failure,
        retryable: error.retryable,
        final,
      });
      if (!final) throw error;
    }
  });
}
