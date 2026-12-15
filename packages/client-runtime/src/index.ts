import type { CalibraApi } from "./types";
import type { CreateCloudApiClientOptions } from "./transport/cloud";
import {
  createCloudEndpointTransport,
  endpointClients,
} from "./transport/endpoint-client";
import type { CreateDesktopHybridApiClientOptions } from "./transport/desktop";
import {
  composeDesktopHybridApi,
  createDesktopApiClient,
  createDesktopBackgroundSyncRequester,
} from "./transport/desktop-client";
import { ENDPOINT_GROUPS } from "@calibra-facil/contracts";
import { createCloudAttachmentsApi } from "./modules/attachments";
import { createCloudSyncApi } from "./modules/sync";
import { createCustomersApi } from "./modules/customers";
import { createEntityLabelsApi } from "./modules/entity-labels";
import { createFinanceApi } from "./modules/finance";
import { createCreditNotesApi } from "./modules/credit-notes";
import { createEInvoiceDeliveryApi } from "./modules/einvoice-delivery";
import { createEnvironmentalLimitsApi } from "./modules/environmental-limits";
import { createJobsApi } from "./modules/jobs";
import { createLabSetupApi } from "./modules/lab-setup";
import { createMethodsApi } from "./modules/methods";
import { createOrganizationMediaApi } from "./modules/organization-media";
import { createAccreditationsApi } from "./modules/accreditations";
import { createProfileMediaApi } from "./modules/profile-media";
import { createServiceOrdersApi } from "./modules/service-orders";
import { createSignaturesApi } from "./modules/signatures";
import { createStandardsApi } from "./modules/standards";
import { createMarksApi } from "./modules/marks";
import { createUnitsApi } from "./modules/units";

export type { CreateCloudApiClientOptions } from "./transport/cloud";
export type { CreateDesktopHybridApiClientOptions } from "./transport/desktop";
export { isDesktopRuntime } from "./transport/desktop";
export { createDesktopApiClient } from "./transport/desktop-client";

export * from "./types";
export * from "./data-policy";
export * from "./availability";
export function createCloudApiClient(
  options: CreateCloudApiClientOptions,
): CalibraApi {
  const transport = createCloudEndpointTransport(options);

  return {
    ...endpointClients(ENDPOINT_GROUPS, transport, options),
    customers: createCustomersApi(transport, options),
    finance: createFinanceApi(transport, options),
    creditNotes: createCreditNotesApi(transport, options),
    marks: createMarksApi(transport, options),
    einvoiceDelivery: createEInvoiceDeliveryApi(transport, options),
    units: createUnitsApi(transport, options),
    jobs: createJobsApi(transport, options),
    environmentalLimits: createEnvironmentalLimitsApi(transport, options),
    entityLabels: createEntityLabelsApi(transport, options),
    labSetup: createLabSetupApi(transport, options),
    methods: createMethodsApi(transport, options),
    serviceOrders: createServiceOrdersApi(transport, options),
    signatures: createSignaturesApi(transport, options),
    profileMedia: createProfileMediaApi(transport, options),
    organizationMedia: createOrganizationMediaApi(transport, options),
    accreditations: createAccreditationsApi(transport, options),
    standards: createStandardsApi(transport, options),
    sync: createCloudSyncApi(),
    attachments: createCloudAttachmentsApi(),
  };
}

export function createDesktopHybridApiClient(
  options: CreateDesktopHybridApiClientOptions,
): CalibraApi {
  const cloud = createCloudApiClient(options.cloud);
  const local = createDesktopApiClient(options.local);
  const requestBackgroundSync = createDesktopBackgroundSyncRequester(
    options.local,
  );

  return composeDesktopHybridApi(cloud, local, requestBackgroundSync);
}
