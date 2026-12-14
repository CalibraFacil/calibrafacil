import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { TriangleAlertIcon } from 'lucide-react'

import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Switch } from '@calibra-facil/ui/switch'
import { toast } from '@calibra-facil/ui/toast-facade'

import { AddressFields } from '@/shared/country/address-fields'
import { addressSectionHint } from '@/shared/country/address-labels'
import { countryDisplayName } from '@/shared/country/country-options'
import { CountrySelect } from '@/shared/country/country-select'
import { IdentifiersList } from '@/shared/country/identifiers-list'
import { calibraApi } from '@/utils/api'

import type { OrganizationUnit } from '../types'
import {
  buildUnitIdentityPayload,
  createUnitIdentityDraft,
  unitEffectiveCountry,
  unitIdentityDirty,
  type UnitIdentityDraft,
} from '../unit-identity-model'

export function UnitIdentityDialog({
  unit,
  labCountry,
  open,
  onOpenChange,
  onSaved,
}: {
  unit: OrganizationUnit
  labCountry: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => Promise<void> | void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-2xl">
        {open ? (
          <UnitIdentityForm
            key={unit.id}
            unit={unit}
            labCountry={labCountry}
            onSaved={async () => {
              await onSaved()
              onOpenChange(false)
            }}
          />
        ) : null}
      </DialogPopup>
    </Dialog>
  )
}

function UnitIdentityForm({
  unit,
  labCountry,
  onSaved,
}: {
  unit: OrganizationUnit
  labCountry: string | null
  onSaved: () => Promise<void>
}) {
  const [baseline] = useState(() => createUnitIdentityDraft(unit, labCountry))
  const [draft, setDraft] = useState<UnitIdentityDraft>(baseline)
  const [blocked, setBlocked] = useState(false)
  const country = unitEffectiveCountry(draft, labCountry)
  const labCountryName = countryDisplayName(labCountry ?? 'BR')
  const unitName = unit.name

  const mutation = useMutation({
    mutationFn: (
      calibratingBody: Extract<
        ReturnType<typeof buildUnitIdentityPayload>,
        { ok: true }
      >['calibratingBody'],
    ) =>
      calibraApi.units.updateAdminUnit({
        params: { id: unit.id },
        body: { calibratingBody },
      }),
    onSuccess: async () => {
      toast.success(t`Identidade da unidade ${unitName} salva`)
      await onSaved()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Erro ao atualizar unidade`,
      )
    },
  })

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const result = buildUnitIdentityPayload(draft, baseline, labCountry)
    if (!result.ok) {
      setBlocked(true)
      return
    }
    setBlocked(false)
    mutation.mutate(result.calibratingBody)
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-col">
      <DialogHeader>
        <DialogTitle>{t`Identidade e endereço de ${unitName}`}</DialogTitle>
        <DialogDescription>
          {t`Os números e o endereço próprios desta unidade. Em branco, valem os do laboratório.`}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <label
            htmlFor={`unit-${unit.id}-override`}
            className="flex cursor-pointer items-center justify-between gap-3"
          >
            <span className="flex flex-col gap-0.5">
              <span className="font-medium text-sm">
                {t`Unidade em outro país`}
              </span>
              <span className="text-muted-foreground text-sm">
                {t`Por padrão a unidade segue o país do laboratório (${labCountryName}).`}
              </span>
            </span>
            <Switch
              id={`unit-${unit.id}-override`}
              checked={draft.override}
              onCheckedChange={(override) =>
                setDraft((current) => ({
                  ...current,
                  override,
                  country: override ? (current.country ?? null) : null,
                }))
              }
            />
          </label>
          {draft.override ? (
            <>
              <Field>
                <FieldLabel htmlFor={`unit-${unit.id}-country`}>
                  {t`País da unidade`}
                </FieldLabel>
                <CountrySelect
                  id={`unit-${unit.id}-country`}
                  value={draft.country}
                  onValueChange={(next) =>
                    setDraft((current) => ({ ...current, country: next }))
                  }
                />
              </Field>
              <Alert variant="warning">
                <TriangleAlertIcon />
                <AlertDescription>
                  {t`Impostos, identificadores e documentos desta unidade passam a seguir o país dela, não o do laboratório.`}
                </AlertDescription>
              </Alert>
            </>
          ) : null}
        </div>

        <Field>
          <FieldLabel htmlFor={`unit-${unit.id}-legal-name`}>
            {t`Razão social da unidade`}
          </FieldLabel>
          <Input
            id={`unit-${unit.id}-legal-name`}
            value={draft.legalName}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                legalName: event.target.value,
              }))
            }
          />
          <FieldDescription>
            {t`Só se for diferente da razão social do laboratório.`}
          </FieldDescription>
        </Field>

        <div className="flex flex-col gap-2">
          <span className="font-medium text-sm">{t`Identificadores`}</span>
          <IdentifiersList
            idPrefix={`unit-${unit.id}-identifier`}
            country={country}
            partyKind="unit"
            owner="unit"
            drafts={draft.identifiers}
            onChange={(identifiers) => {
              setBlocked(false)
              setDraft((current) => ({ ...current, identifiers }))
            }}
          />
          {blocked ? (
            <p className="text-destructive-foreground text-sm" role="alert">
              {t`Corrija os identificadores marcados antes de salvar.`}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <span className="font-medium text-sm">{t`Endereço`}</span>
          <span className="text-muted-foreground text-sm">
            {addressSectionHint(country)}
          </span>
          <AddressFields
            idPrefix={`unit-${unit.id}-address`}
            country={country}
            value={draft.address}
            onChange={(update) =>
              setDraft((current) => ({
                ...current,
                address: update(current.address),
              }))
            }
          />
        </div>
      </DialogPanel>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          {t`Cancelar`}
        </DialogClose>
        <Button
          type="submit"
          loading={mutation.isPending}
          disabled={!unitIdentityDirty(draft, baseline)}
        >
          {t`Salvar unidade`}
        </Button>
      </DialogFooter>
    </form>
  )
}
