import { Link, useNavigate } from '@tanstack/react-router'
import { toast } from '@calibra-facil/ui/toast-facade'
import { parseAsInteger, useQueryState } from 'nuqs'

import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { AssetCreateForm } from '@/features/assets/components/asset-create-form'

export function NewAssetPage() {
  const navigate = useNavigate()

  // Read customerId from query params (e.g., /dashboard/assets/new?customerId=123)
  const [customerIdParam] = useQueryState('customerId', parseAsInteger)
  // Started from a customer ("Novo instrumento" on the customer page): go back to
  // that customer's instruments, not the lab-wide list. The detail route
  // accepts the numeric id.
  const fromCustomerId =
    customerIdParam !== null && customerIdParam > 0 ? customerIdParam : null
  const goBack = () =>
    fromCustomerId === null
      ? navigate({ to: '/dashboard/assets' })
      : navigate({
          to: '/dashboard/clients/$id/assets',
          params: { id: String(fromCustomerId) },
        })

  return (
    <PageContainer>
      <PageHeader
        back={
          fromCustomerId === null
            ? { label: 'Instrumentos', render: <Link to="/dashboard/assets" /> }
            : {
                label: 'Instrumentos do cliente',
                render: (
                  <Link
                    to="/dashboard/clients/$id/assets"
                    params={{ id: String(fromCustomerId) }}
                  />
                ),
              }
        }
        title="Novo instrumento"
        description="Escolha o tipo de instrumento e o cliente; as especificações necessárias para calibração aparecem conforme o tipo."
      />

      <AssetCreateForm
        defaultCustomerId={fromCustomerId}
        onSaved={() => {
          toast.success('Instrumento criado com sucesso!')
          goBack()
        }}
        onCancel={goBack}
      />
    </PageContainer>
  )
}
