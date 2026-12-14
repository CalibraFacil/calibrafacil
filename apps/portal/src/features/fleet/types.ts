import {
  PortalListAssetsQuerySchema,
  type PortalFleetAsset,
  type PortalFleetAssetsResponse,
} from "@calibra-facil/contracts/portal-client";

export type FleetAsset = PortalFleetAsset;

const FLEET_SORT_FIELDS =
  PortalListAssetsQuerySchema.shape.sortBy.unwrap().options;

export type FleetSortBy = (typeof FLEET_SORT_FIELDS)[number];

export function isFleetSortBy(value: unknown): value is FleetSortBy {
  return (
    typeof value === "string" &&
    FLEET_SORT_FIELDS.some((field) => field === value)
  );
}

export type FleetAssetsResponse = PortalFleetAssetsResponse;

const INSTRUMENT_VIEWS = ["calendar", "reliability"] as const;
export type InstrumentView = (typeof INSTRUMENT_VIEWS)[number];

export function isInstrumentView(value: unknown): value is InstrumentView {
  return INSTRUMENT_VIEWS.some((view) => view === value);
}
