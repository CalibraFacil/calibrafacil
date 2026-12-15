import { translateUiText, uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { syncEventSchema } from "./sync";

export const SYNC_PROTOCOL_VERSION = 4;

export const SYNC_ATTACHMENT_UPLOAD_PROTOCOL_VERSION = 4;

export const SYNC_MIN_PROTOCOL_VERSION = 3;

export const SYNC_DESKTOP_VERSION_FLOOR = "0.3.0";

const jsonObjectSchema = z.record(z.string(), z.unknown());

const syncExecutionPayloadSchema = z.looseObject({
  remoteId: z.number().int().positive().optional(),
  data: jsonObjectSchema.nullable().optional(),
  results: jsonObjectSchema.nullable().optional(),
  status: z.string().optional(),
  performedAt: z.string().nullable().optional(),
  backdateReason: z.string().nullable().optional(),
  methodDeviations: z.string().nullable().optional(),
  executionPayloadVersion: z.number().int().positive().optional(),
});

const envelopeShape = syncEventSchema.shape;

export const SYNC_COMMAND_ENTITY_TYPES = [
  "asset",
  "attachment",
  "calibration_job",
  "mark_entry",
  "service_order",
] as const;

export type SyncCommandEntityType = (typeof SYNC_COMMAND_ENTITY_TYPES)[number];

function command<
  Entity extends SyncCommandEntityType,
  Operation extends string,
  Payload extends z.ZodType,
>(entityType: Entity, operation: Operation, payload: Payload) {
  return z.object({
    ...envelopeShape,
    entityType: z.literal(entityType),
    operation: z.literal(operation),
    payload,
  });
}

const syncCreateAssetPayloadSchema = z.looseObject({
  customerId: z.number().int().optional(),
  assetTypeId: z.number().int().optional(),
  name: z.string().optional(),
  serialNumber: z.string().optional(),
  tag: z.string().optional(),
  manufacturer: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  status: z.string().optional(),
  baseMeasurementUnit: z.string().nullable().optional(),
  comments: z.string().nullable().optional(),
  metrologyRegime: z.string().optional(),
});

const syncServiceOrderIntakePayloadSchema = z.looseObject({
  customerId: z.number().int().optional(),
  assetId: z.number().int().optional(),
  claimedDefect: z.string().optional(),
  intakeCondition: z.string().optional(),
  intakeType: z.string().optional(),
  priority: z.string().optional(),
  responsibleTechnicianId: z.string().nullable().optional(),
  sourceServiceOrderId: z.number().int().nullable().optional(),
});

export const syncAttachmentPayloadSchema = z.looseObject({
  attachmentId: z.string().optional(),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  localPath: z.string().optional(),
  contentHash: z.string().optional(),
  mimeType: z.string().optional(),
  sizeBytes: z.number().optional(),
});

export const syncMarkEntriesPayloadSchema = z.looseObject({
  serviceOrderId: z.number().int().positive().nullable().optional(),
  calibrationJobId: z.number().int().positive().nullable().optional(),
  entries: z.array(jsonObjectSchema).max(60).optional(),
  noSealRemovedDeclared: z.boolean().nullable().optional(),
  serviceNotPerformed: z.boolean().nullable().optional(),
});

const createLocalAssetCommandSchema = command(
  "asset",
  "create_local_asset",
  syncCreateAssetPayloadSchema,
);
const saveLocalExecutionCommandSchema = command(
  "calibration_job",
  "save_local_execution",
  syncExecutionPayloadSchema,
);
const submitLocalExecutionCommandSchema = command(
  "calibration_job",
  "submit_local_execution",
  syncExecutionPayloadSchema,
);
const createLocalServiceOrderIntakeCommandSchema = command(
  "service_order",
  "create_local_service_order_intake",
  syncServiceOrderIntakePayloadSchema,
);
const createLocalAttachmentCommandSchema = command(
  "attachment",
  "create_local_attachment",
  syncAttachmentPayloadSchema,
);

const recordLocalMarkEntriesCommandSchema = command(
  "mark_entry",
  "record_local_mark_entries",
  syncMarkEntriesPayloadSchema,
);

const syncCommandSchema = z.discriminatedUnion("operation", [
  createLocalAssetCommandSchema,
  saveLocalExecutionCommandSchema,
  submitLocalExecutionCommandSchema,
  createLocalServiceOrderIntakeCommandSchema,
  createLocalAttachmentCommandSchema,
  recordLocalMarkEntriesCommandSchema,
]);

export type SyncCommand = z.infer<typeof syncCommandSchema>;
export type SyncCommandOperation = SyncCommand["operation"];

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
} as const satisfies Record<SyncCommandOperation, SyncOperationDefinition>;

