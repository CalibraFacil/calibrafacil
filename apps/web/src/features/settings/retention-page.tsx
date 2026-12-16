import { i18n } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type {
  LegalHold,
  RetentionClassSetting,
  RetentionSweepRun,
} from '@calibra-facil/contracts'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { SettingRow } from '@calibra-facil/ui/setting-rows'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Switch } from '@calibra-facil/ui/switch'
import { Textarea } from '@calibra-facil/ui/textarea'

import { countryDisplayName } from '@/shared/country/country-options'
import {
  holdSubjectKindLabel,
  recordClassLabel,
  recordClassSweepDescription,
  retentionBasisLabel,
} from '@/shared/privacy/labels'
import { calibraApi } from '@/utils/api'

import { settingsKeys } from './keys'
import { parseRetentionYears } from './privacy-forms'
import { useLegalHoldsData, usePrivacySettingsData } from './queries'
import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './settings-page'

const PAGE_TITLE = msg`Retenção de registros`
const PAGE_DESCRIPTION = msg`Por quanto tempo o laboratório guarda cada tipo de registro, o que pode ser anonimizado ou apagado quando o prazo vence e as retenções legais que impedem a eliminação.`

function yearsLabel(count: number): string {
  return plural(count, {
    0: '0 anos',
    one: '# ano',
    other: '# anos',
  })
}

function minimumLabel(setting: RetentionClassSetting): string | null {
  if (!setting.minimum) return null
  const years = yearsLabel(setting.minimum.years)
  return setting.minimum.kind === 'legal'
    ? t`mínimo legal de ${years}`
    : t`mínimo de ${years} para registros regulados`
}

function RetentionDialog({
  setting,
  countryName,
  onClose,
}: {
  setting: RetentionClassSetting
  countryName: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [years, setYears] = useState(
    setting.overrideYears === null ? '' : String(setting.overrideYears),
  )
  const [sweepEnabled, setSweepEnabled] = useState(setting.sweepEnabled)
  const [error, setError] = useState<string | null>(null)
  const canAlter = !setting.regulated && setting.sweepAction !== 'report'
  const save = useMutation({
    mutationFn: (input: { years: number | null; sweepEnabled: boolean }) =>
      calibraApi.privacy.updateRetention({
        params: { recordClass: setting.recordClass },
        body: input,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.privacySettings,
      })
      toast.success(t`Prazo salvo`)
      onClose()
    },
    onError: (failure) => toast.error(failure.message),
  })
  const defaultYears = yearsLabel(setting.defaultYears)
  const minimumYears = setting.minimum ? yearsLabel(setting.minimum.years) : ''
  const minimumSentence = !setting.minimum
    ? null
    : setting.minimum.kind === 'legal'
      ? t`O mínimo legal é de ${minimumYears}: o prazo só pode ser aumentado.`
      : t`Registros regulados são guardados por no mínimo ${minimumYears}: o prazo só pode ser aumentado.`
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            const parsed = parseRetentionYears(
              years,
              setting.minimum?.years ?? 1,
            )
            if (!parsed.ok) {
              setError(parsed.error)
              return
            }
            save.mutate({ years: parsed.years, sweepEnabled })
          }}
        >
          <DialogHeader>
            <DialogTitle>{recordClassLabel(setting.recordClass)}</DialogTitle>
            <DialogDescription>
              {t`Padrão para ${countryName}: ${defaultYears}.`}
              {minimumSentence ? ` ${minimumSentence}` : null}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-5">
            <Field
              label={t`Prazo em anos`}
              description={t`Deixe vazio para usar o padrão do país.`}
              error={error}
            >
              <Input
                id="retention-years"
                inputMode="numeric"
                placeholder={String(setting.defaultYears)}
                value={years}
                onChange={(event) => {
                  setYears(event.target.value)
                  setError(null)
                }}
              />
            </Field>
            {canAlter ? (
              <SettingRow
                inline
                className="px-0 py-0"
                htmlFor="retention-sweep"
                label={
                  setting.sweepAction === 'delete'
                    ? t`Apagar quando o prazo vencer`
                    : t`Anonimizar quando o prazo vencer`
                }
                help={`${recordClassSweepDescription(setting.recordClass)} ${t`Registros sob retenção legal nunca são alterados.`}`}
                control={({ helpId }) => (
                  <Switch
                    id="retention-sweep"
                    aria-describedby={helpId}
                    checked={sweepEnabled}
                    onCheckedChange={setSweepEnabled}
                  />
                )}
              />
            ) : (
              <p className="text-muted-foreground text-sm">
                {recordClassSweepDescription(setting.recordClass)}
              </p>
            )}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={save.isPending}>
              {t`Salvar prazo`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  )
}

