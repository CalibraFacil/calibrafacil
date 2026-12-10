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
      title="Local da calibração"
      status={
        calibrationLocation.addressText.trim() ? (
          <Badge variant="secondary">Registrado</Badge>
        ) : null
      }
      description="No cliente, no laboratório ou em outro local. O endereço é congelado no certificado."
      contentClassName="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]"
    >
      <Field>
        <FieldLabel>Tipo</FieldLabel>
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
          <SelectTrigger aria-label="Local da calibração" className="w-full">
            <span>
              {calibrationLocation.type === 'customer_site'
                ? 'No cliente'
                : calibrationLocation.type === 'lab'
                  ? 'No laboratório'
                  : 'Outro'}
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="customer_site">No cliente</SelectItem>
            <SelectItem value="lab">No laboratório</SelectItem>
            <SelectItem value="other">Outro</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel>Endereço/local</FieldLabel>
        <Input
          value={calibrationLocation.addressText}
          onChange={(event) =>
            setCalibrationLocation((current) => ({
              ...current,
              addressText: event.target.value,
            }))
          }
          placeholder="Endereço ou descrição do local"
        />
      </Field>
    </ExecuteSection>
  )
}
