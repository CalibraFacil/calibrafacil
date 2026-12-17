import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { t } from '@lingui/core/macro'
import { useId, useState, type KeyboardEvent, type Ref } from 'react'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  Building2Icon,
  CornerDownLeftIcon,
  PlusIcon,
  XIcon,
} from 'lucide-react'
import { MeasuringInstrumentIcon } from '@calibra-facil/ui/metrology-icons'
import { Button } from '@calibra-facil/ui/button'
import { Kbd } from '@calibra-facil/ui/kbd'
import { Spinner } from '@calibra-facil/ui/spinner'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { useIntakeInstrumentSearch } from '@/features/service-orders/queries'
import type { IntakeInstrument } from '@/features/service-orders/types'
import {
  groupInstrumentsByCustomer,
  instrumentState,
  preferCustomer,
} from './intake-model'

type Row =
  | { kind: 'instrument'; instrument: IntakeInstrument }
  | { kind: 'create'; text: string }

export function InstrumentSearch({
  inputRef,
  onSelect,
  onCreateInstrument,
  onListOpenChange,
  preferredCustomerId,
  disabled,
}: {
  inputRef: Ref<HTMLInputElement>
  preferredCustomerId: number | null
  onSelect: (instrument: IntakeInstrument) => void
  onCreateInstrument: (text: string) => void
  onListOpenChange: (open: boolean) => void
  disabled?: boolean
}) {
  const [committed, setCommitted] = useState('')
  const box = useDebouncedSearch({
    committed,
    onCommit: setCommitted,
    delayMs: 180,
  })
  const text = box.value
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const listId = useId()
  const hintId = useId()
  const search = useIntakeInstrumentSearch(committed)
  const matches = committed ? (search.data?.data ?? []) : []
  const groups = preferCustomer(
    groupInstrumentsByCustomer(matches),
    preferredCustomerId,
  )
  const query = text.trim()
  const rows: Row[] = [
    ...groups.flatMap((group) =>
      group.items.map(
        (instrument): Row => ({ kind: 'instrument', instrument }),
      ),
    ),
    ...(query ? [{ kind: 'create', text: query } satisfies Row] : []),
  ]
  const listOpen = focused && !dismissed && query.length > 0
  const active = Math.min(highlight, Math.max(rows.length - 1, 0))
  const searching = query !== committed || search.isFetching

  const setListOpen = (open: boolean) => onListOpenChange(open)

  const changeText = (value: string) => {
    box.onChange(value)
    setDismissed(false)
    setHighlight(0)
    setListOpen(value.trim().length > 0)
  }

  const choose = (row: Row | undefined) => {
    if (!row) return
    setListOpen(false)
    if (row.kind === 'create') onCreateInstrument(row.text)
    else onSelect(row.instrument)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.ctrlKey || event.metaKey) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (rows.length === 0) return
      event.preventDefault()
      setDismissed(false)
      setListOpen(true)
      const step = event.key === 'ArrowDown' ? 1 : -1
      setHighlight((active + step + rows.length) % rows.length)
      return
    }
    if (event.key === 'Enter' && listOpen) {
      event.preventDefault()
      choose(rows[active])
      return
    }
    if (event.key === 'Escape' && listOpen) {
      setDismissed(true)
      setListOpen(false)
    }
  }

  const rowId = (index: number) => `${listId}-row-${index}`
  const offsets = groups.map((_group, index) =>
    groups
      .slice(0, index)
      .reduce((total, previous) => total + previous.items.length, 0),
  )

  return (
    <div className="relative">
      <input
        aria-activedescendant={
          listOpen && rows.length ? rowId(active) : undefined
        }
        aria-autocomplete="list"
        aria-controls={listId}
        aria-describedby={hintId}
        aria-expanded={listOpen}
        aria-label={t`Instrumento`}
        autoComplete="off"
        className="w-full bg-transparent font-heading font-semibold text-xl leading-tight tracking-tight outline-none placeholder:text-muted-foreground/72 disabled:opacity-64"
        data-testid="intake-instrument-search"
        disabled={disabled}
        onBlur={() => {
          setFocused(false)
          setListOpen(false)
        }}
        onChange={(event) => changeText(event.target.value)}
        onFocus={() => {
          setFocused(true)
          setListOpen(query.length > 0 && !dismissed)
        }}
        onKeyDown={onKeyDown}
        placeholder={t`Instrumento`}
        ref={inputRef}
        role="combobox"
        spellCheck={false}
        value={text}
      />
      <p className="mt-1 text-muted-foreground text-sm" id={hintId}>
        {t`Busque por tag, série, nome ou cliente. O cliente vem junto.`}
      </p>
      {listOpen ? (
        <div
          className="mt-3 flex max-h-[min(22rem,50dvh)] flex-col overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-sm/5"
          onMouseDown={(event) => event.preventDefault()}
        >
          <div
            aria-label={t`Instrumentos encontrados`}
            className="flex min-h-0 flex-col overflow-y-auto p-1"
            id={listId}
            role="listbox"
          >
            {searching && matches.length === 0 ? (
              <p className="flex items-center gap-2 px-2 py-2 text-muted-foreground text-sm">
                <Spinner className="size-3.5" />
                {t`Buscando instrumentos…`}
              </p>
            ) : null}
            {!searching && matches.length === 0 ? (
              <p className="px-2 py-2 text-muted-foreground text-sm">
                {t`Nenhum instrumento encontrado.`}
              </p>
            ) : null}
            {groups.map((group, groupIndex) => (
              <div
                aria-label={group.customerName}
                className="flex flex-col"
                key={group.customerId}
                role="group"
              >
                <p className="flex items-center gap-1.5 px-2 pt-2 pb-1 text-muted-foreground text-xs">
                  <Building2Icon aria-hidden className="size-3.5" />
                  <span className="truncate">{group.customerName}</span>
                </p>
                {group.items.map((instrument, itemIndex) => {
                  const index = (offsets[groupIndex] ?? 0) + itemIndex
                  const state = instrumentState(instrument)
                  return (
                    <div
                      aria-selected={index === active}
                      className={cn(
                        'flex min-h-10 cursor-default items-center gap-2 rounded-md px-2 text-sm sm:min-h-9',
                        index === active && 'bg-accent',
                      )}
                      data-testid="intake-instrument-option"
                      id={rowId(index)}
                      key={instrument.id}
                      onClick={() => choose(rows[index])}
                      onPointerMove={() => setHighlight(index)}
                      role="option"
                    >
                      <MeasuringInstrumentIcon
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {instrument.name}{' '}
                        <span className="font-mono text-muted-foreground text-xs">
                          {instrument.tag}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'shrink-0 text-xs',
                          state.kind === 'valid'
                            ? 'text-muted-foreground'
                            : STATUS_TONE[state.tone].text,
                        )}
                      >
                        {state.text}
                      </span>
                    </div>
                  )
                })}
              </div>
            ))}
            {query ? (
              <>
                {matches.length > 0 ? (
                  <div aria-hidden className="mx-2 my-1 border-t" />
                ) : null}
                <div
                  aria-selected={active === rows.length - 1}
                  className={cn(
                    'flex min-h-10 cursor-default items-center gap-2 rounded-md px-2 text-sm sm:min-h-9',
                    active === rows.length - 1 && 'bg-accent',
                  )}
                  id={rowId(rows.length - 1)}
                  onClick={() => choose(rows[rows.length - 1])}
                  onPointerMove={() => setHighlight(rows.length - 1)}
                  role="option"
                >
                  <PlusIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {t`Cadastrar instrumento “${query}”`}
                  </span>
                  <span className="shrink-0 text-muted-foreground text-xs max-sm:hidden">
                    {t`cadastro mínimo`}
                  </span>
                </div>
              </>
            ) : null}
          </div>
          <div className="flex items-center gap-3 border-t px-3 py-2 text-muted-foreground text-xs max-sm:hidden">
            <span className="flex items-center gap-1">
              <Kbd>
                <ArrowUpIcon />
              </Kbd>
              <Kbd>
                <ArrowDownIcon />
              </Kbd>
              {t`navegar`}
            </span>
            <span className="flex items-center gap-1">
              <Kbd>
                <CornerDownLeftIcon />
              </Kbd>
              {t`escolher`}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function ChosenInstrument({
  instrument,
  onClear,
  disabled,
}: {
  instrument: IntakeInstrument
  onClear: () => void
  disabled?: boolean
}) {
  const state = instrumentState(instrument)
  const serial = instrument.serialNumber
  const details = [
    serial ? t`série ${serial}` : null,
    [instrument.manufacturer, instrument.model].filter(Boolean).join(' '),
    assetTypeLabel(instrument.assetTypeSlug, instrument.assetTypeName),
  ].filter(Boolean)

  return (
    <div
      className="flex items-start gap-2"
      data-testid="intake-chosen-instrument"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 truncate font-heading font-semibold text-xl leading-tight tracking-tight">
            {instrument.name}
          </span>
          <span className="font-mono text-muted-foreground text-sm">
            {instrument.tag}
          </span>
          <StatusBadge tone={state.tone}>{state.text}</StatusBadge>
        </div>
        <p className="truncate text-muted-foreground text-sm">
          {details.join(' · ')}
        </p>
      </div>
      <Button
        aria-label={t`Trocar instrumento`}
        disabled={disabled}
        onClick={onClear}
        size="icon-sm"
        title={t`Trocar instrumento`}
        variant="ghost"
      >
        <XIcon />
      </Button>
    </div>
  )
}
