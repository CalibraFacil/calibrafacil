import {
  brandKeyOf,
  canonicalBrandOf,
  displayBrandName,
  titleCaseBrand,
} from "./brands";
import { compactKey, familyPattern, hasWildcard } from "./keys";
import {
  type ActScope,
  type ActText,
  type SealingPlan,
  readEmenta,
  scopeOf,
} from "./pam";
import {
  type ActCategory,
  type ActRef,
  type ApprovalRole,
  type ApprovalStatus,
  CATALOG_ASSET_TYPES,
  type ModelPart,
  type ModelPlate,
  type NamedModel,
  type PamList,
  type PamListing,
} from "./types";

export type ReadAct = {
  list: PamList;
  listing: PamListing;
  text?: ActText | null;
  sealingPlans?: SealingPlan[];
};

export type BuiltApproval = {
  seqAto: number;
  number: number;
  year: number;
  date: string;
  status: ApprovalStatus;
  category: ActCategory;
  ementa: string;
  list: PamList;
  hasPdf: boolean;
  parentSeqAto: number | null;
  requerente: string | null;
  requerenteCnpj: string | null;
  fabricante: string | null;
  country: string | null;
  confidence: number;
  sealingPlans: SealingPlan[];
};

export type BuiltBrand = {
  key: string;
  name: string;
  aliases: string[];
  manufacturer: string | null;
  country: string | null;
  assetTypes: string[];
};

export type BuiltModel = {
  brandKey: string;
  key: string;
  name: string;
  family: boolean;
  pattern: string | null;
  assetTypes: string[];
  part: ModelPart;
  plate: ModelPlate | null;
  approvals: { seqAto: number; role: ApprovalRole }[];
};

export type BuiltCatalog = {
  approvals: BuiltApproval[];
  brands: BuiltBrand[];
  models: BuiltModel[];
  counts: {
    acts: number;
    outOfScope: number;
    withoutBrand: number;
    withoutModels: number;
  };
};

const ASSET_TYPES_OF_SCOPE: Readonly<
  Record<Exclude<ActScope, "fora">, readonly string[]>
> = {
  balanca: [CATALOG_ASSET_TYPES.scale],
  balanca_rodoviaria: [CATALOG_ASSET_TYPES.scale],
  indicador: [CATALOG_ASSET_TYPES.scale],
  hidrometro: [CATALOG_ASSET_TYPES.waterMeter],
  peso_padrao: [CATALOG_ASSET_TYPES.weight],
};

function byDateThenSeq(a: ReadAct, b: ReadAct): number {
  if (a.listing.date === b.listing.date) {
    return a.listing.seqAto - b.listing.seqAto;
  }
  return a.listing.date < b.listing.date ? -1 : 1;
}

function roleOf(category: ActCategory): ApprovalRole {
  if (category === "aprovacao") return "base";
  if (category === "inclusao") return "inclusao";
  return "alteracao";
}

