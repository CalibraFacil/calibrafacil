import type { CnpjLookupResult } from '@calibra-facil/client-runtime'

import { keepOrFill } from '@/lib/cnpj-lookup'

import type { CustomerPartyDraft } from './party-model'

export function mergeCnpjIntoParty(
  party: CustomerPartyDraft,
  result: CnpjLookupResult,
): CustomerPartyDraft {
  const address = party.address
  return {
    ...party,
    address: {
      ...address,
      postalCode: keepOrFill(address.postalCode, result.address.postalCode),
      street: keepOrFill(address.street, result.address.street),
      number: keepOrFill(address.number, result.address.number),
      complement: keepOrFill(address.complement, result.address.complement),
      locality: keepOrFill(address.locality, result.address.locality),
      city: keepOrFill(address.city, result.address.city),
      subdivision: keepOrFill(address.subdivision, result.address.subdivision),
    },
  }
}
