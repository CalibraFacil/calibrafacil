import {
  approvalId,
  brandId,
  brandKeyOf,
  manufacturerId,
  modelId,
  pamPdfUrl,
  searchText,
  type ModelPart,
  type ModelPlate,
  type ModelReview,
  type ModelSource,
} from "@calibra-facil/instrument-catalog";
import type { BuiltCatalog } from "@calibra-facil/instrument-catalog/build";
import {
  HAND_BRANDS,
  HAND_MODELS,
} from "@calibra-facil/instrument-catalog/hand";
import { and, eq, inArray, isNotNull, notInArray, sql } from "drizzle-orm";

import { systemDb } from "./db";
import {
  asset,
  inmetroTypeApproval,
  instrumentBrand,
  instrumentManufacturer,
  instrumentModel,
  instrumentModelApproval,
} from "./schema";

export type CatalogDatabase = Pick<typeof systemDb, "transaction">;
type CatalogTransaction = Parameters<
  Parameters<typeof systemDb.transaction>[0]
>[0];

export type ManufacturerRow = {
  name: string;
  aliases: readonly string[];
  country: string | null;
  cnpj?: string | null;
};

export type BrandRow = {
  key: string;
  name: string;
  aliases: readonly string[];
  manufacturer: string | null;
  assetTypes: readonly string[];
  verified: boolean;
  source: string;
};

export type ModelRow = {
  brandKey: string;
  name: string;
  family: boolean;
  pattern: string | null;
  aliases: readonly string[];
  assetTypes: readonly string[];
  part: ModelPart;
  plate: ModelPlate | null;
  verified: boolean;
  source: ModelSource;
  sourceNote: string;
  review: Exclude<ModelReview, "rejected">;
};

export type CatalogRows = {
  manufacturers: readonly ManufacturerRow[];
  brands: readonly BrandRow[];
  models: readonly ModelRow[];
};

const CHUNK = 300;

function chunks<T>(rows: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let start = 0; start < rows.length; start += CHUNK) {
    out.push(rows.slice(start, start + CHUNK));
  }
  return out;
}

