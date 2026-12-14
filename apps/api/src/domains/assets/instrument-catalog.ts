import { readInstrumentCatalogConfig } from "@calibra-facil/config";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { db, systemDb } from "@calibra-facil/db";
import {
  inmetroCatalogSyncRun,
  inmetroTypeApproval,
  instrumentBrand,
  instrumentManufacturer,
  instrumentModel,
  instrumentModelApproval,
  organization,
} from "@calibra-facil/db/schema";
import type {
  CatalogApproval,
  CatalogOption,
  CatalogReview,
  ModelPlateDto,
  PendingCatalogModel,
} from "@calibra-facil/contracts";
import {
  approvalName,
  isApprovalStatus,
  isModelPart,
  type ModelPart,
} from "@calibra-facil/instrument-catalog";
import {
  buildSearchIndex,
  searchCatalogIndex,
  type SearchHit,
  type SearchIndex,
} from "@calibra-facil/instrument-catalog/search";
import { and, count, desc, eq, inArray, max } from "drizzle-orm";

import { invalid } from "../../lib/domain-errors";

type ApprovalRow = {
  modelId: string;
  number: number;
  year: number;
  status: string;
  pdfUrl: string | null;
  role: string;
  issuedOn: string;
  ementa: string;
};

function toApproval(row: ApprovalRow | undefined): CatalogApproval | null {
  if (!row || !isApprovalStatus(row.status)) return null;
  return {
    name: approvalName(row.number, row.year),
    number: row.number,
    year: row.year,
    status: row.status,
    pdfUrl: row.pdfUrl,
  };
}

async function approvalsOf(modelIds: readonly string[]) {
  if (modelIds.length === 0) return new Map<string, ApprovalRow[]>();
  const rows = await db
    .select({
      modelId: instrumentModelApproval.modelId,
      number: inmetroTypeApproval.number,
      year: inmetroTypeApproval.year,
      status: inmetroTypeApproval.status,
      pdfUrl: inmetroTypeApproval.pdfUrl,
      role: instrumentModelApproval.role,
      issuedOn: inmetroTypeApproval.issuedOn,
      ementa: inmetroTypeApproval.ementa,
    })
    .from(instrumentModelApproval)
    .innerJoin(
      inmetroTypeApproval,
      eq(inmetroTypeApproval.id, instrumentModelApproval.approvalId),
    )
    .where(inArray(instrumentModelApproval.modelId, [...modelIds]));
  const byModel = new Map<string, ApprovalRow[]>();
  for (const row of rows) {
    byModel.set(row.modelId, [...(byModel.get(row.modelId) ?? []), row]);
  }
  return byModel;
}

function shownApproval(rows: readonly ApprovalRow[]): ApprovalRow | undefined {
  const bases = rows
    .filter((row) => row.role === "base")
    .sort((a, b) => a.issuedOn.localeCompare(b.issuedOn));
  if (bases[0]) return bases[0];
  return [...rows].sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))[0];
}

