import type {
  PortalAssetDetail,
  PortalIntervalInsight,
} from "@calibra-facil/contracts/portal-client";

export type AssetDetail = PortalAssetDetail;
export type IntervalInsight = PortalIntervalInsight;

const ASSET_DETAIL_TABS = ["timeline", "interval", "drift"] as const;
export type AssetDetailTab = (typeof ASSET_DETAIL_TABS)[number];

export function isAssetDetailTab(value: unknown): value is AssetDetailTab {
  return ASSET_DETAIL_TABS.some((tab) => tab === value);
}
