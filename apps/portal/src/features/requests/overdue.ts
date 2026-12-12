import type { PortalFleetAsset } from "@calibra-facil/contracts/portal-client";

/**
 * The overdue instruments, split by whether the customer still has to send
 * them. An instrument with an open calibration or service order (`inLab`) is
 * already with the laboratory: asking for it again would open a duplicate
 * request, so "Solicitar os N vencidos" (Início), its preselection and
 * "Marcar os N vencidos" (Nova solicitação) all read `toRequest`, and the
 * same list gives the number each of them states.
 */
export type OverdueSplit<T extends Pick<PortalFleetAsset, "inLab">> = {
  /** Overdue and not at the laboratory: what the customer can request. */
  toRequest: Array<T>;
  /** Overdue but already at the laboratory (an open calibration or order). */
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
