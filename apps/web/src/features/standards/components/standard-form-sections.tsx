import { plural, t } from '@lingui/core/macro'
import { toast } from '@calibra-facil/ui/toast-facade'
import { CircleAlertIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import type { ReferenceStandardKind } from '@calibra-facil/schemas'
import { REFERENCE_STANDARD_STATUS } from '@calibra-facil/schemas/machines'

import {
  applyPastedCertifiedValues,
  parsePastedCertifiedValues,
} from '@/features/standards/paste'
import { describeStandardWarnings } from '@/features/standards/warnings'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { FormRow, FormSection } from '@calibra-facil/ui/form-section'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { cn } from '@calibra-facil/ui/utils'
import {
  createChannelsForKind,
  createStandardCertifiedValueDraft,
  createStandardChannelDraft,
  createStandardPointDraft,
  type StandardCertifiedValueFormData,
  type StandardFormData,
  type StandardFormField,
  type StandardMetrologyChannelFormData,
  type StandardMetrologyPointFormData,
} from '@/features/standards/forms'
import {
  METROLOGY_KIND_DEFINITIONS,
  metrologyKindDefinition,
  metrologyKindDefinitions,
} from '@/features/standards/metrology-kinds'

type StandardFormSectionsProps = {
  formData: StandardFormData
  errors: Partial<Record<StandardFormField, string>>
  disabled?: boolean
  onChange: (data: StandardFormData) => void
}

function parseReferenceStandardKind(value: string): ReferenceStandardKind {
  return (
    METROLOGY_KIND_DEFINITIONS.find((definition) => definition.kind === value)
      ?.kind ?? 'generic_scalar'
  )
}

function parseDegreesOfFreedomOperator(
  value: string,
): StandardMetrologyPointFormData['degreesOfFreedomOperator'] {
  switch (value) {
    case 'greater_than':
    case 'infinity':
      return value
    default:
      return 'exact'
  }
}

function addPointLabel(channelLabel: string) {
  return t`Adicionar ponto em ${channelLabel}`
}

export function StandardFormSections({
  formData,
  errors,
  disabled = false,
  onChange,
}: StandardFormSectionsProps) {
  const definition = metrologyKindDefinition(formData.kind)

  const updateField = <TKey extends keyof StandardFormData>(
    field: TKey,
    value: StandardFormData[TKey],
  ) => {
    onChange({ ...formData, [field]: value })
  }

  const updateKind = (kind: ReferenceStandardKind) => {
    const nextDefinition = metrologyKindDefinition(kind)
    onChange({
      ...formData,
      kind,
      type: nextDefinition.typeLabel,
      channels:
        nextDefinition.mode === 'channels'
          ? createChannelsForKind(kind)
          : formData.channels,
      certifiedValues:
        nextDefinition.mode === 'mass' && formData.certifiedValues.length === 0
          ? [createStandardCertifiedValueDraft()]
          : formData.certifiedValues,
    })
  }

  // Caught here rather than when a job refuses the standard or a laudo comes
  // out with the wrong budget. Never blocking: the standard's own certificate
  // is the authority, and a lab can have a legitimate reason for any of these.
  const warnings = describeStandardWarnings(formData)

  const updateMassValue = (
    index: number,
    field: keyof StandardCertifiedValueFormData,
    value: string,
  ) => {
    updateField(
      'certifiedValues',
      formData.certifiedValues.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item,
      ),
    )
  }

  /**
   * Transcribing a 20-piece weight set cell by cell is the largest single cost
   * in setting a laboratory up, and the figures are already in a spreadsheet.
   * Pasting a block spreads it across rows and columns from the cell it was
   * dropped on. Values are stored exactly as pasted: these digits state the
   * resolution of the calibration.
   */
  const pasteMassValues = (
    rowIndex: number,
    columnIndex: number,
    text: string,
  ) => {
    const parsed = parsePastedCertifiedValues({
      text,
      startColumnIndex: columnIndex,
    })

    if (!parsed.ok) {
      toast.error(parsed.error)
      return false
    }

    updateField(
      'certifiedValues',
      applyPastedCertifiedValues({
        current: formData.certifiedValues,
        parsed: parsed.rows,
        startRowIndex: rowIndex,
        createEmptyRow: () => createStandardCertifiedValueDraft(),
      }),
    )

    const pastedRows = parsed.rows.length
    toast.success(
      plural(pastedRows, {
        1: 'Uma linha colada. Confira os valores.',
        other: '# linhas coladas. Confira os valores.',
      }),
    )
    return true
  }

  const updateChannel = (
    index: number,
    field: keyof StandardMetrologyChannelFormData,
    value: string,
  ) => {
    updateField(
      'channels',
      formData.channels.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item,
      ),
    )
  }

  const updateChannelPoint = <
    TField extends keyof StandardMetrologyPointFormData,
  >(
    channelIndex: number,
    pointIndex: number,
    field: TField,
    value: StandardMetrologyPointFormData[TField],
  ) => {
    updateField(
      'channels',
      formData.channels.map((channel, index) =>
        index === channelIndex
          ? {
              ...channel,
              points: channel.points.map((point, nextPointIndex) =>
                nextPointIndex === pointIndex
                  ? { ...point, [field]: value }
                  : point,
              ),
            }
          : channel,
      ),
    )
  }

  const addChannel = () => {
    const channelNumber = formData.channels.length + 1
    updateField('channels', [
      ...formData.channels,
      createStandardChannelDraft({
        key: `channel_${channelNumber}`,
        label: t`Canal ${channelNumber}`,
        quantity: 'generic',
      }),
    ])
  }

  const addChannelPoint = (channelIndex: number) => {
    updateField(
      'channels',
      formData.channels.map((channel, index) =>
        index === channelIndex
          ? {
              ...channel,
              points: [
                ...channel.points,
                createStandardPointDraft({ unit: channel.unit }),
              ],
            }
          : channel,
      ),
    )
  }

  const removeChannelPoint = (channelIndex: number, pointIndex: number) => {
    updateField(
      'channels',
      formData.channels.map((channel, index) =>
        index === channelIndex
          ? {
              ...channel,
              points: channel.points.filter(
                (_, nextPointIndex) => nextPointIndex !== pointIndex,
              ),
            }
          : channel,
      ),
    )
  }

  return (
    <div className="contents">
      <FormSection
        title={t`Identificação`}
        description={t`Código, categoria técnica e rastreabilidade física.`}
        disabled={disabled}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="standard-name">{t`Código / tag *`}</FieldLabel>
            <Input
              id="standard-name"
              value={formData.name}
              onChange={(event) => updateField('name', event.target.value)}
              disabled={disabled}
              placeholder={t`JP06 - 10kg`}
              autoComplete="off"
            />
            {errors.name && <FieldError>{errors.name}</FieldError>}
          </Field>

          <Field>
            <FieldLabel htmlFor="standard-kind">{t`Grandeza`}</FieldLabel>
            <NativeSelect
              id="standard-kind"
              className="w-full"
              value={formData.kind}
              onChange={(event) =>
                updateKind(parseReferenceStandardKind(event.target.value))
              }
              disabled={disabled}
            >
              {metrologyKindDefinitions().map((kind) => (
                <NativeSelectOption key={kind.kind} value={kind.kind}>
                  {kind.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription>{definition.description}</FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="standard-type">{t`Tipo`}</FieldLabel>
            <Input
              id="standard-type"
              value={formData.type}
              onChange={(event) => updateField('type', event.target.value)}
              disabled={disabled}
              autoComplete="off"
            />
          </Field>
        </div>

        <FormRow columns={3}>
          <TextField
            id="standard-serial"
            label={t`Número de série *`}
            value={formData.serialNumber}
            onChange={(value) => updateField('serialNumber', value)}
            error={errors.serialNumber}
            disabled={disabled}
          />
          <TextField
            id="standard-manufacturer"
            label={t`Fabricante`}
            value={formData.manufacturer}
            onChange={(value) => updateField('manufacturer', value)}
            disabled={disabled}
          />
          <TextField
            id="standard-model"
            label={t`Modelo`}
            value={formData.model}
            onChange={(value) => updateField('model', value)}
            disabled={disabled}
          />
        </FormRow>
      </FormSection>

      <FormSection
        title={t`Certificado`}
        description={t`Dados do certificado que sustentam a rastreabilidade.`}
        disabled={disabled}
      >
        <FormRow>
          <TextField
            id="standard-certificate"
            label={t`Número do certificado *`}
            value={formData.certificateNumber}
            onChange={(value) => updateField('certificateNumber', value)}
            error={errors.certificateNumber}
            disabled={disabled}
          />
          <TextField
            id="standard-calibrated-by"
            label={t`Calibrado por`}
            value={formData.calibratedBy}
            onChange={(value) =>
              // The accreditation below describes THIS provider: naming another
              // one drops it until it is confirmed again.
              onChange({
                ...formData,
                calibratedBy: value,
                calibrationProviderAccreditationNumber: '',
                calibrationProviderMraRecognized: false,
              })
            }
            disabled={disabled}
          />
        </FormRow>
        <FormRow>
          <TextField
            id="standard-provider-accreditation"
            label={t`Acreditação do laboratório (nº)`}
            value={formData.calibrationProviderAccreditationNumber}
            onChange={(value) =>
              updateField('calibrationProviderAccreditationNumber', value)
            }
            error={errors.calibrationProviderAccreditationNumber}
            disabled={disabled}
          />
          <Field orientation="horizontal">
            <Checkbox
              id="standard-provider-mra"
              checked={formData.calibrationProviderMraRecognized}
              onCheckedChange={(checked) =>
                updateField(
                  'calibrationProviderMraRecognized',
                  checked === true,
                )
              }
              disabled={disabled}
            />
            <FieldLabel htmlFor="standard-provider-mra">
              {t`Acreditado por organismo signatário do ILAC MRA (Cgcre/RBC)`}
            </FieldLabel>
          </Field>
        </FormRow>
        <FieldDescription>
          {t`A frase de rastreabilidade ao SI só é impressa no certificado quando todos os padrões usados têm o laboratório acreditado informado aqui e certificado válido na data da calibração.`}
        </FieldDescription>
        <FormRow>
          <DateField
            id="standard-calibration-date"
            label={t`Data de calibração *`}
            value={formData.calibrationDate}
            onChange={(value) => updateField('calibrationDate', value)}
            error={errors.calibrationDate}
            disabled={disabled}
          />
          <DateField
            id="standard-next-calibration-date"
            label={t`Próxima calibração *`}
            value={formData.nextCalibrationDate}
            onChange={(value) => updateField('nextCalibrationDate', value)}
            error={errors.nextCalibrationDate}
            disabled={disabled}
          />
        </FormRow>
        {warnings.length > 0 && (
          <Alert variant="warning">
            <CircleAlertIcon />
            <AlertTitle>{t`Confira antes de salvar`}</AlertTitle>
            <AlertDescription>
              <ul className="space-y-1">
                {warnings.map((warning) => (
                  <li key={`${warning.field}-${warning.message}`}>
                    {warning.message}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}
      </FormSection>

      <FormSection
        title={t`Dados metrológicos`}
        description={t`Campos mudam conforme a grandeza escolhida.`}
        disabled={disabled}
        // Value and channel tables need the full width, not the 2xl form column.
        className="*:last:max-w-none"
      >
        {definition.mode === 'scalar' && (
          <FormRow columns={3}>
            <NumberField
              id="standard-reference-value"
              label={t`Valor de referência`}
              value={formData.referenceValue}
              onChange={(value) => updateField('referenceValue', value)}
              error={errors.referenceValue}
              disabled={disabled}
            />
            <NumberField
              id="standard-uncertainty"
              label={t`Incerteza`}
              value={formData.uncertainty}
              onChange={(value) => updateField('uncertainty', value)}
              error={errors.uncertainty}
              disabled={disabled}
            />
            <TextField
              id="standard-uncertainty-unit"
              label={t`Unidade`}
              value={formData.uncertaintyUnit}
              onChange={(value) => updateField('uncertaintyUnit', value)}
              error={errors.uncertaintyUnit}
              disabled={disabled}
            />
          </FormRow>
        )}

        {definition.mode === 'channels' && (
          <div className="space-y-5">
            <TableFrame
              label={t`Canais metrológicos`}
              density="entry"
              pinFirstColumn
            >
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-32">{t`Canal`}</TableHead>
                  <TableHead className="min-w-28">{t`Chave`}</TableHead>
                  <TableHead numeric className="min-w-28">
                    {t({ message: 'Valor', context: 'measured value' })}
                  </TableHead>
                  <TableHead numeric className="min-w-28">
                    {t`Correção`}
                  </TableHead>
                  <TableHead numeric className="min-w-28">
                    {t`Incerteza`}
                  </TableHead>
                  <TableHead className="w-24">{t`Unid.`}</TableHead>
                  <TableHead numeric className="w-24">
                    k
                  </TableHead>
                  <TableHead numeric className="w-24">
                    {t`Deriva`}
                  </TableHead>
                  <TableHead className="w-10">
                    <span className="sr-only">{t`Ações`}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {formData.channels.map((channel, index) => (
                  <TableRow key={`${channel.key}-${index}`}>
                    <EditableCell
                      value={channel.label}
                      onChange={(value) => updateChannel(index, 'label', value)}
                      disabled={disabled}
                    />
                    <EditableCell
                      value={channel.key}
                      onChange={(value) => updateChannel(index, 'key', value)}
                      disabled={disabled}
                    />
                    <EditableCell
                      type="number"
                      value={channel.value}
                      onChange={(value) => updateChannel(index, 'value', value)}
                      disabled={disabled}
                    />
                    <EditableCell
                      type="number"
                      value={channel.correction}
                      onChange={(value) =>
                        updateChannel(index, 'correction', value)
                      }
                      disabled={disabled}
                    />
                    <EditableCell
                      type="number"
                      value={channel.uncertainty}
                      onChange={(value) =>
                        updateChannel(index, 'uncertainty', value)
                      }
                      disabled={disabled}
                    />
                    <EditableCell
                      value={channel.unit}
                      onChange={(value) => updateChannel(index, 'unit', value)}
                      disabled={disabled}
                    />
                    <EditableCell
                      type="number"
                      value={channel.coverageFactor}
                      onChange={(value) =>
                        updateChannel(index, 'coverageFactor', value)
                      }
                      disabled={disabled}
                    />
                    <EditableCell
                      type="number"
                      value={channel.drift}
                      onChange={(value) => updateChannel(index, 'drift', value)}
                      disabled={disabled}
                    />
                    <TableCell>
                      <RemoveRowButton
                        label={t`Remover canal`}
                        disabled={disabled || formData.channels.length <= 1}
                        onClick={() =>
                          updateField(
                            'channels',
                            formData.channels.filter(
                              (_, itemIndex) => itemIndex !== index,
                            ),
                          )
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableFrame>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={addChannel}
            >
              <PlusIcon className="mr-2 size-4" />
              {t`Adicionar canal`}
            </Button>
            {errors.channels && <FieldError>{errors.channels}</FieldError>}
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-medium">{t`Pontos calibrados`}</h3>
                <p className="text-sm text-muted-foreground">
                  {t`Pontos do certificado por canal. Edite a tabela quando a transcrição ou o lançamento manual estiver incorreto.`}
                </p>
              </div>
              {formData.channels.map((channel, channelIndex) =>
                channel.points.length > 0 ? (
                  <ChannelPointsTable
                    key={channel.key}
                    channel={channel}
                    disabled={disabled}
                    channelIndex={channelIndex}
                    onAddPoint={addChannelPoint}
                    onRemovePoint={removeChannelPoint}
                    onPointChange={updateChannelPoint}
                  />
                ) : (
                  <Button
                    key={`${channel.key}-add-point`}
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={disabled}
                    onClick={() => addChannelPoint(channelIndex)}
                  >
                    <PlusIcon className="mr-2 size-4" />
                    {addPointLabel(channel.label)}
                  </Button>
                ),
              )}
            </div>
          </div>
        )}

        {definition.mode === 'mass' && (
          <div className="space-y-5">
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                {t`Cole a seleção da planilha do certificado direto na tabela. As linhas necessárias são criadas automaticamente.`}
              </p>
              <TableFrame
                label={t`Valores certificados de massa`}
                density="entry"
                pinFirstColumn
              >
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-28">{t`Nominal`}</TableHead>
                    <TableHead className="min-w-32">{t`Autenticação`}</TableHead>
                    <TableHead numeric className="min-w-28">
                      {t({ message: 'Valor', context: 'measured value' })}
                    </TableHead>
                    <TableHead numeric className="min-w-28">
                      {t`Incerteza`}
                    </TableHead>
                    <TableHead className="w-24">{t`Unid.`}</TableHead>
                    <TableHead numeric className="w-24">
                      {t`Erro`}
                    </TableHead>
                    <TableHead numeric className="w-24">
                      {t`Deriva`}
                    </TableHead>
                    <TableHead numeric className="w-24">
                      {t`Empuxo`}
                    </TableHead>
                    <TableHead numeric className="w-20">
                      k
                    </TableHead>
                    <TableHead className="w-10">
                      <span className="sr-only">{t`Ações`}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {formData.certifiedValues.map((value, index) => (
                    <TableRow key={`${value.nominal}-${index}`}>
                      <EditableCell
                        value={value.nominal}
                        onChange={(next) =>
                          updateMassValue(index, 'nominal', next)
                        }
                        onPasteBlock={(text) => pasteMassValues(index, 0, text)}
                        disabled={disabled}
                      />
                      <EditableCell
                        value={value.authentication}
                        onChange={(next) =>
                          updateMassValue(index, 'authentication', next)
                        }
                        onPasteBlock={(text) => pasteMassValues(index, 1, text)}
                        disabled={disabled}
                      />
                      <EditableCell
                        type="number"
                        value={value.value}
                        onChange={(next) =>
                          updateMassValue(index, 'value', next)
                        }
                        onPasteBlock={(text) => pasteMassValues(index, 2, text)}
                        disabled={disabled}
                      />
                      <EditableCell
                        type="number"
                        value={value.uncertainty}
                        onChange={(next) =>
                          updateMassValue(index, 'uncertainty', next)
                        }
                        onPasteBlock={(text) => pasteMassValues(index, 3, text)}
                        disabled={disabled}
                      />
                      <EditableCell
                        value={value.unit}
                        onChange={(next) =>
                          updateMassValue(index, 'unit', next)
                        }
                        onPasteBlock={(text) => pasteMassValues(index, 4, text)}
                        disabled={disabled}
                      />
                      <EditableCell
                        type="number"
                        value={value.maxError}
                        onChange={(next) =>
                          updateMassValue(index, 'maxError', next)
                        }
                        onPasteBlock={(text) => pasteMassValues(index, 5, text)}
                        disabled={disabled}
                      />
                      <EditableCell
                        type="number"
                        value={value.drift}
                        onChange={(next) =>
                          updateMassValue(index, 'drift', next)
                        }
                        onPasteBlock={(text) => pasteMassValues(index, 6, text)}
                        disabled={disabled}
                      />
                      <EditableCell
                        type="number"
                        value={value.buoyancy}
                        onChange={(next) =>
                          updateMassValue(index, 'buoyancy', next)
                        }
                        onPasteBlock={(text) => pasteMassValues(index, 7, text)}
                        disabled={disabled}
                      />
                      <EditableCell
                        type="number"
                        value={value.coverageFactor}
                        onChange={(next) =>
                          updateMassValue(index, 'coverageFactor', next)
                        }
                        onPasteBlock={(text) => pasteMassValues(index, 8, text)}
                        disabled={disabled}
                      />
                      <TableCell>
                        <RemoveRowButton
                          label={t`Remover valor de massa`}
                          disabled={
                            disabled || formData.certifiedValues.length <= 1
                          }
                          onClick={() =>
                            updateField(
                              'certifiedValues',
                              formData.certifiedValues.filter(
                                (_, itemIndex) => itemIndex !== index,
                              ),
                            )
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </TableFrame>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() =>
                  updateField('certifiedValues', [
                    ...formData.certifiedValues,
                    createStandardCertifiedValueDraft(),
                  ])
                }
              >
                <PlusIcon className="mr-2 size-4" />
                {t`Adicionar valor`}
              </Button>
              {errors.certifiedValues && (
                <FieldError>{errors.certifiedValues}</FieldError>
              )}
            </div>
          </div>
        )}

        <div className="grid gap-4 border-t pt-5 md:grid-cols-3">
          <NumberField
            id="standard-coverage-factor"
            label={t`Fator de abrangência (k)`}
            value={formData.coverageFactor}
            onChange={(value) => updateField('coverageFactor', value)}
            disabled={disabled}
          />
          <Field>
            <FieldLabel htmlFor="standard-distribution">
              {t`Distribuição`}
            </FieldLabel>
            <NativeSelect
              id="standard-distribution"
              className="w-full"
              value={formData.distribution}
              onChange={(event) =>
                updateField(
                  'distribution',
                  event.target.value === 'rectangular'
                    ? 'rectangular'
                    : 'normal',
                )
              }
              disabled={disabled}
            >
              <NativeSelectOption value="normal">{t`Normal`}</NativeSelectOption>
              <NativeSelectOption value="rectangular">
                {t`Retangular`}
              </NativeSelectOption>
            </NativeSelect>
          </Field>
          <NumberField
            id="standard-drift"
            label={t`Deriva geral`}
            value={formData.drift}
            onChange={(value) => updateField('drift', value)}
            disabled={disabled}
          />
        </div>
      </FormSection>

      <FormSection
        title={t`Disponibilidade`}
        description={t`Estado operacional do padrão no laboratório.`}
        disabled={disabled}
      >
        <Field>
          <FieldLabel htmlFor="standard-status">{t`Status`}</FieldLabel>
          <NativeSelect
            id="standard-status"
            className="w-full max-w-xs"
            value={formData.status}
            onChange={(event) =>
              updateField(
                'status',
                REFERENCE_STANDARD_STATUS.parse(event.target.value) ?? 'ACTIVE',
              )
            }
            disabled={disabled}
          >
            {REFERENCE_STANDARD_STATUS.options.map((option) => (
              <NativeSelectOption key={option.value} value={option.value}>
                {option.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </FormSection>
    </div>
  )
}

function TextField({
  id,
  label,
  value,
  onChange,
  error,
  disabled,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  disabled?: boolean
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        autoComplete="off"
      />
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

function DateField(props: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  disabled?: boolean
}) {
  return (
    <Field>
      <FieldLabel htmlFor={props.id}>{props.label}</FieldLabel>
      <Input
        id={props.id}
        type="date"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        disabled={props.disabled}
        autoComplete="off"
      />
      {props.error && <FieldError>{props.error}</FieldError>}
    </Field>
  )
}

function NumberField(props: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  disabled?: boolean
}) {
  return (
    <Field>
      <FieldLabel htmlFor={props.id}>{props.label}</FieldLabel>
      <Input
        id={props.id}
        type="number"
        inputMode="decimal"
        step="any"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        disabled={props.disabled}
        autoComplete="off"
        className="tabular-nums"
      />
      {props.error && <FieldError>{props.error}</FieldError>}
    </Field>
  )
}

function EditableCell({
  value,
  onChange,
  onPasteBlock,
  type = 'text',
  disabled,
}: {
  value: string
  onChange: (value: string) => void
  /** Given the clipboard text, spread a multi-cell paste across the table. */
  onPasteBlock?: (text: string) => boolean
  type?: 'text' | 'number'
  disabled?: boolean
}) {
  return (
    <TableCell>
      <Input
        type={type}
        step={type === 'number' ? 'any' : undefined}
        inputMode={type === 'number' ? 'decimal' : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onPaste={
          onPasteBlock
            ? (event) => {
                const text = event.clipboardData.getData('text/plain')
                // A single cell keeps the browser's own paste. Only a block
                // that spans rows or columns is worth taking over.
                if (!/[\t;\n]/.test(text)) return
                if (onPasteBlock(text)) {
                  event.preventDefault()
                }
              }
            : undefined
        }
        disabled={disabled}
        className={cn(
          'h-8 min-w-28 tabular-nums pointer-coarse:h-11',
          type === 'number' && 'text-end font-mono',
        )}
      />
    </TableCell>
  )
}

function RemoveRowButton({
  label,
  disabled,
  onClick,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Trash2Icon className="size-4" />
    </Button>
  )
}

function ChannelPointsTable({
  channel,
  channelIndex,
  disabled,
  onAddPoint,
  onRemovePoint,
  onPointChange,
}: {
  channel: StandardMetrologyChannelFormData
  channelIndex: number
  disabled?: boolean
  onAddPoint: (channelIndex: number) => void
  onRemovePoint: (channelIndex: number, pointIndex: number) => void
  onPointChange: (
    channelIndex: number,
    pointIndex: number,
    field: keyof StandardMetrologyPointFormData,
    value: StandardMetrologyPointFormData[keyof StandardMetrologyPointFormData],
  ) => void
}) {
  const channelLabel = channel.label
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-medium">{channel.label}</h4>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => onAddPoint(channelIndex)}
        >
          <PlusIcon className="mr-2 size-4" />
          {t`Adicionar ponto`}
        </Button>
      </div>
      <TableFrame
        label={t`${channelLabel}: pontos calibrados`}
        density="entry"
        pinFirstColumn
      >
        <TableHeader>
          <TableRow>
            <TableHead numeric className="min-w-28">
              {t`Referência`}
            </TableHead>
            <TableHead numeric className="min-w-28">
              {t`Indicação`}
            </TableHead>
            <TableHead numeric className="min-w-28">
              {t`Média`}
            </TableHead>
            <TableHead numeric className="min-w-28">
              {t({ message: 'Tendência', context: 'bias of a standard' })}
            </TableHead>
            <TableHead numeric className="min-w-24">
              U
            </TableHead>
            <TableHead className="w-24">{t`Unid.`}</TableHead>
            <TableHead numeric className="w-20">
              k
            </TableHead>
            <TableHead className="w-28">{t`Operador`}</TableHead>
            <TableHead numeric className="w-36">
              {t`Graus de liberdade`}
            </TableHead>
            <TableHead className="w-10">
              <span className="sr-only">{t`Ações`}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {channel.points.map((point, index) => (
            <TableRow key={`${channel.key}-point-${index}`}>
              <PointCell
                value={point.reference}
                disabled={disabled}
                onChange={(value) =>
                  onPointChange(channelIndex, index, 'reference', value)
                }
              />
              <PointCell
                value={point.indication}
                disabled={disabled}
                onChange={(value) =>
                  onPointChange(channelIndex, index, 'indication', value)
                }
              />
              <PointCell
                value={point.meanReading}
                disabled={disabled}
                onChange={(value) =>
                  onPointChange(channelIndex, index, 'meanReading', value)
                }
              />
              <PointCell
                value={point.correction}
                disabled={disabled}
                onChange={(value) =>
                  onPointChange(channelIndex, index, 'correction', value)
                }
              />
              <PointCell
                value={point.uncertainty}
                disabled={disabled}
                onChange={(value) =>
                  onPointChange(channelIndex, index, 'uncertainty', value)
                }
              />
              <PointCell
                value={point.unit}
                disabled={disabled}
                onChange={(value) =>
                  onPointChange(channelIndex, index, 'unit', value)
                }
              />
              <PointCell
                value={point.coverageFactor}
                disabled={disabled}
                onChange={(value) =>
                  onPointChange(channelIndex, index, 'coverageFactor', value)
                }
              />
              <PointOperatorCell
                value={point.degreesOfFreedomOperator}
                disabled={disabled}
                onChange={(value) =>
                  onPointChange(
                    channelIndex,
                    index,
                    'degreesOfFreedomOperator',
                    value,
                  )
                }
              />
              <PointCell
                value={
                  point.degreesOfFreedomOperator === 'infinity'
                    ? ''
                    : point.degreesOfFreedom
                }
                disabled={
                  disabled || point.degreesOfFreedomOperator === 'infinity'
                }
                onChange={(value) =>
                  onPointChange(channelIndex, index, 'degreesOfFreedom', value)
                }
              />
              <TableCell>
                <RemoveRowButton
                  label={t`Remover ponto`}
                  disabled={disabled}
                  onClick={() => onRemovePoint(channelIndex, index)}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableFrame>
    </div>
  )
}

function PointCell({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  return (
    <TableCell>
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="h-8 min-w-24 text-end font-mono tabular-nums pointer-coarse:h-11"
      />
    </TableCell>
  )
}

function PointOperatorCell({
  value,
  disabled,
  onChange,
}: {
  value: StandardMetrologyPointFormData['degreesOfFreedomOperator']
  disabled?: boolean
  onChange: (
    value: StandardMetrologyPointFormData['degreesOfFreedomOperator'],
  ) => void
}) {
  return (
    <TableCell>
      <NativeSelect
        value={value}
        onChange={(event) =>
          onChange(parseDegreesOfFreedomOperator(event.target.value))
        }
        disabled={disabled}
        className="h-8 min-w-20 pointer-coarse:h-11"
      >
        <NativeSelectOption value="exact">=</NativeSelectOption>
        <NativeSelectOption value="greater_than">{'>'}</NativeSelectOption>
        <NativeSelectOption value="infinity">{t`Infinito`}</NativeSelectOption>
      </NativeSelect>
    </TableCell>
  )
}
