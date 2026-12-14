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
import { ArrowLeftIcon, ArrowRightIcon, TriangleAlertIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Field, FieldGroup, FieldLabel } from '@calibra-facil/ui/field'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Input } from '@calibra-facil/ui/input'
import { cn } from '@calibra-facil/ui/utils'
import { MaskedInput } from '@/components/ui/masked-input'
import { readOrganizationCountry } from '@/hooks/use-lab-country'
import { setStoredDashboardOrganizationId } from '@/lib/dashboard-scope-storage'
import { brazilPhoneMask } from '@/lib/input-masks'
import { switchActiveOrganization } from '@/lib/switch-scope'
import { countryDisplayName } from '@/shared/country/country-options'
import { IdentifiersList } from '@/shared/country/identifiers-list'
import type { IdentifierDraft } from '@/shared/country/identifiers-model'
import { calibraApi } from '@/utils/api'

import { CountryStep } from './country-step'
import {
  ONBOARDING_STEPS,
  buildOnboardingPayload,
  currencyToSet,
  initialOnboardingCountry,
  onboardingIdentifiers,
  regionalSummary,
  type OnboardingStepId,
} from './onboarding-model'

type LabOrganization = {
  id: string
  name: string
  cnpj?: string | null
  email?: string | null
  phone?: string | null
}

function browserLanguages(): readonly string[] {
  return typeof navigator === 'undefined' ? [] : navigator.languages
}

function browserTimeZone(): string | null {
  try {
    // oxlint-disable-next-line calibra/no-raw-locale-formatting
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return null
  }
}

export function OrganizationOnboardingPage({
  redirectTo,
}: {
  redirectTo?: string
}) {
  const navigate = useNavigate()
  const { data: organizations, isPending: isLoadingOrganizations } =
    useListOrganizations()
  const { data: activeOrganization, isPending: isLoadingActiveOrganization } =
    useActiveOrganization()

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

  return (
    <AuthShell>
      <div className="flex w-full max-w-4xl flex-col gap-6">
        {isPending ? (
          <div className="flex flex-col gap-4" aria-busy="true">
            <Skeleton className="h-8 w-80" />
            <Skeleton className="h-96 rounded-xl" />
          </div>
        ) : !labOrganization ? (
          <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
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
          <OnboardingFlow
            key={labOrganization.id}
            organization={labOrganization}
            onDone={() => navigate({ to: redirectTo || '/dashboard' })}
          />
        )}
      </div>
    </AuthShell>
  )
}

function StepIndicator({ step }: { step: OnboardingStepId }) {
  const index = ONBOARDING_STEPS.indexOf(step)
  const current = index + 1
  const total = ONBOARDING_STEPS.length
  const name =
    step === 'country'
      ? t`Seu laboratório`
      : step === 'identity'
        ? t`Identidade legal`
        : t`Contatos`
  return (
    <p
      className="flex items-center gap-2 text-sm"
      data-testid="onboarding-step"
      data-step={step}
    >
      <span className="flex items-center gap-1" aria-hidden>
        {ONBOARDING_STEPS.map((candidate, position) => (
          <span
            key={candidate}
            className={cn(
              'size-1.5 rounded-full',
              position <= index ? 'bg-foreground' : 'bg-muted-foreground/30',
            )}
          />
        ))}
      </span>
      <span>{t`Etapa ${current} de ${total}`}</span>
      <span className="text-muted-foreground">· {name}</span>
    </p>
  )
}