function isPlate(value: unknown): value is ModelPlateDto {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const partOf = (value: string): ModelPart =>
  isModelPart(value) ? value : "instrument";

type Loaded = { version: string; index: SearchIndex; at: number };
let loaded: Loaded | null = null;
let checked: { version: string; at: number } | null = null;
const VERSION_TTL_MS = 3_000;
const INDEX_TTL_MS = 10 * 60_000;

async function catalogVersion(): Promise<string> {
  if (checked && Date.now() - checked.at < VERSION_TTL_MS) {
    return checked.version;
  }
  const [models] = await db
    .select({ total: count(), latest: max(instrumentModel.updatedAt) })
    .from(instrumentModel);
  const [brands] = await db
    .select({ total: count(), latest: max(instrumentBrand.updatedAt) })
    .from(instrumentBrand);
  const [links] = await db
    .select({ total: count() })
    .from(instrumentModelApproval);
  const [offered] = await db
    .select({ total: count() })
    .from(instrumentModel)
    .where(
      and(
        eq(instrumentModel.active, true),
        eq(instrumentModel.review, "accepted"),
      ),
    );
  const version = [
    models?.total,
    models?.latest?.toISOString(),
    brands?.total,
    brands?.latest?.toISOString(),
    links?.total,
    offered?.total,
  ].join("|");
  checked = { version, at: Date.now() };
  return version;
}

export function instrumentCatalogChanged(): void {
  checked = null;
}

async function readIndex(version: string): Promise<Loaded> {
  const models = await db
    .select({
      id: instrumentModel.id,
      brandId: instrumentModel.brandId,
      name: instrumentModel.name,
      family: instrumentModel.family,
      pattern: instrumentModel.namePattern,
      aliases: instrumentModel.aliases,
      assetTypes: instrumentModel.assetTypeSlugs,
    })
    .from(instrumentModel)
    .where(
      and(
        eq(instrumentModel.active, true),
        eq(instrumentModel.review, "accepted"),
      ),
    );
  const brandIds = [...new Set(models.map((model) => model.brandId))];
  const brands =
    brandIds.length === 0
      ? []
      : await db
          .select({
            id: instrumentBrand.id,
            name: instrumentBrand.name,
            aliases: instrumentBrand.aliases,
            assetTypes: instrumentBrand.assetTypeSlugs,
            manufacturer: instrumentManufacturer.name,
            manufacturerAliases: instrumentManufacturer.aliases,
          })
          .from(instrumentBrand)
          .leftJoin(
            instrumentManufacturer,
            eq(instrumentManufacturer.id, instrumentBrand.manufacturerId),
          )
          .where(inArray(instrumentBrand.id, brandIds));
  const approvals = await approvalsOf(models.map((model) => model.id));
  const index = buildSearchIndex(
    brands.map((brand) => ({
      ...brand,
      manufacturerAliases: brand.manufacturerAliases ?? [],
    })),
    models.map((model) => ({
      ...model,
      uses: 0,
      approvals: (approvals.get(model.id) ?? []).map((row) => ({
        number: row.number,
        year: row.year,
      })),
    })),
  );
  return { version, index, at: Date.now() };
}

async function currentIndex(): Promise<SearchIndex> {
  const version = await catalogVersion();
  if (loaded?.version === version && Date.now() - loaded.at < INDEX_TTL_MS) {
    return loaded.index;
  }
  loaded = await readIndex(version);
  return loaded.index;
}

async function modelOptions(
  hits: readonly Pick<SearchHit, "id">[],
): Promise<Map<string, CatalogOption>> {
  const ids = hits.map((hit) => hit.id);
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({
      id: instrumentModel.id,
      name: instrumentModel.name,
      family: instrumentModel.family,
      part: instrumentModel.part,
      plate: instrumentModel.defaultSpecs,
      verified: instrumentModel.verified,
      brand: instrumentBrand.name,
      manufacturer: instrumentManufacturer.name,
    })
    .from(instrumentModel)
    .innerJoin(instrumentBrand, eq(instrumentBrand.id, instrumentModel.brandId))
    .leftJoin(
      instrumentManufacturer,
      eq(instrumentManufacturer.id, instrumentBrand.manufacturerId),
    )
    .where(inArray(instrumentModel.id, ids));
  const approvals = await approvalsOf(ids);
  return new Map(
    rows.map((row) => [
      row.id,
      {
        key: `m:${row.id}`,
        kind: "model",
        modelId: row.id,
        brand: row.brand,
        manufacturer: row.manufacturer,
        model: row.name,
        family: row.family,
        part: partOf(row.part),
        approval: toApproval(shownApproval(approvals.get(row.id) ?? [])),
        plate: isPlate(row.plate) ? row.plate : null,
        verified: row.verified,
        match: "exact",
        brandApprox: false,
        approvalMatched: false,
      },
    ]),
  );
}

async function brandOptions(
  hits: readonly Pick<SearchHit, "id">[],
): Promise<Map<string, CatalogOption>> {
  const ids = hits.map((hit) => hit.id);
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({
      id: instrumentBrand.id,
      name: instrumentBrand.name,
      verified: instrumentBrand.verified,
      manufacturer: instrumentManufacturer.name,
    })
    .from(instrumentBrand)
    .leftJoin(
      instrumentManufacturer,
      eq(instrumentManufacturer.id, instrumentBrand.manufacturerId),
    )
    .where(inArray(instrumentBrand.id, ids));
  return new Map(
    rows.map((row) => [
      row.id,
      {
        key: `b:${row.id}`,
        kind: "brand",
        modelId: null,
        brand: row.name,
        manufacturer: row.manufacturer,
        model: null,
        family: false,
        part: "instrument",
        approval: null,
        plate: null,
        verified: row.verified,
        match: "brand_only",
        brandApprox: false,
        approvalMatched: false,
      },
    ]),
  );
}

export async function searchInstrumentCatalog(input: {
  q: string;
  assetTypeSlug?: string | undefined;
  limit: number;
}): Promise<CatalogOption[]> {
  if (input.q.trim() === "") return [];
  const index = await currentIndex();
  const hits = searchCatalogIndex(index, input.q, {
    assetType: input.assetTypeSlug ?? null,
    limit: input.limit,
  });
  const [models, brands] = await Promise.all([
    modelOptions(hits.filter((hit) => hit.kind === "model")),
    brandOptions(hits.filter((hit) => hit.kind === "brand")),
  ]);
  return hits.flatMap((hit): CatalogOption[] => {
    const option = (hit.kind === "model" ? models : brands).get(hit.id);
    if (!option) return [];
    return [
      {
        ...option,
        match: hit.match,
        brandApprox: hit.brandApprox,
        approvalMatched: hit.approvalMatched,
        ...(hit.typedModel ? { typedModel: hit.typedModel } : {}),
      },
    ];
  });
}

export async function readInstrumentCatalogModel(
  id: string,
): Promise<CatalogOption | null> {
  const options = await modelOptions([{ id }]);
  return options.get(id) ?? null;
}

export async function assertLinkableCatalogModel(
  executor: Pick<OrgExecutor, "select">,
  id: string | null | undefined,
): Promise<void> {
  if (id === null || id === undefined) return;
  const [row] = await executor
    .select({ review: instrumentModel.review })
    .from(instrumentModel)
    .where(eq(instrumentModel.id, id))
    .limit(1);
  if (!row || row.review === "rejected") {
    throw invalid(
      "catalog_model_unknown",
      "O modelo escolhido não está no catálogo",
    );
  }
}

export async function canDecideInstrumentCatalog(
  organizationId: string,
): Promise<boolean> {
  const reviewer = readInstrumentCatalogConfig().reviewOrganizationId;
  if (reviewer) return reviewer === organizationId;
  const [labs] = await db
    .select({ total: count() })
    .from(organization)
    .where(eq(organization.type, "LAB"));
  return labs?.total === 1;
}

export async function readInstrumentCatalogReview(
  organizationId: string,
): Promise<CatalogReview> {
  const [lastRun] = await db
    .select()
    .from(inmetroCatalogSyncRun)
    .orderBy(desc(inmetroCatalogSyncRun.id))
    .limit(1);
  const pendingRows = await db
    .select({
      id: instrumentModel.id,
      model: instrumentModel.name,
      family: instrumentModel.family,
      part: instrumentModel.part,
      assetTypeSlugs: instrumentModel.assetTypeSlugs,
      createdAt: instrumentModel.createdAt,
      brand: instrumentBrand.name,
    })
    .from(instrumentModel)
    .innerJoin(instrumentBrand, eq(instrumentBrand.id, instrumentModel.brandId))
    .where(eq(instrumentModel.review, "pending"))
    .orderBy(
      desc(instrumentModel.createdAt),
      instrumentBrand.name,
      instrumentModel.name,
    )
    .limit(200);
  const approvals = await approvalsOf(pendingRows.map((row) => row.id));
  const [brands] = await db.select({ total: count() }).from(instrumentBrand);
  const [models] = await db
    .select({ total: count() })
    .from(instrumentModel)
    .where(
      and(
        eq(instrumentModel.review, "accepted"),
        eq(instrumentModel.active, true),
      ),
    );
  const [acts] = await db.select({ total: count() }).from(inmetroTypeApproval);
  const [pending] = await db
    .select({ total: count() })
    .from(instrumentModel)
    .where(eq(instrumentModel.review, "pending"));
  return {
    syncEnabled: readInstrumentCatalogConfig().syncEnabled,
    canDecide: await canDecideInstrumentCatalog(organizationId),
    lastRun: lastRun
      ? {
          startedAt: lastRun.startedAt.toISOString(),
          finishedAt: lastRun.finishedAt?.toISOString() ?? null,
          outcome: lastRun.outcome,
          actsNew: lastRun.actsNew,
          modelsNew: lastRun.modelsNew,
        }
      : null,
    pending: pendingRows.map((row): PendingCatalogModel => {
      const shown = shownApproval(approvals.get(row.id) ?? []);
      const approval = toApproval(shown);
      return {
        id: row.id,
        brand: row.brand,
        model: row.model,
        family: row.family,
        part: partOf(row.part),
        assetTypeSlugs: row.assetTypeSlugs,
        approval:
          approval && shown ? { ...approval, ementa: shown.ementa } : null,
        createdAt: row.createdAt.toISOString(),
      };
    }),
    counts: {
      brands: brands?.total ?? 0,
      models: models?.total ?? 0,
      approvals: acts?.total ?? 0,
      pending: pending?.total ?? 0,
    },
  };
}

export async function decideInstrumentCatalogModels(input: {
  userId: string;
  modelIds: readonly string[];
  decision: "accepted" | "rejected";
}): Promise<number> {
  const changed = await systemDb
    .update(instrumentModel)
    .set({
      review: input.decision,
      reviewedByUserId: input.userId,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        inArray(instrumentModel.id, [...input.modelIds]),
        eq(instrumentModel.review, "pending"),
      ),
    )
    .returning({ id: instrumentModel.id });
  instrumentCatalogChanged();
  return changed.length;
}