function RetentionRows({
  settings,
  countryName,
}: {
  settings: readonly RetentionClassSetting[]
  countryName: string
}) {
  const [editing, setEditing] = useState<RetentionClassSetting | null>(null)
  return (
    <>
      <RowList aria-label={t`Prazos por tipo de registro`}>
        {settings.map((setting) => {
          const minimum = minimumLabel(setting)
          const details = [
            retentionBasisLabel(setting.basis),
            minimum,
            setting.overrideYears === null
              ? t`padrão para ${countryName}`
              : t`personalizado`,
          ].filter((item): item is string => item !== null)
          return (
            <SettingsRow
              key={setting.recordClass}
              title={recordClassLabel(setting.recordClass)}
              badges={
                <>
                  <Badge variant="outline" className="tabular-nums">
                    {yearsLabel(setting.effectiveYears)}
                  </Badge>
                  {setting.regulated ? (
                    <Badge variant="secondary">{t`Regulado`}</Badge>
                  ) : null}
                  {setting.sweepEnabled ? (
                    <StatusBadge tone="info">
                      {setting.sweepAction === 'delete'
                        ? t`Apaga ao vencer`
                        : t`Anonimiza ao vencer`}
                    </StatusBadge>
                  ) : null}
                </>
              }
              subtitle={details.join(' · ')}
              actions={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEditing(setting)}
                >
                  {t`Editar`}
                </Button>
              }
            />
          )
        })}
      </RowList>
      {editing ? (
        <RetentionDialog
          key={editing.recordClass}
          setting={editing}
          countryName={countryName}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  )
}

function SweepReport({ run }: { run: RetentionSweepRun | null }) {
  const queryClient = useQueryClient()
  const report = useMutation({
    mutationFn: () => calibraApi.privacy.runRetentionReport(),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.privacySettings,
      })
      toast.success(t`Relatório gerado`)
    },
    onError: (failure) => toast.error(failure.message),
  })
  const runButton = (
    <Button
      variant="outline"
      size="sm"
      loading={report.isPending}
      onClick={() => report.mutate()}
    >
      {t`Gerar relatório agora`}
    </Button>
  )
  if (!run) {
    return (
      <SettingsEmpty
        title={t`Nenhum relatório ainda`}
        description={t`O relatório roda toda semana. Gere um agora para ver o que já passou do prazo.`}
        actions={runButton}
      />
    )
  }
  const when = formatInstant(new Date(run.startedAt), 'date-time')
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm tabular-nums">
          {run.mode === 'apply'
            ? t`Última execução automática: ${when}`
            : t`Último relatório: ${when}`}
        </p>
        {runButton}
      </div>
      <RowList aria-label={t`Relatório de retenção`}>
        {run.classes.map((entry) => {
          const dueBefore = formatCalendarDate(entry.dueBefore.slice(0, 10))
          const due = entry.due
          const held = entry.held
          const anonymised = entry.anonymised
          const deleted = entry.deleted
          const parts = [
            plural(due, {
              0: `0 vencidos antes de ${dueBefore}`,
              one: `# vencido antes de ${dueBefore}`,
              other: `# vencidos antes de ${dueBefore}`,
            }),
            held > 0
              ? plural(held, {
                  0: '0 sob retenção legal',
                  one: '# sob retenção legal',
                  other: '# sob retenção legal',
                })
              : null,
            anonymised > 0
              ? plural(anonymised, {
                  0: '0 anonimizados',
                  one: '# anonimizado',
                  other: '# anonimizados',
                })
              : null,
            deleted > 0
              ? plural(deleted, {
                  0: '0 apagados',
                  one: '# apagado',
                  other: '# apagados',
                })
              : null,
          ].filter((item): item is string => item !== null)
          return (
            <SettingsRow
              key={entry.recordClass}
              title={recordClassLabel(entry.recordClass)}
              subtitle={parts.join(' · ')}
            />
          )
        })}
      </RowList>
    </div>
  )
}