function uniqueByKey(names: readonly string[]): string[] {
  const seen = new Set<string>();
  return names.filter((name) => {
    const key = compactKey(name);
    if (key === "" || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function hasPlate(plate: ModelPlate | null | undefined): plate is ModelPlate {
  return plate !== null && plate !== undefined && Object.keys(plate).length > 0;
}

export function buildCatalog(acts: readonly ReadAct[]): BuiltCatalog {
  const firstOfEach = new Map<number, ReadAct>();
  for (const act of acts) {
    const known = firstOfEach.get(act.listing.seqAto);
    if (!known || (!known.text && act.text)) {
      firstOfEach.set(act.listing.seqAto, act);
    }
  }
  const sorted = [...firstOfEach.values()].sort(byDateThenSeq);
  const seqByRef = new Map<string, number[]>();
  for (const act of sorted) {
    const key = `${act.listing.number}/${act.listing.year}`;
    seqByRef.set(key, [...(seqByRef.get(key) ?? []), act.listing.seqAto]);
  }
  const resolve = (ref: ActRef | null): number | null => {
    if (!ref) return null;
    const found = seqByRef.get(`${ref.number}/${ref.year}`) ?? [];
    return found.length === 1 ? (found[0] ?? null) : null;
  };

  const approvals: BuiltApproval[] = [];
  const spellings = new Map<string, string[]>();
  const brandAssetTypes = new Map<string, Set<string>>();
  const brandMaker = new Map<
    string,
    { name: string; country: string | null }
  >();
  const models = new Map<string, BuiltModel>();
  const modelsOfAct = new Map<number, string[]>();
  const counts = { acts: 0, outOfScope: 0, withoutBrand: 0, withoutModels: 0 };

  const addModel = (
    brandName: string,
    named: NamedModel,
    assetTypes: readonly string[],
    part: ModelPart,
    seqAto: number,
    role: ApprovalRole,
    plate: ModelPlate | null,
  ) => {
    const name = named.name.replace(/[.\s]+$/, "").trim();
    if (name === "") return;
    const brandKey = brandKeyOf(brandName);
    const key = `${brandKey}::${compactKey(name)}`;
    const family = named.family || hasWildcard(name, false);
    const known = models.get(key);
    const model: BuiltModel = known ?? {
      brandKey,
      key,
      name,
      family,
      pattern: family ? familyPattern(name, true) : null,
      assetTypes: [],
      part,
      plate: null,
      approvals: [],
    };
    for (const assetType of assetTypes) {
      if (!model.assetTypes.includes(assetType))
        model.assetTypes.push(assetType);
    }
    if (!model.approvals.some((approval) => approval.seqAto === seqAto)) {
      model.approvals.push({ seqAto, role });
    }
    if (hasPlate(plate)) model.plate = plate;
    if (known && known.part !== part && part === "instrument") {
      model.part = "instrument";
    }
    models.set(key, model);
    modelsOfAct.set(seqAto, [...(modelsOfAct.get(seqAto) ?? []), key]);
    const types = brandAssetTypes.get(brandKey) ?? new Set<string>();
    for (const assetType of assetTypes) types.add(assetType);
    brandAssetTypes.set(brandKey, types);
  };

  const modelsOf = (seqAto: number | null): BuiltModel[] =>
    seqAto === null
      ? []
      : (modelsOfAct.get(seqAto) ?? []).flatMap((key) => {
          const model = models.get(key);
          return model ? [model] : [];
        });

  for (const act of sorted) {
    counts.acts += 1;
    const { listing } = act;
    const reading = readEmenta(listing.ementa);
    const scope = scopeOf(act.list, listing.ementa);
    if (scope === "fora") {
      counts.outOfScope += 1;
      continue;
    }
    const assetTypes = ASSET_TYPES_OF_SCOPE[scope];
    const part: ModelPart = scope === "indicador" ? "indicator" : "instrument";
    const text = act.text ?? null;
    const brands =
      reading.brands.length > 0
        ? reading.brands
        : text?.brand
          ? [text.brand]
          : [];
    const named =
      reading.models.length > 0
        ? reading.models
        : reading.category === "aprovacao" && text
          ? text.models
          : [];
    const parentRef = reading.refs[0] ?? text?.parent ?? null;
    const parentSeqAto = resolve(parentRef);
    approvals.push({
      seqAto: listing.seqAto,
      number: listing.number,
      year: listing.year,
      date: listing.date,
      status: listing.status,
      category: reading.category,
      ementa: listing.ementa,
      list: act.list,
      hasPdf: listing.hasPdf,
      parentSeqAto,
      requerente: text?.requerente?.name ?? null,
      requerenteCnpj: text?.requerente?.cnpj ?? null,
      fabricante: text?.fabricante?.name ?? null,
      country: text?.country ?? null,
      confidence: text?.confidence ?? 0,
      sealingPlans: act.sealingPlans ?? [],
    });
    for (const brand of brands) {
      const key = brandKeyOf(brand);
      spellings.set(key, [...(spellings.get(key) ?? []), brand]);
      const maker = text?.requerente?.name ?? null;
      if (maker)
        brandMaker.set(key, { name: maker, country: text?.country ?? null });
    }
    if (brands.length === 0) counts.withoutBrand += 1;

    const ownPlate =
      reading.category === "aprovacao" || reading.category === "inclusao"
        ? hasPlate(text?.plate)
          ? text.plate
          : reading.classes.length > 0
            ? { classes: reading.classes }
            : null
        : null;

    if (reading.addsBrand && brands.length > 0) {
      const inherited = reading.refs
        .map((ref) => resolve(ref))
        .flatMap((seqAto) => modelsOf(seqAto));
      for (const brand of brands) {
        for (const model of inherited) {
          addModel(
            brand,
            { name: model.name, family: model.family },
            model.assetTypes,
            model.part,
            listing.seqAto,
            "marca",
            model.plate,
          );
        }
        for (const model of named) {
          addModel(
            brand,
            model,
            assetTypes,
            part,
            listing.seqAto,
            "marca",
            null,
          );
        }
      }
      if (inherited.length === 0 && named.length === 0)
        counts.withoutModels += 1;
      continue;
    }

    if (named.length === 0) {
      const inherited = modelsOf(parentSeqAto);
      for (const model of inherited) {
        if (
          !model.approvals.some(
            (approval) => approval.seqAto === listing.seqAto,
          )
        ) {
          model.approvals.push({ seqAto: listing.seqAto, role: "alteracao" });
        }
      }
      if (inherited.length === 0) counts.withoutModels += 1;
      continue;
    }

    const parentBrandKeys =
      brands.length > 0
        ? []
        : [...new Set(modelsOf(parentSeqAto).map((model) => model.brandKey))];
    const under =
      brands.length > 0
        ? brands
        : parentBrandKeys.map((key) => spellings.get(key)?.[0] ?? key);
    if (under.length === 0) counts.withoutModels += 1;
    const members =
      reading.category === "aprovacao" && named.some((model) => model.family)
        ? (text?.members ?? []).map((name) => ({ name, family: false }))
        : [];
    const role = roleOf(reading.category);
    for (const brand of under) {
      for (const model of named) {
        addModel(
          brand,
          model,
          assetTypes,
          part,
          listing.seqAto,
          role,
          ownPlate,
        );
      }
      for (const member of members) {
        addModel(brand, member, assetTypes, part, listing.seqAto, role, null);
      }
    }
  }

  const modelBrandKeys = new Set(
    [...models.values()].map((model) => model.brandKey),
  );
  const brands: BuiltBrand[] = [...spellings.entries()]
    .filter(([key]) => modelBrandKeys.has(key))
    .map(([key, names]) => {
      const canonical = canonicalBrandOf(names[0] ?? "");
      const name = canonical?.name ?? titleCaseBrand(displayBrandName(names));
      const aliases = uniqueByKey([
        ...(canonical?.aliases ?? []),
        ...names,
      ]).filter((alias) => compactKey(alias) !== compactKey(name));
      const maker = brandMaker.get(key);
      return {
        key,
        name,
        aliases,
        manufacturer: canonical?.manufacturer ?? maker?.name ?? null,
        country: canonical?.country ?? maker?.country ?? null,
        assetTypes: [...(brandAssetTypes.get(key) ?? [])],
      };
    });

  return { approvals, brands, models: [...models.values()], counts };
}
