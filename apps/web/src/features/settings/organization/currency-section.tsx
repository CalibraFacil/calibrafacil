import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'

import {
  DEFAULT_LAB_CURRENCY,
  LAB_CURRENCY_OPTIONS,
  isErpSupportedCurrency,
} from '@calibra-facil/shared/currency'
import { formatMoney } from '@calibra-facil/shared/format'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { toast } from '@calibra-facil/ui/toast-facade'

import { currencyLabel } from '@/lib/finance-formatters'
import { sessionKeys } from '@/lib/query-keys'
import { useLabCurrencyQuery } from '@/hooks/use-lab-currency'
import { calibraApi } from '@/utils/api'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'

import { SettingsSection } from '../settings-page'

/**
 * The currencies the select offers: the curated list, plus the current one
 * when the API set another ISO code, so the field never shows a value it
 * cannot list.
 */
export function currencySelectOptions(current: string): string[] {
  const options: string[] = [...LAB_CURRENCY_OPTIONS]
  return options.includes(current) ? options : [current, ...options]
}

/**
 * The laboratory's currency (owner/admin). Saved on its own, after a
 * confirmation: it decides the currency of every service, material, agreement
 * and service order created afterwards, and of nothing that already exists.
 */
export function OrganizationCurrencySection({
  organizationId,
}: {
  organizationId: string
}) {
  const query = useLabCurrencyQuery()
  const saved = query.data?.currency ?? DEFAULT_LAB_CURRENCY
  // The person's pick; null follows what is saved.
  const [picked, setPicked] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const queryClient = useQueryClient()
  const selected = picked ?? saved
  const dirty = selected !== saved

  const mutation = useMutation({
    mutationFn: (currency: string) =>
      calibraApi.finance.updateLabCurrency({ body: { currency } }),
    onSuccess: (result) => {
      queryClient.setQueryData(sessionKeys.labCurrency(organizationId), result)
      setPicked(null)
      setConfirming(false)
      const label = currencyLabel(result.currency)
      toast.success(t`Moeda do laboratório: ${label}`)
    },
  })

  const selectedLabel = currencyLabel(selected)
  const sample = formatMoney(123456, selected)

  return (
    <SettingsSection
      id="moeda"
      title={t`Moeda`}
      description={t`A moeda dos preços, orçamentos e cobranças que o laboratório cria.`}
    >
      <Field
        label={t`Moeda do laboratório`}
        description={t`Serviços, materiais, contratos e ordens de serviço criados depois de uma mudança usam a nova moeda. O que já existe continua na moeda em que foi criado: nenhum valor é convertido.`}
      >
        <Select
          value={selected}
          disabled={query.isPending || mutation.isPending}
          onValueChange={(value) => {
            if (typeof value === 'string') setPicked(value)
          }}
        >
          <SelectTrigger aria-label={t`Moeda do laboratório`}>
            {selectedLabel}
          </SelectTrigger>
          <SelectContent>
            {currencySelectOptions(saved).map((code) => (
              <SelectItem key={code} value={code}>
                {currencyLabel(code)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <p className="text-sm text-muted-foreground">
        {t`Um valor aparece assim: ${sample}. Os separadores seguem o idioma de quem lê.`}
      </p>
      {isErpSupportedCurrency(selected) ? null : (
        <Alert variant="warning">
          <AlertDescription>
            {t`A Conta Azul recebe valores só em reais. Documentos em ${selected} não são enviados a ela; o conector de ERP genérico só os envia quando o mapeamento inclui o campo da moeda.`}
          </AlertDescription>
        </Alert>
      )}
      <div className="flex justify-end">
        <Button
          type="button"
          disabled={!dirty || mutation.isPending}
          onClick={() => setConfirming(true)}
        >
          {t`Salvar moeda`}
        </Button>
      </div>
      <ConfirmActionDialog
        open={confirming}
        onOpenChange={(open) => {
          setConfirming(open)
          if (!open) mutation.reset()
        }}
        title={t`Mudar a moeda para ${selectedLabel}?`}
        description={t`Preços, orçamentos e cobranças criados a partir de agora ficam em ${selected}. Serviços, materiais, contratos, ordens de serviço e documentos que já existem continuam na moeda em que foram criados; nenhum valor é convertido.`}
        confirmLabel={t`Mudar moeda`}
        pending={mutation.isPending}
        error={
          mutation.error instanceof Error ? mutation.error.message : undefined
        }
        onConfirm={() => mutation.mutate(selected)}
      />
    </SettingsSection>
  )
}
