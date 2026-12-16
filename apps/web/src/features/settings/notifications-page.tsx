import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationChannels,
  type NotificationType,
} from '@calibra-facil/schemas'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { toast } from '@calibra-facil/ui/toast-facade'

import { Switch } from '@calibra-facil/ui/switch'
import { SettingRow, SettingsCard } from '@calibra-facil/ui/setting-rows'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { cn } from '@calibra-facil/ui/utils'
import { calibraApi } from '@/utils/api'
import { useNotificationPreferencesData } from '@/features/settings/queries'
import { settingsKeys } from '@/features/settings/keys'

import {
  SettingsLoadError,
  SettingsPage,
  SettingsSection,
} from './settings-page'

interface NotificationSetting {
  id: NotificationType
  title: string
  description: string
  category: 'operational' | 'compliance' | 'quality'
}

const getNotificationSettings = (): NotificationSetting[] => [
  {
    id: 'JOB_SUBMITTED_FOR_REVIEW',
    title: t`Calibração submetida para revisão`,
    description: t`Quando uma calibração é enviada para aprovação`,
    category: 'operational',
  },
  {
    id: 'JOB_APPROVED',
    title: t`Calibração aprovada`,
    description: t`Quando sua calibração é aprovada`,
    category: 'operational',
  },
  {
    id: 'JOB_REJECTED',
    title: t`Calibração rejeitada`,
    description: t`Quando sua calibração é rejeitada`,
    category: 'operational',
  },
  {
    id: 'JOB_ASSIGNED',
    title: t`Calibração atribuída`,
    description: t`Quando uma calibração é atribuída a você`,
    category: 'operational',
  },
  {
    id: 'CERTIFICATE_ISSUED',
    title: t`Certificado emitido`,
    description: t`Quando o certificado de uma calibração sua é emitido`,
    category: 'operational',
  },
  {
    id: 'CERTIFICATE_AMENDED',
    title: t`Certificado retificado`,
    description: t`Quando um certificado é retificado`,
    category: 'operational',
  },
  {
    id: 'SERVICE_ORDER_QUOTE_APPROVED',
    title: t`Orçamento aprovado pelo cliente`,
    description: t`Quando um cliente aprova o orçamento de uma ordem de serviço`,
    category: 'operational',
  },
  {
    id: 'SERVICE_ORDER_QUOTE_REJECTED',
    title: t`Orçamento recusado pelo cliente`,
    description: t`Quando um cliente recusa o orçamento de uma ordem de serviço`,
    category: 'operational',
  },
  {
    id: 'CALIBRATION_REQUEST_SUBMITTED',
    title: t`Solicitação de calibração enviada`,
    description: t`Quando um cliente envia uma nova solicitação pelo portal`,
    category: 'operational',
  },
  {
    id: 'CALIBRATION_REQUEST_UNDER_REVIEW',
    title: t`Solicitação em análise`,
    description: t`Quando o laboratório começa a analisar uma solicitação`,
    category: 'operational',
  },
  {
    id: 'CALIBRATION_REQUEST_APPROVED',
    title: t`Solicitação aprovada`,
    description: t`Quando uma solicitação de calibração é aprovada`,
    category: 'operational',
  },
  {
    id: 'CALIBRATION_REQUEST_REJECTED',
    title: t`Solicitação recusada`,
    description: t`Quando uma solicitação de calibração é recusada`,
    category: 'operational',
  },
  {
    id: 'CALIBRATION_REQUEST_CONVERTED',
    title: t`Solicitação convertida em calibrações`,
    description: t`Quando uma solicitação vira calibrações (uma por item)`,
    category: 'operational',
  },
  {
    id: 'VISIT_SCHEDULED',
    title: t`Visita no local agendada`,
    description: t`Quando uma visita de calibração in loco é atribuída a você`,
    category: 'operational',
  },
  {
    id: 'VISIT_CONFIRMED',
    title: t`Visita no local confirmada`,
    description: t`Quando o laboratório confirma uma visita de calibração in loco`,
    category: 'operational',
  },
  {
    id: 'VISIT_RESCHEDULED',
    title: t`Visita no local reagendada`,
    description: t`Quando a data de uma visita de calibração in loco muda`,
    category: 'operational',
  },
  {
    id: 'VISIT_CANCELLED',
    title: t`Visita no local cancelada`,
    description: t`Quando uma visita de calibração in loco é cancelada`,
    category: 'operational',
  },
  {
    id: 'VISIT_REMINDER',
    title: t`Lembrete de visita no local`,
    description: t`Lembrete antes de uma visita de calibração in loco agendada`,
    category: 'operational',
  },
  {
    id: 'VISIT_CUSTOMER_CONFIRMED',
    title: t`Cliente confirmou presença`,
    description: t`Quando o cliente confirma pelo portal que receberá a visita in loco`,
    category: 'operational',
  },
  {
    id: 'VISIT_RESCHEDULE_REQUESTED',
    title: t`Cliente solicitou reagendamento`,
    description: t`Quando o cliente pede pelo portal para mudar a data de uma visita`,
    category: 'operational',
  },
  {
    id: 'ASSET_DUE_FOR_RECALIBRATION',
    title: t`Instrumento vencendo calibração`,
    description: t`Quando um instrumento do cliente está próximo da recalibração`,
    category: 'compliance',
  },
  {
    id: 'STANDARD_EXPIRING',
    title: t`Padrão de referência vencendo`,
    description: t`Quando um padrão de referência está próximo do vencimento`,
    category: 'compliance',
  },
  {
    id: 'STANDARD_EXPIRED',
    title: t`Padrão de referência vencido`,
    description: t`Quando um padrão de referência passa do vencimento`,
    category: 'compliance',
  },
  {
    id: 'JOB_OVERDUE',
    title: t`Calibração atrasada`,
    description: t`Quando uma calibração passa da data de entrega`,
    category: 'compliance',
  },
  {
    id: 'COMPETENCE_REQUESTED',
    title: t`Competência solicitada`,
    description: t`Quando uma nova solicitação de competência é criada`,
    category: 'compliance',
  },
  {
    id: 'COMPETENCE_APPROVED',
    title: t`Competência aprovada`,
    description: t`Quando uma competência é aprovada`,
    category: 'compliance',
  },
  {
    id: 'COMPETENCE_EXPIRING',
    title: t`Competência expirando`,
    description: t`Quando uma competência está próxima da expiração`,
    category: 'compliance',
  },
  {
    id: 'COMPETENCE_EXPIRED',
    title: t`Competência expirada`,
    description: t`Quando uma competência expira`,
    category: 'compliance',
  },
  {
    id: 'NC_CREATED',
    title: t`Não conformidade registrada`,
    description: t`Quando uma nova NC é registrada no sistema`,
    category: 'quality',
  },
  {
    id: 'NC_ESCALATED_TO_CAPA',
    title: t`NC escalada para CAPA`,
    description: t`Quando uma NC é escalada para ação corretiva`,
    category: 'quality',
  },
]

