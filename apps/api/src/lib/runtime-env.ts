import { loadWorkerConfig, readAuthConfig } from "@calibra-facil/config";
import type { Env } from "@calibra-facil/jobs-core";
import { createJobsEnv } from "@calibra-facil/jobs-core/runtime-env";

export type WorkerRuntimeEnv = Env & {
  API_URL?: string;
  CONTA_AZUL_CLIENT_ID?: string;
  CONTA_AZUL_CLIENT_SECRET?: string;
  CONTA_AZUL_OAUTH_REDIRECT_URI?: string;
  QUICKBOOKS_CLIENT_ID?: string;
  QUICKBOOKS_CLIENT_SECRET?: string;
  QUICKBOOKS_ENVIRONMENT?: string;
  QUICKBOOKS_OAUTH_REDIRECT_URI?: string;
  XERO_CLIENT_ID?: string;
  XERO_CLIENT_SECRET?: string;
  XERO_OAUTH_REDIRECT_URI?: string;
  QUOTE_APPROVAL_CODE_PEPPER?: string;
};

export function createWorkerRuntimeEnv(): WorkerRuntimeEnv {
  const config = loadWorkerConfig();

  return {
    ...createJobsEnv(config),
    API_URL: config.origins.apiUrl,
    CONTA_AZUL_CLIENT_ID: config.integrations.contaAzulClientId,
    CONTA_AZUL_CLIENT_SECRET: config.integrations.contaAzulClientSecret,
    CONTA_AZUL_OAUTH_REDIRECT_URI:
      config.integrations.contaAzulOauthRedirectUri,
    QUICKBOOKS_CLIENT_ID: config.integrations.quickbooksClientId,
    QUICKBOOKS_CLIENT_SECRET: config.integrations.quickbooksClientSecret,
    QUICKBOOKS_ENVIRONMENT: config.integrations.quickbooksEnvironment,
    QUICKBOOKS_OAUTH_REDIRECT_URI:
      config.integrations.quickbooksOauthRedirectUri,
    XERO_CLIENT_ID: config.integrations.xeroClientId,
    XERO_CLIENT_SECRET: config.integrations.xeroClientSecret,
    XERO_OAUTH_REDIRECT_URI: config.integrations.xeroOauthRedirectUri,
    QUOTE_APPROVAL_CODE_PEPPER: readAuthConfig().quoteApprovalCodePepper,
  };
}
