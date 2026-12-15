import type { StatementKind } from "./tenant-sql-analyzer";

export type AllowCategory =
  | "auth-session"
  | "public-token"
  | "cron-queue"
  | "portal-cross-org"
  | "pk-after-scoped-read"
  | "unit-scoped"
  | "global-catalog"
  | "provisioning"
  | "other";

export type AllowEntry = {
  category: AllowCategory;
  file: string;
  tables: readonly string[];
  kinds?: readonly StatementKind[];
  sql?: RegExp;
  reason: string;
};

export const TENANT_SQL_ALLOWLIST: readonly AllowEntry[] = [
  {
    category: "auth-session",
    file: "apps/api/src/middleware/api-key-auth.ts",
    tables: ["organization_api_key"],
    kinds: ["select"],
    reason:
      "System path (P2-18h): API-key authentication looks the key up by its hash (systemDb), because the hash IS the credential and the row yields the laboratory. Everything after it, the last-used touch included, runs in orgDb(key.organizationId).transaction.",
  },
  {
    category: "auth-session",
    file: "apps/api/src/domains/org/identity.ts",
    tables: ["member"],
    kinds: ["select"],
    reason:
      "System path (P2-18j, systemDb): the magic-link preview (findUserPrimaryOrganization) resolves the signing-in user's own lab memberships by user_id, before an active organization exists; it returns only the organization's public name and logo.",
  },
  {
    category: "auth-session",
    file: "packages/auth/src/auth.ts",
    tables: ["personnel_competence", "training_record", "authorized_signatory"],
    reason:
      "System path (P2-18j, getSystemDb): Better Auth deleteUser preserves the regulated records of the user being deleted across every organization they belonged to (by user_id, then by the rows' own ids), in ONE transaction so the preservation and its audit rows land together; no single organization can be named.",
  },
  {
    category: "auth-session",
    file: "packages/auth/src/lab-access.ts",
    tables: ["member", "invitation"],
    kinds: ["select"],
    reason:
      "System path (P2-18j, getSystemDb): sign-in gate: does this e-mail belong to a laboratory (not soft-deleted) or hold a pending invitation to one? Resolved by e-mail before any organization is active.",
  },
  {
    category: "auth-session",
    file: "packages/auth/src/auth.ts",
    tables: ["member"],
    kinds: ["select"],
    reason:
      "System path (P2-18j, getSystemDb): session creation picks the user's default active organization (oldest non-deleted membership of the surface) by user_id, and the portal sign-in link checks the e-mail's own client memberships, both before an organization is active.",
  },
  {
    category: "auth-session",
    file: "packages/auth/src/auth.ts",
    tables: ["invitation", "customer", "organization_custom_domain"],
    kinds: ["select"],
    reason:
      "System path (P2-18j, getSystemDb): the portal magic-link sender finds the pending invitation of an e-mail (or by the invite id, the bearer secret) and the laboratory whose customer a CLIENT organization is (customer.auth_organization_id, for the e-mail brand); the CORS origin check asks whether a hostname is an active verified portal domain of ANY laboratory. All before an organization is known, one row each.",
  },
  {
    category: "auth-session",
    file: "packages/auth/src/auth.ts",
    tables: ["sso_provider"],
    kinds: ["select"],
    sql: /from "sso_provider" where "sso_provider"\."provider_id" = \$1/,
    reason:
      "System path (getSystemDb): Better Auth's SSO callback (/api/auth/lab/sso/callback/:providerId) resolves the provider its own path names, before anyone is signed in: the provider id is what learns the laboratory. One row, by provider_id only.",
  },
  {
    category: "auth-session",
    file: "(untagged)",
    tables: ["sso_provider"],
    kinds: ["select"],
    sql: /^select "id", "issuer", "oidc_config", "saml_config", "user_id", "provider_id", "organization_id", "domain", "domain_verified" from "sso_provider" where "sso_provider"\."provider_id" = \$1$/,
    reason:
      "System path (getSystemDb): the same SSO callback provider lookup as the packages/auth/src/auth.ts entry, issued by Better Auth's SSO plugin through its own adapter, where the stack sometimes carries no repository frame. Exactly this statement: one row, by provider_id only, before anyone is signed in.",
  },
  {
    category: "auth-session",
    file: "packages/auth/src/sso-confinement.ts",
    tables: ["sso_provider"],
    kinds: ["select"],
    sql: /from "sso_provider" where "sso_provider"\."provider_id" = \$1/,
    reason:
      "System path (getSystemDb): when Better Auth's SSO callback creates the session, the provider id in its own path names the laboratory the session is confined to, before anyone is signed in. One row, by provider_id only.",
  },
  {
    category: "provisioning",
    file: "apps/api/src/domains/portal/portal-identity-dry-run.ts",
    tables: [
      "customer",
      "customer_group",
      "customer_portal_access",
      "invitation",
      "member",
      "notification",
      "portal_export_job",
      "portal_invitation",
    ],
    kinds: ["select", "insert", "update"],
    reason:
      "Operator CLI only (portal-identity:report): runs the portal identity migration across every laboratory on the owner connection inside a transaction it always rolls back, to report the counts before an upgrade. No route reaches it.",
  },
  {
    category: "auth-session",
    file: "apps/api/src/domains/portal/portal-customer-scope.ts",
    tables: ["customer_portal_access", "customer", "customer_group"],
    kinds: ["select"],
    reason:
      "System path (systemDb): the signed-in portal user's own active access rows, by portal_user_id, across the laboratories that gave them access, to list the laboratories and customers the cross-customer portal pages (certificates, notifications) may show.",
  },
  {
    category: "auth-session",
    file: "apps/api/src/lib/portal-access.ts",
    tables: ["customer_portal_access", "customer", "customer_group"],
    kinds: ["select"],
    reason:
      "System path (systemDb): a signed-in portal user's own access rows, by portal_user_id, across every laboratory that gave them access; the row chosen then names the laboratory every later statement is scoped to.",
  },
  {
    category: "auth-session",
    file: "packages/auth/src/portal-identity.ts",
    tables: [
      "portal_invitation",
      "customer_portal_access",
      "customer",
      "customer_group",
    ],
    kinds: ["select"],
    reason:
      "System path (getSystemDb): before anyone is signed in, the portal sign-in gate looks up the address's pending invitation or active accesses (which name the laboratories whose portal the link must point at), and a new session's default access by portal_user_id.",
  },
  {
    category: "public-token",
    file: "apps/api/src/domains/portal/portal-invitations.ts",
    tables: ["portal_invitation", "customer", "customer_group"],
    kinds: ["select"],
    reason:
      "System path (systemDb): the invitation page reads one invitation by its unguessable id before anyone is signed in; the row names the laboratory, and the acceptance then runs in orgDb(that laboratory).",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/org/records-purge.ts",
    tables: ["customer"],
    kinds: ["delete"],
    sql: /delete from organization o where o\.id = \$1 and o\.type = '[^']*' and not exists \( select 1 from customer c where c\.auth_organization_id = o\.id\)/,
    reason:
      "Records purge (system path, systemDb, P2-18j): after a laboratory is erased, its portal-login CLIENT organizations are removed in the same transaction unless another customer still points at them (a cross-tenant existence check on customer.auth_organization_id, which no single laboratory can answer).",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/org/reencrypt-signing-credentials.ts",
    tables: ["organization_signing_certificate"],
    kinds: ["select"],
    reason:
      "System path (systemDb, owner connection), operator CLI reencrypt-signing-credentials (roadmap 2 B4a): moving every laboratory's signing credential to the current key encryption key is a platform sweep across all laboratories by design. Each row is then updated in its own transaction with an explicit organization_id predicate, and its audit row is written with that organization.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/sync/sync-change-log-purge.ts",
    tables: ["sync_change_log"],
    kinds: ["select"],
    sql: /select distinct organization_id from sync_change_log/i,
    reason:
      "System path (P2-18j, systemDb): the change-log retention cron lists which laboratories hold entries older than the window (organization ids only); the delete and the purge horizon of each laboratory then run in withOrg(laboratory) with an explicit organization_id predicate.",
  },
  {
    category: "public-token",
    file: "apps/api/src/domains/service-orders/service-order.tokens.ts",
    tables: ["service_order_public_access_token"],
    kinds: ["select"],
    reason:
      "System path (P2-18g): the grant of a public quote link is looked up by its unguessable token_hash / code_hash alone (systemDb) because the grant row is what names the laboratory. Every statement after it (order, quote, token writes, events) runs in orgDb(grant.organizationId).transaction.",
  },
  {
    category: "public-token",
    file: "apps/api/src/domains/verify/public-certificate-verification.ts",
    tables: [
      "calibration_job",
      "asset",
      "calibration_method",
      "customer",
      "service",
      "issued_certificate_snapshot",
      "certificate_input",
    ],
    kinds: ["select"],
    reason:
      "Public certificate verification (domains/verify/routes/verify.ts, on the system path): looked up by verification_token, which names the laboratory; the amendment links that follow are bound to it (orgDb). Exposes only that certificate.",
  },
  {
    category: "public-token",
    file: "apps/api/src/domains/jobs/oot/oot-acknowledgement.ts",
    tables: ["oot_notification", "non_conformance"],
    kinds: ["select"],
    reason:
      "Public out-of-tolerance acknowledgement link (domains/jobs/routes/oot-ack.ts, on the system path): looked up by the unguessable ack_token from the e-mailed link, which names the laboratory; the stamp that follows runs in orgDb(laboratory).transaction. Exposes only that notification's NC number and laboratory name.",
  },
  {
    category: "public-token",
    file: "apps/api/src/domains/org/identity.ts",
    tables: ["invitation"],
    kinds: ["select"],
    reason:
      "System path (P2-18j, systemDb): public invite preview / setup-link request (findPublicInvitation, findLabInvitationForSetupLink): the invitation id is the bearer secret and its own row names the organization.",
  },
  {
    category: "auth-session",
    file: "apps/api/src/domains/org/identity.ts",
    tables: ["sso_provider"],
    kinds: ["select"],
    reason:
      "System path (systemDb): the public SSO start and the one-button sign-in (findLabSsoProviderBySlug) learn the laboratory from its slug before anyone is signed in, and read that one laboratory's provider in the same statement, so an unknown slug and a laboratory without SSO answer alike and in one round trip.",
  },
  {
    category: "public-token",
    file: "packages/auth/src/lab-access.ts",
    tables: ["lab_account_setup_token"],
    kinds: ["select", "update"],
    reason:
      "System path (P2-18j, getSystemDb): setup-token lookup by id (and the single-use consume by id) while the token's own row is what names the laboratory; the membership and invitation checks that follow run in forOrg(laboratory).transaction.",
  },
  {
    category: "cron-queue",
    file: "packages/jobs-core/src/email-domain-health.ts",
    tables: ["organization_email_domain"],
    kinds: ["select"],
    reason:
      "System path (P2-18j, systemDb): the sender-domain health cron has no request, so one statement lists every laboratory's sending domain; each row's update and its audit events are written after the Resend call in forOrg(application, row.organizationId).transaction.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/lib/org-context.ts",
    tables: ["sync_change_log", "sync_change_log_purge"],
    kinds: ["insert"],
    sql: /insert into sync_change_log_purge/,
    reason:
      "Change-log retention (P2-18j): the per-laboratory purge runs in withOrg(laboratory); one statement deletes that laboratory's old entries (organization_id = $1) and records its purge horizon from the deleted rows' own organization_id, which a statement-level analysis cannot see through the CTE.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/org/lab-provisioning.ts",
    tables: ["member"],
    kinds: ["select"],
    sql: /from "member" where "member"\."user_id" = \$1 limit/,
    reason:
      "System path (P2-18j): provisioning calls Better Auth's createOrganization, whose organization plugin reads the creator's memberships by user_id (organization limit check) on the identity adapter (getSystemDb). Only reached with the real Better Auth (the identity-lab-scope spec); the other specs fake it.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/jobs/certificates/certificate-drift.ts",
    tables: ["issued_certificate_snapshot"],
    kinds: ["select"],
    reason:
      "System path (P2-18j, systemDb): the certificate drift sweep lists the newest snapshots of every tenant to re-hash their stored PDFs (platform integrity job, not request-scoped); the audit event of a finding is written in orgDb(snapshot.organizationId).transaction.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/org/portal-domain-reverify.ts",
    tables: ["organization_custom_domain"],
    kinds: ["select"],
    reason:
      "System path (systemDb): the portal-domain-reverify sweep lists the active portal custom domains of every tenant to re-check their DNS proof (platform job, not request-scoped); the refresh or deactivation and its audit event run in withOrg(domain.organizationId).",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/jobs/audit-chain.ts",
    tables: ["job_audit_log"],
    kinds: ["select"],
    reason:
      "System path (roadmap 2 B1, systemDb): the audit-chain verifier lists which laboratories hold audit rows (one EXISTS per organization row) to recompute each one's hash chain (platform integrity job, not request-scoped, like the certificate drift sweep). The chain itself is read through calibra_audit_chain_verify(table, organization), which names the laboratory; its findings are written in orgDb(organizationId).transaction.",
  },
  {
    category: "cron-queue",
    file: "packages/db/src/queue-render-recovery.ts",
    tables: ["calibration_job"],
    kinds: ["select"],
    sql: /from calibration_job cj where cj\.status = ''.* and not exists \( select 1 from app_queue_job q where /,
    reason:
      "queue-backstop stuck-render sweep (system path, systemDb): finds GENERATING_PDF certificates older than STUCK_RENDER_AFTER_MS with no live queue row across every tenant; each rejection then runs in forOrg(db, candidate.organization_id).transaction.",
  },
  {
    category: "cron-queue",
    file: "packages/jobs-core/src/spc-recompute.ts",
    tables: ["control_chart"],
    kinds: ["select"],
    sql: /select distinct "organization_id" from "control_chart"/,
    reason:
      "SPC nightly sweep (system path): the cron has no request to name a laboratory, so one statement lists which laboratories own a control chart; every chart is then read, evaluated and written in forOrg(db, lab).transaction.",
  },
  {
    category: "cron-queue",
    file: "packages/db/src/queue-render-recovery.ts",
    tables: ["calibration_job"],
    kinds: ["select"],
    sql: /from "calibration_job" where "calibration_job"\."id" = \$\d+ limit/,
    reason:
      "queue-backstop dead-letter handling (system path, systemDb): the app_queue_job payload carries only the job id, so the owning organization is read from the job itself; the rejection then runs in forOrg(db, that organization).transaction.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/finance/einvoice-delivery/poll.ts",
    tables: ["einvoice_transmission", "einvoice_connection"],
    kinds: ["select"],
    reason:
      "System path: the e-invoice delivery cron has no request, so it lists the sends that are due a retry or a status poll and the active French platform connections across laboratories (ids, status and the non-secret config); every claim, status change and audit row after it runs in orgDb(row.organizationId).transaction.",
  },
  {
    category: "public-token",
    file: "apps/api/src/domains/finance/einvoice-delivery/webhook.ts",
    tables: ["einvoice_connection"],
    kinds: ["select"],
    reason:
      "System path: a provider's webhook carries only the connection's opaque public id and a token in its URL, so the connection is found by public id (systemDb) and the token compared with its stored SHA-256 in constant time; nothing else is read before the match, and the status work after it runs in orgDb(connection.organizationId).transaction. A QuickBooks or Xero webhook is signed with the server's app-level secret (HMAC checked in constant time before any read) and names the company only by its realm or tenant id, so the active connections of that provider and account are listed across laboratories; the poll scheduling after it also runs in orgDb(connection.organizationId).transaction.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/finance/integrations/active-connections.ts",
    tables: ["organization_integration", "integration_connection"],
    kinds: ["select"],
    reason:
      "System path (P2-18h): the Conta Azul cron sweeps (scheduled sync, payment / payable / fiscal / protocol / drift / stock polling) have no request, so one statement lists which laboratories hold an active Conta Azul connection (ids and the non-secret config); the Omie sweep (scheduled syncs, receivables poll) does the same for Omie. Every run, event, link and cursor after it is written in orgDb(row.organizationId).transaction.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/jobs/approval-effects-reconciler.ts",
    tables: ["calibration_job", "asset_oot_event"],
    kinds: ["select"],
    sql: /from "calibration_job" where .*not exists \(select 1 from "asset_oot_event"/,
    reason:
      "System path (roadmap 2 B2, systemDb): the nightly approval-effects reconciler lists, across EVERY laboratory (cron, no request), the approved NON_CONFORMING jobs that have no out-of-tolerance event (ids only, and a count of the ones older than its window). Each job is then repaired in withOrg(job.organizationId), which re-reads it under row-level security before writing.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/jobs/approval-effects-reconciler.ts",
    tables: ["calibration_job", "asset"],
    kinds: ["select"],
    sql: /from "calibration_job" inner join "asset"/,
    reason:
      "System path (roadmap 2 B2, systemDb): the approval-effects reconciler lists, across every laboratory, the approved jobs whose asset's last calibration date is older than the job's own (ids only). Each advance runs in withOrg(job.organizationId).",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/jobs/approval-effects-reconciler.ts",
    tables: ["asset_oot_event", "calibration_job", "asset_oot_audit_log"],
    kinds: ["select"],
    sql: /from "asset_oot_event" inner join "calibration_job"/,
    reason:
      "System path (roadmap 2 B2, systemDb): the approval-effects reconciler lists, across every laboratory, the out-of-tolerance events whose customer alert never left (no `notify` audit entry, no live queue job): event id, its laboratory and the approver. The alert is staged in withOrg(event.labOrganizationId).",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/finance/certificate-issued-send.ts",
    tables: [
      "issued_certificate_status_event",
      "calibration_job",
      "automatic_send_rule",
      "service_order",
      "service_order_certificate_link",
      "automatic_send_audit_log",
    ],
    kinds: ["select"],
    sql: /from "issued_certificate_status_event" inner join "calibration_job"/,
    reason:
      "System path (systemDb): the `automatic-send` cron lists, across every laboratory (cron, no request), in laboratories with an active certificate_approved rule, the issued non-amendment calibrations of a non-canceled order issued in its window with no automatic-send audit row for that order (laboratory, job id and the issuing actor only). Each one is evaluated in orgDb(organizationId).transaction and the send's own withOrg transaction, which re-read everything under row-level security.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/finance/certificate-issued-send.ts",
    tables: ["automatic_send_open_order", "service_order"],
    kinds: ["select"],
    sql: /^select "automatic_send_open_order"\."organization_id", "automatic_send_open_order"\."service_order_id" from "automatic_send_open_order" inner join "service_order"/,
    reason:
      "System path (systemDb): the `automatic-send` cron lists, across every laboratory (cron, no request), the open automatic-send orders whose order is canceled or closed for a no-revenue reason (laboratory and order id only), so they leave the automation. Each one is settled in orgDb(organizationId).transaction, which re-reads the order's status under row-level security (locking its row) before writing the final audit rows and deleting the open row.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/finance/certificate-issued-send.ts",
    tables: [
      "automatic_send_open_order",
      "service_order",
      "automatic_send_rule",
      "calibration_job",
      "service_order_certificate_link",
    ],
    kinds: ["select"],
    sql: /"service_order"\."unit_id".* from "automatic_send_open_order" inner join "service_order"/,
    reason:
      "System path (systemDb): the `automatic-send` cron lists, across every laboratory (cron, no request), in laboratories with an active certificate_approved rule, the open automatic-send orders (latest evaluation not final) that are billable now with no calibration pending, least recently evaluated first (laboratory, order id, unit, actor, fingerprint and evaluation time only). Each one is re-read and evaluated in orgDb(organizationId).transaction and the send's own withOrg transaction, under row-level security.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/jobs/oot/oot-email-drain.ts",
    tables: ["oot_email_outbox"],
    kinds: ["select"],
    sql: /from "oot_email_outbox" where/,
    reason:
      "System path (P2-18h): the section 7.10 e-mail drain lists the owed outbox rows of EVERY laboratory in one statement (cron, no request); each row is then claimed, read and finished in a transaction that names row.organizationId.",
  },
  {
    category: "cron-queue",
    file: "apps/api/src/domains/service-orders/email/service-order-email-drain.ts",
    tables: ["service_order_email_outbox"],
    kinds: ["select"],
    sql: /from "service_order_email_outbox" where/,
    reason:
      "System path (P2-18h): the service-order e-mail drain lists the owed outbox rows of EVERY laboratory in one statement (cron, no request); each row is then claimed, read and finished in a transaction that names row.organizationId.",
  },
  {
    category: "cron-queue",
    file: "packages/notifications/src/lab-scope.ts",
    tables: ["member", "customer", "customer_group", "customer_portal_access"],
    kinds: ["select"],
    reason:
      "System path (P2-18h): the portal due-digest cron has no laboratory; it enumerates, across every laboratory (or the one it is scoped to), the portal users with an active customer access who opted in (notification_preference is a per-user global row) and each scope's branch customers. The asset reads, the brand and the portal host that follow run in inOrg(labOrganizationId).",
  },
  {
    category: "pk-after-scoped-read",
    file: "packages/notifications/src/lab-scope.ts",
    tables: [
      "calibration_job",
      "calibration_request",
      "calibration_visit",
      "portal_export_job",
    ],
    kinds: ["select"],
    sql: /^select "(?:lab_)?organization_id" from "[a-z_]+" where "[a-z_]+"\."id" = \$1 limit \$2$/,
    reason:
      "System path (P2-18h): a notification sender is called with the id of the entity the caller just operated on (already authorised and scoped there); this one-column lookup learns the laboratory of that id. The entity itself, the recipients and the notification rows are then read and written in inOrg(laboratory / recipient organization).",
  },
  {
    category: "portal-cross-org",
    file: "apps/api/src/domains/privacy/data-subjects.ts",
    tables: ["customer_portal_access"],
    kinds: ["select"],
    reason:
      "System path (systemDb): an erasure request for a portal user asks whether the same global portal account also has access in ANOTHER laboratory (lab_organization_id <> this lab), which no single laboratory's session can see. It returns only whether one exists; the account is deleted only when none does, and every write stays in this laboratory's transaction.",
  },
  {
    category: "portal-cross-org",
    file: "apps/api/src/domains/portal/portal-customer-scope.ts",
    tables: ["member", "customer"],
    kinds: ["select"],
    reason:
      "Resolves WHICH customers (and therefore which laboratory) a portal session belongs to: the user's CLIENT memberships by user_id, a group's branches by group_id. It produces the laboratory every other portal statement is then bound to.",
  },
  {
    category: "portal-cross-org",
    file: "apps/api/src/domains/portal/portal-customer-scope.ts",
    tables: ["member", "customer", "customer_group"],
    kinds: ["select"],
    sql: /left join "customer_group" on/,
    reason:
      "GET /organizations (the portal's organization switcher): the signed-in user's own CLIENT memberships by member.user_id. A person belongs to organizations of several laboratories, so this is cross-organization by design; it is the only portal endpoint that lists across laboratories on purpose.",
  },
  {
    category: "portal-cross-org",
    file: "apps/api/src/domains/org/portal-domains.ts",
    tables: ["organization_custom_domain"],
    kinds: ["select"],
    reason:
      "System path: the host name of a portal request is what LEARNS the laboratory (white-label domain), and a hostname is unique across the platform, so both the host lookup and the 'does another laboratory hold this hostname' check are cross-organization by design.",
  },
  {
    category: "portal-cross-org",
    file: "apps/api/src/domains/org/portal-domains.ts",
    tables: ["customer"],
    kinds: ["select"],
    reason:
      "System path: maps a CLIENT organization (customer.auth_organization_id) to the laboratory it belongs to, to build the portal link of an invitation; it runs before a laboratory can be named.",
  },
  {
    category: "portal-cross-org",
    file: "apps/api/src/domains/service-orders/service-order.list-queries.ts",
    tables: ["customer"],
    kinds: ["select"],
    sql: /from "customer" where .*"auth_organization_id" = \$\d+/,
    reason:
      "getPortalCustomerForAuthOrganization: the portal service-order scope resolver. It maps the session's CLIENT organization (customer.auth_organization_id) to its customer and therefore to the laboratory every following portal service-order statement is bound to (forOrg), like portal-customer-scope.ts for the other portal routes.",
  },
  {
    category: "ownership-checked-in-code",
    file: "apps/api/src/domains/jobs/jobs.ts",
    tables: ["asset", "customer", "job_commercial_snapshot"],
    kinds: ["select"],
    reason:
      "createCalibrationJob: asset read by id, then customer.lab_organization_id !== organizationId -> 'Ativo nao encontrado' (REQ-TENANT-JOB-001); the commercial snapshot is read for the job id just created.",
  },
  {
    category: "ownership-checked-in-code",
    file: "apps/api/src/lib/org-context.ts",
    tables: ["asset", "customer", "job_commercial_snapshot"],
    kinds: ["select"],
    reason:
      "withOrg hands its raw, organization-named transaction (ctx.tx) to createCalibrationJob (request->job conversion, visit POST /:id/jobs): see the domains/jobs/jobs.ts entry. Every other statement of those handlers goes through the org-bound handle (ctx.o), which carries the predicate.",
  },
  {
    category: "ownership-checked-in-code",
    file: "apps/api/src/domains/visits/routes/calibration-requests.ts",
    tables: [
      "asset",
      "customer",
      "calibration_job",
      "service",
      "job_commercial_snapshot",
    ],
    kinds: ["select"],
    reason:
      "Request->job conversion runs createCalibrationJob (see domains/jobs/jobs.ts entry); the item/asset listing is keyed by request ids a scoped read returned.",
  },
  {
    category: "unit-scoped",
    file: "apps/api/src/domains/assets/routes/assets.ts",
    tables: ["asset", "customer"],
    kinds: ["select"],
    sql: /"asset"\."unit_id" (?:=|in) /,
    reason:
      "Asset listing is scoped by unit_id from resolveMemberUnitScope (the member's organization-bound unit ids); organization_id is implied by the unit.",
  },
  {
    category: "pk-after-scoped-read",
    file: "apps/api/src/domains/assets/asset-calibration-advance.ts",
    tables: ["asset"],
    reason:
      "assetId comes from the job being approved/published, which the caller has already loaded and authorized.",
  },
  {
    category: "other",
    file: "apps/api/src/domains/org/email-domains.ts",
    tables: ["organization_email_domain"],
    kinds: ["select"],
    reason:
      "System path (P2-18j, systemDb): a sending hostname is unique across the platform, so 'does ANOTHER laboratory hold it' (otherOrganizationHoldsHostname, run before a domain is created) is cross-organization by design. One row, only its existence is used.",
  },
  {
    category: "pk-after-scoped-read",
    file: "apps/api/src/domains/visits/routes/visits.ts",
    tables: ["calibration_job", "visit_reschedule_request"],
    kinds: ["select"],
    reason:
      "Per-visit aggregates keyed by the visit ids of the organization/unit-scoped visit list just fetched.",
  },
  {
    category: "pk-after-scoped-read",
    file: "apps/api/src/domains/quality/routes/proficiency-tests.ts",
    tables: ["pt_plan_item"],
    kinds: ["update"],
    reason:
      "Plan item loaded by (organization_id, scope_part) in the same handler, then updated by planItem.id.",
  },
  {
    category: "pk-after-scoped-read",
    file: "apps/api/src/domains/quality/routes/spc.ts",
    tables: ["control_chart"],
    kinds: ["update"],
    reason:
      "evaluateAndPersist receives a chart row already loaded through an organization-scoped query and persists it by chart.id.",
  },
  {
    category: "pk-after-scoped-read",
    file: "apps/api/src/domains/standards/routes/standards.ts",
    tables: ["reference_standard_certificate_document"],
    kinds: ["select"],
    reason: "Current certificates of the standard ids of the scoped list.",
  },
  {
    category: "provisioning",
    file: "apps/api/src/cli/seed-demo/history-rewrite.ts",
    tables: ["job_audit_log", "job_standard", "asset_audit_log"],
    kinds: ["select", "update"],
    reason:
      "Demo seed only: back-dates the audit rows and standards links of the jobs/assets it just created, by their entity id, inside the calibra.allow_audit_rewrite transaction (these tables gained organization_id in migration 0118). No route reaches it.",
  },
  {
    category: "provisioning",
    file: "apps/api/src/cli/seed-demo/history-rewrite.ts",
    tables: [
      "calibration_job",
      "job_commercial_snapshot",
      "issued_certificate_snapshot",
    ],
    kinds: ["update"],
    reason:
      "Demo seed only: back-dates the jobs it just created, by id, inside the calibra.allow_audit_rewrite transaction. No route reaches it.",
  },
];
