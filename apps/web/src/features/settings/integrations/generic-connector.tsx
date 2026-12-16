import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { plural, t } from '@lingui/core/macro'
import { toast } from '@calibra-facil/ui/toast-facade'

import {
  getDefaultIntegrationMappings,
  INTEGRATION_CANONICAL_FIELDS,
  type IntegrationMappingFormatter,
  type IntegrationMappingsConfig,
} from '@calibra-facil/shared'
import { calibraApi } from '@/utils/api'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { INTEGRATION_STATUS } from '@calibra-facil/shared'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import {
  appendIntegrationMappingRule,
  cloneIntegrationMappings,
  getDefaultIntegrationDraft,
  formatIntegrationDateTime,
  formatIntegrationPreviewPayload,
  getIntegrationVisibleTargets,
  integrationFormatterOptions,
  integrationReadinessBadgeVariant,
  removeIntegrationMappingRule,
  updateIntegrationMappingRule,
  validateIntegrationBaseUrl,
} from '@/features/settings/integrations-model'
import { previewIntegrationSync } from '@/features/settings/queries'
import type {
  IntegrationSummary,
  SyncPreviewResponse,
  SyncTarget,
} from '@/features/settings/types'
import { useConnectorMutations } from './mutations'
import { IntegrationActivity } from './activity'
import { IntegrationTargetList } from './target-list'
import { MetricTile, SectionTitle } from './shared'
import { ConnectUnitField, IntegrationScopeBar } from './unit-scope'
import {
  findScopeConflict,
  scopeConflictMessage,
  type UnitOption,
} from './unit-scope-model'
import { IntegrationFailureNote } from './failure-note'

