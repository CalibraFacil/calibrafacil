import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import {
  BanIcon,
  EllipsisIcon,
  InfoIcon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react'

import {
  normalizeCountryCode,
  type IdentifierSchemeKey,
  type PartyKind,
} from '@calibra-facil/shared/country'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { cn } from '@calibra-facil/ui/utils'

import { MaskedInput } from '@/components/ui/masked-input'
import { cnpjMask, cpfCnpjMask } from '@/lib/input-masks'

import {
  identifierBadgeLabel,
  identifierNoteText,
  identifierSchemeDescription,
  identifierSchemeName,
  neverCollectName,
  neverCollectReason,
  printTargetLabel,
} from './identifier-labels'
import {
  addIdentifier,
  addableIdentifierSchemes,
  evaluateIdentifier,
  isBrazilianLegacyScheme,
  identifierPlaceholder,
  identifierPrintTargets,
  neverCollectIdentifiers,
  removeIdentifier,
  setPrimaryIdentifier,
  updateIdentifierValue,
  type IdentifierDraft,
  type IdentifierEvaluation,
  type IdentifierOwner,
} from './identifiers-model'

function blockingMessage(evaluation: IdentifierEvaluation): string | null {
  if (!evaluation.blocking) return null
  return evaluation.state === 'checksum_warning'
    ? t`O dígito verificador não confere. Corrija para salvar.`
    : t`Formato não reconhecido. Corrija para salvar.`
}

function warningMessage(evaluation: IdentifierEvaluation): string | null {
  if (evaluation.blocking) return null
  const note = identifierNoteText(evaluation.check?.note ?? null)
  if (note) return note
  if (evaluation.state === 'checksum_warning') {
    return t`O dígito verificador não confere. Confira; você ainda pode salvar.`
  }
  if (evaluation.state === 'format_warning') {
    return t`Formato não reconhecido. Confira; você ainda pode salvar.`
  }
  return null
}

export function IdentifiersList({
  idPrefix,
  country,
  partyKind,
  owner,
  drafts,
  onChange,
  disabled,
  allowAdd = true,
  onValueInput,
  rowHint,
}: {
  idPrefix: string
  country: string | null
  partyKind: PartyKind
  owner: IdentifierOwner
  drafts: ReadonlyArray<IdentifierDraft>
  onChange: (drafts: IdentifierDraft[]) => void
  disabled?: boolean
  allowAdd?: boolean
  onValueInput?: (draft: IdentifierDraft, value: string) => void
  rowHint?: (draft: IdentifierDraft) => ReactNode
}) {
  const code = normalizeCountryCode(country)
  const addable = addableIdentifierSchemes({
    country: code,
    partyKind,
    drafts,
  })
  const neverCollect = neverCollectIdentifiers(code)
  const filledCount = drafts.filter((draft) => draft.value.trim()).length

  return (
    <div className="flex flex-col gap-3" data-testid="identifiers-list">
      {drafts.length > 0 ? (
        <ul className="divide-y rounded-lg border">
          {drafts.map((draft) => (
            <IdentifierRow
              key={draft.key}
              idPrefix={idPrefix}
              draft={draft}
              country={code}
              owner={owner}
              disabled={disabled}
              canRemove={drafts.length > 1 || !draft.isPrimary}
              showPrimary={drafts.length > 1}
              onValue={(value) => {
                onChange(updateIdentifierValue(drafts, draft.key, value))
                onValueInput?.(draft, value)
              }}
              onPrimary={() =>
                onChange(setPrimaryIdentifier(drafts, draft.key))
              }
              onRemove={() => onChange(removeIdentifier(drafts, draft.key))}
              hint={rowHint?.(draft)}
              soften={filledCount <= 1 && isBrazilianLegacyScheme(draft.scheme)}
            />
          ))}
        </ul>
      ) : null}
      {allowAdd ? (
        <div>
          <Menu>
            <MenuTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  data-testid="identifier-add"
                />
              }
            >
              <PlusIcon aria-hidden />
              {t`Adicionar identificador`}
            </MenuTrigger>
            <MenuPopup align="start" className="min-w-72">
              <MenuGroup>
                {addable.map((scheme) => (
                  <MenuItem
                    key={scheme}
                    data-testid={`identifier-add-${scheme}`}
                    onClick={() => onChange(addIdentifier(drafts, scheme))}
                  >
                    <SchemeOption scheme={scheme} country={code} />
                  </MenuItem>
                ))}
              </MenuGroup>
              {neverCollect.length > 0 ? (
                <>
                  <MenuSeparator />
                  <MenuGroup>
                    <MenuGroupLabel>{t`Não guarde este número`}</MenuGroupLabel>
                    {neverCollect.map((key) => (
                      <MenuItem
                        key={key}
                        disabled
                        data-testid={`identifier-never-${key}`}
                      >
                        <BanIcon aria-hidden />
                        <span className="flex min-w-0 flex-col">
                          <span>{neverCollectName(key)}</span>
                          <span className="text-muted-foreground text-xs">
                            {neverCollectReason(key)}
                          </span>
                        </span>
                      </MenuItem>
                    ))}
                  </MenuGroup>
                </>
              ) : null}
            </MenuPopup>
          </Menu>
        </div>
      ) : null}
    </div>
  )
}

