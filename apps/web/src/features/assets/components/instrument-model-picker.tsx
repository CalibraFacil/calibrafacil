import { t } from '@lingui/core/macro'
import { useDeferredValue, useState } from 'react'
import type { CatalogOption } from '@calibra-facil/contracts'
import { FileTextIcon, Link2OffIcon, PencilLineIcon } from 'lucide-react'

import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxSeparator,
  ComboboxStatus,
} from '@calibra-facil/ui/combobox'
import { Button } from '@calibra-facil/ui/button'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'

import { useInstrumentCatalogSearch } from '@/features/assets/queries'
import {
  approvalStatusLabel,
  optionReason,
  optionTitle,
} from '@/features/assets/catalog-form'
import { Middot } from '@calibra-facil/ui/spoken-separator'

const OTHER = '__other__'

function ApprovalLine({ option }: { option: CatalogOption }) {
  const approval = option.approval
  if (!approval) return null
  const status = approvalStatusLabel(approval.status)
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
      <span className="tabular-nums">{approval.name}</span>
      <Middot />
      <span>{status}</span>
      {approval.pdfUrl ? (
        <a
          href={approval.pdfUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-foreground"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <FileTextIcon className="size-3" aria-hidden />
          {t`PDF`}
        </a>
      ) : null}
    </span>
  )
}

function LinkedCatalogModel({
  option,
  onUnlink,
  disabled,
}: {
  option: CatalogOption
  onUnlink: () => void
  disabled?: boolean
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate font-medium">{optionTitle(option)}</span>
        <ApprovalLine option={option} />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onUnlink}
        disabled={disabled}
      >
        <Link2OffIcon className="size-3.5" aria-hidden />
        {t`Desvincular`}
      </Button>
    </div>
  )
}

export function InstrumentModelPicker({
  assetTypeSlug,
  linked,
  onPick,
  onOther,
  disabled,
}: {
  assetTypeSlug: string | null
  linked: CatalogOption | null
  onPick: (option: CatalogOption) => void
  onOther: () => void
  disabled?: boolean
}) {
  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)
  const search = useInstrumentCatalogSearch(deferred, assetTypeSlug, true)
  const options = query.trim().length >= 2 ? (search.data ?? []) : []
  const byKey = new Map(options.map((option) => [option.key, option]))

  return (
    <Field>
      <FieldLabel htmlFor="catalogModel">{t`Fabricante e modelo`}</FieldLabel>
      {linked ? (
        <LinkedCatalogModel
          option={linked}
          onUnlink={onOther}
          disabled={disabled}
        />
      ) : (
        <Combobox
          value=""
          onValueChange={(value) => {
            if (value === OTHER) {
              onOther()
              setQuery('')
              return
            }
            const option = typeof value === 'string' ? byKey.get(value) : null
            if (option) {
              onPick(option)
              setQuery('')
            }
          }}
          disabled={disabled}
        >
          <ComboboxInput
            id="catalogModel"
            placeholder={t`Marca e modelo da placa, ou a portaria…`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <ComboboxContent>
            <ComboboxStatus>
              {query.trim().length >= 2 && options.length === 0
                ? search.isFetching
                  ? t`Buscando no catálogo…`
                  : t`Nada no catálogo com esse nome`
                : null}
            </ComboboxStatus>
            <ComboboxList>
              {options.map((option) => {
                const reason = optionReason(option)
                return (
                  <ComboboxItem key={option.key} value={option.key}>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate">{optionTitle(option)}</span>
                      {reason ? (
                        <span className="text-muted-foreground text-xs">
                          {reason}
                        </span>
                      ) : null}
                      <ApprovalLine option={option} />
                    </span>
                  </ComboboxItem>
                )
              })}
              {options.length > 0 ? <ComboboxSeparator /> : null}
              <ComboboxItem value={OTHER}>
                <span className="flex items-center gap-2">
                  <PencilLineIcon
                    className="size-3.5 text-muted-foreground"
                    aria-hidden
                  />
                  {t`Outro: preencher fabricante e modelo à mão`}
                </span>
              </ComboboxItem>
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      )}
      <FieldDescription>
        {linked
          ? t`Fabricante e modelo vieram do catálogo; o texto abaixo continua editável.`
          : t`Busca nas aprovações de modelo do Inmetro. Não achou? Use "Outro" e escreva abaixo.`}
      </FieldDescription>
    </Field>
  )
}
