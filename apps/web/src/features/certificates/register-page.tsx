import { msg, plural, t } from '@lingui/core/macro'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { formatInstant } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { CalibrationCertificateIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { TableState } from '@calibra-facil/ui/table'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'

import { ListHeader, type ListFact } from '@/components/list/list-header'
import { ListErrorState } from '@/components/list/list-states'
import {
  SavedViewTabs,
  type SavedView,
} from '@/components/list/saved-view-tabs'
import { useListPeek } from '@/components/list/use-list-peek'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { jobPeekQueryOptions } from '@/features/jobs/components/job-peek'
import { jobRouteId } from '@/lib/route-identifiers'
import { IconTile } from '@/shared/icon-tile'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'

import { CertificatePeek } from './components/certificate-peek'
import {
  WithdrawnMark,
  certificateColumns,
  sortByApprovalDesc,
  type CertificateRow,
} from './components/columns'
import {
  CERTIFICATES_PAGE_SIZE,
  certificatesCountQueryOptions,
  certificatesListQueryOptions,
} from './queries'
import { CERTIFICATE_TABS, type CertificateTab } from './search'

const TAB_LABEL: Record<CertificateTab, MessageDescriptor> = {
  issued: msg`Emitidos`,
  superseded: msg`Retificados`,
}

/**
 * The certificate register (spec §3.5): every certificate the laboratory
 * issued, as one list with two views — issued (the APPROVED calibrations) and
 * rectified (SUPERSEDED, replaced by an amendment). Search by certificate or
 * calibration number; a row opens its peek, Enter its record. Read-only: the
 * documents and the lifecycle commands (rectify, withdraw) are on the record.
 *
 * v1 reads the jobs list, so a withdrawn certificate still lists under
 * "Emitidos" ([API]: the list carries no lifecycle). The tab says so in a
 * visible note, and a row whose detail this session already read is marked
 * "Retirado". The list answers newest-created first with no sort parameter:
 * each page is shown most recently approved first, and the footer says so.
 * The revision, signer and release are not list columns until the list
 * carries them.
 */
export function CertificatesRegisterPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const organizationId = activeOrganizationId ?? 'no-org'
  const enabled = Boolean(activeOrganizationId) && !isContextSwitching

  const [tabParam, setTab] = useQueryState(
    'tab',
    parseAsStringLiteral(CERTIFICATE_TABS),
  )
  const tab: CertificateTab = tabParam ?? 'issued'
  const [urlPage, setPage] = useQueryState(
    'page',
    parseAsInteger.withDefault(1),
  )
  const [search, setSearch] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value || null)
      void setPage(null)
    },
  })
  const committedSearch = search.trim()

  const { data, isPlaceholderData, error, refetch, dataUpdatedAt } = useQuery({
    ...certificatesListQueryOptions({
      organizationId,
      tab,
      page: urlPage,
      search: committedSearch,
    }),
    enabled,
  })
  const issuedCount = useQuery({
    ...certificatesCountQueryOptions({
      organizationId,
      tab: 'issued',
      search: committedSearch,
    }),
    enabled,
  }).data
  const supersededCount = useQuery({
    ...certificatesCountQueryOptions({
      organizationId,
      tab: 'superseded',
      search: committedSearch,
    }),
    enabled,
  }).data

  const rows = sortByApprovalDesc(data?.data ?? [])
  const total = data?.pagination.total ?? 0
  const { page, urlSync, isLoading } = useClampedPage({
    page: urlPage,
    pageSize: CERTIFICATES_PAGE_SIZE,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: (next) => void setPage(next),
  })
  const settled = data !== undefined && !isPlaceholderData

  const openRecord = (id: string) =>
    navigate({ to: '/dashboard/certificates/$id', params: { id } })
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows,
    getId: jobRouteId,
    label: t`Certificados`,
    onOpenRecord: openRecord,
    prefetch: (id) => void queryClient.prefetchQuery(jobPeekQueryOptions(id)),
  })

  const views: SavedView<CertificateTab>[] = [
    { value: 'issued', label: i18n._(TAB_LABEL.issued), count: issuedCount },
    {
      value: 'superseded',
      label: i18n._(TAB_LABEL.superseded),
      count: supersededCount,
    },
  ]
  const changeTab = (next: CertificateTab) => {
    void setTab(next === 'issued' ? null : next)
    void setPage(null)
  }
  const clearSearch = () => {
    searchBox.reset()
    void setSearch(null)
    void setPage(null)
  }

  const facts: ListFact[] = []
  if (issuedCount !== undefined && !committedSearch) {
    facts.push({
      id: 'issued',
      // Withdrawn certificates are inside this number: the list cannot
      // tell them apart.
      label: plural(issuedCount, {
        0: '0 emitidos (inclui retirados)',
        one: '# emitido (inclui retirados)',
        other: '# emitidos (inclui retirados)',
      }),
    })
  }
  if (supersededCount !== undefined && !committedSearch) {
    facts.push({
      id: 'superseded',
      label: plural(supersededCount, {
        0: '0 retificados',
        one: '# retificado',
        other: '# retificados',
      }),
    })
  }

  const loading = isLoading || isContextSwitching
  const empty = !loading && rows.length === 0

  return (
    <PageContainer width="wide">
      {urlSync}
      <ListHeader
        title={t`Certificados`}
        media={<IconTile icon={CalibrationCertificateIcon} />}
        facts={facts}
        updatedAt={settled ? dataUpdatedAt : undefined}
        description={t`Os certificados emitidos pelo laboratório, com as retificações.`}
      />
      <ListFrame>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={t`Buscar nº do certificado…`}
            aria-label={t`Buscar por número do certificado ou da calibração`}
            className="sm:w-72"
          />
          <SavedViewTabs
            value={tab}
            onValueChange={changeTab}
            views={views}
            label={t`Situação do certificado`}
          />
        </ListToolbar>

        <p
          className="px-2 pb-2 text-pretty text-muted-foreground text-xs"
          data-slot="register-note"
        >
          {tab === 'issued'
            ? t`Retificado e retirado são situações diferentes: um retificado foi substituído por uma retificação (aba Retificados); um retirado foi cancelado, sem substituto. Os retirados também aparecem aqui, porque a lista ainda não informa a situação de cada certificado; ela aparece na prévia e no registro, e um retirado que você já abriu fica marcado.`
            : t`Certificados substituídos por uma retificação: vale o certificado da retificação, e o substituído fica no registro, sem validade. Um certificado retirado (cancelado, sem substituto) não aparece aqui.`}
        </p>
        {error && !isContextSwitching ? (
          <ListErrorState
            title={t`Não foi possível carregar os certificados`}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : empty ? (
          <TableState>
            {committedSearch ? (
              <EmptyState
                size="sm"
                icon={CalibrationCertificateIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhum certificado combina com a busca.`}
                actions={
                  <Button variant="outline" onClick={clearSearch}>
                    {t`Limpar busca`}
                  </Button>
                }
              />
            ) : tab === 'superseded' ? (
              <EmptyState
                size="sm"
                icon={CalibrationCertificateIcon}
                title={t`Nenhum certificado retificado`}
                description={t`Quando uma retificação é emitida, o certificado que ela substitui aparece aqui.`}
              />
            ) : (
              <EmptyState
                size="sm"
                icon={CalibrationCertificateIcon}
                title={t`Nenhum certificado emitido ainda`}
                description={t`Um certificado é emitido quando a calibração é aprovada na revisão técnica.`}
                actions={
                  <Button
                    variant="outline"
                    render={
                      <Link
                        to="/dashboard/jobs"
                        search={{ status: 'REVIEW' }}
                      />
                    }
                  >
                    {t`Ver calibrações em revisão`}
                  </Button>
                }
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block" ref={bindList}>
              <DataTable
                columns={certificateColumns}
                data={rows}
                isLoading={loading}
                density="rich"
                getRowProps={getRowProps}
                itemName={t`certificados`}
              />
            </div>
            <div className="md:hidden">
              {loading ? (
                <StackedRowsSkeleton
                  rows={5}
                  label={t`Carregando certificados`}
                />
              ) : (
                <StackedRows label={t`Certificados`}>
                  {rows.map((row) => (
                    <CertificateStackedRow key={row.id} row={row} />
                  ))}
                </StackedRows>
              )}
            </div>
            {!loading && total > 0 ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={CERTIFICATES_PAGE_SIZE}
                  total={total}
                  onPageChange={(next) => void setPage(next)}
                  itemLabel={t`certificados`}
                  label={t`Paginação de certificados`}
                />
              </ListFooter>
            ) : null}
            {!loading && total > CERTIFICATES_PAGE_SIZE ? (
              <p className="px-2.5 pb-1 text-muted-foreground text-xs">
                {t`Em cada página, a aprovação mais recente primeiro; as páginas seguem a ordem de abertura da calibração.`}
              </p>
            ) : null}
          </>
        )}
      </ListFrame>
      <CertificatePeek
        peek={peekProps}
        id={shownId}
        row={rows.find((row) => jobRouteId(row) === shownId)}
      />
    </PageContainer>
  )
}

/** One certificate on a phone: number, instrument, customer, approval date. */
function CertificateStackedRow({ row }: { row: CertificateRow }) {
  const approvedOn = row.approvedAt
    ? formatInstant(row.approvedAt, 'date')
    : null
  return (
    <StackedRow
      link={(props) => (
        <Link
          to="/dashboard/certificates/$id"
          params={{ id: jobRouteId(row) }}
          {...props}
        />
      )}
      title={
        <span className="flex items-center gap-2">
          <span className="whitespace-nowrap font-mono text-[0.8125rem] tabular-nums">
            {row.jobId}
          </span>
          <WithdrawnMark row={row} />
        </span>
      }
      subtitle={row.assetName || t`Instrumento sem nome`}
      facts={[
        row.assetTag ? (
          <span key="tag" className="font-mono">
            {row.assetTag}
          </span>
        ) : null,
        row.customerName || t`Cliente não informado`,
        approvedOn ? t`Aprovado em ${approvedOn}` : null,
      ]}
    />
  )
}
