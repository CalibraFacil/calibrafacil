import { plural, t } from '@lingui/core/macro'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import {
  ArrowLeftRightIcon,
  Building2Icon,
  FlaskConicalIcon,
  HandshakeIcon,
  MapPinIcon,
  PackageCheckIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  StoreIcon,
  TruckIcon,
  UserIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react'
import { ASSET_STATUS } from '@calibra-facil/schemas/machines'

import { buildAssetCalibrationStatus } from '@/features/assets/detail-model'
import type { ServiceOrderFormData } from '@/features/service-orders/forms'
import type { IntakeInstrument } from '@/features/service-orders/types'

type InstrumentStateKind =
  | 'in-lab'
  | 'suspended'
  | 'inactive'
  | 'overdue'
  | 'due-soon'
  | 'valid'
  | 'unscheduled'

export type InstrumentState = {
  kind: InstrumentStateKind
  text: string
  tone: SignalTone
}

export function instrumentState(
  instrument: Pick<
    IntakeInstrument,
    'status' | 'nextCalibrationDate' | 'customerSuspended' | 'openServiceOrder'
  >,
  now: Date = new Date(),
): InstrumentState {
  if (instrument.customerSuspended) {
    return { kind: 'suspended', text: t`cliente suspenso`, tone: 'critical' }
  }
  if (instrument.openServiceOrder) {
    const number = instrument.openServiceOrder.serviceOrderNumber
    return {
      kind: 'in-lab',
      text: t`no laboratório · ${number}`,
      tone: 'info',
    }
  }
  if (instrument.status !== 'ACTIVE') {
    const known = ASSET_STATUS.parse(instrument.status)
    return {
      kind: 'inactive',
      text: known ? ASSET_STATUS.label(known) : instrument.status,
      tone: 'neutral',
    }
  }
  const calibration = buildAssetCalibrationStatus(instrument, now)
  const days = calibration.daysUntilNext
  if (calibration.level === 'overdue' && days !== null) {
    const overdue = Math.abs(days)
    return {
      kind: 'overdue',
      text: t`vencida há ${plural(overdue, { 0: '0 dias', one: '# dia', other: '# dias' })}`,
      tone: 'critical',
    }
  }
  if (calibration.level === 'due_soon' && days !== null) {
    return {
      kind: 'due-soon',
      text:
        days === 0
          ? t`vence hoje`
          : t`vence em ${plural(days, { 0: '0 dias', one: '# dia', other: '# dias' })}`,
      tone: 'warning',
    }
  }
  if (calibration.level === 'valid') {
    return { kind: 'valid', text: t`em dia`, tone: 'ok' }
  }
  return {
    kind: 'unscheduled',
    text: t`sem calibração programada`,
    tone: 'neutral',
  }
}

export type InstrumentGroup = {
  customerId: number
  customerName: string
  items: IntakeInstrument[]
}

export function groupInstrumentsByCustomer(
  instruments: readonly IntakeInstrument[],
): InstrumentGroup[] {
  const groups = new Map<number, InstrumentGroup>()
  for (const instrument of instruments) {
    const group = groups.get(instrument.customerId) ?? {
      customerId: instrument.customerId,
      customerName: instrument.customerName,
      items: [],
    }
    group.items.push(instrument)
    groups.set(instrument.customerId, group)
  }
  return [...groups.values()]
}

export function preferCustomer(
  groups: readonly InstrumentGroup[],
  customerId: number | null,
): InstrumentGroup[] {
  if (customerId === null) return [...groups]
  return [
    ...groups.filter((group) => group.customerId === customerId),
    ...groups.filter((group) => group.customerId !== customerId),
  ]
}

type Option<TValue extends string> = {
  value: TValue
  label: string
  detail?: string
  icon: LucideIcon
}

export type ServiceLocation = 'lab' | 'field'

export function serviceLocationOptions(): Option<ServiceLocation>[] {
  return [
    { value: 'lab', label: t`No laboratório`, icon: FlaskConicalIcon },
    {
      value: 'field',
      label: t`No cliente`,
      detail: t`O técnico atende no endereço do cliente`,
      icon: MapPinIcon,
    },
  ]
}

export function intakeTypeOptions(): Option<
  ServiceOrderFormData['intakeType']
>[] {
  return [
    { value: 'counter', label: t`Balcão`, icon: StoreIcon },
    { value: 'carrier', label: t`Transportadora`, icon: TruckIcon },
    { value: 'third_party', label: t`Portador terceiro`, icon: UserIcon },
    { value: 'internal', label: t`Interna`, icon: Building2Icon },
    {
      value: 'warranty_return',
      label: t`Retorno em garantia`,
      icon: RotateCcwIcon,
    },
  ]
}

export function deliveryMethodOptions(): Option<
  ServiceOrderFormData['deliveryMethod']
>[] {
  return [
    {
      value: 'pickup_at_lab',
      label: t`Retirada no laboratório`,
      icon: PackageCheckIcon,
    },
    { value: 'ship_to_client', label: t`Envio ao cliente`, icon: TruckIcon },
    {
      value: 'third_party_pickup',
      label: t`Retirada por terceiro`,
      icon: ArrowLeftRightIcon,
    },
  ]
}

export function priorityOptions(): Option<ServiceOrderFormData['priority']>[] {
  return [
    { value: 'normal', label: t`Normal`, icon: ZapIcon },
    { value: 'urgent', label: t`Urgente`, icon: ZapIcon },
    { value: 'contract', label: t`Contrato`, icon: HandshakeIcon },
    { value: 'warranty', label: t`Garantia`, icon: ShieldCheckIcon },
  ]
}

export function priorityTone(
  priority: ServiceOrderFormData['priority'],
): SignalTone | undefined {
  return priority === 'urgent' ? 'warning' : undefined
}

export function optionLabel<TValue extends string>(
  options: readonly Option<TValue>[],
  value: TValue,
): string {
  return options.find((option) => option.value === value)?.label ?? value
}

export function optionIcon<TValue extends string>(
  options: readonly Option<TValue>[],
  value: TValue,
): LucideIcon | undefined {
  return options.find((option) => option.value === value)?.icon
}
