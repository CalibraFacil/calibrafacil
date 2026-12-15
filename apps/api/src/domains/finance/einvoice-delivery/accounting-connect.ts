import type { AccountingOptionsDto } from "@calibra-facil/contracts/einvoice-delivery";
import {
  einvoiceConnection,
  member as memberTable,
  organization,
} from "@calibra-facil/db/schema";
import {
  DeliveryError,
  connectionsOfThisAuthorization,
  exchangeAuthorizationCode,
  listFattureInCloudCompanies,
  listMoloniCompanies,
  listQuickBooksItems,
  listQuickBooksTaxCodes,
  listXeroAccounts,
  listXeroConnections,
  listXeroTaxRates,
  quickbooksCompany,
  revokeToken,
  type OAuthTokenBundle,
} from "@calibra-facil/einvoice-delivery";
import type { AccountingOAuthError } from "@calibra-facil/shared/accounting-sync";
import {
  isOAuthEInvoiceDeliveryProvider,
  type OAuthEInvoiceDeliveryProvider,
  type QuickBooksConnectionConfig,
} from "@calibra-facil/shared/einvoice-delivery";
import { and, eq } from "drizzle-orm";
import { DomainError } from "../../../lib/domain-errors";
import { orgDb } from "../../../lib/org-db";
import { reportServerError } from "../../../lib/observability";
import type { SessionData } from "../../../middleware/permission";
import type { IntegrationsEnv } from "../integrations/integrations-env";
import { oauthCallbackBound } from "../oauth-state";
import {
  encryptedTokenColumns,
  oauthApp,
  oauthEnvironment,
  readOAuthState,
  resolveDeliveryContext,
  storedTokenBundle,
  type OAuthState,
} from "./accounting-auth";
import {
  currentDeliveryFetch,
  saveOAuthConnection,
  type ConnectionRow,
  type OAuthConnectionConfig,
} from "./connections";
import { ensureFattureInCloudSubscription } from "./legal-connect";
import { sellerTaxKeys } from "./seller-tax-keys";
import { deliveryErrorText } from "./errors";

type Env = IntegrationsEnv;

export type CallbackInput = {
  provider: string;
  code: string | null;
  state: string | null;
  realmId: string | null;
  error: string | null;
  cookieNonce: string | null;
  session: SessionData | null;
};

export type CallbackOutcome =
  | {
      ok: true;
      provider: OAuthEInvoiceDeliveryProvider;
      returnTo: string | null;
    }
  | { ok: false; reason: AccountingOAuthError; returnTo: string | null };

function failed(
  reason: AccountingOAuthError,
  state: OAuthState | null,
): CallbackOutcome {
  return { ok: false, reason, returnTo: state?.returnTo ?? null };
}

async function callbackMember(
  state: OAuthState,
): Promise<{ id: string } | null> {
  const [row] = await orgDb(state.organizationId).transaction((o) =>
    o
      .select({
        id: memberTable.id,
        role: memberTable.role,
        type: organization.type,
      })
      .from(memberTable)
      .innerJoin(organization, eq(organization.id, memberTable.organizationId))
      .where(
        and(
          eq(memberTable.organizationId, state.organizationId),
          eq(memberTable.userId, state.userId),
        ),
      )
      .limit(1),
  );
  if (!row || row.type !== "LAB") return null;
  return row.role === "admin" || row.role === "owner" ? { id: row.id } : null;
}

type Connected = {
  remoteAccountId: string;
  accountName: string | null;
  config: OAuthConnectionConfig;
};

async function fattureInCloudAccount(
  tokens: OAuthTokenBundle,
): Promise<Connected | null> {
  const companies = await listFattureInCloudCompanies(
    currentDeliveryFetch(),
    tokens.accessToken,
  );
  const [first] = companies;
  if (!first) return null;
  return {
    remoteAccountId: first.id,
    accountName: first.name,
    config: {
      provider: "fatture_in_cloud",
      companyId: first.id,
      companies,
      vatTypes: {},
      paymentMethod: "MP05",
      sendToSdi: true,
      splitPayment: true,
      stampDuty: true,
      subscriptionId: null,
    },
  };
}

async function moloniAccount(
  tokens: OAuthTokenBundle,
): Promise<Connected | null> {
  const companies = await listMoloniCompanies(
    currentDeliveryFetch(),
    tokens.accessToken,
  );
  const [first] = companies;
  if (!first) return null;
  return {
    remoteAccountId: first.id,
    accountName: first.name,
    config: {
      provider: "moloni",
      companyId: first.id,
      companies,
      invoiceSetId: null,
      creditNoteSetId: null,
      productReference: null,
      productId: null,
      maturityDateId: null,
      paymentMethodId: null,
      taxes: {},
      exemptions: {},
      closeDocuments: true,
    },
  };
}

async function quickbooksAccount(
  tokens: OAuthTokenBundle,
  realmId: string,
  environment: ConnectionRow["environment"],
): Promise<Connected> {
  const config: QuickBooksConnectionConfig = {
    provider: "quickbooks_online",
    realmId,
    companyCountry: null,
    itemId: null,
    salesTax: "codes",
    taxCodes: {},
    attachPdf: true,
  };
  const company = await quickbooksCompany({
    fetch: currentDeliveryFetch(),
    environment,
    config,
    secret: tokens.accessToken,
  });
  return {
    remoteAccountId: realmId,
    accountName: company.name,
    config: {
      ...config,
      companyCountry: company.country,
      salesTax: company.country === "US" ? "automated" : "codes",
    },
  };
}

