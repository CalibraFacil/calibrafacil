import { t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { CircleAlertIcon, RefreshCwIcon } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { FormSection } from '@calibra-facil/ui/form-section'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldError, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Textarea } from '@calibra-facil/ui/textarea'
import { calibraApi } from '@/utils/api'
import { StandardFormSections } from '@/features/standards/components/standard-form-sections'
import { StandardStatusBadge } from '@/features/standards/components/columns'
import { StandardCertificateDocumentPanel } from '@/features/standards/components/standard-certificate-document-panel'
import {
  createStandardFormData,
  createStandardRenewFormData,
  parseStandardEditForm,
  parseStandardRenewForm,
  type StandardFormData,
  type StandardFormField,
  type StandardRenewFormData,
  type StandardRenewFormField,
} from '@/features/standards/forms'
import { useStandardDetailData } from '@/features/standards/queries'
import type { StandardDetail } from '@/features/standards/types'
import type {
  RenewCertificateInput,
  UpdateReferenceStandardInput,
} from '@calibra-facil/schemas'
import { standardKeys } from '@/features/standards/keys'

export function EditStandardPage({
  id,
  startRenewing = false,
}: {
  id: string
  /** Opens the renewal dialog on arrival (the "Renovar certificado" links). */
  startRenewing?: boolean
}) {
  const { data: standard, isLoading } = useStandardDetailData(id)

  if (isLoading) {
    return (
      <PageContainer aria-busy="true">
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-8 w-52" />
        </div>
        <Skeleton className="h-96 w-full rounded-2xl" />
      </PageContainer>
    )
  }

  if (!standard) {
    return (
      <PageContainer>
        <Alert variant="error">
          <CircleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar o padrão`}</AlertTitle>
          <AlertDescription>
            <p>{t`Ele pode ter sido removido ou a conexão falhou.`}</p>
            <div>
              <Button
                variant="outline"
                size="sm"
                render={<Link to="/dashboard/standards" />}
              >
                {t`Voltar para os padrões`}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }

  return (
    <EditStandardForm
      key={standard.id}
      standard={standard}
      routeId={id}
      startRenewing={startRenewing}
    />
  )
}

function EditStandardForm({
  standard,
  routeId,
  startRenewing,
}: {
  standard: StandardDetail
  routeId: string
  startRenewing: boolean
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [formData, setFormData] = useState<StandardFormData>(
    createStandardFormData(standard),
  )
  const [errors, setErrors] = useState<
    Partial<Record<StandardFormField, string>>
  >({})
  const [showRenewDialog, setShowRenewDialog] = useState(startRenewing)
  const [renewFormData, setRenewFormData] =
    useState<StandardRenewFormData | null>(() =>
      startRenewing
        ? createStandardRenewFormData(createStandardFormData(standard))
        : null,
    )
  const [renewErrors, setRenewErrors] = useState<
    Partial<Record<StandardRenewFormField, string>>
  >({})

  const updateMutation = useMutation({
    mutationFn: async (data: UpdateReferenceStandardInput) =>
      calibraApi.standards.update({
        params: { id: standard.id },
        body: data,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: standardKeys.all })
      toast.success(t`Padrão atualizado com sucesso.`)
      // Back to the record the back link points at, not to the list.
      navigate({ to: '/dashboard/standards/$id', params: { id: routeId } })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const renewMutation = useMutation({
    mutationFn: async (payload: RenewCertificateInput) =>
      calibraApi.standards.renew({
        params: { id: standard.id },
        body: payload,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: standardKeys.all })
      toast.success(t`Certificado renovado com sucesso.`)
      setShowRenewDialog(false)
      navigate({ to: '/dashboard/standards/$id', params: { id: routeId } })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const isSaving = updateMutation.isPending

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()

    const parsed = parseStandardEditForm(formData)
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.fieldErrors.map((error) => [error.field, error.message]),
        ),
      )
      toast.error(parsed.message)
      return
    }

    setErrors({})
    updateMutation.mutate(parsed.data)
  }

  // Closing the dialog also drops `?renew`, so a refresh does not reopen it.
  const closeRenewDialog = () => {
    setShowRenewDialog(false)
    if (startRenewing) {
      void navigate({
        to: '/dashboard/standards/$id/edit',
        params: { id: routeId },
        search: {},
        replace: true,
      })
    }
  }

  const openRenewDialog = () => {
    setRenewFormData(createStandardRenewFormData(formData))
    setRenewErrors({})
    setShowRenewDialog(true)
  }

  const handleRenewSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!renewFormData) return

    const parsed = parseStandardRenewForm(renewFormData)
    if (!parsed.success) {
      setRenewErrors(
        Object.fromEntries(
          parsed.fieldErrors.map((error) => [error.field, error.message]),
        ),
      )
      toast.error(parsed.message)
      return
    }

    setRenewErrors({})
    renewMutation.mutate(parsed.data)
  }

  const serialNumber = standard.serialNumber
  const certificateNumber = standard.certificateNumber

  return (
    <PageContainer>
      <PageHeader
        back={{
          // The link goes to the standard, so it carries the standard's name.
          label: standard.name,
          render: (
            <Link to="/dashboard/standards/$id" params={{ id: routeId }} />
          ),
        }}
        title={t`Editar padrão`}
        titleAdornment={<StandardStatusBadge status={standard.status} />}
        description={t`Nº de série ${serialNumber} · certificado ${certificateNumber}`}
        actions={[
          {
            label: t`Renovar certificado`,
            icon: RefreshCwIcon,
            onClick: openRenewDialog,
          },
        ]}
      />

      <form onSubmit={handleSubmit} className="flex flex-col">
        <FormSection
          title={t`Certificado em arquivo`}
          description={t`O PDF do certificado de calibração fica guardado com o padrão.`}
          disabled={isSaving}
        >
          <StandardCertificateDocumentPanel standard={standard} prominent />
        </FormSection>

        <StandardFormSections
          formData={formData}
          errors={errors}
          disabled={isSaving}
          onChange={(nextData) => {
            setFormData(nextData)
            setErrors({})
          }}
        />

        <FormActions
          onCancel={() => navigate({ to: '/dashboard/standards' })}
          submitLabel={t`Salvar alterações`}
          pending={isSaving}
          status={t`As alterações são registradas no histórico do padrão.`}
        />
      </form>

      <Dialog
        open={showRenewDialog}
        onOpenChange={(open) =>
          open ? setShowRenewDialog(true) : closeRenewDialog()
        }
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t`Renovar certificado`}</DialogTitle>
            <DialogDescription>
              {t`Registre os dados da nova calibração. Os valores metrológicos atuais do formulário serão preservados na renovação.`}
            </DialogDescription>
          </DialogHeader>

          {renewFormData && (
            <form onSubmit={handleRenewSubmit} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Field>
                  <FieldLabel>{t`Novo certificado *`}</FieldLabel>
                  <Input
                    value={renewFormData.certificateNumber}
                    onChange={(event) =>
                      setRenewFormData((prev) =>
                        prev
                          ? { ...prev, certificateNumber: event.target.value }
                          : null,
                      )
                    }
                    disabled={renewMutation.isPending}
                  />
                  {renewErrors.certificateNumber && (
                    <FieldError>{renewErrors.certificateNumber}</FieldError>
                  )}
                </Field>
                <Field>
                  <FieldLabel>{t`Calibrado por`}</FieldLabel>
                  <Input
                    value={renewFormData.calibratedBy}
                    onChange={(event) =>
                      setRenewFormData((prev) =>
                        prev
                          ? { ...prev, calibratedBy: event.target.value }
                          : null,
                      )
                    }
                    disabled={renewMutation.isPending}
                  />
                </Field>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <Field>
                  <FieldLabel>{t`Nova data de calibração *`}</FieldLabel>
                  <Input
                    type="date"
                    value={renewFormData.calibrationDate}
                    onChange={(event) =>
                      setRenewFormData((prev) =>
                        prev
                          ? { ...prev, calibrationDate: event.target.value }
                          : null,
                      )
                    }
                    disabled={renewMutation.isPending}
                  />
                  {renewErrors.calibrationDate && (
                    <FieldError>{renewErrors.calibrationDate}</FieldError>
                  )}
                </Field>
                <Field>
                  <FieldLabel>{t`Nova próxima calibração *`}</FieldLabel>
                  <Input
                    type="date"
                    value={renewFormData.nextCalibrationDate}
                    onChange={(event) =>
                      setRenewFormData((prev) =>
                        prev
                          ? {
                              ...prev,
                              nextCalibrationDate: event.target.value,
                            }
                          : null,
                      )
                    }
                    disabled={renewMutation.isPending}
                  />
                  {renewErrors.nextCalibrationDate && (
                    <FieldError>{renewErrors.nextCalibrationDate}</FieldError>
                  )}
                </Field>
              </div>

              <Field>
                <FieldLabel>{t`Motivo da renovação *`}</FieldLabel>
                <Textarea
                  value={renewFormData.reason}
                  onChange={(event) =>
                    setRenewFormData((prev) =>
                      prev ? { ...prev, reason: event.target.value } : null,
                    )
                  }
                  disabled={renewMutation.isPending}
                />
                {renewErrors.reason && (
                  <FieldError>{renewErrors.reason}</FieldError>
                )}
              </Field>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeRenewDialog}
                  disabled={renewMutation.isPending}
                >
                  {t`Cancelar`}
                </Button>
                <Button type="submit" disabled={renewMutation.isPending}>
                  {renewMutation.isPending ? t`Renovando...` : t`Renovar`}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  )
}