function ReleaseHoldDialog({
  hold,
  onClose,
}: {
  hold: LegalHold
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const release = useMutation({
    mutationFn: () =>
      calibraApi.privacy.releaseLegalHold({
        params: { id: hold.id },
        body: { reason },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.legalHolds })
      toast.success(t`Retenção legal liberada`)
      onClose()
    },
    onError: (failure) => toast.error(failure.message),
  })
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (reason.trim().length < 3) {
              setError(t`Explique por que a retenção pode ser liberada.`)
              return
            }
            release.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{t`Liberar a retenção legal?`}</DialogTitle>
            <DialogDescription>
              {t`Depois de liberada, a eliminação e a rotina de retenção voltam a valer para este registro.`}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <Field label={t`Motivo`} error={error}>
              <Textarea
                id="release-reason"
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value)
                  setError(null)
                }}
              />
            </Field>
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={release.isPending}>
              {t`Liberar`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  )
}

function LegalHolds() {
  const holds = useLegalHoldsData()
  const [releasing, setReleasing] = useState<LegalHold | null>(null)
  if (holds.isLoading) return <Skeleton className="h-24 rounded-xl" />
  if (holds.error) {
    return (
      <SettingsLoadError
        error={holds.error}
        what={t`as retenções legais`}
        onRetry={() => void holds.refetch()}
        retrying={holds.isFetching}
      />
    )
  }
  const rows = holds.data ?? []
  if (rows.length === 0) {
    return (
      <SettingsEmpty
        title={t`Nenhuma retenção legal`}
        description={t`Coloque uma retenção num cliente, num contato ou num pedido de titular quando houver processo, auditoria ou obrigação que exija guardar os dados.`}
      />
    )
  }
  return (
    <>
      <RowList aria-label={t`Retenções legais`}>
        {rows.map((hold) => {
          const placedAt = formatInstant(new Date(hold.placedAt), 'date')
          const placedBy = hold.placedBy ?? t`sistema`
          const subject = hold.subjectLabel ?? `#${hold.subjectId}`
          return (
            <SettingsRow
              key={hold.id}
              title={`${holdSubjectKindLabel(hold.subjectKind)}: ${subject}`}
              badges={
                hold.status === 'active' ? (
                  <StatusBadge tone="warning">{t`Ativa`}</StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">{t`Liberada`}</StatusBadge>
                )
              }
              subtitle={`${hold.reason} · ${t`por ${placedBy} em ${placedAt}`}`}
              actions={
                hold.status === 'active' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setReleasing(hold)}
                  >
                    {t`Liberar`}
                  </Button>
                ) : null
              }
            />
          )
        })}
      </RowList>
      {releasing ? (
        <ReleaseHoldDialog
          key={releasing.id}
          hold={releasing}
          onClose={() => setReleasing(null)}
        />
      ) : null}
    </>
  )
}

export function RetentionSettingsPage() {
  const settings = usePrivacySettingsData()
  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      {settings.isLoading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : settings.error || !settings.data ? (
        <SettingsLoadError
          error={settings.error}
          what={t`os prazos de retenção`}
          onRetry={() => void settings.refetch()}
          retrying={settings.isFetching}
        />
      ) : (
        <div className="flex flex-col">
          <SettingsSection
            id="prazos"
            title={t`Prazos por tipo de registro`}
            description={t`Os padrões vêm do país do laboratório. O laboratório pode aumentar um prazo, nunca reduzir um mínimo legal. Certificados, dados brutos, documentos fiscais emitidos e a trilha de auditoria nunca são alterados nem apagados pela rotina.`}
          >
            <RetentionRows
              settings={settings.data.retention}
              countryName={countryDisplayName(settings.data.country ?? '')}
            />
          </SettingsSection>
          <SettingsSection
            id="relatorio"
            title={t`Relatório de retenção`}
            description={t`Toda semana a rotina conta o que passou do prazo. Só os tipos com anonimização ou eliminação ligada são alterados, e nunca o que está sob retenção legal.`}
          >
            <SweepReport run={settings.data.lastSweep} />
          </SettingsSection>
          <SettingsSection
            id="retencoes-legais"
            title={t`Retenções legais`}
            description={t`Uma retenção legal impede a eliminação e a anonimização do registro, com o motivo registrado na trilha de auditoria.`}
          >
            <LegalHolds />
          </SettingsSection>
        </div>
      )}
    </SettingsPage>
  )
}
