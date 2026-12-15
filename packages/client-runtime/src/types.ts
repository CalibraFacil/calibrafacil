import type { z } from "zod";
import type {
  AssetStatus,
  ReferenceStandardStatus,
} from "@calibra-facil/schemas/machines";
import type {
  AccreditedScopeLineSchema,
  AdjustMaterialStockSchema,
  MassCompositionProfileCreateSchema,
  CreateCustomerSchema,
  CreateCustomerGroupSchema,
  CreateJobSchema,
  CreateMaterialSchema,
  CreateNonConformanceSchema,
  CreateServiceOrderSchema,
  FromTemplateSchema,
  UpdateCustomerSchema,
  UpdateMaterialSchema,
  UpdateNotificationPreferencesSchema,
} from "@calibra-facil/schemas";
import type { OrganizationMediaApi } from "./modules/organization-media";
import type { AccreditationsApi } from "./modules/accreditations";
import type { ProfileMediaApi } from "./modules/profile-media";
import type { LabSetupApi } from "./modules/lab-setup";
import type { EndpointGroups } from "@calibra-facil/contracts";
import type { EndpointClient } from "./transport/endpoint-client";
import type { CustomersApi } from "./modules/customers";
import type { FinanceApi } from "./modules/finance";
import type { CreditNotesApi } from "./modules/credit-notes";
import type { EInvoiceDeliveryApi } from "./modules/einvoice-delivery";
import type { EntityLabelsApi } from "./modules/entity-labels";
import type { JobsApi } from "./modules/jobs";
import type { EnvironmentalLimitsApi } from "./modules/environmental-limits";
import type { MethodsApi } from "./modules/methods";
import type { ServiceOrdersApi } from "./modules/service-orders";
import type { SignaturesApi } from "./modules/signatures";
import type { StandardsApi } from "./modules/standards";
import type { MarksApi } from "./modules/marks";
import type { UnitsApi } from "./modules/units";

export type AdjustMaterialStockInput = z.input<
  typeof AdjustMaterialStockSchema
>;
export type CreateCustomerInput = z.input<typeof CreateCustomerSchema>;
export type CreateCustomerGroupInput = z.input<
  typeof CreateCustomerGroupSchema
>;
export type CreateJobInput = z.input<typeof CreateJobSchema>;
export type CreateMaterialInput = z.input<typeof CreateMaterialSchema>;
export type CreateNonConformanceInput = z.input<
  typeof CreateNonConformanceSchema
>;
export type UpdateCustomerInput = z.input<typeof UpdateCustomerSchema>;
export type UpdateMaterialInput = z.input<typeof UpdateMaterialSchema>;
export type UpdateNotificationPreferencesInput = z.input<
  typeof UpdateNotificationPreferencesSchema
>;