const SYNC_OPERATION_DEFINITIONS: ReadonlyMap<string, SyncOperationDefinition> =
  new Map(Object.entries(SYNC_OPERATIONS));

export function isSyncOperationCarriedBy(
  operation: string,
  protocolVersion: number,
): boolean {
  const definition = SYNC_OPERATION_DEFINITIONS.get(operation);
  return !definition || protocolVersion >= definition.minProtocolVersion;
}

export function syncOperationUploadsFile(operation: string): boolean {
  return SYNC_OPERATION_DEFINITIONS.get(operation)?.uploadsFile ?? false;
}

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

export const SYNC_COMMAND_OPERATIONS: readonly SyncCommandOperation[] =
  syncCommandSchema.options.map((member) => member.shape.operation.value);

export function isSyncCommandOperation(
  value: string,
): value is SyncCommandOperation {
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

export const SYNC_CREATE_OPERATIONS: readonly string[] = [
  ...SYNC_COMMAND_OPERATIONS,
  ...Object.keys(RETIRED_SYNC_OPERATIONS),
].filter(isCreateSyncOperation);

export type SyncCommandParseResult =
  | { ok: true; command: SyncCommand }
  | {
      ok: false;
      kind: "unsupported_operation" | "invalid";
      reason: string;
    };

export function parseSyncCommand(event: unknown): SyncCommandParseResult {
  const parsed = syncCommandSchema.safeParse(event);
  if (parsed.success) return { ok: true, command: parsed.data };

  const envelope = syncEventSchema.safeParse(event);
  if (!envelope.success) {
    return {
      ok: false,
      kind: "invalid",
      reason: `Sync event envelope is invalid: ${describeIssues(envelope.error)}.`,
    };
  }

  const { operation, entityType } = envelope.data;
  const member = syncCommandSchema.options.find(
    (candidate) => candidate.shape.operation.value === operation,
  );
  const expectedEntityType =
    member && member.shape.entityType instanceof z.ZodLiteral
      ? member.shape.entityType.value
      : null;
  if (
    !member ||
    (expectedEntityType !== null && expectedEntityType !== entityType)
  ) {
    return {
      ok: false,
      kind: "unsupported_operation",
      reason: `Sync operation ${operation} on ${entityType} is not supported by this server.`,
    };
  }

  return {
    ok: false,
    kind: "invalid",
    reason: `Sync event ${operation} does not match its schema: ${describeIssues(parsed.error)}.`,
  };
}

function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => {
      const path = issue.path.map(String).join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join("; ");
}

const pushRequestHeaderShape = {
  deviceId: z.string(),
  clientBatchId: z.string(),
  baseCursor: z.string().nullable(),
  protocolVersion: z.number().int().positive().optional(),
  desktopVersion: z.string().min(1).optional(),
  sentAt: z.string().datetime().optional(),
};

export const syncPushRequestSchema = z.object({
  ...pushRequestHeaderShape,
  events: z.array(syncEventSchema),
});

export const syncPushRequestEnvelopeSchema = z.object({
  ...pushRequestHeaderShape,
  events: z.array(z.unknown()),
});

export type SyncPushRequest = z.infer<typeof syncPushRequestSchema>;

export const DESKTOP_UPDATE_REQUIRED_CODE = "DESKTOP_UPDATE_REQUIRED";

export const syncUpdateRequiredResponseSchema = z.object({
  code: z.literal(DESKTOP_UPDATE_REQUIRED_CODE),
  minimumVersion: z.string(),
  desktopVersion: z.string().nullable(),
  message: z.string(),
});

export type SyncUpdateRequiredResponse = z.infer<
  typeof syncUpdateRequiredResponseSchema
>;

export function desktopUpdateRequiredMessage(minimumVersion: string): string {
  return `Esta versão do Calibra Fácil Desktop não pode mais sincronizar. Atualize para a versão ${minimumVersion} ou posterior. Suas alterações pendentes foram mantidas e serão enviadas depois da atualização.`;
}

export function buildSyncUpdateRequiredResponse(input: {
  minimumVersion: string;
  desktopVersion: string | null;
}): SyncUpdateRequiredResponse {
  return {
    code: DESKTOP_UPDATE_REQUIRED_CODE,
    minimumVersion: input.minimumVersion,
    desktopVersion: input.desktopVersion,
    message: desktopUpdateRequiredMessage(input.minimumVersion),
  };
}

export const SYNC_PROTOCOL_UNSUPPORTED_CODE = "SYNC_PROTOCOL_UNSUPPORTED";

export const syncProtocolUnsupportedResponseSchema = z.object({
  code: z.literal(SYNC_PROTOCOL_UNSUPPORTED_CODE),
  supportedProtocolVersion: z.number().int().positive(),
  message: z.string(),
});

export function buildSyncProtocolUnsupportedResponse(requested: number) {
  return {
    code: SYNC_PROTOCOL_UNSUPPORTED_CODE,
    supportedProtocolVersion: SYNC_PROTOCOL_VERSION,
    message: `Sync protocol ${requested} is newer than the cloud supports (${SYNC_PROTOCOL_VERSION}).`,
  } satisfies z.infer<typeof syncProtocolUnsupportedResponseSchema>;
}

type ParsedVersion = {
  numbers: readonly [number, number, number];
  prerelease: string | null;
};

const VERSION_PATTERN =
  /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

function parseVersion(value: string): ParsedVersion | null {
  const match = VERSION_PATTERN.exec(value.trim());
  if (!match) return null;
  const [, major, minor, patch, prerelease] = match;
  if (major === undefined || minor === undefined || patch === undefined) {
    return null;
  }
  return {
    numbers: [Number(major), Number(minor), Number(patch)],
    prerelease: prerelease ?? null,
  };
}

export function compareDesktopVersions(
  left: string,
  right: string,
): -1 | 0 | 1 | null {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) return null;

  for (let index = 0; index < 3; index += 1) {
    const difference = (a.numbers[index] ?? 0) - (b.numbers[index] ?? 0);
    if (difference !== 0) return difference < 0 ? -1 : 1;
  }
  if (a.prerelease === b.prerelease) return 0;
  if (a.prerelease === null) return 1;
  if (b.prerelease === null) return -1;
  return comparePrerelease(a.prerelease, b.prerelease);
}

