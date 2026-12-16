import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  jobsList: vi.fn(),
  serviceOrdersList: vi.fn(),
  requestsList: vi.fn(),
  assetsList: vi.fn(),
  customersList: vi.fn(),
  standardsList: vi.fn(),
}))
vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: { list: mocks.jobsList },
    serviceOrders: { list: mocks.serviceOrdersList },
    calibrationRequests: { list: mocks.requestsList },
    assets: { list: mocks.assetsList },
    customers: { list: mocks.customersList },
    standards: { list: mocks.standardsList },
  },
}))

import { SEARCH_FETCHERS, type SearchFetcher } from './sources'

function fetcher(id: string): SearchFetcher {
  const found = SEARCH_FETCHERS.find((candidate) => candidate.id === id)
  if (!found) throw new Error(`no fetcher ${id}`)
  return found
}

function jobRow(overrides: Record<string, unknown>) {
  return {
    id: 1,
    publicId: `job-${String(overrides.id ?? 1)}`,
    jobId: 'CAL-2026-0125',
    certificateName: null,
    status: 'REVIEW',
    customerName: 'Marte Indústria',
    assetName: 'Paquímetro 150 mm',
    assetTag: 'PAQ-0042',
    ...overrides,
  }
}

beforeEach(() => vi.clearAllMocks())

describe('jobs register', () => {
  it('asks the list with the typed query and maps a calibration', async () => {
    mocks.jobsList.mockResolvedValue({
      data: [jobRow({})],
      pagination: { total: 1 },
    })
    const result = await fetcher('jobs').run('CAL-2026-0125', 10)
    expect(mocks.jobsList).toHaveBeenCalledWith({
      query: { page: 1, limit: 10, query: 'CAL-2026-0125' },
    })
    expect(result.job?.hits[0]).toMatchObject({
      key: 'job:1',
      title: 'CAL-2026-0125',
      href: '/dashboard/jobs/job-1',
      peekId: 'job-1',
      subtitle: 'Marte Indústria · Paquímetro 150 mm · Em revisão',
      codes: ['CAL-2026-0125'],
    })
    expect(result.certificate?.hits).toEqual([])
  })

  it('lists an issued certificate found by its number as a certificate, once', async () => {
    mocks.jobsList.mockResolvedValue({
      data: [
        jobRow({
          id: 2,
          jobId: 'CAL-2026-0200',
          status: 'APPROVED',
          certificateName: 'Certificado 2026-0142',
        }),
      ],
      pagination: { total: 1 },
    })
    const result = await fetcher('jobs').run('2026-0142', 10)
    expect(result.certificate?.hits).toHaveLength(1)
    expect(result.certificate?.hits[0]).toMatchObject({
      type: 'certificate',
      title: 'Certificado 2026-0142',
      href: '/dashboard/jobs/job-2',
      codes: ['Certificado 2026-0142'],
    })
    expect(result.job?.hits).toEqual([])
  })

  it('a job code that its certificate number contains is the calibration, not two rows', async () => {
    mocks.jobsList.mockResolvedValue({
      data: [
        jobRow({
          status: 'APPROVED',
          certificateName: 'Certificado CAL-2026-0125',
        }),
      ],
      pagination: { total: 1 },
    })
    const result = await fetcher('jobs').run('CAL-2026-0125', 10)
    expect(result.job?.hits).toHaveLength(1)
    expect(result.certificate?.hits).toEqual([])
    const byCertificate = await fetcher('jobs').run(
      'Certificado CAL-2026-0125',
      10,
    )
    expect(byCertificate.certificate?.hits).toHaveLength(1)
    expect(byCertificate.job?.hits).toEqual([])
  })

  it('ignores the certificate name of a job that has no certificate yet', async () => {
    mocks.jobsList.mockResolvedValue({
      data: [
        jobRow({ status: 'REVIEW', certificateName: 'Certificado 2026-0142' }),
      ],
      pagination: { total: 1 },
    })
    const result = await fetcher('jobs').run('2026-0142', 10)
    expect(result.certificate?.hits).toEqual([])
    expect(result.job?.hits).toHaveLength(1)
  })
})