import type {
  ActivationChecklistResponse,
  ActivationStepId,
  FinanceAccessResponse,
  LabSetupMetadata,
  PortalDomainResponse,
  SigningCertificate,
  SigningCertificatesListResponse,
  SigningProfileState,
  SsoSettingsResponse,
  SsoVerificationRecord,
  UnsignedIssuanceSetting,
  AssetAuditLogEntry,
  AssetDetail,
  AssetsListResponse,
  ServiceOrderCommunicationStatus,
  ServiceOrderDetail,
  ServiceOrdersListResponse,
  ApiKeySecretResponse,
  ApiKeysListResponse,
  EmailDomainResponse,
  NotificationPreferencesResponse,
  NotificationSummary,
  NotificationsListResponse,
  UnreadNotificationsResponse,
  CertificateNumberingConfig,
  CertificateNumberingProfileResponse,
  AssetTypeListItem,
  AssetTypesResponse,
  CnpjLookupResult,
  DashboardJob,
  DashboardRequestProgress,
  DashboardRequestProgressData,
  DashboardStats,
  DashboardWorkload,
  DashboardWorkloadTechnician,
  MySignatureResponse,
  SignatureUploadResponse,
  UpdateCertificateNumberingProfileResponse,
  CustomerDetail,
  CustomerGroupDetailData,
  CustomerGroupsListData,
  CustomersListResponse,
  MethodDetail,
  MethodGovernance,
  MethodsListResponse,
  MethodTemplateCatalogEntry,
  AccreditedScopeLine as ContractAccreditedScopeLine,
  AccreditedScopeResponse as ContractAccreditedScopeResponse,
  AdjustMaterialStockResponse,
  MaterialRecord,
  MaterialsListResponse,
  SaveAccreditedScopeLineResponse as ContractSaveAccreditedScopeLineResponse,
  ScopeMethodOption as ContractScopeMethodOption,
  ServiceAuditLogEntry,
  ServiceRecord,
  ServicesListResponse,
  JobStatus,
  LocalAttachment,
  LocalAttachmentsResponse,
  LocalBlockedOutboxEventsResponse,
  LocalDeadOutboxEvent,
  LocalDeadOutboxEventsResponse,
  LocalSessionSnapshotResponse,
  LocalSyncConflict,
  LocalSyncConflictsResponse,
  MassCompositionProfile,
  MassCompositionProfilesResponse,
  Standard,
  StandardsListResponse,
  SyncStatusSnapshot,
  UnitsContext,
} from "@calibra-facil/contracts";
export type { JobExecutionPayload } from "./jobs";
export type {
  AssetRecord,
  EffectiveEnvironmentalLimitsResponse,
  EnvironmentalLimit,
  EnvironmentalLimitsResponse,
} from "@calibra-facil/contracts";
export type {
  LocalAttachment,
  LocalAttachmentsResponse,
  LocalBlockedOutboxEventsResponse,
  LocalDeadOutboxEvent,
  LocalDeadOutboxEventsResponse,
  LocalSessionSnapshotResponse,
  LocalSyncConflict,
  LocalSyncConflictsResponse,
} from "@calibra-facil/contracts";

export type { JobsApi };

export type SyncReconcileResult = {
  reconciled: boolean;
  reason?: string;
};

export interface SyncApi {
  getSession(): Promise<LocalSessionSnapshotResponse>;
  reconcile(): Promise<SyncReconcileResult>;
  listConflicts(input?: {
    status?: LocalSyncConflict["status"];
    limit?: number;
  }): Promise<LocalSyncConflictsResponse>;
  resolveConflict(
    id: string,
    status?: "resolved" | "discarded_by_user",
    reason?: string,
  ): Promise<{ data: LocalSyncConflict }>;
  listDeadEvents(): Promise<LocalDeadOutboxEventsResponse>;
  listBlockedEvents(): Promise<LocalBlockedOutboxEventsResponse>;
  discardDeadEvent(
    eventId: string,
    reason?: string,
  ): Promise<{
    data: LocalDeadOutboxEvent;
    syncStatus: SyncStatusSnapshot;
  }>;
  requeueDeadEvent(eventId: string): Promise<{
    data: { eventId: string };
    syncStatus: SyncStatusSnapshot;
  }>;
}

export interface AttachmentsApi {
  list(input?: {
    entityType?: string;
    entityId?: string;
    limit?: number;
  }): Promise<LocalAttachmentsResponse>;
  upload(input: {
    entityType: string;
    entityId: string;
    file: Blob;
    fileName?: string;
  }): Promise<LocalAttachment>;
}

export type ServicesListData = ServicesListResponse;
export type ServiceDetailData = ServiceRecord;
export type { ServiceAuditLogEntry };

export type MaterialsListData = MaterialsListResponse;
export type MaterialDetailData = MaterialRecord;
export type AdjustMaterialStockData = AdjustMaterialStockResponse;

export type MethodsListData = MethodsListResponse;
export type MethodDetailData = MethodDetail;
export type { MethodGovernance, MethodTemplateCatalogEntry };
export type MethodFromTemplateInput = z.input<typeof FromTemplateSchema>;
export type { MethodsApi };

export type StandardStatus = ReferenceStandardStatus;

export type StandardData = Standard;
export type StandardsListData = StandardsListResponse;

