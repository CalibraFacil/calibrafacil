/**
 * Client-facing DTOs for the fleet (equipment) feature, mirroring the
 * `/api/portal/assets` responses. The instrument list is the customer's
 * metrology-program cockpit: identity, calibration status (including
 * "in lab"), and the latest approved certificate per instrument.
 */

import {
  PortalListAssetsQuerySchema,
  type PortalFleetAsset,
  type PortalFleetAssetsResponse,
} from "@calibra-facil/contracts/portal-client";

export type FleetAsset = PortalFleetAsset;

/** Server-side sort fields accepted by `/api/portal/assets`. */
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

/**
 * The views of Instrumentos besides the list (default): the calendar and
 * reliability. Here, not in the page, because the route's `validateSearch`
 * reads it and route options stay in the initial bundle.
 */
const INSTRUMENT_VIEWS = ["calendar", "reliability"] as const;
export type InstrumentView = (typeof INSTRUMENT_VIEWS)[number];

export function isInstrumentView(value: unknown): value is InstrumentView {
  return INSTRUMENT_VIEWS.some((view) => view === value);
}
