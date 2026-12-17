import { describe, expect, it } from "vitest";
import {
  SYSTEM_ASSET_TYPES,
  SYSTEM_ASSET_TYPE_SLUGS,
  systemAssetTypeFieldLabel,
  systemAssetTypeOptions,
} from "@calibra-facil/shared/asset-type-catalog";
import { ASSET_TYPE_SEED } from "./seed-asset-types";

describe("the asset-type seed and the translated system catalog", () => {
  it("names the same types", () => {
    expect(ASSET_TYPE_SEED.map((type) => type.slug).sort()).toEqual(
      [...SYSTEM_ASSET_TYPE_SLUGS].sort(),
    );
  });

  it.each(ASSET_TYPE_SEED)("$slug carries the catalog's pt-BR text", (type) => {
    const catalog = Object.entries(SYSTEM_ASSET_TYPES).find(
      ([slug]) => slug === type.slug,
    )?.[1];
    expect(catalog?.name).toBe(type.name);
    expect(catalog?.description).toBe(type.description);
    expect(Object.keys(catalog?.fields ?? {})).toEqual(
      type.definition.map((field) => field.key),
    );
    for (const field of type.definition) {
      expect(systemAssetTypeFieldLabel(type.slug, field.key)).toBe(field.label);
      const translatable = systemAssetTypeOptions(type.slug, field.key);
      expect(field.options ?? []).toEqual(
        expect.arrayContaining([...translatable]),
      );
    }
  });
});
