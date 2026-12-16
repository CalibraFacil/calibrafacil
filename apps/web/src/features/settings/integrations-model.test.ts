import { describe, expect, it } from 'vitest'

import {
  getProviderCapabilities,
  getDefaultIntegrationMappings,
  normalizeGenericFinancialErpConfig,
  type IntegrationTargetCoverageSummary,
} from '@calibra-facil/shared'

import type { IntegrationSummary } from '@/features/settings/types'
import {
  appendIntegrationMappingRule,
  buildIntegrationChecklist,
  cloneIntegrationMappings,
  createEmptyIntegrationMappingRule,
  fallbackIntegrationTargetSummary,
  formatIntegrationPreviewPayload,
  getIntegrationMappingDraft,
  getIntegrationTargetSummary,
  getIntegrationVisibleTargets,
  integrationCoveragePercentage,
  integrationReadinessBadgeVariant,
  integrationRunTriggerLabel,
  integrationScheduleStatusLabel,
  removeIntegrationMappingRule,
  updateIntegrationMappingRule,
  validateIntegrationBaseUrl,
} from './integrations-model'

function createIntegrationSummary(): IntegrationSummary {
  return {
    id: 'integration-1',
    type: 'financial_erp',
    provider: 'generic_http',
    name: 'ERP',
    status: 'ACTIVE',
    unitId: null,
    unitName: null,
    companyCheck: { status: 'unavailable', accountCnpj: null, units: [] },
    lastValidatedAt: null,
    lastValidationFailure: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    connection: {
      id: 'connection-1',
      credentialType: 'bearer',
      config: normalizeGenericFinancialErpConfig({
        baseUrl: 'https://erp.example.com',
        healthPath: '/health',
        customerPath: '/customers',
        serviceOrderPath: '/service-orders',
        billingDocumentPath: '/billing-documents',
        mappings: getDefaultIntegrationMappings(),
      }),
    },
    recentRuns: [],
    recentEvents: [],
    overview: {
      readiness: {
        setupStatus: 'CONFIGURED',
        readinessStatus: 'READY',
        capabilities: getProviderCapabilities('generic_http'),
        validationRequired: false,
        canSync: true,
        lastValidatedAt: null,
        dependencyWarnings: [],
      },
      targets: [],
      remoteDocuments: {
        totalCount: 0,
        availableCount: 0,
        unavailableCount: 0,
        salePdfCount: 0,
        fiscalXmlCount: 0,
        otherCount: 0,
        lastSyncedAt: null,
      },
      syncSummary: {
        lastRunAt: null,
        lastSuccessfulRunAt: null,
        lastErrorAt: null,
        hasRecentFailures: false,
      },
    },
  }
}

