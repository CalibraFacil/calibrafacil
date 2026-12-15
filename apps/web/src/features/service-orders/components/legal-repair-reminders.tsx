import { t } from '@lingui/core/macro'
import { ClipboardCheckIcon, ScaleIcon } from 'lucide-react'
import { labCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  legalRepairReminders,
  type LegalRepairReminder,
} from '@calibra-facil/shared/legal-reminders'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'

import { useLegalMetrologyAuthorizationsData } from '@/features/settings/queries'
import { useLabCountry } from '@/hooks/use-lab-country'
import { useOperationAvailability } from '@/runtime/use-operation-availability'

function ReminderNotice({ reminder }: { reminder: LegalRepairReminder }) {
  const since = formatInstant(reminder.since, 'date-time')
  if (reminder.kind === 'reverify_after_repair') {
    return (
      <Alert variant="warning">
        <ScaleIcon aria-hidden />
        <AlertTitle>{t`Peça a nova verificação agora`}</AlertTitle>
        <AlertDescription>
          {t`O instrumento foi reparado em ${since} sob a autorização de reparador. Ele só continua em uso se a nova verificação for pedida já e a autoridade for informada do reparo.`}
        </AlertDescription>
      </Alert>
    )
  }
  const due = reminder.dueAt ? formatInstant(reminder.dueAt, 'date-time') : ''
  return (
    <Alert variant={reminder.overdue ? 'error' : 'warning'}>
      <ClipboardCheckIcon aria-hidden />
      <AlertTitle>
        {reminder.overdue
          ? t`O relatório de recolocação em serviço venceu em ${due}`
          : t`Envie o relatório de recolocação em serviço até ${due}`}
      </AlertTitle>
      <AlertDescription>
        {t`Como agência registrada, o laboratório envia o relatório ao órgão de pesos e medidas em até 24 horas depois de recolocar o instrumento em serviço, com a etiqueta de rejeição removida, e entrega uma cópia ao dono.`}
      </AlertDescription>
    </Alert>
  )
}

export function LegalRepairReminders({
  assetIsLegal,
  repairFinishedAt,
}: {
  assetIsLegal: boolean
  repairFinishedAt: string | null | undefined
}) {
  const { isModuleEnabled } = useLabCountry()
  const availability = useOperationAvailability(
    'legalMetrologyAuthorizations',
    'list',
  )
  const wanted =
    assetIsLegal &&
    Boolean(repairFinishedAt) &&
    !isModuleEnabled('inmetro') &&
    availability.available
  const authorizations = useLegalMetrologyAuthorizationsData(wanted)
  if (!wanted || !authorizations.data) return null
  const now = new Date()
  const reminders = legalRepairReminders({
    authorizations: authorizations.data,
    assetIsLegal,
    repairFinishedAt: repairFinishedAt ?? null,
    now,
    today: labCalendarDayKey(now),
  })
  if (reminders.length === 0) return null
  return (
    <div className="flex flex-col gap-3">
      {reminders.map((reminder) => (
        <ReminderNotice key={reminder.kind} reminder={reminder} />
      ))}
    </div>
  )
}
