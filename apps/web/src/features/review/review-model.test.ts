import { describe, expect, it } from 'vitest'

import { buildJobsList } from '@calibra-facil/contracts/fixtures'
import type { JobListItem } from '@calibra-facil/contracts'

import {
  listNavViews,
  navViewHref,
  resolveNavViews,
} from '@/app/router/route-meta'
import { listCountFilter, listCountRequest } from '@/app/shell/list-counts'
import type { AdjustmentSummaryRow } from '@/features/jobs/detail-model'
import { competencesListQueryInputFromUrl } from '@/features/personnel/queries'

import { sourceUrl } from './queries'
import {
  REVIEW_TAB_DEFS,
  buildComparisonRows,
  buildPointMap,
  pointMapRows,
  pointMapSummary,
  composeReturnReason,
  daysSinceLabel,
  decisionToastFact,
  jobReviewItem,
  nextItemAfter,
  oldestFirst,
  pickLastApproved,
  resolveReviewTab,
  resolveSelectedItem,
  standardValidityAt,
  visibleReviewTabs,
} from './review-model'
import { REVIEW_TABS, validateReviewSearch } from './review-search'

const allSources = REVIEW_TABS.flatMap((tab) =>
  REVIEW_TAB_DEFS[tab].sources.map((source) => [tab, source] as const),
)

describe('tab counts are the totals of the lists they read', () => {
  it.each(allSources.map(([tab, source]) => [source.id, tab, source] as const))(
    '%s: the list reader keeps every filter of the source',
    (_id, _tab, source) => {
      const request = listCountRequest(source.link)
      if (request) {
        expect(listCountFilter(request)).toEqual(source.link.search)
        return
      }
      expect(source.link.to).toBe('/dashboard/personnel')
      const input = competencesListQueryInputFromUrl('', sourceUrl(source.link))
      expect(input.statusFilter).toBe(source.link.search.status)
    },
  )

  it('opens the same filtered lists as the Meu trabalho queues of the views panel', () => {
    const panel = new Set(
      listNavViews()
        .filter((view) => view.module === 'work' && view.kind === 'queue')
        .map((view) => navViewHref(view)),
    )
    const sources = allSources
      .map(([, source]) => source)
      .filter((source) => source.id !== 'methods-reviewed')
    for (const source of sources) {
      expect(panel, source.id).toContain(navViewHref(source.link))
    }
  })

  it('groups failed renders apart from calibrations in review', () => {
    expect(
      REVIEW_TAB_DEFS.calibrations.sources.map((source) => [
        source.group,
        source.link.search.status,
      ]),
    ).toEqual([
      ['Em revisão', 'REVIEW'],
      ['Falha na emissão', 'RENDER_FAILED'],
    ])
  })

  it('lists the methods waiting on either approval step', () => {
    expect(
      REVIEW_TAB_DEFS.methods.sources.map(
        (source) => source.link.search.status,
      ),
    ).toEqual(['PENDING_APPROVAL', 'TECHNICAL_REVIEWED'])
  })
})

describe('RBAC per tab', () => {
  it('shows owner and admin every kind of decision', () => {
    expect(visibleReviewTabs('owner')).toEqual([...REVIEW_TABS])
    expect(visibleReviewTabs('admin')).toEqual([...REVIEW_TABS])
  })

  it('shows no tab to a role that cannot decide', () => {
    expect(visibleReviewTabs('technician')).toEqual([])
    expect(visibleReviewTabs('operator')).toEqual([])
    expect(visibleReviewTabs('member')).toEqual([])
  })

  it('never resolves to a tab the role cannot see', () => {
    expect(resolveReviewTab('nc', [])).toBeNull()
    expect(resolveReviewTab('nc', ['calibrations'])).toBe('calibrations')
    expect(resolveReviewTab(undefined, ['methods', 'nc'])).toBe('methods')
  })
})