function SchemeOption({
  scheme,
  country,
}: {
  scheme: IdentifierSchemeKey
  country: string | null
}) {
  const description = identifierSchemeDescription(scheme)
  return (
    <span className="flex min-w-0 flex-col">
      <span>{identifierSchemeName(scheme, country)}</span>
      {description ? (
        <span className="text-muted-foreground text-xs">{description}</span>
      ) : null}
    </span>
  )
}

function IdentifierRow({
  idPrefix,
  draft,
  country,
  owner,
  disabled,
  canRemove,
  showPrimary,
  onValue,
  onPrimary,
  onRemove,
  hint,
  soften,
}: {
  idPrefix: string
  draft: IdentifierDraft
  country: string | null
  owner: IdentifierOwner
  disabled?: boolean
  canRemove: boolean
  showPrimary: boolean
  onValue: (value: string) => void
  onPrimary: () => void
  onRemove: () => void
  hint?: ReactNode
  soften: boolean
}) {
  const name = identifierSchemeName(draft.scheme, country)
  const description = identifierSchemeDescription(draft.scheme)
  const evaluated = evaluateIdentifier(draft, country)
  const evaluation: IdentifierEvaluation =
    soften && evaluated.blocking
      ? { ...evaluated, blocking: false, tone: 'warning' }
      : evaluated
  const targets = identifierPrintTargets(draft.scheme, country, owner)
  const inputId = `${idPrefix}-${draft.key}`
  const messageId = `${inputId}-message`
  const error = blockingMessage(evaluation)
  const warning = warningMessage(evaluation)
  const verifiedAt =
    evaluation.state === 'verified' && draft.verification
      ? formatCalendarDate(draft.verification.checkedAt.slice(0, 10))
      : null

  const inputProps = {
    id: inputId,
    'aria-label': name,
    value: draft.value,
    disabled,
    placeholder: identifierPlaceholder(draft.scheme),
    className: 'font-mono',
    autoComplete: 'off',
    spellCheck: false,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || warning ? messageId : undefined,
  }

  return (
    <li
      className="grid gap-3 px-3.5 py-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto] sm:items-start"
      data-testid="identifier-row"
      data-scheme={draft.scheme}
      data-state={evaluation.state}
    >
      <label htmlFor={inputId} className="flex min-w-0 flex-col gap-0.5 pt-1.5">
        <span className="flex items-center gap-1.5 font-medium text-sm">
          {name}
          {showPrimary && draft.isPrimary ? (
            <Badge variant="outline" size="sm">
              {t`Principal`}
            </Badge>
          ) : null}
        </span>
        {description ? (
          <span className="text-muted-foreground text-xs">{description}</span>
        ) : null}
      </label>
      <div className="flex min-w-0 flex-col gap-1.5">
        {draft.scheme === 'BR_CNPJ' || draft.scheme === 'BR_CPF' ? (
          <MaskedInput
            {...inputProps}
            maskOptions={draft.scheme === 'BR_CNPJ' ? cnpjMask : cpfCnpjMask}
            onInput={(event) => onValue(event.currentTarget.value)}
          />
        ) : (
          <Input
            {...inputProps}
            onChange={(event) => onValue(event.target.value)}
          />
        )}
        {targets.length > 0 ? (
          <span className="flex flex-wrap gap-1.5">
            {targets.map((target) => (
              <Badge key={target} variant="outline">
                {printTargetLabel(target)}
              </Badge>
            ))}
          </span>
        ) : null}
        {error ? (
          <p
            id={messageId}
            className="flex items-start gap-1.5 text-destructive-foreground text-xs"
          >
            <TriangleAlertIcon
              aria-hidden
              className="mt-px size-3.5 shrink-0"
            />
            {error}
          </p>
        ) : warning ? (
          <p
            id={messageId}
            className={cn(
              'flex items-start gap-1.5 text-xs',
              evaluation.state === 'unchecked' || evaluation.state === 'valid'
                ? 'text-muted-foreground'
                : 'text-warning-foreground',
            )}
          >
            {evaluation.state === 'unchecked' ||
            evaluation.state === 'valid' ? (
              <InfoIcon aria-hidden className="mt-px size-3.5 shrink-0" />
            ) : (
              <TriangleAlertIcon
                aria-hidden
                className="mt-px size-3.5 shrink-0"
              />
            )}
            {warning}
          </p>
        ) : null}
        {hint}
      </div>
      <div className="flex items-center gap-2 sm:justify-end sm:pt-1">
        {evaluation.state === 'empty' ? null : (
          <StatusBadge tone={evaluation.tone} data-testid="identifier-state">
            {verifiedAt
              ? t`Verificado · ${verifiedAt}`
              : identifierBadgeLabel(evaluation.state)}
          </StatusBadge>
        )}
        <Menu>
          <MenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t`Ações de ${name}`}
                disabled={disabled}
              />
            }
          >
            <EllipsisIcon aria-hidden />
          </MenuTrigger>
          <MenuPopup align="end">
            <MenuItem disabled={draft.isPrimary} onClick={onPrimary}>
              <StarIcon aria-hidden />
              {t`Tornar principal`}
            </MenuItem>
            <MenuItem disabled={!canRemove} onClick={onRemove}>
              <Trash2Icon aria-hidden />
              {t`Remover`}
            </MenuItem>
          </MenuPopup>
        </Menu>
      </div>
    </li>
  )
}
