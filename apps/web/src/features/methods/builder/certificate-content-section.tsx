import { translateUiText } from '@calibra-facil/shared/ui-text'
import { t } from '@lingui/core/macro'
import { PlusIcon, Trash2Icon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Panel, PanelHeader } from '@calibra-facil/ui/instrument-panel'
import { Input } from '@calibra-facil/ui/input'
import { Label } from '@calibra-facil/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Separator } from '@calibra-facil/ui/separator'
import { Textarea } from '@calibra-facil/ui/textarea'
import { Field } from '@calibra-facil/ui/field'

import {
  DECISION_RULE_KINDS,
  DECISION_RULE_LABELS,
  type DecisionRuleKind,
  isDecisionRuleKind,
} from '@calibra-facil/shared/decision-rule'
import type { MethodDraftCertificateContent } from './types'

type CertificateSection = NonNullable<
  MethodDraftCertificateContent['sections']
>[number]

const certificateDisplayOptions = ['full', 'hidden'] as const

export function CertificateContentSection({
  certificate,
  onCertificateChange,
  onAddSection,
  onSectionChange,
  onSectionRemove,
}: {
  certificate: MethodDraftCertificateContent | null
  onCertificateChange: (patch: Partial<MethodDraftCertificateContent>) => void
  onAddSection: () => void
  onSectionChange: (index: number, section: CertificateSection) => void
  onSectionRemove: (index: number) => void
}) {
  return (
    <Panel className="p-4 sm:p-5">
      <PanelHeader
        title={t`Certificado`}
        description={t`Conteúdo persistido no rascunho para emissão.`}
      />
      <div className="mt-4 space-y-4">
        <Field label={t`Código do procedimento`}>
          <Input
            value={certificate?.procedureCode ?? ''}
            onChange={(event) =>
              onCertificateChange({ procedureCode: event.target.value })
            }
          />
        </Field>
        {/* Only the budget toggle is offered, because only the budget is
            rendered. `certifiedValuesDisplay`, `massCompositionDisplay` and
            `decisionRuleStatement` are still persisted — the templates carry
            the laboratory's intent for them — but the fixed layout does not
            draw those blocks yet, and a switch that changes nothing is worse
            than an absent one: it reads as a certificate feature the lab has
            configured and can rely on. Restore the controls with the blocks. */}
        <div className="grid gap-3 md:grid-cols-3">
          <CertificateDisplaySelect
            label={t`Orçamento de incerteza`}
            value={certificate?.uncertaintyBudgetDisplay ?? 'full'}
            onChange={(value) =>
              onCertificateChange({ uncertaintyBudgetDisplay: value })
            }
          />
        </div>
        <DecisionRuleSelect
          value={certificate?.decisionRuleKind}
          onChange={(decisionRuleKind) =>
            onCertificateChange({ decisionRuleKind })
          }
        />
        <Field label={t`Padrões de referência`}>
          <Textarea
            value={(certificate?.referenceStandards ?? []).join('\n')}
            onChange={(event) =>
              onCertificateChange({
                referenceStandards: event.target.value
                  .split('\n')
                  .map((item) => item.trim())
                  .filter(Boolean),
              })
            }
            rows={3}
          />
        </Field>
        <Separator />
        <div className="flex items-center justify-between gap-3">
          <Label>{t`Seções fixas`}</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onAddSection}
          >
            <PlusIcon className="mr-2 h-4 w-4" />
            {t`Adicionar seção`}
          </Button>
        </div>
        <div className="space-y-3">
          {(certificate?.sections ?? []).map((section, index) => (
            <CertificateSectionEditor
              key={index}
              section={section}
              onChange={(nextSection) => onSectionChange(index, nextSection)}
              onRemove={() => onSectionRemove(index)}
            />
          ))}
        </div>
      </div>
    </Panel>
  )
}

const UNDECLARED = 'undeclared'

/**
 * The decision rule of the method (ISO/IEC 17025 7.8.6, ILAC-G8):
 * the as-found verdict and the customer's out-of-tolerance alert follow it.
 * The guard-band rules use the per-point `incerteza_expandida_antes`.
 */