async function xeroAccount(
  tokens: OAuthTokenBundle,
): Promise<Connected | null> {
  const connections = connectionsOfThisAuthorization(
    await listXeroConnections(currentDeliveryFetch(), tokens.accessToken),
    tokens.accessToken,
  );
  const [first] = connections;
  if (!first) return null;
  return {
    remoteAccountId: first.tenantId,
    accountName: first.tenantName,
    config: {
      provider: "xero",
      tenantId: first.tenantId,
      tenants: connections.map((entry) => ({
        id: entry.tenantId,
        name: entry.tenantName,
      })),
      accountCode: null,
      taxTypes: {},
      invoiceStatus: "AUTHORISED",
      attachPdf: true,
      allocateCreditNotes: true,
    },
  };
}

export async function completeOAuth(
  input: CallbackInput,
  env: Env,
): Promise<CallbackOutcome> {
  if (!isOAuthEInvoiceDeliveryProvider(input.provider)) {
    return failed("invalid_state", null);
  }
  const provider = input.provider;
  const state = input.state ? readOAuthState(input.state, provider, env) : null;
  if (!state) return failed("invalid_state", null);
  if (!oauthCallbackBound(state, input.cookieNonce, input.session)) {
    return failed("invalid_state", state);
  }
  if (input.error || !input.code) return failed("denied", state);
  const memberRow = await callbackMember(state);
  if (!memberRow) return failed("invalid_state", state);
  const app = oauthApp(provider, env);
  if (!app) return failed("app_missing", state);
  const environment = oauthEnvironment(provider, env);
  let tokens: OAuthTokenBundle;
  let connected: Connected | null;
  try {
    tokens = await exchangeAuthorizationCode(
      provider,
      currentDeliveryFetch(),
      app,
      input.code,
    );
    if (provider === "quickbooks_online") {
      if (!input.realmId) return failed("no_company", state);
      connected = await quickbooksAccount(tokens, input.realmId, environment);
    } else if (provider === "fatture_in_cloud") {
      connected = await fattureInCloudAccount(tokens);
    } else if (provider === "moloni") {
      connected = await moloniAccount(tokens);
    } else {
      connected = await xeroAccount(tokens);
    }
  } catch (error) {
    if (!(error instanceof DeliveryError)) throw error;
    reportServerError(error, {
      surface: "accounting-oauth-callback",
      tags: { provider, code: error.providerCode ?? error.code },
    });
    return failed("exchange_failed", state);
  }
  if (!connected) return failed("no_company", state);
  const account = connected;
  let saved: ConnectionRow;
  try {
    saved = await orgDb(state.organizationId).transaction((o) =>
      saveOAuthConnection(o, {
        organizationId: state.organizationId,
        userId: state.userId,
        memberId: memberRow.id,
        unitId: state.unitId,
        environment,
        remoteAccountId: account.remoteAccountId,
        accountName: account.accountName,
        config: account.config,
        tokens: encryptedTokenColumns(tokens, env),
      }),
    );
  } catch (error) {
    if (error instanceof DomainError) return failed("not_offered", state);
    throw error;
  }
  if (provider === "fatture_in_cloud") {
    await ensureFattureInCloudSubscription(saved, env);
  }
  return { ok: true, provider, returnTo: state.returnTo };
}

export async function revokeAuthorization(
  row: ConnectionRow,
  env: Env,
): Promise<void> {
  const provider = row.provider;
  if (!isOAuthEInvoiceDeliveryProvider(provider)) return;
  const app = oauthApp(provider, env);
  const bundle = storedTokenBundle(row, env);
  if (!app || !bundle) return;
  try {
    await revokeToken(
      provider,
      currentDeliveryFetch(),
      app,
      bundle.refreshToken,
    );
  } catch (error) {
    reportServerError(error, {
      surface: "accounting-oauth-revoke",
      tags: { provider },
    });
  }
}

export async function accountingOptions(
  row: ConnectionRow,
  env: Env,
): Promise<AccountingOptionsDto> {
  const taxKeys = await orgDb(row.organizationId).transaction((o) =>
    sellerTaxKeys(o, row.organizationId, row.unitId),
  );
  const context = await resolveDeliveryContext(row, env);
  const config = context.config;
  if (config.provider === "quickbooks_online") {
    const scoped = { ...context, config };
    const [company, items, taxCodes] = await Promise.all([
      quickbooksCompany(scoped),
      listQuickBooksItems(scoped),
      listQuickBooksTaxCodes(scoped),
    ]);
    if (company.country !== config.companyCountry) {
      await orgDb(row.organizationId).transaction((o) =>
        o
          .update(einvoiceConnection)
          .set({ config: { ...config, companyCountry: company.country } })
          .where(eq(einvoiceConnection.id, row.id)),
      );
    }
    return {
      companyCountry: company.country,
      items,
      accounts: [],
      taxCodes,
      taxKeys,
    };
  }
  if (config.provider === "xero") {
    const scoped = { ...context, config };
    const [accounts, taxCodes] = await Promise.all([
      listXeroAccounts(scoped),
      listXeroTaxRates(scoped),
    ]);
    return { companyCountry: null, items: [], accounts, taxCodes, taxKeys };
  }
  throw new DomainError({
    code: "einvoice_not_accounting",
    status: 400,
    message: "Esta integração não é de contabilidade",
  });
}

export function accountingProviderFailure(
  error: unknown,
  provider: string,
): unknown {
  if (!(error instanceof DeliveryError)) return error;
  return new DomainError({
    code: "einvoice_provider_error",
    status: 502,
    message: `${provider}: ${deliveryErrorText(error.code, error.providerCode, error.message)}`,
  });
}
