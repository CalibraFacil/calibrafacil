import { describe, expect, it } from 'vitest'

import {
  buildCapaChain,
  buildNcChain,
  standardIdFromAuditLog,
  type NcChainInput,
} from './chain-model'

const NOW = new Date('2026-12-10T12:00:00Z')

function capaRow(
  overrides: Partial<NonNullable<NcChainInput['nc']['capa']>> = {},
) {
  return {
    id: 7,
    publicId: 'capa-7',
    capaNumber: 'CAPA-2026-007',
    organizationId: 'org',
    source: 'nc_detection',
    sourceReference: null,
    title: 'Revisar método',
    description: 'Descrição',
    detectionDate: null,
    type: 'corrective',
    severity: 'major',
    category: 'method',
    rootCauseAnalysis: null,
    rootCauseAnalysisMethod: null,
    actionPlan: null,
    preventiveMeasures: null,
    responsibleId: null,
    dueDate: '2026-12-20T03:00:00.000Z',
    implementationEvidence: null,
    implementedAt: null,
    investigationCompletedAt: null,
    verifiedAt: null,
    verifiedBy: null,
    verificationNotes: null,
    effectivenessConfirmed: null,
    verificationIndependence: null,
    verificationIndependenceJustification: null,
    status: 'INVESTIGATION' as const,
    closedAt: null,
    closedBy: null,
    createdBy: 'u1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

function ncInput(overrides: Partial<NcChainInput['nc']> = {}): NcChainInput {
  return {
    nc: {
      id: 12,
      publicId: 'nc-12',
      ncNumber: 'NC-2026-012',
      type: 'out_of_tolerance',
      status: 'open',
      disposition: null,
      triggerSource: 'as_found_verdict',
      job: {
        id: 41,
        publicId: 'job-41',
        jobId: 'CAL-2026-0041',
        status: 'APPROVED',
      },
      capa: null,
      ...overrides,
    },
    now: NOW,
  }
}

describe('buildNcChain', () => {
  it('links an as-found NC back to its calibration and marks the NC as this record', () => {
    const chain = buildNcChain({
      ...ncInput(),
      ootNotification: { status: 'SENT' },
    })
    expect(chain.map((node) => node.id)).toEqual([
      'source',
      'nc',
      'impact',
      'capa',
      'effectiveness',
    ])
    expect(chain[0]).toMatchObject({
      title: 'CAL-2026-0041',
      mono: true,
      link: { kind: 'job', id: 'job-41' },
      detail: 'Calibração · fora de tolerância (como encontrado)',
    })
    expect(chain[1]).toMatchObject({ self: true, state: 'current' })
    expect(chain[1]?.link).toBeUndefined()
    expect(chain[2]).toMatchObject({
      status: { label: 'Enviada', tone: 'warning' },
      state: 'current',
      link: { kind: 'tab', tab: 'impact' },
    })
    expect(chain[3]).toMatchObject({ title: 'Sem CAPA', state: 'pending' })
    expect(chain[4]).toMatchObject({ state: 'none' })
  })

  it('links a recall NC to its standard (from the audit log) and summarises the recall', () => {
    const standardId = standardIdFromAuditLog([
      { action: 'disposition', changes: { initial: { standardId: 99 } } },
      {
        action: 'create',
        changes: {
          initial: {
            type: 'out_of_tolerance',
            triggerSource: 'standard_recall',
            standardId: 5,
          },
        },
      },
    ])
    expect(standardId).toBe(5)
    const chain = buildNcChain({
      ...ncInput({ job: null, triggerSource: 'standard_recall' }),
      standard: { id: 5, name: 'Bloco padrão 100 mm', serialNumber: 'BP-9' },
      standardId,
      recall: {
        ncId: 12,
        status: 'SENT',
        counts: {
          total: 4,
          sent: 4,
          acknowledged: 1,
          bounced: 0,
          missingEmail: 0,
        },
      },
    })
    expect(chain[0]).toMatchObject({
      title: 'Bloco padrão 100 mm',
      link: { kind: 'standard', id: '5' },
    })
    expect(chain[2]).toMatchObject({
      title: 'Recall do padrão',
      detail: '1 de 4 clientes confirmaram',
      state: 'current',
      link: { kind: 'standard', id: '5' },
    })
  })

  it('ignores a recall of another NC of the same standard', () => {
    const chain = buildNcChain({
      ...ncInput({ job: null, triggerSource: 'standard_recall' }),
      standardId: 5,
      recall: {
        ncId: 99,
        status: 'DRAFT',
        counts: {
          total: 2,
          sent: 0,
          acknowledged: 0,
          bounced: 0,
          missingEmail: 0,
        },
      },
    })
    expect(chain[2]?.status).toBeUndefined()
  })

  it('reads a non-OOT NC as a manual record with no impact step', () => {
    const chain = buildNcChain(
      ncInput({ type: 'documentation', job: null, triggerSource: 'manual' }),
    )
    expect(chain[0]).toMatchObject({ title: 'Registro manual' })
    expect(chain[0]?.link).toBeUndefined()
    expect(chain[2]).toMatchObject({ title: 'Não se aplica', state: 'none' })
  })

  it('shows a late CAPA in critical and its effectiveness once verified', () => {
    const late = buildNcChain(
      ncInput({ capa: capaRow({ dueDate: '2026-12-01T03:00:00.000Z' }) }),
    )
    expect(late[3]).toMatchObject({
      title: 'CAPA-2026-007',
      link: { kind: 'capa', id: 'capa-7' },
      status: { tone: 'critical' },
    })
    expect(late[3]?.detail).toContain('atrasada')

    const verified = buildNcChain(
      ncInput({
        status: 'resolved',
        capa: capaRow({
          status: 'VERIFICATION',
          verifiedAt: '2026-12-05T12:00:00.000Z',
          effectivenessConfirmed: true,
        }),
      }),
    )
    expect(verified[4]).toMatchObject({
      title: 'Eficaz',
      state: 'done',
      status: { tone: 'ok' },
    })
  })
})

describe('buildCapaChain', () => {
  it('links back to every NC and marks the CAPA as this record', () => {
    const chain = buildCapaChain({
      ...capaRow({ status: 'IMPLEMENTATION', effectivenessConfirmed: false }),
      source: 'internal_audit',
      sourceReference: 'AUD-2026-03',
      isOverdue: false,
      linkedNCs: [
        {
          id: 12,
          publicId: 'nc-12',
          ncNumber: 'NC-2026-012',
          type: 'work',
          description: 'Leitura fora',
          status: 'under_review',
          detectedAt: '2026-12-01T00:00:00.000Z',
        },
        {
          id: 13,
          publicId: 'nc-13',
          ncNumber: 'NC-2026-013',
          type: 'work',
          description: 'Outra',
          status: 'open',
          detectedAt: '2026-12-02T00:00:00.000Z',
        },
      ],
    })
    expect(chain.map((node) => node.id)).toEqual([
      'source',
      'nc',
      'capa',
      'effectiveness',
    ])
    expect(chain[0]).toMatchObject({
      title: 'Auditoria interna',
      detail: 'AUD-2026-03',
    })
    expect(chain[1]).toMatchObject({
      step: 'NCs (2)',
      title: 'NC-2026-012',
      link: { kind: 'nc', id: 'nc-12' },
      detail: 'e NC-2026-013',
    })
    expect(chain[2]).toMatchObject({ self: true })
    expect(chain[3]).toMatchObject({ title: 'Não eficaz', state: 'current' })
  })
})
