import type { LegalInvoiceOptionsDto } from "@calibra-facil/contracts/einvoice-delivery";
import { einvoiceConnection } from "@calibra-facil/db/schema";
import {
  createFattureInCloudSubscription,
  createHoldedWebhook,
  deleteFattureInCloudSubscription,
  deleteHoldedWebhook,
  findMoloniProduct,
  listFattureInCloudVatTypes,
  listHoldedOptions,
  listMoloniOptions,
  readHoldedCredential,
  serializeHoldedCredential,
} from "@calibra-facil/einvoice-delivery";
import {
  FATTURE_IN_CLOUD_PAYMENT_METHODS,
  type MoloniConnectionConfig,
} from "@calibra-facil/shared/einvoice-delivery";
import { eq } from "drizzle-orm";
import { DomainError, invalid } from "../../../lib/domain-errors";
import { orgDb } from "../../../lib/org-db";
import { reportServerError } from "../../../lib/observability";
import { encryptIntegrationSecret } from "../integrations/credentials";
import type { IntegrationsEnv } from "../integrations/integrations-env";
import {
  fattureInCloudWebhookUrl,
  resolveDeliveryContext,
} from "./accounting-auth";
import { sellerTaxKeys } from "./seller-tax-keys";
import { webhookUrlOf, type ConnectionRow } from "./connections";

type Env = IntegrationsEnv;

export async function legalInvoiceOptions(
  row: ConnectionRow,
  env: Env,
): Promise<LegalInvoiceOptionsDto> {
  const taxKeys = await orgDb(row.organizationId).transaction((o) =>
    sellerTaxKeys(o, row.organizationId, row.unitId),
  );
  const context = await resolveDeliveryContext(row, env);
  const config = context.config;
  const empty: LegalInvoiceOptionsDto = {
    companies: [],
    taxKeys,
    taxCodes: [],
    exemptions: [],
    invoiceSeries: [],
    creditNoteSeries: [],
    maturityDates: [],
    paymentMethods: [],
  };
  if (config.provider === "fatture_in_cloud") {
    const vatTypes = await listFattureInCloudVatTypes({ ...context, config });
    return {
      ...empty,
      companies: config.companies,
      taxCodes: vatTypes,
      paymentMethods: FATTURE_IN_CLOUD_PAYMENT_METHODS.map((code) => ({
        id: code,
        name: code,
      })),
    };
  }
  if (config.provider === "moloni") {
    const options = await listMoloniOptions({ ...context, config });
    return {
      ...empty,
      companies: config.companies,
      taxCodes: options.taxes.map((tax) => ({ ...tax, nature: null })),
      exemptions: options.exemptions,
      invoiceSeries: options.documentSets,
      creditNoteSeries: options.documentSets,
      maturityDates: options.maturityDates,
      paymentMethods: options.paymentMethods,
    };
  }
  if (config.provider === "holded") {
    const options = await listHoldedOptions({ ...context, config });
    return {
      ...empty,
      taxCodes: options.taxes.map((tax) => ({ ...tax, nature: null })),
      invoiceSeries: options.invoiceSeries,
      creditNoteSeries: options.creditNoteSeries,
    };
  }
  throw new DomainError({
    code: "einvoice_provider_mismatch",
    status: 400,
    message: "Esta integração não emite a fatura legal",
  });
}

export async function ensureFattureInCloudSubscription(
  row: ConnectionRow,
  env: Env,
): Promise<void> {
  const config = row.config;
  if (config.provider !== "fatture_in_cloud") return;
  try {
    const context = await resolveDeliveryContext(row, env);
    const scoped = { ...context, config };
    if (config.subscriptionId) {
      await deleteFattureInCloudSubscription(
        scoped,
        config.subscriptionId,
      ).catch(() => undefined);
    }
    const subscriptionId = await createFattureInCloudSubscription(
      scoped,
      fattureInCloudWebhookUrl(env),
    );
    await orgDb(row.organizationId).transaction((o) =>
      o
        .update(einvoiceConnection)
        .set({ config: { ...config, subscriptionId } })
        .where(eq(einvoiceConnection.id, row.id)),
    );
  } catch (error) {
    reportServerError(error, {
      surface: "legal-invoice-subscription",
      tags: { provider: row.provider },
    });
  }
}

export async function registerHoldedWebhook(
  row: ConnectionRow,
  webhookToken: string | null,
  env: Env,
): Promise<void> {
  const config = row.config;
  if (config.provider !== "holded" || !webhookToken) return;
  try {
    const context = await resolveDeliveryContext(row, env);
    const scoped = { ...context, config };
    if (config.webhookId) {
      await deleteHoldedWebhook(scoped, config.webhookId).catch(
        () => undefined,
      );
    }
    const created = await createHoldedWebhook(
      scoped,
      `${webhookUrlOf(env, row.publicId)}/${webhookToken}`,
    );
    if (!created) return;
    const credential = readHoldedCredential(context.secret);
    const encrypted = encryptIntegrationSecret(
      serializeHoldedCredential({
        apiKey: credential.apiKey,
        webhookSecret: created.secret,
      }),
      env,
    );
    await orgDb(row.organizationId).transaction((o) =>
      o
        .update(einvoiceConnection)
        .set({
          config: { ...config, webhookId: created.id },
          encryptedSecret: encrypted.encryptedSecret,
          secretIv: encrypted.secretIv,
        })
        .where(eq(einvoiceConnection.id, row.id)),
    );
  } catch (error) {
    reportServerError(error, {
      surface: "legal-invoice-webhook",
      tags: { provider: row.provider },
    });
  }
}

export async function removeLegalInvoiceWebhooks(
  row: ConnectionRow,
  env: Env,
): Promise<void> {
  const config = row.config;
  try {
    if (config.provider === "fatture_in_cloud" && config.subscriptionId) {
      const context = await resolveDeliveryContext(row, env);
      await deleteFattureInCloudSubscription(
        { ...context, config },
        config.subscriptionId,
      );
    }
    if (config.provider === "holded" && config.webhookId) {
      const context = await resolveDeliveryContext(row, env);
      await deleteHoldedWebhook({ ...context, config }, config.webhookId);
    }
  } catch (error) {
    reportServerError(error, {
      surface: "legal-invoice-webhook-removal",
      tags: { provider: row.provider },
    });
  }
}

export async function resolveMoloniProduct(
  row: ConnectionRow,
  next: MoloniConnectionConfig,
  env: Env,
): Promise<MoloniConnectionConfig> {
  const reference = next.productReference?.trim() || null;
  if (!reference) return { ...next, productReference: null, productId: null };
  const current = row.config;
  if (
    current.provider === "moloni" &&
    current.companyId === next.companyId &&
    current.productReference === reference &&
    current.productId
  ) {
    return {
      ...next,
      productReference: reference,
      productId: current.productId,
    };
  }
  const context = await resolveDeliveryContext(row, env);
  const productId = await findMoloniProduct(
    { ...context, config: { ...next, productReference: reference } },
    reference,
  );
  if (!productId) {
    throw invalid(
      "einvoice_mapping_missing",
      `O Moloni não tem um artigo com a referência ${reference}`,
    );
  }
  return { ...next, productReference: reference, productId };
}
