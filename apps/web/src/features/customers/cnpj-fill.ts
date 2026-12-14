import type { CnpjLookupResult } from '@calibra-facil/client-runtime'
import { subdivisionFromBrazilianState } from '@calibra-facil/shared/country'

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
      postalCode: keepOrFill(address.postalCode, result.address.cep),
      street: keepOrFill(address.street, result.address.street),
      number: keepOrFill(address.number, result.address.number),
      complement: keepOrFill(address.complement, result.address.complement),
      locality: keepOrFill(address.locality, result.address.neighbourhood),
      city: keepOrFill(address.city, result.address.city),
      subdivision: keepOrFill(
        address.subdivision,
        subdivisionFromBrazilianState(result.address.state),
      ),
    },
  }
}
