import { MarksAccountabilityPage } from './accountability-page'
import { MarksStockPage } from './stock-page'

export function MarksSectionPage({ section }: { section: string }) {
  if (section === 'accountability') return <MarksAccountabilityPage />
  return <MarksStockPage role={section === 'sealing' ? 'sealing' : 'repair'} />
}
