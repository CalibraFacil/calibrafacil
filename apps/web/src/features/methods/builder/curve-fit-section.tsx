import { t } from '@lingui/core/macro'
import { Trash2Icon } from 'lucide-react'

import type { DegreesOfFreedomRule } from '@calibra-facil/shared'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'

import {
  completeCurveFit,
  curveFitSourceKey,
  curveFitSourceOf,
  newCurveFit,
  type CurveFitSourceOption,
} from './curve-fit-forms'
import { SectionCard } from './section-card'
import type {
  MethodDraftCurveFit,
  MethodDraftFormula,
  MethodDraftInput,
  MethodDraftMeasurementModel,
} from './types'

function sourceOptions(
  tableKey: string,
  inputs: readonly MethodDraftInput[],
  formulas: readonly MethodDraftFormula[],
  models: readonly MethodDraftMeasurementModel[],
): CurveFitSourceOption[] {
  const table = inputs.find((input) => input.key === tableKey)
  return [
    ...(table?.columns ?? []).map(
      (column): CurveFitSourceOption => ({
        source: { kind: 'column', columnKey: column.key },
        label: t`Coluna: ${column.label}`,
      }),
    ),
    ...formulas
      .filter(
        (formula) =>
          formula.scope?.kind === 'table_row' &&
          formula.scope.tableKey === tableKey,
      )
      .map(
        (formula): CurveFitSourceOption => ({
          source: { kind: 'formula', key: formula.outputKey },
          label: t`Fórmula: ${formula.label ?? formula.outputKey}`,
        }),
      ),
    ...models
      .filter(
        (model) =>
          model.scope?.kind === 'table_row' &&
          model.scope.tableKey === tableKey,
      )
      .map(
        (model): CurveFitSourceOption => ({
          source: { kind: 'model', key: model.key },
          label: t`Modelo: ${model.label}`,
        }),
      ),
  ]
}