describe('the URL', () => {
  it('keeps a known tab and a non-empty item', () => {
    expect(
      validateReviewSearch({ tab: 'capa', item: ' CAPA-2026-0003 ' }),
    ).toEqual({ tab: 'capa', item: 'CAPA-2026-0003' })
  })

  it('drops an unknown tab and an empty item', () => {
    expect(validateReviewSearch({ tab: 'approve-all', item: '' })).toEqual({})
    expect(validateReviewSearch({ item: 7 })).toEqual({})
  })

  it('selects the URL item while it is queued, and the first when none is asked', () => {
    expect(resolveSelectedItem(['A', 'B'], 'B', true)).toEqual({
      id: 'B',
      missing: null,
    })
    expect(resolveSelectedItem(['A', 'B'], undefined, true)).toEqual({
      id: 'A',
      missing: null,
    })
    expect(resolveSelectedItem([], undefined, true)).toEqual({
      id: null,
      missing: null,
    })
  })

  it('never selects another item for a link to one that is not queued', () => {
    expect(resolveSelectedItem(['A', 'B'], 'gone', true)).toEqual({
      id: null,
      missing: 'gone',
    })
    expect(resolveSelectedItem([], 'gone', false)).toEqual({
      id: null,
      missing: null,
    })
  })
})

describe('returning for correction', () => {
  it('needs both a reason code and a written reason', () => {
    expect(composeReturnReason('', 'Falta o ponto 3.')).toBeNull()
    expect(composeReturnReason('readings', '   ')).toBeNull()
    expect(composeReturnReason('readings', ' Falta o ponto 3. ')).toBe(
      'Leituras incompletas ou inconsistentes: Falta o ponto 3.',
    )
  })
})

describe('the next item after a decision', () => {
  it('opens the one below, else the one above, else none', () => {
    expect(nextItemAfter(['A', 'B', 'C'], 'B')).toBe('C')
    expect(nextItemAfter(['A', 'B', 'C'], 'C')).toBe('B')
    expect(nextItemAfter(['A'], 'A')).toBeNull()
  })
})

function job(overrides: Partial<JobListItem>): JobListItem {
  const base = buildJobsList().data[0]
  if (!base) throw new Error('fixture has a row')
  return { ...base, ...overrides }
}

describe('queue items', () => {
  it('puts the calibration waiting longest first', () => {
    const items = oldestFirst([
      jobReviewItem(
        job({ jobId: 'NEW', updatedAt: '2026-12-09T10:00:00Z' }),
        's',
      ),
      jobReviewItem(
        job({ jobId: 'OLD', updatedAt: '2026-12-01T10:00:00Z' }),
        's',
      ),
    ])
    expect(items.map((item) => item.id)).toEqual(['OLD', 'NEW'])
  })

  it('says the age in days', () => {
    const now = new Date('2026-12-10T12:00:00Z')
    expect(daysSinceLabel('2026-12-10T08:00:00Z', now)).toBe('hoje')
    expect(daysSinceLabel('2026-12-09T08:00:00Z', now)).toBe('há 1 dia')
    expect(daysSinceLabel(null, now)).toBeNull()
  })
})

const row = (
  point: number,
  afterError: number | null,
): AdjustmentSummaryRow => ({
  key: String(point),
  point,
  beforeReadings: [],
  afterReadings: [],
  beforeError: null,
  afterError,
  beforeMargin: null,
  afterMargin: null,
  beforePoint: null,
  afterPoint: null,
})