function comparePrerelease(left: string, right: string): -1 | 0 | 1 {
  const a = left.split(".");
  const b = right.split(".");
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    const x = a[index] ?? "";
    const y = b[index] ?? "";
    if (x === y) continue;
    const xNumeric = /^\d+$/.test(x);
    const yNumeric = /^\d+$/.test(y);
    if (xNumeric && yNumeric) {
      return BigInt(x) < BigInt(y) ? -1 : 1;
    }
    if (xNumeric) return -1;
    if (yNumeric) return 1;
    return x < y ? -1 : 1;
  }
  if (a.length === b.length) return 0;
  return a.length < b.length ? -1 : 1;
}

export function effectiveMinimumDesktopVersion(
  configured: string | undefined,
): string {
  if (configured === undefined) return SYNC_DESKTOP_VERSION_FLOOR;
  return (compareDesktopVersions(configured, SYNC_DESKTOP_VERSION_FLOOR) ??
    -1) >= 0
    ? configured
    : SYNC_DESKTOP_VERSION_FLOOR;
}

export type DesktopVersionGate =
  | { ok: true }
  | { ok: false; minimumVersion: string; desktopVersion: string | null };

export function evaluateDesktopVersionGate(input: {
  minimumVersion: string | undefined;
  desktopVersion: string | undefined;
}): DesktopVersionGate {
  const { minimumVersion, desktopVersion } = input;
  if (minimumVersion === undefined) return { ok: true };
  if (
    desktopVersion !== undefined &&
    (compareDesktopVersions(desktopVersion, minimumVersion) ?? -1) >= 0
  ) {
    return { ok: true };
  }
  return {
    ok: false,
    minimumVersion,
    desktopVersion: desktopVersion ?? null,
  };
}
