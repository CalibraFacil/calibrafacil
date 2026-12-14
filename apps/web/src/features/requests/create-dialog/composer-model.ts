import { t } from '@lingui/core/macro'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import {
  Building2Icon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  TruckIcon,
  type LucideIcon,
} from 'lucide-react'
import type { LabCalibrationRequestChannel } from '@calibra-facil/schemas/machines'

import { buildAssetCalibrationStatus } from '@/features/assets/detail-model'
import type { LabRequestDeliveryMethod } from '@/features/requests/forms'

export type ComposerInstrument = {
  id: number
  name: string
  tag: string
  status: string
  nextCalibrationDate: string | null
}

export type ComposerDue = { text: string; tone: SignalTone; due: boolean }

export function composerDue(
  instrument: ComposerInstrument,
  now: Date = new Date(),
): ComposerDue {
  const calibration = buildAssetCalibrationStatus(instrument, now)
  if (calibration.level === 'overdue') {
    return { text: t`Vencida`, tone: 'critical', due: true }
  }
  if (calibration.level === 'due_soon') {
    return { text: t`Vence em breve`, tone: 'warning', due: true }
  }
  if (calibration.level === 'valid') {
    return { text: t`Em dia`, tone: 'ok', due: false }
  }
  return { text: t`Sem data`, tone: 'neutral', due: false }
}

export function splitByDue<TInstrument extends ComposerInstrument>(
  instruments: readonly TInstrument[],
  now: Date = new Date(),
): { due: TInstrument[]; current: TInstrument[] } {
  const due: TInstrument[] = []
  const current: TInstrument[] = []
  for (const instrument of instruments) {
    if (composerDue(instrument, now).due) due.push(instrument)
    else current.push(instrument)
  }
  return { due, current }
}

type Option<TValue extends string> = {
  value: TValue
  label: string
  detail?: string
  icon: LucideIcon
}

export function channelOptions(): Option<LabCalibrationRequestChannel>[] {
  return [
    { value: 'phone', label: t`Por telefone`, icon: PhoneIcon },
    { value: 'email', label: t`Por e-mail`, icon: MailIcon },
  ]
}

export function requestDeliveryOptions(): Option<LabRequestDeliveryMethod>[] {
  return [
    {
      value: 'dropoff',
      label: t`Cliente leva ao laboratório`,
      icon: Building2Icon,
    },
    { value: 'carrier', label: t`Transportadora`, icon: TruckIcon },
    {
      value: 'onsite',
      label: t`No local do cliente`,
      icon: MapPinIcon,
    },
  ]
}