describe('evidence helpers', () => {
  it('reads a standard as valid on the day it was used', () => {
    expect(
      standardValidityAt(
        { nextCalibrationDate: '2027-03-12T00:00:00Z' },
        '2026-12-08T14:00:00Z',
      ),
    ).toEqual({ state: 'valid', validUntil: '2027-03-12T00:00:00Z' })
    expect(
      standardValidityAt(
        { nextCalibrationDate: '2026-11-30T00:00:00Z' },
        '2026-12-08T14:00:00Z',
      ).state,
    ).toBe('expired')
    expect(standardValidityAt({ nextCalibrationDate: null }, null).state).toBe(
      'unknown',
    )
  })

  it('takes the latest approved calibration other than this one', () => {
    const picked = pickLastApproved(
      [
        job({
          jobId: 'A',
          status: 'APPROVED',
          approvedAt: '2025-01-01T00:00:00Z',
        }),
        job({
          jobId: 'B',
          status: 'APPROVED',
          approvedAt: '2025-06-01T00:00:00Z',
        }),
        job({
          jobId: 'SELF',
          status: 'APPROVED',
          approvedAt: '2026-01-01T00:00:00Z',
        }),
      ],
      'SELF',
    )
    expect(picked?.jobId).toBe('B')
    expect(pickLastApproved([], 'SELF')).toBeNull()
  })

  it('matches the last calibration point by point without computing', () => {
    const rows = buildComparisonRows(
      [row(100, 0.02), row(500, 0.08)],
      [row(100, 0.01)],
    )
    expect(rows.map((entry) => entry.previous)).toEqual(['0,01', null])
    expect(rows.map((entry) => entry.current)).toEqual(['0,02', '0,08'])
  })
})

const ids = (audience: 'manager' | 'technician' | 'operator' | 'member') =>
  resolveNavViews('work', { audience, canAccessFinance: false }).map(
    (entry) => entry.id,
  )

describe('the views panel', () => {
  it('offers Decisões to approvers, with no count of its own', () => {
    const view = listNavViews().find((entry) => entry.id === 'work-decisions')
    expect(view).toMatchObject({
      to: '/dashboard/review',
      module: 'work',
      kind: 'queue',
    })
    expect(view?.count).toBeUndefined()
    expect(ids('manager')).toContain('work-decisions')
    for (const audience of ['technician', 'operator', 'member'] as const) {
      expect(ids(audience)).not.toContain('work-decisions')
    }
  })
})

describe('buildPointMap (Decisões point map)', () => {
  const rows = [
    { key: 'p1', point: 500 },
    { key: 'p2', point: 1000 },
    { key: 'p3', point: 2000 },
    { key: 'p4', point: null },
  ]

  it('keeps table order and takes each verdict from the record, never anew', () => {
    const map = buildPointMap(rows, [
      { key: 'p1', tone: 'ok', label: 'Conforme' },
      { key: 'p2', tone: 'critical', label: 'Não conforme' },
      { key: 'p3', tone: 'warning', label: 'Conforme condicional' },
    ])
    expect(
      map.points.map((point) => [point.label, point.tone, point.verdict]),
    ).toEqual([
      ['Ponto 1 · 500', 'ok', 'Conforme'],
      ['Ponto 2 · 1000', 'critical', 'Não conforme'],
      ['Ponto 3 · 2000', 'warning', 'Conforme condicional'],
      ['Ponto 4', 'neutral', 'Sem tolerância declarada'],
    ])
    expect(pointMapSummary(map)).toEqual({
      total: '4 pontos',
      parts: [
        { text: '1 conforme', tone: 'ok' },
        { text: '1 não conforme', tone: 'critical' },
        { text: '1 condicional', tone: 'warning' },
        { text: '1 sem tolerância', tone: 'neutral' },
      ],
    })
  })

  it('says "sem tolerância declarada" when no point has a verdict', () => {
    const map = buildPointMap(rows.slice(0, 2), [])
    expect(map.points.every((point) => point.tone === 'neutral')).toBe(true)
    expect(pointMapSummary(map)).toEqual({
      total: '2 pontos',
      parts: [{ text: 'sem tolerância declarada', tone: 'neutral' }],
    })
  })
})

function noUnit(unit?: string | null) {
  return unit ?? undefined
}

