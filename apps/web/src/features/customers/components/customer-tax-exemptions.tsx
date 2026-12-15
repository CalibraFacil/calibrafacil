import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { FileTextIcon, Trash2Icon } from 'lucide-react'

import type { CustomerTaxExemption } from '@calibra-facil/contracts'
import { subdivisionsFor } from '@calibra-facil/shared/country'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Field, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { toast } from '@calibra-facil/ui/toast-facade'

import { countryDisplayName } from '@/shared/country/country-options'
import { calibraApi } from '@/utils/api'
import {
  ClientPanel,
  ClientPanelBody,
} from '@/features/customers/components/client-detail-ui'
import { customerKeys } from '@/features/customers/keys'
import { financeKeys } from '@/features/finance/keys'

function jurisdictionName(jurisdiction: string): string {
  const country = jurisdiction.split('-')[0] ?? jurisdiction
  if (!jurisdiction.includes('-')) return countryDisplayName(country)
  return (
    subdivisionsFor(country).find((entry) => entry.code === jurisdiction)
      ?.name ?? jurisdiction
  )
}

export function isExemptionExpired(
  exemption: Pick<CustomerTaxExemption, 'validUntil'>,
  today: string,
): boolean {
  return exemption.validUntil !== null && exemption.validUntil < today
}

export function CustomerTaxExemptionsPanel({
  customerId,
  labCountry,
}: {
  customerId: string
  labCountry: string
}) {
  const queryClient = useQueryClient()
  const queryKey = customerKeys.taxExemptions(customerId)
  const query = useQuery({
    queryKey,
    queryFn: () =>
      calibraApi.customers.listTaxExemptions({ params: { id: customerId } }),
  })
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey })
    void queryClient.invalidateQueries({ queryKey: financeKeys.documents })
  }
  const create = useMutation({
    mutationFn: (
      input: Parameters<typeof calibraApi.customers.createTaxExemption>[1],
    ) => calibraApi.customers.createTaxExemption(customerId, input),
    onSuccess: () => {
      refresh()
      toast.success(t`Certificado de isenção salvo`)
    },
    onError: (error) => toast.error(error.message),
  })
  const remove = useMutation({
    mutationFn: (exemptionId: number) =>
      calibraApi.customers.deleteTaxExemption({
        params: { id: customerId, exemptionId },
      }),
    onSuccess: () => {
      refresh()
      toast.success(t`Certificado de isenção removido`)
    },
    onError: (error) => toast.error(error.message),
  })
  const open = useMutation({
    mutationFn: async (exemptionId: number) => {
      const link = await calibraApi.customers.getTaxExemptionFileUrl({
        params: { id: customerId, exemptionId },
      })
      window.open(link.url, '_blank', 'noopener,noreferrer')
    },
    onError: (error) => toast.error(error.message),
  })

  const exemptions = query.data?.data ?? []
  const today = new Date().toISOString().slice(0, 10)

  return (
    <ClientPanel
      title={t`Certificados de isenção`}
      description={t`Um cliente isento de imposto sobre vendas num estado não recebe o imposto enquanto o certificado vale. Guarde aqui o número, a validade e o arquivo.`}
    >
      <ClientPanelBody className="flex flex-col gap-4">
        {exemptions.length === 0 ? (
          <EmptyState
            titleAs="h3"
            icon={FileTextIcon}
            title={t`Nenhum certificado de isenção`}
            description={t`Sem certificado, o imposto do estado do cliente é aplicado.`}
          />
        ) : (
          <ul
            className="divide-y overflow-hidden rounded-xl border bg-card"
            data-testid="tax-exemptions"
          >
            {exemptions.map((exemption) => {
              const expired = isExemptionExpired(exemption, today)
              const until = exemption.validUntil
                ? formatCalendarDate(exemption.validUntil)
                : null
              return (
                <li
                  key={exemption.id}
                  className="flex flex-wrap items-center gap-3 px-4 py-3"
                >
                  <div className="min-w-44 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-medium text-sm">
                      {jurisdictionName(exemption.jurisdiction)}
                      {expired ? (
                        <StatusBadge tone="critical">{t`Vencido`}</StatusBadge>
                      ) : (
                        <StatusBadge tone="ok">{t`Válido`}</StatusBadge>
                      )}
                    </div>
                    <div className="text-muted-foreground text-xs tabular-nums">
                      <span className="font-mono">
                        {exemption.certificateNumber}
                      </span>
                      {until
                        ? ` · ${t`válido até ${until}`}`
                        : ` · ${t`sem vencimento`}`}
                    </div>
                  </div>
                  {exemption.fileName ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => open.mutate(exemption.id)}
                    >
                      <FileTextIcon />
                      {t`Abrir arquivo`}
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t`Remover certificado`}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(exemption.id)}
                  >
                    <Trash2Icon />
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
        <NewExemptionForm
          key={exemptions.length}
          labCountry={labCountry}
          pending={create.isPending}
          onSubmit={(input) => create.mutate(input)}
        />
      </ClientPanelBody>
    </ClientPanel>
  )
}

function NewExemptionForm({
  labCountry,
  pending,
  onSubmit,
}: {
  labCountry: string
  pending: boolean
  onSubmit: (
    input: Parameters<typeof calibraApi.customers.createTaxExemption>[1],
  ) => void
}) {
  const regions = subdivisionsFor(labCountry)
  const [jurisdiction, setJurisdiction] = useState(
    regions[0]?.code ?? labCountry,
  )
  const [certificateNumber, setCertificateNumber] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [file, setFile] = useState<File | null>(null)

  return (
    <form
      className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (!certificateNumber.trim()) {
          toast.error(t`Informe o número do certificado.`)
          return
        }
        onSubmit({
          jurisdiction,
          certificateNumber: certificateNumber.trim(),
          validUntil: validUntil || null,
          file,
          ...(file ? { fileName: file.name } : {}),
        })
      }}
    >
      <Field>
        <FieldLabel htmlFor="exemption-jurisdiction">{t`Estado ou província`}</FieldLabel>
        <Select
          value={jurisdiction}
          onValueChange={(value) =>
            value ? setJurisdiction(value) : undefined
          }
        >
          <SelectTrigger id="exemption-jurisdiction">
            {jurisdictionName(jurisdiction)}
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={labCountry}>
              {countryDisplayName(labCountry)}
            </SelectItem>
            {regions.map((region) => (
              <SelectItem key={region.code} value={region.code}>
                {region.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel htmlFor="exemption-number">{t`Número do certificado`}</FieldLabel>
        <Input
          id="exemption-number"
          value={certificateNumber}
          onChange={(event) => setCertificateNumber(event.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="exemption-valid-until">{t`Válido até`}</FieldLabel>
        <Input
          id="exemption-valid-until"
          type="date"
          value={validUntil}
          onChange={(event) => setValidUntil(event.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="exemption-file">{t`Arquivo (PDF, PNG ou JPG)`}</FieldLabel>
        <Input
          id="exemption-file"
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" loading={pending}>
          {t`Adicionar certificado`}
        </Button>
      </div>
    </form>
  )
}
