import { describe, expect, it } from "vitest";

import {
  MassCompositionProfileUpdateSchema,
  UpdateAssetSchema,
  UpdateCustomerSchema,
  UpdateMaterialSchema,
  UpdateMethodSchema,
  UpdateServiceSchema,
} from "./index";

describe("a partial update leaves every field it omits as stored", () => {
  it.each([
    ["customer", UpdateCustomerSchema],
    ["asset", UpdateAssetSchema],
    ["method", UpdateMethodSchema],
    ["service", UpdateServiceSchema],
    ["material", UpdateMaterialSchema],
    ["mass composition profile", MassCompositionProfileUpdateSchema],
  ] as const)(
    "%s: an empty update parses to no field at all",
    (_name, schema) => {
      expect(schema.parse({})).toEqual({});
    },
  );

  it("a method update that names only the procedure keeps its fitted curves and pooled repeatabilities out of the update", () => {
    const parsed = UpdateMethodSchema.parse({ description: "Nova descrição" });
    expect(parsed).toEqual({ description: "Nova descrição" });
    expect("curveFits" in parsed).toBe(false);
    expect("pooledRepeatabilities" in parsed).toBe(false);
  });
});
