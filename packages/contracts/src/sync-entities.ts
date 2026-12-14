export const SYNC_ENTITY_ORDER = [
  "asset_type",
  "customer",
  "asset",
  "service",
  "reference_standard",
  "environmental_limit",
  "calibration_job",
  "service_order",
  "published_method",
  "mass_composition_profile",
] as const;

export type SyncEntity = (typeof SYNC_ENTITY_ORDER)[number];

export type SyncDeleteMode = "deleted_at" | "sync_state" | "hard";

export type SyncEntityDefinition = {
  readonly cloudTable: string;
  readonly extraChangeLogTables?: readonly string[];
  readonly mirrorTable: string;
  readonly idPrefix: string;
  readonly deleteMode: SyncDeleteMode;
  readonly bootstrapKey: string;
  readonly skippedRowKind: boolean;
  readonly partitionDomain: boolean;
};

export const SYNC_ENTITIES = {
  asset_type: {
    cloudTable: "asset_type",
    mirrorTable: "asset_types",
    idPrefix: "asset-type",
    deleteMode: "hard",
    bootstrapKey: "assetTypes",
    skippedRowKind: false,
    partitionDomain: false,
  },
  customer: {
    cloudTable: "customer",
    mirrorTable: "customers",
    idPrefix: "customer",
    deleteMode: "deleted_at",
    bootstrapKey: "customers",
    skippedRowKind: true,
    partitionDomain: true,
  },
  asset: {
    cloudTable: "asset",
    mirrorTable: "assets",
    idPrefix: "asset",
    deleteMode: "deleted_at",
    bootstrapKey: "assets",
    skippedRowKind: true,
    partitionDomain: true,
  },
  service: {
    cloudTable: "service",
    mirrorTable: "services",
    idPrefix: "service",
    deleteMode: "hard",
    bootstrapKey: "services",
    skippedRowKind: false,
    partitionDomain: false,
  },
  reference_standard: {
    cloudTable: "reference_standard",
    extraChangeLogTables: ["reference_standard_certificate_document"],
    mirrorTable: "reference_standards",
    idPrefix: "standard",
    deleteMode: "sync_state",
    bootstrapKey: "standards",
    skippedRowKind: false,
    partitionDomain: true,
  },
  environmental_limit: {
    cloudTable: "environmental_limits",
    mirrorTable: "environmental_limits",
    idPrefix: "environmental-limit",
    deleteMode: "hard",
    bootstrapKey: "environmentalLimits",
    skippedRowKind: false,
    partitionDomain: false,
  },
  calibration_job: {
    cloudTable: "calibration_job",
    mirrorTable: "calibration_jobs",
    idPrefix: "job",
    deleteMode: "deleted_at",
    bootstrapKey: "jobs",
    skippedRowKind: true,
    partitionDomain: true,
  },
  service_order: {
    cloudTable: "service_order",
    mirrorTable: "service_orders",
    idPrefix: "service-order",
    deleteMode: "hard",
    bootstrapKey: "serviceOrders",
    skippedRowKind: true,
    partitionDomain: true,
  },
  published_method: {
    cloudTable: "calibration_method",
    mirrorTable: "published_methods",
    idPrefix: "method",
    deleteMode: "hard",
    bootstrapKey: "publishedMethods",
    skippedRowKind: false,
    partitionDomain: false,
  },
  mass_composition_profile: {
    cloudTable: "mass_composition_profile",
    mirrorTable: "mass_composition_profiles",
    idPrefix: "mass_composition_profile",
    deleteMode: "hard",
    bootstrapKey: "massCompositionProfiles",
    skippedRowKind: false,
    partitionDomain: false,
  },
} as const satisfies Record<SyncEntity, SyncEntityDefinition>;

export type SyncBootstrapKey =
  (typeof SYNC_ENTITIES)[SyncEntity]["bootstrapKey"];

type EntitiesWhere<Flag extends "skippedRowKind" | "partitionDomain"> = {
  [Entity in SyncEntity]: (typeof SYNC_ENTITIES)[Entity][Flag] extends true
    ? Entity
    : never;
}[SyncEntity];

export type SyncSkippedRowKind = EntitiesWhere<"skippedRowKind">;

export type SyncPartitionDomainEntity = EntitiesWhere<"partitionDomain">;

export function isSyncEntity(value: string): value is SyncEntity {
  return Object.hasOwn(SYNC_ENTITIES, value);
}

export function isSyncSkippedRowKind(
  value: string,
): value is SyncSkippedRowKind {
  return isSyncEntity(value) && SYNC_ENTITIES[value].skippedRowKind;
}

function entitiesWhere<Entity extends SyncEntity>(
  keep: (entity: SyncEntity) => entity is Entity,
): readonly Entity[] {
  return SYNC_ENTITY_ORDER.filter(keep);
}

export const SYNC_SKIPPED_ROW_KINDS = entitiesWhere(isSyncSkippedRowKind);

export const SYNC_PARTITION_DOMAIN_ENTITIES = entitiesWhere(
  (entity): entity is SyncPartitionDomainEntity =>
    SYNC_ENTITIES[entity].partitionDomain,
);

export function syncChangeLogTables(): ReadonlyArray<{
  table: string;
  entityType: SyncEntity;
}> {
  return SYNC_ENTITY_ORDER.flatMap((entityType) => {
    const definition: SyncEntityDefinition = SYNC_ENTITIES[entityType];
    return [
      { table: definition.cloudTable, entityType },
      ...(definition.extraChangeLogTables ?? []).map((table) => ({
        table,
        entityType,
      })),
    ];
  });
}

export function syncMirrorLiveCondition(entity: SyncEntity): string {
  switch (SYNC_ENTITIES[entity].deleteMode) {
    case "deleted_at":
      return "deleted_at IS NULL";
    case "sync_state":
      return "sync_state <> 'deleted'";
    case "hard":
      return "1 = 1";
  }
}

export function syncMirrorLocalId(
  entity: SyncEntity,
  remoteId: number,
): string {
  return `${SYNC_ENTITIES[entity].idPrefix}:${remoteId}`;
}