export function NotificationsSettingsPage() {
  const queryClient = useQueryClient()

  const {
    data: prefsData,
    isLoading,
    error: prefsError,
    refetch: refetchPrefs,
    isRefetching: isRefetchingPrefs,
  } = useNotificationPreferencesData()

  const updateMutation = useMutation({
    mutationFn: async ({
      savedMessage: _savedMessage,
      ...data
    }: {
      preferences?: Partial<Record<NotificationType, NotificationChannels>>
      emailEnabled?: boolean
      notifySelfActions?: boolean
      savedMessage: string
    }) => calibraApi.notifications.updatePreferences({ body: data }),
    onMutate: async (newData) => {
      await queryClient.cancelQueries({
        queryKey: settingsKeys.notificationPreferences,
      })

      const previousData = queryClient.getQueryData(
        settingsKeys.notificationPreferences,
      )

      queryClient.setQueryData(
        settingsKeys.notificationPreferences,
        (old: typeof prefsData) => {
          if (!old) return old
          return {
            ...old,
            ...(newData.emailEnabled !== undefined && {
              emailEnabled: newData.emailEnabled,
            }),
            ...(newData.preferences && {
              preferences: { ...old.preferences, ...newData.preferences },
            }),
          }
        },
      )

      return { previousData }
    },
    onError: (_err, _newData, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(
          settingsKeys.notificationPreferences,
          context.previousData,
        )
      }
      toast.error(t`Erro ao atualizar preferências`, {
        description: t`Nada foi alterado. Tente de novo.`,
      })
    },
    onSuccess: (_result, variables) => {
      toast.success(variables.savedMessage, {
        id: 'notification-preferences-saved',
      })
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: settingsKeys.notificationPreferences,
      })
    },
  })

  const preferences = prefsData?.preferences ?? DEFAULT_NOTIFICATION_PREFERENCES
  const emailEnabled = prefsData?.emailEnabled ?? true
  const notifySelfActions = prefsData?.notifySelfActions ?? false

  const togglePreference = (
    notificationType: NotificationType,
    channel: 'inApp' | 'email',
  ) => {
    const current = preferences[notificationType] ?? {
      inApp: true,
      email: true,
    }
    const updated = {
      ...current,
      [channel]: !current[channel],
    }
    const eventTitle =
      getNotificationSettings().find((item) => item.id === notificationType)
        ?.title ?? ''
    const savedMessage =
      channel === 'inApp'
        ? updated.inApp
          ? t`${eventTitle}: aviso no app ligado`
          : t`${eventTitle}: aviso no app desligado`
        : updated.email
          ? t`${eventTitle}: email ligado`
          : t`${eventTitle}: email desligado`

    updateMutation.mutate({
      preferences: {
        [notificationType]: updated,
      },
      savedMessage,
    })
  }

  const toggleGlobalEmail = () => {
    updateMutation.mutate({
      emailEnabled: !emailEnabled,
      savedMessage: emailEnabled
        ? t`Notificações por email desligadas`
        : t`Notificações por email ligadas`,
    })
  }

  const toggleSelfNotifications = () => {
    updateMutation.mutate({
      notifySelfActions: !notifySelfActions,
      savedMessage: notifySelfActions
        ? t`Avisos das suas próprias ações desligados`
        : t`Avisos das suas próprias ações ligados`,
    })
  }

  const notificationSettings = getNotificationSettings()
  const operationalSettings = notificationSettings.filter(
    (s) => s.category === 'operational',
  )
  const complianceSettings = notificationSettings.filter(
    (s) => s.category === 'compliance',
  )
  const qualitySettings = notificationSettings.filter(
    (s) => s.category === 'quality',
  )

  const groups = [
    { title: t`Operacionais`, items: operationalSettings },
    { title: t`Conformidade`, items: complianceSettings },
    { title: t`Qualidade`, items: qualitySettings },
  ]

  const pageProps = {
    title: t`Notificações`,
    description: t`Escolha o que avisa você e por onde. As mudanças valem na hora.`,
  }

  if (isLoading) {
    return (
      <SettingsPage {...pageProps}>
        <div className="flex flex-col gap-3" aria-busy="true">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      </SettingsPage>
    )
  }

  if (!prefsData) {
    return (
      <SettingsPage {...pageProps}>
        <SettingsLoadError
          error={prefsError}
          what={t`as preferências de notificação`}
          onRetry={() => void refetchPrefs()}
          retrying={isRefetchingPrefs}
        />
      </SettingsPage>
    )
  }

  return (
    <SettingsPage {...pageProps}>
      <div className="flex flex-col">
        <SettingsSection
          id="canais"
          title={t`Canais`}
          description={t`O que vale para todos os eventos abaixo.`}
        >
          <SettingsCard>
            <SettingRow
              inline
              id="global-email"
              htmlFor="global-email-switch"
              label={t`Receber notificações por email`}
              help={t`Desligado, nenhum email de notificação é enviado, nem os que você ativou por evento.`}
              control={
                <Switch
                  id="global-email-switch"
                  checked={emailEnabled}
                  onCheckedChange={toggleGlobalEmail}
                  disabled={updateMutation.isPending}
                />
              }
            />
            <SettingRow
              inline
              id="self-notifications"
              htmlFor="self-notifications-switch"
              label={t`Notificar minhas próprias ações`}
              help={t`Avisa você quando você mesmo atribui uma calibração a si.`}
              control={
                <Switch
                  id="self-notifications-switch"
                  checked={notifySelfActions}
                  onCheckedChange={toggleSelfNotifications}
                  disabled={updateMutation.isPending}
                />
              }
            />
          </SettingsCard>
        </SettingsSection>

        <SettingsSection
          id="por-evento"
          title={t`Por evento`}
          description={t`No app é o sino, no rodapé da barra lateral (no cabeçalho, no celular). Email só chega com o canal de email ligado.`}
        >
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <section
                key={group.title}
                aria-label={group.title}
                className="overflow-hidden rounded-xl border bg-card"
              >
                <div className={cn(MATRIX_ROW, 'bg-muted/50 py-2')}>
                  <h3 className="font-medium text-muted-foreground text-xs">
                    {group.title}
                    <span className="ms-1.5 tabular-nums">
                      · {group.items.length}
                    </span>
                  </h3>
                  <span className="text-center font-medium text-muted-foreground text-xs">
                    {t`No app`}
                  </span>
                  <span
                    className={cn(
                      'text-center font-medium text-muted-foreground text-xs',
                      !emailEnabled && 'opacity-64',
                    )}
                  >
                    {t`Email`}
                  </span>
                </div>
                <ul className="divide-y">
                  {group.items.map((setting) => {
                    const pref = preferences[setting.id] ?? {
                      inApp: true,
                      email: true,
                    }
                    const settingTitle = setting.title
                    return (
                      <li
                        key={setting.id}
                        className={cn(MATRIX_ROW, 'items-center py-2.5')}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-sm">{setting.title}</p>
                          <p className="text-muted-foreground text-xs">
                            {setting.description}
                          </p>
                        </div>
                        <div className="flex justify-center">
                          <Switch
                            aria-label={t`${settingTitle}: no app`}
                            checked={pref.inApp}
                            onCheckedChange={() =>
                              togglePreference(setting.id, 'inApp')
                            }
                            disabled={updateMutation.isPending}
                          />
                        </div>
                        <div className="flex justify-center">
                          <Switch
                            aria-label={t`${settingTitle}: email`}
                            checked={pref.email && emailEnabled}
                            onCheckedChange={() =>
                              togglePreference(setting.id, 'email')
                            }
                            disabled={!emailEnabled || updateMutation.isPending}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        </SettingsSection>
      </div>
    </SettingsPage>
  )
}

const MATRIX_ROW =
  'grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem] gap-3 px-4 @md:grid-cols-[minmax(0,1fr)_4.5rem_4.5rem]'
