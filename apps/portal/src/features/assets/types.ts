import type {
  PortalAssetDetail,
  PortalIntervalInsight,
} from "@calibra-facil/contracts/portal-client";

/** The instrument detail the API sends (contract type). */
export type AssetDetail = PortalAssetDetail;
/** Reliability-based interval analysis (ILAC-G24 / NCSL RP-1). */
export type IntervalInsight = PortalIntervalInsight;

/**
 * The instrument page's views (route search `tab`; absent = the timeline).
 * Here, not in the page: the route's `validateSearch` reads it, and route
 * options stay in the initial bundle.
 */
const ASSET_DETAIL_TABS = ["timeline", "interval", "drift"] as const;
export type AssetDetailTab = (typeof ASSET_DETAIL_TABS)[number];

export function isAssetDetailTab(value: unknown): value is AssetDetailTab {
  return ASSET_DETAIL_TABS.some((tab) => tab === value);
}