function DecisionRuleSelect({
  value,
  onChange,
}: {
  value: DecisionRuleKind | undefined
  onChange: (value: DecisionRuleKind | undefined) => void
}) {
  const current = value ?? UNDECLARED
  return (
    <Field
      label={t`Regra de decisão`}
      description={
        value
          ? t`Usada no veredito como encontrado e no alerta de fora de tolerância ao cliente.`
          : t`Não declarada: a conformidade é julgada por aceitação simples. Declare a regra do laboratório (ISO/IEC 17025 7.8.6).`
      }
    >
      <Select
        value={current}
        onValueChange={(nextValue) => {
          if (nextValue === UNDECLARED) onChange(undefined)
          else if (isDecisionRuleKind(nextValue)) onChange(nextValue)
        }}
      >
        <SelectTrigger>
          <span>
            {value
              ? translateUiText(DECISION_RULE_LABELS[value])
              : t`Não declarada`}
          </span>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={UNDECLARED}>{t`Não declarada`}</SelectItem>
          {DECISION_RULE_KINDS.map((kind) => (
            <SelectItem key={kind} value={kind}>
              {translateUiText(DECISION_RULE_LABELS[kind])}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

function CertificateDisplaySelect({
  label,
  value,
  onChange,
}: {
  label: string
  value: 'full' | 'hidden'
  onChange: (value: 'full' | 'hidden') => void
}) {
  return (
    <Field label={label}>
      <Select
        value={value}
        onValueChange={(nextValue) => {
          if (nextValue === 'full' || nextValue === 'hidden') {
            onChange(nextValue)
          }
        }}
      >
        <SelectTrigger>
          <span>{value === 'full' ? t`Exibir` : t`Ocultar`}</span>
        </SelectTrigger>
        <SelectContent>
          {certificateDisplayOptions.map((option) => (
            <SelectItem key={option} value={option}>
              {option === 'full' ? t`Exibir` : t`Ocultar`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

function CertificateSectionEditor({
  section,
  onChange,
  onRemove,
}: {
  section: CertificateSection
  onChange: (section: CertificateSection) => void
  onRemove: () => void
}) {
  const textValue =
    section.kind === 'paragraphs'
      ? section.paragraphs.join('\n')
      : section.kind === 'bullets'
        ? section.items.join('\n')
        : section.items
            .map((item) => `${item.term}: ${item.definition}`)
            .join('\n')

  return (
    <div className="rounded-md border p-3">
      <div className="grid gap-3 md:grid-cols-[150px_1fr_auto]">
        <Field label={t`Tipo`}>
          <Select
            value={section.kind}
            onValueChange={(kind) => {
              if (kind === 'definition_list') {
                onChange({
                  kind,
                  title: section.title ?? t`Definições`,
                  items: [],
                })
                return
              }
              if (kind === 'bullets') {
                onChange({
                  kind,
                  title: section.title,
                  items: [],
                })
                return
              }
              onChange({
                kind: 'paragraphs',
                title: section.title ?? t`Seção`,
                paragraphs: [],
              })
            }}
          >
            <SelectTrigger>
              <span>{section.kind}</span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="paragraphs">{t`Parágrafos`}</SelectItem>
              <SelectItem value="bullets">{t`Lista`}</SelectItem>
              <SelectItem value="definition_list">{t`Definições`}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label={t`Título`}>
          <Input
            value={section.title ?? ''}
            onChange={(event) =>
              onChange({ ...section, title: event.target.value })
            }
          />
        </Field>
        <div className="flex items-end justify-end">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t`Remover seção`}
            onClick={onRemove}
          >
            <Trash2Icon className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <Field label={t`Conteúdo`}>
        <Textarea
          value={textValue}
          onChange={(event) => {
            const lines = event.target.value
              .split('\n')
              .map((item) => item.trim())
              .filter(Boolean)

            if (section.kind === 'paragraphs') {
              onChange({ ...section, paragraphs: lines })
              return
            }
            if (section.kind === 'bullets') {
              onChange({ ...section, items: lines })
              return
            }
            onChange({
              ...section,
              items: lines.map((line) => {
                const [term, ...definition] = line.split(':')
                return {
                  term: term?.trim() || t`Termo`,
                  definition: definition.join(':').trim(),
                }
              }),
            })
          }}
          rows={4}
        />
      </Field>
    </div>
  )
}