export function NewGenericConnectorForm({
  integrations = [],
  onRefresh,
  units = [],
}: {
  integrations?: readonly IntegrationSummary[]
  onRefresh: () => Promise<void>
  units?: readonly UnitOption[]
}) {
  const [draft, setDraft] = useState(getDefaultIntegrationDraft)
  const [unitId, setUnitId] = useState<number | null>(null)
  const [baseUrlError, setBaseUrlError] = useState<string | null>(null)
  const conflict = findScopeConflict(integrations, unitId, null)

  const createMutation = useMutation({
    mutationFn: async () =>
      calibraApi.integrations.create({ body: { ...draft, unitId } }),
    onSuccess: async () => {
      toast.success(t`Conector criado`)
      setDraft(getDefaultIntegrationDraft())
      await onRefresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao criar conector`,
      )
    },
  })

  const setField = (key: keyof typeof draft, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }))

  return (
    <FieldGroup className="grid gap-4 @2xl:grid-cols-2">
      <Field>
        <FieldLabel>{t`Nome do conector`}</FieldLabel>
        <Input
          value={draft.name}
          onChange={(e) => setField('name', e.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel>{t`URL base`}</FieldLabel>
        <Input
          placeholder={t`https://erp.exemplo.com/api/calibrafacil`}
          value={draft.baseUrl}
          onBlur={() =>
            setBaseUrlError(validateIntegrationBaseUrl(draft.baseUrl))
          }
          onChange={(e) => {
            setField('baseUrl', e.target.value)
            setBaseUrlError(validateIntegrationBaseUrl(e.target.value))
          }}
        />
        <FieldDescription>
          {t`Endereço base do middleware HTTP, com https.`}
        </FieldDescription>
        <FieldError>{baseUrlError}</FieldError>
      </Field>
      <Field>
        <FieldLabel>{t`Token de acesso (Bearer)`}</FieldLabel>
        <Input
          type="password"
          autoComplete="off"
          value={draft.authToken}
          onChange={(e) => setField('authToken', e.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel>{t`Caminho de verificação`}</FieldLabel>
        <Input
          value={draft.healthPath}
          onChange={(e) => setField('healthPath', e.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel>{t`Caminho de clientes`}</FieldLabel>
        <Input
          value={draft.customerPath}
          onChange={(e) => setField('customerPath', e.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel>{t`Caminho de ordens de serviço`}</FieldLabel>
        <Input
          value={draft.serviceOrderPath}
          onChange={(e) => setField('serviceOrderPath', e.target.value)}
        />
      </Field>
      <Field className="md:col-span-2">
        <FieldLabel>{t`Caminho de documentos de faturamento`}</FieldLabel>
        <Input
          value={draft.billingDocumentPath}
          onChange={(e) => setField('billingDocumentPath', e.target.value)}
        />
      </Field>
      <div className="@2xl:col-span-2">
        <ConnectUnitField units={units} value={unitId} onChange={setUnitId} />
      </div>
      {conflict ? (
        <Alert className="@2xl:col-span-2">
          <AlertDescription className="text-pretty">
            {scopeConflictMessage(conflict)}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="md:col-span-2 flex justify-end">
        <Button
          onClick={() => createMutation.mutate()}
          loading={createMutation.isPending}
          disabled={
            !draft.baseUrl ||
            !draft.authToken ||
            !!baseUrlError ||
            conflict !== null
          }
        >
          {t`Criar conector`}
        </Button>
      </div>
    </FieldGroup>
  )
}

export function GenericConnectorCard({
  integration,
  onRefresh,
  units = [],
}: {
  integration: IntegrationSummary
  onRefresh: () => Promise<void>
  units?: readonly UnitOption[]
}) {
  const connector = useConnectorMutations({
    integrationId: integration.id,
    onRefresh,
  })
  const [draftMappings, setDraftMappings] =
    useState<IntegrationMappingsConfig | null>(null)
  const [previewByTarget, setPreviewByTarget] = useState<
    Record<string, SyncPreviewResponse>
  >({})

  const mappings =
    draftMappings ??
    cloneIntegrationMappings(
      integration.connection.config?.mappings ??
        getDefaultIntegrationMappings(),
    )

  const updateMutation = useMutation({
    mutationFn: async () =>
      calibraApi.integrations.update({
        params: { id: integration.id },
        body: { mappings },
      }),
    onSuccess: async () => {
      toast.success(t`Mapeamento salvo`)
      setDraftMappings(null)
      setPreviewByTarget({})
      await onRefresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao salvar mapeamento`,
      )
    },
  })

  const previewMutation = useMutation({
    mutationFn: async (target: SyncTarget) =>
      previewIntegrationSync({ id: integration.id, target, mappings }),
    onSuccess: (data, target) => {
      setPreviewByTarget((current) => ({ ...current, [target]: data }))
      toast.success(t`Prévia pronta`)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao montar prévia`,
      )
    },
  })

  const readiness = integration.overview.readiness.readinessStatus
  const dependencyWarnings = integration.overview.readiness.dependencyWarnings

  return (
    <section className="space-y-5 rounded-xl border bg-background p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{integration.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {integration.connection.config?.baseUrl ?? t`Sem conexão`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={INTEGRATION_STATUS.tone(integration.status)}>
            {INTEGRATION_STATUS.label(integration.status)}
          </StatusBadge>
          <Badge variant={integrationReadinessBadgeVariant(readiness)}>
            {readiness === 'READY'
              ? t`Pronta`
              : readiness === 'DEGRADED'
                ? t`Com dependências`
                : t`Não pronta`}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            className="active:scale-[0.96]"
            onClick={() => connector.validate.mutate()}
            disabled={connector.validate.isPending}
          >
            {connector.validate.isPending ? t`Validando…` : t`Validar`}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="active:scale-[0.96]"
            onClick={() =>
              connector.toggle.mutate({
                enabled: integration.status !== 'ACTIVE',
              })
            }
            disabled={
              connector.toggle.isPending ||
              integration.status === 'ACTION_REQUIRED'
            }
          >
            {integration.status === 'ACTION_REQUIRED'
              ? t`Reconecte`
              : integration.status === 'ACTIVE'
                ? t`Desativar`
                : t`Ativar`}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 @lg:grid-cols-4">
        <MetricTile
          label={t`Validação`}
          value={formatIntegrationDateTime(
            integration.overview.readiness.lastValidatedAt,
          )}
        />
        <MetricTile
          label={t`Último sync`}
          value={formatIntegrationDateTime(
            integration.overview.syncSummary.lastRunAt,
          )}
        />
        <MetricTile
          label={t`Último sucesso`}
          value={formatIntegrationDateTime(
            integration.overview.syncSummary.lastSuccessfulRunAt,
          )}
        />
        <MetricTile
          label={t`Último erro`}
          value={formatIntegrationDateTime(
            integration.overview.syncSummary.lastErrorAt,
          )}
        />
      </div>

      <IntegrationScopeBar
        bare
        integration={integration}
        onRefresh={onRefresh}
        units={units}
      />

      {integration.lastValidationFailure ? (
        <Alert variant="destructive">
          <AlertDescription>
            <IntegrationFailureNote
              failure={integration.lastValidationFailure}
              tone="inherit"
            />
          </AlertDescription>
        </Alert>
      ) : null}

      {dependencyWarnings.length > 0 ? (
        <Alert>
          <AlertDescription>
            <div className="space-y-1">
              {dependencyWarnings.map((warning) => (
                <p key={`${warning.target}:${warning.code}`}>
                  {warning.message}
                </p>
              ))}
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="space-y-3">
        <SectionTitle
          title={t`Pipelines de sincronização`}
          description={t`Cobertura, agendamento, mapeamento de campos e disparo manual.`}
        />
        <IntegrationTargetList
          integration={integration}
          targets={getIntegrationVisibleTargets(integration)}
          sync={connector.sync}
          schedule={connector.schedule}
          renderExtra={(target) => (
            <MappingEditor
              target={target}
              mappings={mappings}
              preview={previewByTarget[target] ?? null}
              isSaving={updateMutation.isPending}
              isPreviewing={previewMutation.isPending}
              onChange={(updater) =>
                setDraftMappings(updater(cloneIntegrationMappings(mappings)))
              }
              onPreview={() => previewMutation.mutate(target)}
              onSave={() => updateMutation.mutate()}
            />
          )}
        />
      </section>

      <IntegrationActivity integration={integration} retry={connector.retry} />
    </section>
  )
}

function MappingEditor({
  isPreviewing,
  isSaving,
  mappings,
  onChange,
  onPreview,
  onSave,
  preview,
  target,
}: {
  isPreviewing: boolean
  isSaving: boolean
  mappings: IntegrationMappingsConfig
  onChange: (
    updater: (current: IntegrationMappingsConfig) => IntegrationMappingsConfig,
  ) => void
  onPreview: () => void
  onSave: () => void
  preview: SyncPreviewResponse | null
  target: SyncTarget
}) {
  const fields = mappings[target].fields

  return (
    <Collapsible className="rounded-lg bg-muted/40 ring-1 ring-inset ring-border/60">
      <CollapsibleTrigger
        render={
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium"
          />
        }
      >
        <span>{t`Mapeamento de campos`}</span>
        <span className="tabular-nums text-muted-foreground">
          {fields.length}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 px-3 pb-3">
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs active:scale-[0.96]"
            onClick={() =>
              onChange((current) =>
                appendIntegrationMappingRule(current, target),
              )
            }
          >
            {t`Adicionar campo`}
          </Button>
        </div>

        {fields.map((field) => (
          <div
            key={field.id}
            className="space-y-3 rounded-md bg-background p-3 ring-1 ring-inset ring-border/60"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={field.enabled}
                  onCheckedChange={(checked) =>
                    onChange((current) =>
                      updateIntegrationMappingRule(current, target, field.id, {
                        enabled: checked === true,
                      }),
                    )
                  }
                />
                <span className="text-sm font-medium">
                  {field.destinationField || t`Novo campo`}
                </span>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() =>
                  onChange((current) =>
                    removeIntegrationMappingRule(current, target, field.id),
                  )
                }
              >
                {t`Remover`}
              </Button>
            </div>

            <Field>
              <FieldLabel>{t`Campo de destino`}</FieldLabel>
              <Input
                value={field.destinationField}
                placeholder={t`Ex.: externalCode`}
                onChange={(e) =>
                  onChange((current) =>
                    updateIntegrationMappingRule(current, target, field.id, {
                      destinationField: e.target.value,
                    }),
                  )
                }
              />
            </Field>

            <div className="grid gap-3 @2xl:grid-cols-3">
              <Field>
                <FieldLabel>{t`Origem do valor`}</FieldLabel>
                <Select
                  value={field.valueMode}
                  onValueChange={(value) =>
                    onChange((current) =>
                      updateIntegrationMappingRule(current, target, field.id, {
                        valueMode: value === 'constant' ? 'constant' : 'source',
                      }),
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue>
                      {field.valueMode === 'constant'
                        ? t`Valor constante`
                        : t`Campo do CalibraFácil`}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="source">
                      {t`Campo do CalibraFácil`}
                    </SelectItem>
                    <SelectItem value="constant">{t`Valor constante`}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              {field.valueMode === 'source' ? (
                <Field>
                  <FieldLabel>{t`Campo fonte`}</FieldLabel>
                  <Select
                    value={field.sourceField ?? ''}
                    onValueChange={(value) =>
                      onChange((current) =>
                        updateIntegrationMappingRule(
                          current,
                          target,
                          field.id,
                          {
                            sourceField: value,
                          },
                        ),
                      )
                    }
                  >
                    <SelectTrigger aria-label={t`Campo de origem`}>
                      <SelectValue>{field.sourceField ?? ''}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {INTEGRATION_CANONICAL_FIELDS[target].map(
                        (sourceField) => (
                          <SelectItem key={sourceField} value={sourceField}>
                            {sourceField}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </Field>
              ) : (
                <Field>
                  <FieldLabel>{t`Valor constante`}</FieldLabel>
                  <Input
                    value={field.constantValue ?? ''}
                    placeholder={t`Ex.: BRL`}
                    onChange={(e) =>
                      onChange((current) =>
                        updateIntegrationMappingRule(
                          current,
                          target,
                          field.id,
                          {
                            constantValue: e.target.value,
                          },
                        ),
                      )
                    }
                  />
                </Field>
              )}

              <Field>
                <FieldLabel>{t`Formato`}</FieldLabel>
                <Select
                  value={field.formatter}
                  onValueChange={(value) =>
                    onChange((current) =>
                      updateIntegrationMappingRule(current, target, field.id, {
                        formatter: normalizeFormatter(value),
                      }),
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue>
                      {integrationFormatterOptions().find(
                        (option) => option.value === field.formatter,
                      )?.label ?? field.formatter}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {integrationFormatterOptions().map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </div>
        ))}

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            className="active:scale-[0.96]"
            onClick={onPreview}
            disabled={isPreviewing}
          >
            {isPreviewing ? t`Validando…` : t`Prévia`}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="active:scale-[0.96]"
            onClick={onSave}
            disabled={isSaving}
          >
            {isSaving ? t`Salvando…` : t`Salvar mapeamento`}
          </Button>
        </div>

        {preview ? (
          <div className="space-y-2 border-t border-border/60 pt-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium">
                {plural(
                  { recordCount: preview.previewCount },
                  {
                    0: 'Prévia · # registros',
                    one: 'Prévia · # registro',
                    other: 'Prévia · # registros',
                  },
                )}
              </span>
              <StatusBadge tone={preview.blocked ? 'critical' : 'ok'}>
                {preview.blocked ? t`Bloqueada` : t`Pronta`}
              </StatusBadge>
            </div>
            {preview.sampleRecords.length > 0 ? (
              preview.sampleRecords.map((record) => (
                <div
                  key={record.externalId}
                  className="rounded-md bg-background p-2 ring-1 ring-inset ring-border/60"
                >
                  <p className="font-medium">{record.label}</p>
                  <p className="text-muted-foreground">
                    {record.subtitle ?? record.externalId}
                  </p>
                  {record.issues.map((issue) => (
                    <p
                      key={`${record.externalId}:${issue}`}
                      className="text-destructive-foreground"
                    >
                      {issue}
                    </p>
                  ))}
                  <pre className="mt-2 overflow-x-auto rounded bg-muted p-2">
                    {formatIntegrationPreviewPayload(record.mappedPayload)}
                  </pre>
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">
                {t`Nenhum registro candidato neste momento.`}
              </p>
            )}
          </div>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  )
}

function normalizeFormatter(value: string | null): IntegrationMappingFormatter {
  for (const option of integrationFormatterOptions()) {
    if (option.value === value) return option.value
  }
  return 'none'
}
