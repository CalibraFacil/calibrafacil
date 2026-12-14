import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'

import {
  labAuthClient,
  useActiveOrganization,
} from '@calibra-facil/auth/client'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldLabel } from '@calibra-facil/ui/field'
import { toast } from '@calibra-facil/ui/toast-facade'

import { useIsLabManager } from '@/hooks/use-current-role'
import { readOrganizationCountry } from '@/hooks/use-lab-country'
import { sessionKeys } from '@/lib/query-keys'
import { isDesktopRuntime } from '@/runtime/desktop'
import { countryDisplayName } from '@/shared/country/country-options'
import { CountrySelect } from '@/shared/country/country-select'
import { calibraApi } from '@/utils/api'

const DISMISS_KEY = 'calibra:country-confirmation-later'

function readLater(organizationId: string): boolean {
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) === organizationId
  } catch {
    return false
  }
}

function storeLater(organizationId: string) {
  try {
    window.sessionStorage.setItem(DISMISS_KEY, organizationId)
  } catch {
    return
  }
}

export function shouldAskToConfirmCountry({
  organization,
  isLabManager,
  desktop,
  dismissed,
}: {
  organization: unknown
  isLabManager: boolean
  desktop: boolean
  dismissed: boolean
}): boolean {
  if (!isLabManager || desktop || dismissed) return false
  const fields = readOrganizationCountry(organization)
  return fields.country !== null && !fields.countryConfirmed
}

export function CountryConfirmationPrompt() {
  const { data: activeOrg } = useActiveOrganization()
  const isLabManager = useIsLabManager()
  const organizationId = activeOrg?.id ?? ''
  const [dismissedFor, setDismissedFor] = useState<string | null>(() =>
    organizationId && readLater(organizationId) ? organizationId : null,
  )
  const open = shouldAskToConfirmCountry({
    organization: activeOrg,
    isLabManager,
    desktop: isDesktopRuntime(),
    dismissed: dismissedFor === organizationId,
  })
  if (!open || !organizationId) return null
  return (
    <CountryConfirmationDialog
      key={organizationId}
      organizationId={organizationId}
      inferredCountry={readOrganizationCountry(activeOrg).country ?? 'BR'}
      onLater={() => {
        storeLater(organizationId)
        setDismissedFor(organizationId)
      }}
    />
  )
}

function CountryConfirmationDialog({
  organizationId,
  inferredCountry,
  onLater,
}: {
  organizationId: string
  inferredCountry: string
  onLater: () => void
}) {
  const queryClient = useQueryClient()
  const [country, setCountry] = useState(inferredCountry)
  const inferredName = countryDisplayName(inferredCountry)
  const chosenName = countryDisplayName(country)
  const mutation = useMutation({
    mutationFn: () =>
      calibraApi.organizationProfile.update({
        body: { country, confirmCountry: true },
      }),
    onSuccess: (profile) => {
      queryClient.setQueryData(
        sessionKeys.organizationProfile(organizationId),
        profile,
      )
      labAuthClient.$store.notify('$activeOrgSignal')
      toast.success(t`País do laboratório: ${chosenName}`)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao salvar o país`,
      )
    },
  })

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onLater()
      }}
    >
      <DialogPopup className="max-w-md" data-testid="country-confirmation">
        <DialogHeader>
          <DialogTitle>{t`Confirme o país do laboratório`}</DialogTitle>
          <DialogDescription>
            {t`Definimos o país do seu laboratório como ${inferredName} a partir das configurações dele. Confirme ou troque: o país decide os identificadores, o formato do endereço e os módulos que aparecem.`}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <Field>
            <FieldLabel htmlFor="confirm-lab-country">
              {t`País do laboratório`}
            </FieldLabel>
            <CountrySelect
              id="confirm-lab-country"
              value={country}
              onValueChange={setCountry}
            />
          </Field>
        </DialogPanel>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onLater}>
            {t`Depois`}
          </Button>
          <Button
            type="button"
            loading={mutation.isPending}
            onClick={() => mutation.mutate()}
            data-testid="country-confirmation-confirm"
          >
            {country === inferredCountry
              ? t`Confirmar ${chosenName}`
              : t`Salvar ${chosenName}`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}
