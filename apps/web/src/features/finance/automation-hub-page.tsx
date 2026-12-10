import { parseAsString, useQueryState } from 'nuqs'

import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, PageTabs } from '@calibra-facil/ui/page-header'
import { CertificateReleasePolicyPage } from '@/features/settings/certificate-release-page'
import { AutomaticSendSettingsPage } from '@/features/settings/automatic-send-page'

const VIEWS = [
  {
    key: 'liberacao',
    label: 'Liberação ao cliente',
    Component: CertificateReleasePolicyPage,
  },
  {
    key: 'envio',
    label: 'Envio automático',
    Component: AutomaticSendSettingsPage,
  },
] as const

const PANEL_ID = 'automation-hub-panel'
const tabId = (key: string) => `automation-hub-tab-${key}`

/**
 * Automação hub: the certificate-release policies and the automatic-send rules
 * that drive billing, under the Financeiro module that owns them. Both pages
 * also exist under Configurações; this hosts them without duplicating their
 * logic.
 */
export function FinanceAutomationHubPage() {
  const [view, setView] = useQueryState(
    'view',
    parseAsString.withDefault(VIEWS[0].key),
  )
  const active = VIEWS.find((entry) => entry.key === view) ?? VIEWS[0]
  const ActiveComponent = active.Component

  return (
    <PageContainer>
      <PageHeader
        title="Automação financeira"
        description="Regras que decidem quando o cliente passa a ver o certificado e quando uma ordem pronta para faturar segue ao financeiro."
        tabs={
          <PageTabs
            value={active.key}
            onValueChange={(value) => void setView(value)}
            aria-label="Automações financeiras"
            items={VIEWS.map((entry) => ({
              value: entry.key,
              label: entry.label,
              id: tabId(entry.key),
              controls: PANEL_ID,
            }))}
          />
        }
      />
      {/* The policy pages lay their sections out against their own container
          (a column here is as wide as the page body, not the viewport). */}
      <div
        id={PANEL_ID}
        role="tabpanel"
        aria-labelledby={tabId(active.key)}
        tabIndex={-1}
        className="@container min-w-0"
      >
        <ActiveComponent embedded />
      </div>
    </PageContainer>
  )
}
