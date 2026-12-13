import { t } from '@lingui/core/macro'
import { useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  labAuthClient,
  useActiveOrganization,
  useListOrganizations,
} from '@calibra-facil/auth/client'
import { translateAuthErrorMessage } from '@calibra-facil/auth/error-messages'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { AuthShell } from '@/components/auth-shell'
import { Button } from '@calibra-facil/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@calibra-facil/ui/card'
import { Building2Icon, TriangleAlertIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Field, FieldGroup, FieldLabel } from '@calibra-facil/ui/field'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Input } from '@calibra-facil/ui/input'
import { MaskedInput } from '@/components/ui/masked-input'
import { setStoredDashboardOrganizationId } from '@/lib/dashboard-scope-storage'
import { brazilPhoneMask, cnpjMask } from '@/lib/input-masks'
import { switchActiveOrganization } from '@/lib/switch-scope'
import { calibraApi } from '@/utils/api'

export function OrganizationOnboardingPage({
  redirectTo,
}: {
  redirectTo?: string
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: organizations, isPending: isLoadingOrganizations } =
    useListOrganizations()
  const { data: activeOrganization, isPending: isLoadingActiveOrganization } =
    useActiveOrganization()

  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const labOrganizations = useMemo(
    () => (organizations ?? []).filter((org) => org.type !== 'CLIENT'),
    [organizations],
  )
  const activeLabOrganization =
    activeOrganization && activeOrganization.type !== 'CLIENT'
      ? activeOrganization
      : null
  const labOrganization =
    activeLabOrganization ??
    (labOrganizations.length === 1 ? labOrganizations[0] : null)
  const isPending = isLoadingOrganizations || isLoadingActiveOrganization

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!labOrganization) return

    const formData = new FormData(event.currentTarget)
    setError(null)
    setIsSubmitting(true)

    try {
      const activeResult = await switchActiveOrganization(
        queryClient,
        labOrganization.id,
      )

      if (activeResult.error) {
        setError(
          translateUiText(
            translateAuthErrorMessage(
              activeResult.error.message,
              t`Falha ao ativar laboratório`,
            ),
          ),
        )
        return
      }

      await calibraApi.organizationProfile.update({
        body: {
          cnpj: optionalFormText(formData.get('cnpj')),
          phone: optionalFormText(formData.get('phone')),
          email: optionalFormText(formData.get('email')),
        },
      })
      labAuthClient.$store.notify('$activeOrgSignal')

      setStoredDashboardOrganizationId(labOrganization.id)

      navigate({ to: redirectTo || '/dashboard' })
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t`Falha ao concluir onboarding`,
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthShell>
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle role="heading" aria-level={1} className="text-lg">
            {t`Complete o laboratório`}
          </CardTitle>
          <CardDescription>
            {t`O laboratório já foi criado pela equipe CalibraFácil e vinculado à sua conta. Confira os contatos para concluir.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isPending ? (
            <div className="flex flex-col gap-4" aria-busy="true">
              <Skeleton className="h-16 rounded-xl" />
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
            </div>
          ) : !labOrganization ? (
            <div className="flex flex-col gap-4">
              <Alert variant="warning">
                <TriangleAlertIcon />
                <AlertTitle>{t`Conta ainda sem laboratório`}</AlertTitle>
                <AlertDescription>
                  {t`Peça ao responsável pelo provisionamento para concluir a criação da organização e enviar o link de setup.`}
                </AlertDescription>
              </Alert>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate({ to: '/sign-in' })}
              >
                {t`Voltar para login`}
              </Button>
            </div>
          ) : (
            <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
              <FieldGroup>
                {error ? (
                  <Alert variant="error">
                    <TriangleAlertIcon />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                ) : null}

                <div className="flex items-center gap-3 rounded-xl border bg-muted/30 px-3.5 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground">
                    <Building2Icon className="size-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {labOrganization.name}
                    </p>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {labOrganization.slug}
                    </p>
                  </div>
                </div>

                <Field>
                  <FieldLabel htmlFor="org-email">
                    {t`Email do laboratório`}
                  </FieldLabel>
                  <Input
                    id="org-email"
                    name="email"
                    type="email"
                    defaultValue={labOrganization.email ?? ''}
                    placeholder={t`contato@laboratorio.com`}
                  />
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="org-phone">{t`Telefone`}</FieldLabel>
                    <MaskedInput
                      id="org-phone"
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      maskOptions={brazilPhoneMask}
                      defaultValue={labOrganization.phone ?? ''}
                      placeholder="(11) 99999-9999"
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="org-cnpj">CNPJ</FieldLabel>
                    <MaskedInput
                      id="org-cnpj"
                      name="cnpj"
                      maskOptions={cnpjMask}
                      defaultValue={labOrganization.cnpj ?? ''}
                      placeholder="00.000.000/0001-00"
                    />
                  </Field>
                </div>
                <p className="text-sm text-muted-foreground text-pretty">
                  {t`Endereço, acreditação e responsável técnico ficam em Configurações; o CNPJ preenche esses campos por lá.`}
                </p>

                <Button type="submit" size="lg" loading={isSubmitting}>
                  {t`Concluir e abrir o painel`}
                </Button>
              </FieldGroup>
            </form>
          )}
        </CardContent>
      </Card>
    </AuthShell>
  )
}

function optionalFormText(value: FormDataEntryValue | null) {
  return typeof value === 'string' ? value.trim() || undefined : undefined
}
