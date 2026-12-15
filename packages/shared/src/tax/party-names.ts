import type { BillingPartySnapshot } from "./types.js";

export type BillingPartyNames = {
  legalName: string;
  tradeName: string | null;
};

function distinctTradeName(
  tradeName: string | null,
  legalName: string,
): string | null {
  const trimmed = tradeName?.trim();
  return trimmed && trimmed !== legalName.trim() ? trimmed : null;
}

export function billingPartyNames(
  party: BillingPartySnapshot,
): BillingPartyNames {
  if (party.version === undefined) {
    return {
      legalName: party.name,
      tradeName: distinctTradeName(party.legalName, party.name),
    };
  }
  const legalName = party.legalName ?? party.name;
  return {
    legalName,
    tradeName: distinctTradeName(party.tradeName, legalName),
  };
}
