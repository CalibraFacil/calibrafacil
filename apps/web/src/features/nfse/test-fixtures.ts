import type { NfseDpsDraft } from '@calibra-facil/schemas'

export function draftFixture(
  overrides: Partial<NfseDpsDraft> = {},
): NfseDpsDraft {
  return {
    environment: 'restricted_production',
    competenceDate: '2026-12-09',
    servicePlace: 'provider',
    provider: {
      cnpj: '11222333000181',
      legalName: 'Laboratório Fixture Ltda',
      municipalityCode: '3550308',
      municipalityName: 'São Paulo/SP',
      municipalRegistration: '123456',
      simplesOption: 'me_epp',
      simplesTaxRegime: 'all_inside_simples',
      ibsCbsSimplesRegime: null,
      specialTaxRegime: 'none',
      phone: null,
      email: null,
    },
    customer: {
      taxId: '45.997.418/0001-53',
      name: 'Cliente Fixture SA',
      address: {
        municipalityCode: '3509502',
        municipalityName: 'Campinas/SP',
        cep: '13010-000',
        street: 'Avenida Brasil',
        number: '200',
        complement: null,
        neighbourhood: 'Centro',
      },
      email: null,
    },
    service: {
      placeMunicipalityCode: '3550308',
      placeMunicipalityName: 'São Paulo/SP',
      nationalTaxCode: '170901',
      municipalTaxCode: null,
      nbsCode: null,
      simplesActivityCode: null,
      description: 'Calibração de balança; Ref. documento FAT-12',
    },
    amounts: { serviceCents: 45_000, unconditionalDiscountCents: 0 },
    iss: { retention: 'not_retained', rateBps: null },
    approximateTaxBps: null,
    ibsCbs: null,
    ...overrides,
  }
}
