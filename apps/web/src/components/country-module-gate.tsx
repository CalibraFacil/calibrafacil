import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'

import type { CountryModule } from '@calibra-facil/shared/country'
import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'

import { useLabCountry } from '@/hooks/use-lab-country'
import { countryModuleTitle } from '@/shared/country/module-labels'

export function CountryModuleGate({
  module,
  children,
}: {
  module: CountryModule
  children: ReactNode
}) {
  const { isModuleEnabled } = useLabCountry()
  if (isModuleEnabled(module)) return children
  const title = countryModuleTitle(module)
  return (
    <div data-testid="country-module-hidden" className="py-10">
      <EmptyState
        title={t`${title} não está ativo neste laboratório`}
        description={t`Este recurso só vale em outro país. Um administrador pode ativá-lo em Configurações → Módulos.`}
        actions={
          <Button
            variant="outline"
            render={<Link to="/dashboard/settings/modules" />}
          >
            {t`Abrir Módulos`}
          </Button>
        }
      />
    </div>
  )
}