describe('pointMapRows (where the point map takes its points from)', () => {
  const weighing = {
    key: 'pontos_pesagem',
    label: 'Pontos de calibração de pesagem',
    type: 'table' as const,
    columns: [
      {
        key: 'm_ref',
        label: 'Massa convencional',
        type: 'number' as const,
        unit: 'g',
        role: 'standard_value',
      },
      { key: 'indicacao', label: 'Indicação', type: 'number' as const },
    ],
  }

  it('draws every recorded reading point when there is no adjustment summary', () => {
    const rows = pointMapRows({
      adjustmentSummaryRows: [],
      criticalReviewFields: [weighing],
      displayReviewData: {
        pontos_pesagem: [
          { m_ref: 5, indicacao: 5 },
          { m_ref: 10, indicacao: 10 },
          { m_ref: 20, indicacao: 19.9998 },
        ],
      },
      displayReviewResults: {
        erro: ['0.0000006', '0', '-0.0002024'],
        u_expandida: ['0.00016', '0.00025', '0.00038'],
      },
      reviewFormulas: [
        { outputKey: 'erro', unit: 'g' },
        { outputKey: 'u_expandida', unit: 'g' },
      ],
      displayUnitForReview: noUnit,
    })
    expect(rows).toHaveLength(3)
    const map = buildPointMap(rows, [])
    expect(map.points.map((point) => point.label)).toEqual([
      'Ponto 1 · 5 g',
      'Ponto 2 · 10 g',
      'Ponto 3 · 20 g',
    ])
    expect(map.points.every((point) => !point.judged)).toBe(true)
    expect(map.points[2]?.verdict).toBe('Sem tolerância declarada')
    expect(map.points[2]?.detail).toMatch(/^erro .+ g · U ±.+ g$/)
    expect(pointMapSummary(map)).toEqual({
      total: '3 pontos',
      parts: [{ text: 'sem tolerância declarada', tone: 'neutral' }],
    })
  })

  it('leaves out per-point results that do not line up with the rows', () => {
    const rows = pointMapRows({
      adjustmentSummaryRows: [],
      criticalReviewFields: [weighing],
      displayReviewData: { pontos_pesagem: [{ m_ref: 5 }, { m_ref: 10 }] },
      displayReviewResults: { u_expandida: ['0.1'] },
      reviewFormulas: [],
      displayUnitForReview: noUnit,
    })
    expect(rows.every((point) => point.uncertainty === undefined)).toBe(true)
  })

  it('prefers the adjustment summary, whose keys the verdict judged', () => {
    const rows = pointMapRows({
      adjustmentSummaryRows: [
        {
          key: '0-500',
          point: 500,
          beforeReadings: [],
          afterReadings: [],
          beforeError: 1,
          afterError: 0.5,
          beforeMargin: '2',
          afterMargin: '3',
          beforePoint: null,
          afterPoint: null,
        },
      ],
      criticalReviewFields: [weighing],
      displayReviewData: { pontos_pesagem: [{ m_ref: 5 }, { m_ref: 10 }] },
      displayReviewResults: {},
      reviewFormulas: [],
      displayUnitForReview: noUnit,
    })
    expect(rows.map((point) => [point.key, point.point, point.error])).toEqual([
      ['0-500', 500, 0.5],
    ])
  })

  it('draws nothing when the record has no points at all', () => {
    expect(
      pointMapRows({
        adjustmentSummaryRows: [],
        criticalReviewFields: [],
        displayReviewData: {},
        displayReviewResults: {},
        reviewFormulas: [],
        displayUnitForReview: noUnit,
      }),
    ).toEqual([])
  })
})

describe('decisionToastFact', () => {
  it('states what the command recorded, never the certificate state the receipt owns', () => {
    const outcomes = ['approved', 'returned', 'retried'] as const
    for (const outcome of outcomes) {
      const fact = decisionToastFact({ code: 'CAL-2026-0117', outcome })
      expect(fact.startsWith('CAL-2026-0117 · ')).toBe(true)
      expect(fact).not.toMatch(/gerando|pronto|emitido|assinado/i)
    }
    expect(decisionToastFact({ code: 'X', outcome: 'approved' })).toContain(
      'aprovação registrada',
    )
  })
})