function plainCnpj(text: string | null | undefined): string | null {
  const plain = (text ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  return /^[0-9A-Z]{12}\d{2}$/.test(plain) ? plain : null;
}

const mergedArray = (column: unknown, excludedColumn: string) =>
  sql`(select coalesce(array_agg(distinct value order by value), '{}'::text[]) from unnest(${column} || excluded.${sql.raw(excludedColumn)}) as value)`;

async function writeManufacturers(
  tx: CatalogTransaction,
  rows: readonly ManufacturerRow[],
) {
  const byId = new Map(rows.map((row) => [manufacturerId(row.name), row]));
  for (const part of chunks([...byId.entries()])) {
    await tx
      .insert(instrumentManufacturer)
      .values(
        part.map(([id, row]) => ({
          id,
          name: row.name,
          aliases: [...row.aliases],
          country: row.country,
          cnpj: plainCnpj(row.cnpj),
          searchText: searchText([row.name, ...row.aliases]),
        })),
      )
      .onConflictDoUpdate({
        target: instrumentManufacturer.id,
        set: {
          aliases: mergedArray(instrumentManufacturer.aliases, "aliases"),
          country: sql`coalesce(excluded.country, ${instrumentManufacturer.country})`,
          cnpj: sql`coalesce(excluded.cnpj, ${instrumentManufacturer.cnpj})`,
          searchText: sql`excluded.search_text`,
          updatedAt: sql`now()`,
        },
      });
  }
}

function mergeBrandRows(rows: readonly BrandRow[]): Map<string, BrandRow> {
  const byId = new Map<string, BrandRow>();
  for (const row of rows) {
    const id = brandId(row.key);
    const known = byId.get(id);
    byId.set(
      id,
      known
        ? {
            ...known,
            aliases: [...new Set([...known.aliases, ...row.aliases])],
            assetTypes: [...new Set([...known.assetTypes, ...row.assetTypes])],
            manufacturer: known.manufacturer ?? row.manufacturer,
            verified: known.verified || row.verified,
            source: known.source || row.source,
          }
        : row,
    );
  }
  return byId;
}

async function writeBrands(tx: CatalogTransaction, rows: readonly BrandRow[]) {
  for (const part of chunks([...mergeBrandRows(rows).entries()])) {
    await tx
      .insert(instrumentBrand)
      .values(
        part.map(([id, row]) => ({
          id,
          name: row.name,
          aliases: [...row.aliases],
          manufacturerId: row.manufacturer
            ? manufacturerId(row.manufacturer)
            : null,
          assetTypeSlugs: [...row.assetTypes],
          verified: row.verified,
          source: row.source,
          searchText: searchText([row.name, ...row.aliases]),
        })),
      )
      .onConflictDoUpdate({
        target: instrumentBrand.id,
        set: {
          aliases: mergedArray(instrumentBrand.aliases, "aliases"),
          assetTypeSlugs: mergedArray(
            instrumentBrand.assetTypeSlugs,
            "asset_type_slugs",
          ),
          manufacturerId: sql`coalesce(${instrumentBrand.manufacturerId}, excluded.manufacturer_id)`,
          verified: sql`${instrumentBrand.verified} or excluded.verified`,
          searchText: sql`excluded.search_text`,
          updatedAt: sql`now()`,
        },
      });
  }
}

async function writeModels(tx: CatalogTransaction, rows: readonly ModelRow[]) {
  const byId = new Map(
    rows.map((row) => [modelId(row.brandKey, row.name), row]),
  );
  for (const part of chunks([...byId.entries()])) {
    await tx
      .insert(instrumentModel)
      .values(
        part.map(([id, row]) => ({
          id,
          brandId: brandId(row.brandKey),
          name: row.name,
          family: row.family,
          namePattern: row.family ? row.pattern : null,
          aliases: [...row.aliases],
          assetTypeSlugs: [...row.assetTypes],
          part: row.part,
          defaultSpecs: row.plate,
          verified: row.verified,
          source: row.source,
          sourceNote: row.sourceNote,
          review: row.review,
          searchText: searchText([row.name, ...row.aliases]),
        })),
      )
      .onConflictDoUpdate({
        target: instrumentModel.id,
        set: {
          name: sql`excluded.name`,
          family: sql`excluded.family`,
          namePattern: sql`excluded.name_pattern`,
          aliases: sql`excluded.aliases`,
          assetTypeSlugs: mergedArray(
            instrumentModel.assetTypeSlugs,
            "asset_type_slugs",
          ),
          defaultSpecs: sql`coalesce(excluded.default_specs, ${instrumentModel.defaultSpecs})`,
          searchText: sql`excluded.search_text`,
          updatedAt: sql`now()`,
        },
      });
  }
}

async function writeApprovals(tx: CatalogTransaction, built: BuiltCatalog) {
  for (const part of chunks(built.approvals)) {
    await tx
      .insert(inmetroTypeApproval)
      .values(
        part.map((approval) => ({
          id: approvalId(approval.seqAto),
          seqAto: approval.seqAto,
          number: approval.number,
          year: approval.year,
          issuedOn: approval.date,
          status: approval.status,
          category: approval.category,
          ementa: approval.ementa,
          list: approval.list,
          pdfUrl: approval.hasPdf ? pamPdfUrl(approval.seqAto) : null,
          requerente: approval.requerente,
          requerenteCnpj: plainCnpj(approval.requerenteCnpj),
          fabricante: approval.fabricante,
          country: approval.country,
          parseConfidence: approval.confidence,
          sealingPlans: approval.sealingPlans,
        })),
      )
      .onConflictDoUpdate({
        target: inmetroTypeApproval.id,
        set: {
          status: sql`excluded.status`,
          requerente: sql`coalesce(excluded.requerente, ${inmetroTypeApproval.requerente})`,
          requerenteCnpj: sql`coalesce(excluded.requerente_cnpj, ${inmetroTypeApproval.requerenteCnpj})`,
          fabricante: sql`coalesce(excluded.fabricante, ${inmetroTypeApproval.fabricante})`,
          country: sql`coalesce(excluded.country, ${inmetroTypeApproval.country})`,
          parseConfidence: sql`greatest(excluded.parse_confidence, ${inmetroTypeApproval.parseConfidence})`,
          sealingPlans: sql`case when jsonb_array_length(excluded.sealing_plans) > 0 then excluded.sealing_plans else ${inmetroTypeApproval.sealingPlans} end`,
          retrievedAt: sql`now()`,
        },
      });
  }
  for (const approval of built.approvals) {
    if (approval.parentSeqAto === null) continue;
    if (approval.parentSeqAto === approval.seqAto) continue;
    const parentId = approvalId(approval.parentSeqAto);
    const [parent] = await tx
      .select({ id: inmetroTypeApproval.id })
      .from(inmetroTypeApproval)
      .where(eq(inmetroTypeApproval.id, parentId))
      .limit(1);
    if (!parent) continue;
    await tx
      .update(inmetroTypeApproval)
      .set({ parentId })
      .where(eq(inmetroTypeApproval.id, approvalId(approval.seqAto)));
  }
  const links = built.models.flatMap((model) =>
    model.approvals.map((approval) => ({
      modelId: modelId(model.brandKey, model.name),
      approvalId: approvalId(approval.seqAto),
      role: approval.role,
    })),
  );
  for (const part of chunks(links)) {
    await tx.insert(instrumentModelApproval).values(part).onConflictDoNothing();
  }
}

export type Reconciled = { deleted: number; retired: number };

async function reconcileFullLoad(
  tx: CatalogTransaction,
  models: readonly ModelRow[],
): Promise<Reconciled> {
  const keep = [
    ...new Set(models.map((row) => modelId(row.brandKey, row.name))),
  ];
  const stale = await tx
    .select({ id: instrumentModel.id })
    .from(instrumentModel)
    .where(
      and(
        inArray(instrumentModel.source, ["inmetro", "manual"]),
        keep.length > 0 ? notInArray(instrumentModel.id, keep) : undefined,
      ),
    );
  if (stale.length === 0) return { deleted: 0, retired: 0 };
  const staleIds = stale.map((row) => row.id);
  const used = await tx
    .selectDistinct({ modelId: asset.modelId })
    .from(asset)
    .where(and(isNotNull(asset.modelId), inArray(asset.modelId, staleIds)));
  const usedIds = new Set(
    used.flatMap((row) => (row.modelId ? [row.modelId] : [])),
  );
  const gone = staleIds.filter((id) => !usedIds.has(id));
  if (gone.length > 0) {
    await tx
      .delete(instrumentModelApproval)
      .where(inArray(instrumentModelApproval.modelId, gone));
    await tx.delete(instrumentModel).where(inArray(instrumentModel.id, gone));
  }
  if (usedIds.size > 0) {
    await tx
      .update(instrumentModel)
      .set({ active: false, updatedAt: sql`now()` })
      .where(inArray(instrumentModel.id, [...usedIds]));
  }
  return { deleted: gone.length, retired: usedIds.size };
}

export async function writeInstrumentCatalog(
  rows: CatalogRows & { built?: BuiltCatalog; reconcile?: boolean },
  database: CatalogDatabase = systemDb,
): Promise<Reconciled | null> {
  return database.transaction(async (tx) => {
    await writeManufacturers(tx, rows.manufacturers);
    await writeBrands(tx, rows.brands);
    await writeModels(tx, rows.models);
    if (rows.built) await writeApprovals(tx, rows.built);
    return rows.reconcile ? reconcileFullLoad(tx, rows.models) : null;
  });
}

const ACT_SOURCE = "atos do Inmetro (consulta de legislação, classe PAM)";

export function rowsOfBuilt(
  built: BuiltCatalog,
  source: Exclude<ModelSource, "manual">,
): CatalogRows {
  return {
    manufacturers: built.brands.flatMap((brand): ManufacturerRow[] =>
      brand.manufacturer
        ? [{ name: brand.manufacturer, aliases: [], country: brand.country }]
        : [],
    ),
    brands: built.brands.map(
      (brand): BrandRow => ({
        key: brand.key,
        name: brand.name,
        aliases: brand.aliases,
        manufacturer: brand.manufacturer,
        assetTypes: brand.assetTypes,
        verified: true,
        source: ACT_SOURCE,
      }),
    ),
    models: built.models.map(
      (model): ModelRow => ({
        brandKey: model.brandKey,
        name: model.name,
        family: model.family,
        pattern: model.pattern,
        aliases: [],
        assetTypes: model.assetTypes,
        part: model.part,
        plate: model.plate,
        verified: true,
        source,
        sourceNote: "",
        review: source === "inmetro" ? "accepted" : "pending",
      }),
    ),
  };
}

export function handRows(): CatalogRows {
  return {
    manufacturers: HAND_BRANDS.map(
      (brand): ManufacturerRow => ({
        name: brand.manufacturer,
        aliases: brand.manufacturerAliases ?? [],
        country: brand.country,
      }),
    ),
    brands: HAND_BRANDS.map(
      (brand): BrandRow => ({
        key: brandKeyOf(brand.name),
        name: brand.name,
        aliases: brand.aliases ?? [],
        manufacturer: brand.manufacturer,
        assetTypes: brand.assetTypes,
        verified: brand.verified,
        source: brand.source,
      }),
    ),
    models: HAND_MODELS.map(
      (model): ModelRow => ({
        brandKey: brandKeyOf(model.brand),
        name: model.name,
        family: model.family ?? false,
        pattern: null,
        aliases: model.aliases ?? [],
        assetTypes: model.assetTypes,
        part: model.part ?? "instrument",
        plate: model.verified ? (model.plate ?? null) : null,
        verified: model.verified,
        source: "manual",
        sourceNote: model.source,
        review: "accepted",
      }),
    ),
  };
}
