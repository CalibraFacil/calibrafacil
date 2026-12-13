import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { formatAddressLine } from '@calibra-facil/shared/address'
import { Badge } from '@calibra-facil/ui/badge'
import { Input } from '@calibra-facil/ui/input'
import { Field, FieldLabel } from '@calibra-facil/ui/field'
import { ExecuteSection } from './execute-section'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import {
  formatLabAddress,
  type CalibrationLocationSnapshot,
  type JobData,
} from '@/features/jobs/execution'
import type { Dispatch, SetStateAction } from 'react'
import { toCalibrationLocationType } from '../execute-page-helpers'

export function ExecuteLocationCard({
  open,
  onOpenChange,
  step,
  complete,
  job,
  calibrationLocation,
  setCalibrationLocation,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  step?: number
  complete?: boolean
  job: JobData
  calibrationLocation: CalibrationLocationSnapshot
  setCalibrationLocation: Dispatch<SetStateAction<CalibrationLocationSnapshot>>
}) {
  return (
    <ExecuteSection
      step={step}
      complete={complete}
      open={open}
      onOpenChange={onOpenChange}
      title={t`Local da calibração`}
      status={
        calibrationLocation.addressText.trim() ? (
          <Badge variant="secondary">
            <Trans>Registrado</Trans>
          </Badge>
        ) : null
      }
      description={t`No cliente, no laboratório ou em outro local. O endereço é congelado no certificado.`}
      contentClassName="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]"
    >
      <Field>
        <FieldLabel>
          <Trans>Tipo</Trans>
        </FieldLabel>
        <Select
          value={calibrationLocation.type}
          onValueChange={(value) => {
            const type = toCalibrationLocationType(value)
            const customerAddress = formatAddressLine(job.customerAddress)
            const labAddress = formatLabAddress(job)
            setCalibrationLocation((current) => ({
              ...current,
              type,
              addressText:
                type === 'customer_site'
                  ? customerAddress
                  : type === 'lab'
                    ? labAddress
                    : '',
            }))
          }}
        >
          <SelectTrigger aria-label={t`Local da calibração`} className="w-full">
            <span>
              {calibrationLocation.type === 'customer_site'
                ? t`No cliente`
                : calibrationLocation.type === 'lab'
                  ? t`No laboratório`
                  : t`Outro`}
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="customer_site">
              <Trans>No cliente</Trans>
            </SelectItem>
            <SelectItem value="lab">
              <Trans>No laboratório</Trans>
            </SelectItem>
            <SelectItem value="other">
              <Trans>Outro</Trans>
            </SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel>
          <Trans>Endereço/local</Trans>
        </FieldLabel>
        <Input
          value={calibrationLocation.addressText}
          onChange={(event) =>
            setCalibrationLocation((current) => ({
              ...current,
              addressText: event.target.value,
            }))
          }
          placeholder={t`Endereço ou descrição do local`}
        />
      </Field>
    </ExecuteSection>
  )
}