describe('other registers', () => {
  it('links a service order by its opaque public id', async () => {
    mocks.serviceOrdersList.mockResolvedValue({
      data: [
        {
          id: 5,
          publicId: 'k3x9a',
          serviceOrderNumber: 'OS-2026-0007',
          customerName: 'Marte Indústria',
          assetName: 'Balança',
          assetSerialNumber: 'SN-1',
          status: 'opened',
          statusLabel: 'Aberta',
        },
      ],
      pagination: { total: 1 },
    })
    const result = await fetcher('serviceOrders').run('OS-2026-0007', 10)
    expect(result.serviceOrder?.hits[0]).toMatchObject({
      href: '/dashboard/service-orders/k3x9a',
      peekId: 'k3x9a',
      codes: ['OS-2026-0007'],
      keys: ['SN-1'],
    })
  })

  it('finds a request by its number: "SOL-12" and "#12" ask for 12', async () => {
    mocks.requestsList.mockResolvedValue({
      data: [
        {
          id: 12,
          publicId: 'request-12',
          status: 'PENDING',
          customerName: 'Marte Indústria',
          itemCount: 3,
        },
      ],
      pagination: { total: 1 },
    })
    const result = await fetcher('requests').run('SOL-12', 10)
    expect(mocks.requestsList).toHaveBeenCalledWith({
      query: { page: 1, limit: 10, query: '12' },
    })
    expect(result.request?.hits[0]).toMatchObject({
      title: 'Solicitação #12',
      href: '/dashboard/requests/request-12',
      subtitle: 'Marte Indústria · 3 instrumentos · Pendente',
    })
    await fetcher('requests').run('Marte', 10)
    expect(mocks.requestsList).toHaveBeenLastCalledWith({
      query: { page: 1, limit: 10, query: 'Marte' },
    })
  })

  it('matches an instrument by tag and serial and a customer by tax id', async () => {
    mocks.assetsList.mockResolvedValue({
      data: [
        {
          id: 9,
          publicId: 'asset-9',
          tag: 'PAQ-0042',
          name: 'Paquímetro 150 mm',
          assetTypeName: 'Paquímetro',
          serialNumber: 'SN-998',
          customerName: 'Marte Indústria',
          status: 'ACTIVE',
        },
      ],
      pagination: { total: 1 },
    })
    const asset = await fetcher('assets').run('SN-998', 10)
    expect(asset.asset?.hits[0]).toMatchObject({
      title: 'Paquímetro 150 mm',
      code: 'PAQ-0042',
      codes: ['PAQ-0042'],
      keys: ['SN-998'],
      href: '/dashboard/assets/asset-9',
    })

    mocks.customersList.mockResolvedValue({
      data: [
        {
          id: 3,
          publicId: 'customer-3',
          name: 'Marte Indústria',
          tradeName: null,
          identifiers: [
            {
              id: 1,
              scheme: 'BR_CNPJ',
              value: '12345678000190',
              display: '12.345.678/0001-90',
              issuingCountry: 'BR',
              isPrimary: true,
              validationState: 'valid',
              verification: null,
            },
          ],
          email: 'lab@marte.test',
        },
      ],
      pagination: { total: 1 },
    })
    const customer = await fetcher('customers').run('12.345', 10)
    expect(customer.customer?.hits[0]).toMatchObject({
      keys: ['12.345.678/0001-90'],
      subtitle: '12.345.678/0001-90 · lab@marte.test',
      href: '/dashboard/clients/customer-3',
    })
  })

  it('shows the standard with its serial and certificate number as keys', async () => {
    mocks.standardsList.mockResolvedValue({
      data: [
        {
          id: 4,
          publicId: 'standard-4',
          name: 'Bloco padrão 10 mm',
          serialNumber: 'BP-10',
          certificateNumber: 'RBC-555',
          manufacturer: 'Mitutoyo',
          model: null,
          status: 'ACTIVE',
        },
      ],
      pagination: { total: 1 },
    })
    const result = await fetcher('standards').run('RBC-555', 10)
    expect(result.standard?.hits[0]).toMatchObject({
      keys: ['BP-10', 'RBC-555'],
      subtitle: 'Mitutoyo · Ativo',
    })
  })
})
