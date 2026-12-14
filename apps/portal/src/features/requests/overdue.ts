import type { PortalFleetAsset } from "@calibra-facil/contracts/portal-client";

export type OverdueSplit<T extends Pick<PortalFleetAsset, "inLab">> = {
  toRequest: Array<T>;
  atLab: Array<T>;
};

export function splitOverdue<T extends Pick<PortalFleetAsset, "inLab">>(
  assets: ReadonlyArray<T>,
): OverdueSplit<T> {
  const toRequest: Array<T> = [];
  const atLab: Array<T> = [];
  for (const asset of assets) {
    (asset.inLab ? atLab : toRequest).push(asset);
  }
  return { toRequest, atLab };
}