function SourceSelect({
  label,
  description,
  value,
  options,
  onChange,
}: {
  label: string
  description: string
  value: MethodDraftCurveFit['x']
  options: readonly CurveFitSourceOption[]
  onChange: (next: MethodDraftCurveFit['x']) => void
}) {
  const selected = value ? curveFitSourceKey(value) : ''
  const current = options.find(
    (option) => curveFitSourceKey(option.source) === selected,
  )
  return (
    <Field label={label} description={description}>
      <Select
        value={selected}
        onValueChange={(next) => onChange(curveFitSourceOf(next, options))}
      >
        <SelectTrigger>
          <span>{current?.label ?? t`Escolha`}</span>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={curveFitSourceKey(option.source)}
              value={curveFitSourceKey(option.source)}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

function uncertaintyLabel(value: MethodDraftCurveFit['uncertainty']): string {
  switch (value) {
    case 'stated':
      return t`Declarada: a u_c do modelo em cada ponto`
    case 'residuals':
      return t`Pelos resíduos: pesos iguais`
    case null:
      return t`Escolha`
  }
}

function uncertaintyHelp(value: MethodDraftCurveFit['uncertainty']): string {
  switch (value) {
    case 'stated':
      return t`Cada ponto entra com a incerteza-padrão do resultado do modelo que dá y, e pesa o inverso do quadrado dela. Os parâmetros têm graus de liberdade infinitos, e o teste qui-quadrado diz se a curva descreve os pontos dentro das suas incertezas; quando não descreve, o desvio-padrão da dispersão dos pontos é combinado com a incerteza de cada um e a curva é ajustada de novo. Use quando y vem de um modelo de medição com o seu orçamento.`
    case 'residuals':
      return t`Os pontos pesam o mesmo, e a incerteza é estimada pela dispersão deles em torno da curva, com n − p graus de liberdade. Use quando y não tem incerteza própria, ou quando a dispersão dos pontos é a melhor medida dela.`
    case null:
      return t`Como a incerteza de y entra no ajuste. Não há escolha padrão: são dois modelos diferentes dos dados.`
  }
}

function ruleLabel(rule: DegreesOfFreedomRule): string {
  return rule === 'truncated'
    ? t`Graus de liberdade truncados`
    : t`Graus de liberdade fracionários`
}

export function CurveFitSection({
  curveFits,
  inputs,
  formulas,
  measurementModels,
  onChange,
}: {
  curveFits: Array<MethodDraftCurveFit>
  inputs: Array<MethodDraftInput>
  formulas: Array<MethodDraftFormula>
  measurementModels: Array<MethodDraftMeasurementModel>
  onChange: (next: Array<MethodDraftCurveFit>) => void
}) {
  const tables = inputs.filter((input) => input.type === 'table')
  const update = (index: number, patch: Partial<MethodDraftCurveFit>) =>
    onChange(
      curveFits.map((fit, fitIndex) =>
        fitIndex === index ? { ...fit, ...patch } : fit,
      ),
    )
  return (
    <SectionCard
      id="mb-ajustes"
      title={t`Curvas ajustadas`}
      description={t`Uma curva ajustada por mínimos quadrados aos pontos de uma tabela de calibração, como a aproximação do erro de indicação de uma balança por uma reta pela origem. O certificado pode trazer a equação, os parâmetros com as suas incertezas, a faixa em que ela vale e o valor aproximado em cada ponto.`}
      actionLabel={t`Adicionar curva`}
      onAction={() => onChange([...curveFits, newCurveFit(curveFits, tables)])}
      count={curveFits.length}
      emptyText={t`Sem curva ajustada. Adicione uma para aproximar os resultados por uma equação.`}
    >
      {curveFits.map((fit, index) => {
        const options = sourceOptions(
          fit.tableKey,
          inputs,
          formulas,
          measurementModels,
        )
        const ySource = fit.y
        const yModel =
          ySource?.kind === 'model'
            ? measurementModels.find((model) => model.key === ySource.key)
            : undefined
        return (
          <div
            key={index}
            className="space-y-3 rounded-lg border bg-muted/32 p-3"
          >
            <div className="grid gap-3 md:grid-cols-[160px_1fr_1fr_auto]">
              <Field label={t`Chave`}>
                <Input
                  value={fit.key}
                  onChange={(event) =>
                    update(index, { key: event.target.value })
                  }
                />
              </Field>
              <Field label={t`Rótulo`}>
                <Input
                  value={fit.label}
                  onChange={(event) =>
                    update(index, { label: event.target.value })
                  }
                />
              </Field>
              <Field
                label={t`Tabela dos pontos`}
                description={t`Cada linha é um ponto (x, y) do ajuste.`}
              >
                <Select
                  value={fit.tableKey}
                  onValueChange={(tableKey) =>
                    update(index, {
                      tableKey: tableKey ?? '',
                      x: null,
                      y: null,
                      sharedQuantities: [],
                    })
                  }
                >
                  <SelectTrigger>
                    <span>
                      {tables.find((table) => table.key === fit.tableKey)
                        ?.label ?? t`Escolha`}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {tables.map((table) => (
                      <SelectItem key={table.key} value={table.key}>
                        {table.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <div className="flex items-start justify-end pt-6">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t`Remover curva`}
                  onClick={() =>
                    onChange(
                      curveFits.filter((_, fitIndex) => fitIndex !== index),
                    )
                  }
                >
                  <Trash2Icon size={14} />
                </Button>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <SourceSelect
                label={t`x`}
                description={t`A variável da curva: uma coluna da tabela, como a indicação, ou uma fórmula por ponto.`}
                value={fit.x}
                options={options}
                onChange={(x) => update(index, { x })}
              />
              <SourceSelect
                label={t`y`}
                description={t`O resultado aproximado: uma coluna, uma fórmula por ponto, ou o resultado de um modelo de medição por ponto, com a sua incerteza.`}
                value={fit.y}
                options={options}
                onChange={(y) => update(index, { y, sharedQuantities: [] })}
              />
            </div>
            <Field
              label={t`Incerteza de y`}
              description={uncertaintyHelp(fit.uncertainty)}
            >
              <Select
                value={fit.uncertainty ?? ''}
                onValueChange={(value) =>
                  update(index, {
                    uncertainty:
                      value === 'stated' || value === 'residuals'
                        ? value
                        : null,
                  })
                }
              >
                <SelectTrigger>
                  <span>{uncertaintyLabel(fit.uncertainty)}</span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="stated">
                    {uncertaintyLabel('stated')}
                  </SelectItem>
                  <SelectItem value="residuals">
                    {uncertaintyLabel('residuals')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <div className="grid gap-3 md:grid-cols-3">
              <Field
                label={t`Grau do polinômio`}
                description={t`1 para uma reta, 2 para uma parábola, até 10. Sem valor padrão: o grau é uma decisão do método.`}
              >
                <Input
                  inputMode="numeric"
                  value={fit.degree}
                  onChange={(event) =>
                    update(index, { degree: event.target.value })
                  }
                />
              </Field>
              <Field
                label={t`Termo constante`}
                description={t`Sem ele, a curva passa pela origem, como o erro de uma balança que zera antes de cada pesagem.`}
              >
                <Select
                  value={
                    fit.intercept === null ? '' : fit.intercept ? 'yes' : 'no'
                  }
                  onValueChange={(value) =>
                    update(index, {
                      intercept:
                        value === 'yes' ? true : value === 'no' ? false : null,
                    })
                  }
                >
                  <SelectTrigger>
                    <span>
                      {fit.intercept === null
                        ? t`Escolha`
                        : fit.intercept
                          ? t`Com termo constante`
                          : t`Pela origem`}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yes">{t`Com termo constante`}</SelectItem>
                    <SelectItem value="no">{t`Pela origem`}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field
                label={t`Centro`}
                description={t`As potências são de x menos o centro, como t − 20 °C de um termômetro. Vazio é zero.`}
              >
                <Input
                  inputMode="decimal"
                  value={fit.center}
                  onChange={(event) =>
                    update(index, { center: event.target.value })
                  }
                />
              </Field>
            </div>
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_120px_120px]">
              <Field
                label={t`Probabilidade de abrangência`}
                description={t`A do valor aproximado em cada ponto.`}
              >
                <Input
                  inputMode="decimal"
                  value={fit.coverageProbability}
                  onChange={(event) =>
                    update(index, { coverageProbability: event.target.value })
                  }
                />
              </Field>
              <Field label={t`Regra dos graus de liberdade`}>
                <Select
                  value={fit.degreesOfFreedomRule}
                  onValueChange={(value) =>
                    update(index, {
                      degreesOfFreedomRule:
                        value === 'fractional' ? 'fractional' : 'truncated',
                    })
                  }
                >
                  <SelectTrigger>
                    <span>{ruleLabel(fit.degreesOfFreedomRule)}</span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="truncated">
                      {ruleLabel('truncated')}
                    </SelectItem>
                    <SelectItem value="fractional">
                      {ruleLabel('fractional')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t`Unidade de x`}>
                <Input
                  value={fit.xUnit}
                  onChange={(event) =>
                    update(index, { xUnit: event.target.value })
                  }
                />
              </Field>
              <Field label={t`Unidade de y`}>
                <Input
                  value={fit.outputUnit}
                  onChange={(event) =>
                    update(index, { outputUnit: event.target.value })
                  }
                />
              </Field>
            </div>
            <Field
              label={t`Outros pontos a avaliar`}
              description={t`Valores de x, separados por ponto e vírgula, em que a curva também dá o valor aproximado e a sua incerteza.`}
            >
              <Input
                value={fit.evaluateAt}
                onChange={(event) =>
                  update(index, { evaluateAt: event.target.value })
                }
              />
            </Field>
            {completeCurveFit(fit) === null ? (
              <p className="text-muted-foreground text-sm">
                {t`Esta curva só é salva e calculada depois de escolhidos o x, o y, a incerteza de y, o grau e o termo constante.`}
              </p>
            ) : null}
            {yModel && yModel.quantities.length > 0 ? (
              <Field
                label={t`Influências que os pontos partilham`}
                description={t`As grandezas do modelo comuns a todos os pontos, como o padrão de referência. O ajuste pondera os pontos como independentes, e as incertezas da curva somam de volta a variância que vem delas como totalmente correlacionada entre os pontos; o certificado diz quanto da variância de cada ponto vem delas.`}
              >
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {yModel.quantities.map((quantity) => (
                    <label
                      key={quantity.symbol}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={fit.sharedQuantities.includes(quantity.symbol)}
                        onCheckedChange={(checked) =>
                          update(index, {
                            sharedQuantities:
                              checked === true
                                ? [...fit.sharedQuantities, quantity.symbol]
                                : fit.sharedQuantities.filter(
                                    (symbol) => symbol !== quantity.symbol,
                                  ),
                          })
                        }
                      />
                      <span>{quantity.label ?? quantity.symbol}</span>
                    </label>
                  ))}
                </div>
              </Field>
            ) : null}
            <label className="flex items-start gap-3 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={fit.includeInCertificate}
                onCheckedChange={(checked) =>
                  update(index, { includeInCertificate: checked === true })
                }
              />
              <span>{t`O certificado traz a curva`}</span>
            </label>
          </div>
        )
      })}
    </SectionCard>
  )
}