export type MassCompositionProfileDto = MassCompositionProfile;
export type MassCompositionProfilesData = MassCompositionProfilesResponse;
export type MassCompositionProfileWriteInput = z.input<
  typeof MassCompositionProfileCreateSchema
>;
export type { StandardsApi };

export type { CnpjLookupResult };
export type CustomersListData = CustomersListResponse;
export type CustomerDetailData = CustomerDetail;
export type { CreditNotesApi, CustomersApi, EInvoiceDeliveryApi, FinanceApi };

export type { CustomerGroupDetailData, CustomerGroupsListData };

export type { AssetStatus };
export type AssetsListData = AssetsListResponse;
export type AssetDetailData = AssetDetail;
export type { AssetAuditLogEntry };

export type AssetTypesListData = AssetTypesResponse;
export type { AssetTypeListItem };

export type { EnvironmentalLimitsApi };

export type AccreditedScopeLine = ContractAccreditedScopeLine;
export type ScopeMethodOption = ContractScopeMethodOption;
export type AccreditedScopeResponse = ContractAccreditedScopeResponse;
export type SaveAccreditedScopeLineInput = z.input<
  typeof AccreditedScopeLineSchema
>;
export type SaveAccreditedScopeLineResponse =
  ContractSaveAccreditedScopeLineResponse;

export type CreateServiceOrderInput = z.input<typeof CreateServiceOrderSchema>;
export type ServiceOrdersListData = ServiceOrdersListResponse;
export type {
  ServiceOrderCommunicationStatus,
  ServiceOrderDetail,
  ServiceOrdersApi,
};

export type DashboardJobStatus = JobStatus;
export type {
  DashboardJob,
  DashboardRequestProgress,
  DashboardRequestProgressData,
  DashboardStats,
  DashboardWorkload,
  DashboardWorkloadTechnician,
};

export type DashboardUnitsResponse = UnitsContext;
export type { UnitsApi };

export type {
  ActivationChecklistResponse,
  ActivationStepId,
  FinanceAccessResponse,
};

export type { SsoSettingsResponse, SsoVerificationRecord };

export type { ApiKeySecretResponse, ApiKeysListResponse };

export type { EntityLabelsApi };

export type CertificateNumberingResetScope =
  CertificateNumberingConfig["sequence"]["resetScope"];
export type {
  CertificateNumberingConfig,
  CertificateNumberingProfileResponse,
  UpdateCertificateNumberingProfileResponse,
};

export type { PortalDomainResponse };

export type { EmailDomainResponse };

export type {
  NotificationPreferencesResponse,
  NotificationSummary,
  NotificationsListResponse,
  UnreadNotificationsResponse,
};

export type { MySignatureResponse, SignatureUploadResponse, SignaturesApi };

export type { AccreditationsApi, OrganizationMediaApi, ProfileMediaApi };

export type {
  SigningCertificate,
  SigningCertificatesListResponse,
  SigningProfileState,
  UnsignedIssuanceSetting,
};

export type { LabSetupApi, LabSetupMetadata };

export type { MarksApi };

type ClientModules = {
  customers: CustomersApi;
  finance: FinanceApi;
  creditNotes: CreditNotesApi;
  marks: MarksApi;
  einvoiceDelivery: EInvoiceDeliveryApi;
  units: UnitsApi;
  jobs: JobsApi;
  environmentalLimits: EnvironmentalLimitsApi;
  entityLabels: EntityLabelsApi;
  labSetup: LabSetupApi;
  methods: MethodsApi;
  serviceOrders: ServiceOrdersApi;
  signatures: SignaturesApi;
  profileMedia: ProfileMediaApi;
  organizationMedia: OrganizationMediaApi;
  accreditations: AccreditationsApi;
  standards: StandardsApi;
};

export type CalibraApi = {
  [Namespace in keyof EndpointGroups]: Namespace extends keyof ClientModules
    ? ClientModules[Namespace]
    : EndpointClient<EndpointGroups[Namespace]>;
} & {
  sync: SyncApi;
  attachments: AttachmentsApi;
};
