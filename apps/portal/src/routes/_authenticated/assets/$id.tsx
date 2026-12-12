import { createFileRoute } from "@tanstack/react-router";

import { AssetDetailPage } from "@/features/assets/asset-detail-page";
import { isAssetDetailTab, type AssetDetailTab } from "@/features/assets/types";

type AssetDetailSearch = {
  /** The page's view; absent = the timeline. */
  tab?: Exclude<AssetDetailTab, "timeline">;
};

export const Route = createFileRoute("/_authenticated/assets/$id")({
  validateSearch: (search: Record<string, unknown>): AssetDetailSearch => ({
    tab:
      isAssetDetailTab(search.tab) && search.tab !== "timeline"
        ? search.tab
        : undefined,
  }),
  component: AssetDetailRoute,
});

function AssetDetailRoute() {
  const { id } = Route.useParams();
  const { tab } = Route.useSearch();
  return <AssetDetailPage assetId={id} tab={tab} />;
}