describe('integrations-model', () => {
  it('clones mapping configs without sharing field objects', () => {
    const mappings = getDefaultIntegrationMappings()
    const cloned = cloneIntegrationMappings(mappings)

    cloned.customer.fields[0]!.destinationField = 'changed'

    expect(cloned).not.toBe(mappings)
    expect(cloned.customer.fields[0]).not.toBe(mappings.customer.fields[0])
    expect(mappings.customer.fields[0]!.destinationField).not.toBe('changed')
  })

  it('creates an enabled source mapping rule for a target', () => {
    const rule = createEmptyIntegrationMappingRule('service_order')

    expect(rule.id).toEqual(expect.any(String))
    expect(rule.enabled).toBe(true)
    expect(rule.valueMode).toBe('source')
    expect(rule.sourceField).toBe('externalId')
    expect(rule.formatter).toBe('none')
  })

  it('reads a mapping draft without mutating the source config', () => {
    const integration = createIntegrationSummary()
    const draft = getIntegrationMappingDraft({ drafts: {}, integration })
    const edited = updateIntegrationMappingRule(
      draft,
      'customer',
      'customer:name',
      {
        destinationField: 'erpName',
      },
    )

    expect(
      edited.customer.fields.find((field) => field.id === 'customer:name')
        ?.destinationField,
    ).toBe('erpName')
    expect(
      getIntegrationMappingDraft({
        drafts: {},
        integration,
      }).customer.fields.find((field) => field.id === 'customer:name')
        ?.destinationField,
    ).toBe('name')
  })

  it('applies mapping rule additions and removals through immutable helpers', () => {
    const mappings = getDefaultIntegrationMappings()
    const withExtra = appendIntegrationMappingRule(mappings, 'customer')
    const extra = withExtra.customer.fields.at(-1)

    expect(extra?.destinationField).toBe('')
    expect(withExtra.customer.fields).toHaveLength(
      mappings.customer.fields.length + 1,
    )
    expect(mappings.customer.fields).toHaveLength(
      getDefaultIntegrationMappings().customer.fields.length,
    )

    const withoutExtra = removeIntegrationMappingRule(
      withExtra,
      'customer',
      extra!.id,
    )

    expect(withoutExtra.customer.fields).toHaveLength(
      mappings.customer.fields.length,
    )
  })

  it('formats compact integration values', () => {
    expect(formatIntegrationPreviewPayload({ id: 1 })).toBe(
      JSON.stringify({ id: 1 }, null, 2),
    )
  })

  it('maps status values to labels and badge variants', () => {
    expect(integrationReadinessBadgeVariant('READY')).toBe('default')
    expect(integrationReadinessBadgeVariant('DEGRADED')).toBe('secondary')
    expect(integrationReadinessBadgeVariant('NOT_READY')).toBe('error')
    expect(integrationScheduleStatusLabel('running')).toBe('Executando')
    expect(integrationRunTriggerLabel('retry')).toBe('Reprocessado')
  })

  it('derives target summaries and coverage percentages', () => {
    const integration = createIntegrationSummary()
    const customerCoverage = {
      target: 'customer',
      localCount: 10,
      linkedCount: 7,
      unlinkedCount: 3,
    } satisfies IntegrationTargetCoverageSummary
    const customerSummary = {
      ...fallbackIntegrationTargetSummary('customer'),
      coverage: customerCoverage,
      blocked: false,
    }
    integration.overview.targets = [customerSummary]

    expect(getIntegrationTargetSummary(integration, 'customer')).toBe(
      customerSummary,
    )
    expect(
      getIntegrationTargetSummary(integration, 'service_order').blocked,
    ).toBe(true)
    expect(integrationCoveragePercentage(customerSummary.coverage)).toBe(70)
    expect(
      integrationCoveragePercentage({
        target: 'customer',
        localCount: 0,
        linkedCount: 0,
        unlinkedCount: 0,
      }),
    ).toBe(0)
  })

  it('keeps service orders visible for Conta Azul native sales and budget sync', () => {
    const genericIntegration = createIntegrationSummary()
    const contaAzulIntegration = createIntegrationSummary()
    contaAzulIntegration.provider = 'conta_azul'

    expect(getIntegrationVisibleTargets(genericIntegration)).toEqual([
      'customer',
      'service_order',
      'billing_document',
    ])
    expect(getIntegrationVisibleTargets(contaAzulIntegration)).toEqual([
      'catalog_item',
      'contract',
      'customer',
      'supplier',
      'transporter',
      'service_order',
      'billing_document',
      'payable',
    ])
  })

  it('builds the readiness checklist from integration state', () => {
    const integration = createIntegrationSummary()
    integration.lastValidationFailure = {
      code: 'unavailable',
      httpStatus: 503,
      providerCode: null,
      providerMessage: 'Health endpoint indisponível',
    }
    integration.overview.targets = [
      {
        ...fallbackIntegrationTargetSummary('customer'),
        coverage: {
          target: 'customer',
          localCount: 3,
          linkedCount: 3,
          unlinkedCount: 0,
        },
      },
      {
        ...fallbackIntegrationTargetSummary('service_order'),
        blocked: false,
      },
      {
        ...fallbackIntegrationTargetSummary('billing_document'),
        blocked: true,
        warnings: [
          {
            target: 'billing_document',
            code: 'SERVICE_ORDERS_NOT_SYNCED',
            severity: 'warning',
            message: 'Ordens pendentes.',
          },
        ],
      },
    ]

    expect(buildIntegrationChecklist(integration)).toMatchObject([
      { label: 'Endpoint configurado', done: true },
      {
        label: 'Conexão validada',
        done: false,
        help: 'O ERP não respondeu ou está indisponível.',
      },
      { label: 'Clientes com vínculo remoto', done: true },
      { label: 'Ordens liberadas para sync', done: true },
      { label: 'Faturamento liberado', done: false, help: 'Ordens pendentes.' },
    ])
  })

  it('validates optional base URLs through the shared normalizer', () => {
    expect(validateIntegrationBaseUrl('')).toBeNull()
    expect(validateIntegrationBaseUrl('https://erp.example.com')).toBeNull()
    expect(validateIntegrationBaseUrl('not a url')).toEqual(expect.any(String))
  })
})
