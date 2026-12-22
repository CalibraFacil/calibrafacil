import { t } from '@lingui/core/macro'
import { Trash2Icon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'

import { newPooledRepeatability } from './measurement-model-forms'
import { SectionCard } from './section-card'
import type { MethodDraftPooledRepeatability, MethodDraftValue } from './types'

function valueText(value: MethodDraftValue): string {
  return typeof value === 'number' ? String(value) : value
}

export function PooledRepeatabilitySection({
  pooledRepeatabilities,
  onChange,
}: {
  pooledRepeatabilities: Array<MethodDraftPooledRepeatability>
  onChange: (next: Array<MethodDraftPooledRepeatability>) => void
}) {
  const update = (
    index: number,
    patch: Partial<MethodDraftPooledRepeatability>,
  ) =>
    onChange(
      pooledRepeatabilities.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    )
  return (
    <SectionCard
      id="mb-repetibilidade"
      title={t`Repetibilidade combinada`}
      description={t`O desvio-padrão de uma leitura combinado de séries anteriores do método, com os graus de liberdade somados de todas elas. Uma grandeza Tipo A pode tomá-lo, dividido pelas leituras promediadas agora.`}
      actionLabel={t`Adicionar repetibilidade`}
      onAction={() =>
        onChange([
          ...pooledRepeatabilities,
          newPooledRepeatability(pooledRepeatabilities),
        ])
      }
      count={pooledRepeatabilities.length}
      emptyText={t`Sem repetibilidade combinada. Declare uma quando o método tiver um histórico de ensaios de repetibilidade.`}
    >
      {pooledRepeatabilities.map((pooled, index) => (
        <div
          key={index}
          className="space-y-3 rounded-lg border bg-muted/32 p-3"
        >
          <div className="grid gap-3 md:grid-cols-[160px_1fr_100px_auto]">
            <Field label={t`Chave`}>
              <Input
                value={pooled.key}
                onChange={(event) => update(index, { key: event.target.value })}
              />
            </Field>
            <Field label={t`Rótulo`}>
              <Input
                value={pooled.label}
                onChange={(event) =>
                  update(index, { label: event.target.value })
                }
              />
            </Field>
            <Field
              label={t({ message: 'Unidade', context: 'unit of measure' })}
            >
              <Input
                value={pooled.unit ?? ''}
                onChange={(event) =>
                  update(index, { unit: event.target.value })
                }
              />
            </Field>
            <div className="flex items-end justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t`Remover repetibilidade`}
                onClick={() =>
                  onChange(
                    pooledRepeatabilities.filter(
                      (_, itemIndex) => itemIndex !== index,
                    ),
                  )
                }
              >
                <Trash2Icon size={14} />
              </Button>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_2fr]">
            <Field label={t`Desvio-padrão de uma leitura (sₚ)`}>
              <Input
                inputMode="decimal"
                value={valueText(pooled.standardDeviation)}
                onChange={(event) =>
                  update(index, { standardDeviation: event.target.value })
                }
              />
            </Field>
            <Field label={t`Graus de liberdade (νₚ)`}>
              <Input
                inputMode="decimal"
                value={valueText(pooled.degreesOfFreedom)}
                onChange={(event) =>
                  update(index, { degreesOfFreedom: event.target.value })
                }
              />
            </Field>
            <Field label={t`De onde vem`}>
              <Input
                value={pooled.basis}
                placeholder={t`As séries, quantas leituras cada uma e quando`}
                onChange={(event) =>
                  update(index, { basis: event.target.value })
                }
              />
            </Field>
          </div>
        </div>
      ))}
    </SectionCard>
  )
}
