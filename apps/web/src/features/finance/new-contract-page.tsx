import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { toast } from '@calibra-facil/ui/toast-facade'

import { Field, FieldError, FieldLabel } from '@calibra-facil/ui/field'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { FormRow, FormSection } from '@calibra-facil/ui/form-section'
import { Input } from '@calibra-facil/ui/input'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Textarea } from '@calibra-facil/ui/textarea'
import { calibraApi } from '@/utils/api'
import {
  useFinanceContractCustomerOptionsData,
  useFinanceContractServiceOptionsData,
} from '@/features/finance/queries'
import { defaultContractEffectiveFrom } from '@/features/finance/date-defaults'
import {
  parseContractDraft,
  type ContractFieldErrors,
} from '@/features/finance/forms'
import {
  ServiceTermsEditor,
  createEmptyServiceTerm,
  type ServiceTermDraft,
} from '@/features/finance/service-terms-editor'
import { financeKeys } from '@/features/finance/keys'

export function NewFinanceContractPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [customerId, setCustomerId] = useState('')
  const [title, setTitle] = useState('')
  const [agreementCode, setAgreementCode] = useState('')
  const [effectiveFrom, setEffectiveFrom] = useState(
    defaultContractEffectiveFrom(),
  )
  const [effectiveTo, setEffectiveTo] = useState('')
  const [defaultPaymentTermDays, setDefaultPaymentTermDays] = useState('28')
  const [notes, setNotes] = useState('')
  const [serviceTermsValid, setServiceTermsValid] = useState(true)
  const [serviceTerms, setServiceTerms] = useState<ServiceTermDraft[]>(() => [
    createEmptyServiceTerm(),
  ])
  const [errors, setErrors] = useState<ContractFieldErrors>({})

  const customersQuery = useFinanceContractCustomerOptionsData()
  const servicesQuery = useFinanceContractServiceOptionsData()
  const customers = customersQuery.data?.data ?? []

  const createMutation = useMutation({
    mutationFn: (
      body: Parameters<typeof calibraApi.finance.createContract>[0]['body'],
    ) => calibraApi.finance.createContract({ body }),
    onSuccess: (result) => {
      toast.success('Contrato comercial criado')
      queryClient.invalidateQueries({
        queryKey: financeKeys.contracts,
        refetchType: 'active',
      })
      navigate({
        to: '/dashboard/finance/contracts/$id',
        params: { id: String(result.data.id) },
      })
    },
    onError: (error) => toast.error(error.message),
  })

  function submit() {
    const result = parseContractDraft({
      customerId,
      title,
      agreementCode,
      effectiveFrom,
      effectiveTo,
      defaultPaymentTermDays,
      notes,
      serviceTerms,
    })
    if (!result.ok) {
      setErrors(result.errors)
      return
    }
    setErrors({})
    createMutation.mutate(result.payload)
  }

  const cancel = () => navigate({ to: '/dashboard/finance/contracts' })

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: 'Contratos comerciais',
          render: <Link to="/dashboard/finance/contracts" />,
        }}
        title="Novo contrato comercial"
        description="Vigência, prazo de pagamento e o preço negociado de cada serviço de um cliente."
      />

      <form
        noValidate
        className="flex flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <FormSection
          title="Cliente e identificação"
          description="Quem assina o contrato e como ele aparece nas cobranças."
        >
          <Field>
            <FieldLabel>Cliente</FieldLabel>
            <Select
              value={customerId || undefined}
              onValueChange={(value) => setCustomerId(value ?? '')}
            >
              <SelectTrigger
                className="w-full"
                aria-invalid={errors.customerId ? true : undefined}
              >
                <SelectValue placeholder="Selecione um cliente" />
              </SelectTrigger>
              <SelectContent align="start">
                {customers.map((customer) => (
                  <SelectItem key={customer.id} value={String(customer.id)}>
                    {customer.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.customerId ? (
              <FieldError>{errors.customerId}</FieldError>
            ) : null}
          </Field>
          <FormRow>
            <Field label="Título" error={errors.title}>
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Ex.: Contrato matriz 2026"
              />
            </Field>
            <Field label="Código do contrato" description="Opcional.">
              <Input
                value={agreementCode}
                onChange={(event) => setAgreementCode(event.target.value)}
                placeholder="Ex.: AC-2026-001"
              />
            </Field>
          </FormRow>
        </FormSection>

        <FormSection
          title="Vigência e pagamento"
          description="A janela em que os preços valem e o prazo padrão das cobranças."
        >
          <FormRow columns={3}>
            <Field label="Início" error={errors.effectiveFrom}>
              <Input
                type="date"
                value={effectiveFrom}
                onChange={(event) => setEffectiveFrom(event.target.value)}
              />
            </Field>
            <Field
              label="Fim"
              description="Vazio = sem término."
              error={errors.effectiveTo}
            >
              <Input
                type="date"
                value={effectiveTo}
                onChange={(event) => setEffectiveTo(event.target.value)}
              />
            </Field>
            <Field
              label="Prazo de pagamento (dias)"
              error={errors.defaultPaymentTermDays}
            >
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={180}
                value={defaultPaymentTermDays}
                onChange={(event) =>
                  setDefaultPaymentTermDays(event.target.value)
                }
              />
            </Field>
          </FormRow>
        </FormSection>

        <FormSection
          title="Preços por serviço"
          description="Cada serviço usa o preço negociado nas calibrações novas do cliente."
        >
          <ServiceTermsEditor
            value={serviceTerms}
            onChange={setServiceTerms}
            onValidityChange={setServiceTermsValid}
            services={servicesQuery.data?.data ?? []}
          />
          {errors.serviceTerms ? (
            <FieldError>{errors.serviceTerms}</FieldError>
          ) : null}
        </FormSection>

        <FormSection
          title="Observações internas"
          description="Descontos acordados, exceções ou notas operacionais. Não aparecem para o cliente."
        >
          <Field label="Observações">
            <Textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="min-h-28"
              placeholder="Notas internas do contrato…"
            />
          </Field>
        </FormSection>

        <FormActions
          onCancel={() => void cancel()}
          submitLabel="Criar contrato"
          pending={createMutation.isPending}
          submitDisabled={!serviceTermsValid}
        />
      </form>
    </PageContainer>
  )
}
