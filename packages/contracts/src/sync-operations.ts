import { translateUiText, uiText } from "@calibra-facil/shared/ui-text";

export const SYNC_ATTACHMENT_UPLOAD_PROTOCOL_VERSION = 4;

export const SYNC_MIN_PROTOCOL_VERSION = 3;

export const SYNC_COMMAND_ENTITY_TYPES = [
  "asset",
  "attachment",
  "calibration_job",
  "mark_entry",
  "service_order",
] as const;

export type SyncCommandEntityType = (typeof SYNC_COMMAND_ENTITY_TYPES)[number];

export type SyncOperationPermission = {
  readonly [resource: string]: readonly string[];
};

export type SyncOperationOrdering = "create" | "follow";

export type SyncOperationDefinition = {
  readonly label: string;
  readonly regulated: boolean;
  readonly ordering: SyncOperationOrdering;
  readonly permission: SyncOperationPermission;
  readonly onlineRoute: string;
  readonly minProtocolVersion: number;
  readonly uploadsFile: boolean;
};

export const SYNC_OPERATIONS = {
  create_local_asset: {
    label: uiText("Cadastro de instrumento"),
    regulated: false,
    ordering: "create",
    permission: { equipment: ["create"] },
    onlineRoute: "POST /api/assets",
    minProtocolVersion: SYNC_MIN_PROTOCOL_VERSION,
    uploadsFile: false,
  },
  save_local_execution: {
    label: uiText("Rascunho da execução"),
    regulated: true,
    ordering: "follow",
    permission: { calibration: ["execute"] },
    onlineRoute: "POST /api/jobs/:id/execute",
    minProtocolVersion: SYNC_MIN_PROTOCOL_VERSION,
    uploadsFile: false,
  },
  submit_local_execution: {
    label: uiText("Envio da execução para aprovação"),
    regulated: true,
    ordering: "follow",
    permission: { calibration: ["submit"] },
    onlineRoute: "POST /api/jobs/:id/submit",
    minProtocolVersion: SYNC_MIN_PROTOCOL_VERSION,
    uploadsFile: false,
  },
  create_local_service_order_intake: {
    label: uiText("Recebimento de ordem de serviço"),
    regulated: false,
    ordering: "create",
    permission: { service_order: ["create"] },
    onlineRoute: "POST /api/service-orders",
    minProtocolVersion: SYNC_MIN_PROTOCOL_VERSION,
    uploadsFile: false,
  },
  create_local_attachment: {
    label: uiText("Anexo"),
    regulated: false,
    ordering: "create",
    permission: { calibration: ["create"] },
    onlineRoute: "POST /api/sync/attachments/init-upload",
    minProtocolVersion: SYNC_ATTACHMENT_UPLOAD_PROTOCOL_VERSION,
    uploadsFile: true,
  },
  record_local_mark_entries: {
    label: uiText("Marcas retiradas e apostas"),
    regulated: true,
    ordering: "follow",
    permission: { mark: ["read"] },
    onlineRoute: "POST /api/marks/entries",
    minProtocolVersion: SYNC_MIN_PROTOCOL_VERSION,
    uploadsFile: false,
  },
} as const satisfies Record<string, SyncOperationDefinition>;

export type SyncOperationName = keyof typeof SYNC_OPERATIONS;

export const RETIRED_SYNC_OPERATIONS = {
  update_local_asset: {
    label: uiText("Edição de instrumento"),
    ordering: "follow",
  },
  create_local_customer: {
    label: uiText("Cadastro de cliente"),
    ordering: "create",
  },
  update_local_customer: {
    label: uiText("Edição de cliente"),
    ordering: "follow",
  },
  update_local_customer_compliance: {
    label: uiText("Conformidade do cliente"),
    ordering: "follow",
  },
  create_local_job_draft: {
    label: uiText("Abertura de calibração"),
    ordering: "create",
  },
  create_local_non_conformance: {
    label: uiText("Registro de não conformidade"),
    ordering: "create",
  },
  create_local_service_order_quote_draft: {
    label: uiText("Orçamento da ordem de serviço"),
    ordering: "create",
  },
  save_local_service_order_execution_notes: {
    label: uiText("Notas da execução da OS"),
    ordering: "follow",
  },
  create_local_service_order_delivery_document_draft: {
    label: uiText("Documento de entrega"),
    ordering: "create",
  },
  create_local_certificate_draft: {
    label: uiText("Rascunho de certificado"),
    ordering: "create",
  },
  generate_local_certificate_pdf: {
    label: uiText("Publicação de certificado"),
    ordering: "follow",
  },
} as const satisfies Record<
  string,
  { readonly label: string; readonly ordering: SyncOperationOrdering }
>;

export const RETIRED_SYNC_ENTITY_TYPES = [
  "customer",
  "non_conformance",
  "service_order_execution",
  "service_order_quote",
  "service_order_delivery_document",
  "certificate_draft",
] as const;

export type RetiredSyncEntityType = (typeof RETIRED_SYNC_ENTITY_TYPES)[number];

export function isSyncCommandOperation(
  value: string,
): value is SyncOperationName {
  return Object.hasOwn(SYNC_OPERATIONS, value);
}

export function syncOperationLabel(
  operation: string | null,
): string | undefined {
  if (operation === null) return undefined;
  const label = isSyncCommandOperation(operation)
    ? SYNC_OPERATIONS[operation].label
    : Object.entries(RETIRED_SYNC_OPERATIONS).find(
        ([candidate]) => candidate === operation,
      )?.[1].label;
  return label === undefined ? undefined : translateUiText(label);
}

export function isRegulatedSyncOperation(operation: string): boolean {
  return (
    isSyncCommandOperation(operation) && SYNC_OPERATIONS[operation].regulated
  );
}

export function isCreateSyncOperation(operation: string): boolean {
  if (isSyncCommandOperation(operation)) {
    return SYNC_OPERATIONS[operation].ordering === "create";
  }
  return Object.entries(RETIRED_SYNC_OPERATIONS).some(
    ([candidate, definition]) =>
      candidate === operation && definition.ordering === "create",
  );
}
