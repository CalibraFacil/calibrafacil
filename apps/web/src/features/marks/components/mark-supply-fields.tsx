import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import {
  allowedSupplyModels,
  resolveSupplyModel,
  stockedMarkTypes,
} from '@calibra-facil/shared/country/marks'
import type { LegalMetrologyAuthorizationKind } from '@calibra-facil/shared/country/types'
import { Field } from '@calibra-facil/ui/field'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'

import { markTypeLabel, marksPageName, supplyModelLabel } from '../display'

export function MarkSupplyFields({
  kind,
  value,
  legacySeries,
  onChange,
}: {
  kind: LegalMetrologyAuthorizationKind
  value: Record<string, string>
  legacySeries: number
  onChange: (value: Record<string, string>) => void
}) {
  const types = stockedMarkTypes(kind).filter(
    (info) => allowedSupplyModels(info.id).length > 1,
  )
  const pageName = marksPageName(kind)
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        {t`Os números recebidos e o que está com cada técnico ficam em`}{' '}
        <Link to="/dashboard/marks" className="underline">
          {pageName}
        </Link>
        .
        {legacySeries > 0
          ? ` ${plural(legacySeries, {
              0: '0 séries informadas antes aguardam conferência lá.',
              one: '# série informada antes aguarda conferência lá.',
              other: '# séries informadas antes aguardam conferência lá.',
            })}`
          : null}
      </p>
      {types.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="font-medium text-sm">{t`Como a oficina obtém cada marca`}</p>
          {types.map((info) => {
            const current = resolveSupplyModel(info.id, value)
            return (
              <Field key={info.id} label={markTypeLabel(info.id)}>
                <NativeSelect
                  className="w-full"
                  value={current ?? ''}
                  onChange={(event) =>
                    onChange({ ...value, [info.id]: event.target.value })
                  }
                >
                  {allowedSupplyModels(info.id).map((model) => (
                    <NativeSelectOption key={model} value={model}>
                      {supplyModelLabel(model)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
