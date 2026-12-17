import type {
  AccreditedScopeLine,
  AccreditedScopeResponse,
} from "./accredited-scope";

export function buildAccreditedScopeLine(
  overrides: Partial<AccreditedScopeLine> = {},
): AccreditedScopeLine {
  return {
    id: 1,
    unitId: 1,
    quantityKind: "mass",
    rangeMin: 0,
    rangeMax: 100,
    rangeUnit: "g",
    cmcType: "fixed",
    cmcA: 0.5,
    cmcB: null,
    cmcUnit: "mg",
    coverageFactor: 2,
    description: "Balanças classe II",
    validFrom: null,
    validUntil: null,
    assetTypeId: null,
    methodRootIds: null,
    accreditationId: null,
    createdAt: "2026-01-10T12:00:00.000Z",
    updatedAt: "2026-01-10T12:00:00.000Z",
    ...overrides,
  };
}

export function buildAccreditedScopeResponse(
  overrides: Partial<AccreditedScopeResponse> = {},
): AccreditedScopeResponse {
  return {
    lines: [buildAccreditedScopeLine()],
    accreditations: [],
    unit: { unitId: 1, unitName: "Matriz" },
    assetTypes: [{ id: 1, name: "Balança", slug: "balanca" }],
    methods: [{ rootId: 10, name: "Calibração de balanças", version: 2 }],
    ...overrides,
  };
}