function OnboardingFlow({
  organization,
  onDone,
}: {
  organization: LabOrganization
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [initial] = useState(() =>
    initialOnboardingCountry({
      organizationCountry: readOrganizationCountry(organization).country,
      languages: browserLanguages(),
    }),
  )
  const [step, setStep] = useState<OnboardingStepId>('country')
  const [country, setCountry] = useState(initial.country)
  const [timeZone, setTimeZone] = useState(
    () => regionalSummary(initial.country, browserTimeZone()).timeZone,
  )
  const [name, setName] = useState(organization.name)
  const [identifiers, setIdentifiers] = useState<IdentifierDraft[]>(() =>
    onboardingIdentifiers(initial.country, organization.cnpj ?? null),
  )
  const [email, setEmail] = useState(organization.email ?? '')
  const [phone, setPhone] = useState(organization.phone ?? '')
  const [error, setError] = useState<string | null>(null)
  const [blocked, setBlocked] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const countryName = countryDisplayName(country)
  const brazilian = country === 'BR'

  const changeCountry = (next: string) => {
    setCountry(next)
    setTimeZone(regionalSummary(next, browserTimeZone()).timeZone)
    setIdentifiers(onboardingIdentifiers(next, organization.cnpj ?? null))
    setBlocked(false)
  }

  const payload = buildOnboardingPayload({
    country,
    timeZone,
    identifiers,
    email,
    phone,
  })

  const goNext = () => {
    if (step === 'country') setStep('identity')
    else if (step === 'identity') {
      if (!payload.ok) {
        setBlocked(true)
        return
      }
      setStep('contacts')
    }
  }

  const goBack = () => {
    if (step === 'contacts') setStep('identity')
    else if (step === 'identity') setStep('country')
  }

  async function submit() {
    if (!payload.ok) {
      setStep('identity')
      setBlocked(true)
      return
    }
    setError(null)
    setIsSubmitting(true)
    try {
      const activeResult = await switchActiveOrganization(
        queryClient,
        organization.id,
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

      await calibraApi.organizationProfile.update({ body: payload.body })

      const currentCurrency = await calibraApi.finance
        .getLabCurrency()
        .then((result) => result.currency)
        .catch(() => null)
      const currency = currencyToSet(country, currentCurrency)
      if (currency) {
        await calibraApi.finance.updateLabCurrency({ body: { currency } })
      }

      const trimmedName = name.trim()
      if (trimmedName && trimmedName !== organization.name) {
        const result = await labAuthClient.organization.update({
          data: { name: trimmedName },
        })
        if (result.error) {
          throw new Error(
            translateAuthErrorMessage(
              result.error.message,
              t`Falha ao atualizar organização`,
            ),
          )
        }
      }

      labAuthClient.$store.notify('$activeOrgSignal')
      setStoredDashboardOrganizationId(organization.id)
      onDone()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t`Falha ao concluir onboarding`,
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (step === 'contacts') void submit()
        else goNext()
      }}
    >
      <div className="flex flex-col gap-2">
        <StepIndicator step={step} />
        <h1 className="font-semibold text-xl">
          {step === 'country'
            ? t`Onde fica o seu laboratório?`
            : step === 'identity'
              ? t`Identidade legal do laboratório`
              : t`Como os clientes falam com o laboratório`}
        </h1>
        <p className="text-pretty text-muted-foreground text-sm">
          {step === 'country'
            ? t`Isso define seus identificadores fiscais, o formato do endereço, a moeda, o papel e os módulos que você vê. Os padrões regionais podem mudar depois.`
            : step === 'identity'
              ? t`O nome e o identificador principal em ${countryName}. Os demais números ficam em Configurações.`
              : t`Endereço, acreditação e responsável técnico ficam em Configurações.`}
        </p>
      </div>

      {error ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {step === 'country' ? (
        <CountryStep
          country={country}
          suggested={initial.fromBrowser ? initial.country : null}
          onCountryChange={changeCountry}
          timeZone={timeZone}
          onTimeZoneChange={setTimeZone}
        />
      ) : step === 'identity' ? (
        <section className="flex flex-col gap-5 rounded-xl border bg-card p-5">
          <Field>
            <FieldLabel htmlFor="org-name">{t`Razão social`}</FieldLabel>
            <Input
              id="org-name"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="organization"
            />
          </Field>
          <div className="flex flex-col gap-2">
            <span className="font-medium text-sm">{t`Identificador`}</span>
            <IdentifiersList
              idPrefix="onboarding-identifier"
              country={country}
              partyKind="lab"
              owner="lab"
              drafts={identifiers}
              onChange={(next) => {
                setBlocked(false)
                setIdentifiers(next)
              }}
            />
            {blocked ? (
              <p className="text-destructive-foreground text-sm" role="alert">
                {t`Corrija o identificador antes de continuar.`}
              </p>
            ) : null}
          </div>
        </section>
      ) : (
        <section className="rounded-xl border bg-card p-5">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="org-email">
                {t`Email do laboratório`}
              </FieldLabel>
              <Input
                id="org-email"
                name="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={t`contato@laboratorio.com`}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="org-phone">{t`Telefone`}</FieldLabel>
              {brazilian ? (
                <MaskedInput
                  id="org-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  maskOptions={brazilPhoneMask}
                  value={phone}
                  onInput={(event) => setPhone(event.currentTarget.value)}
                  placeholder="(11) 99999-9999"
                />
              ) : (
                <Input
                  id="org-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              )}
            </Field>
          </FieldGroup>
        </section>
      )}

      <div className="flex items-center justify-between gap-3">
        {step === 'country' ? (
          <span />
        ) : (
          <Button type="button" variant="ghost" onClick={goBack}>
            <ArrowLeftIcon aria-hidden />
            {t`Voltar`}
          </Button>
        )}
        {step === 'contacts' ? (
          <Button type="submit" loading={isSubmitting}>
            {t`Concluir e abrir o painel`}
          </Button>
        ) : (
          <Button type="submit" data-testid="onboarding-continue">
            {t`Continuar`}
            <ArrowRightIcon aria-hidden />
          </Button>
        )}
      </div>
    </form>
  )
}
