import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { FolderArchiveIcon, XIcon } from "lucide-react";
import { CalibrationCertificateIcon } from "@calibra-facil/ui/metrology-icons";
import type { DateRange } from "react-day-picker";
import { Button } from "@calibra-facil/ui/button";
import { DataTable } from "@calibra-facil/ui/data-table";
import { DateRangePicker } from "@calibra-facil/ui/date-range-picker";
import { EmptyState } from "@calibra-facil/ui/empty";
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListToolbar,
} from "@calibra-facil/ui/list-frame";
import { PageHeader, PageTabs } from "@calibra-facil/ui/page-header";
import { TableState } from "@calibra-facil/ui/table";
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from "@calibra-facil/ui/table-cells";
import { useClampedPage } from "@calibra-facil/ui/use-clamped-page";
import { useIsMobile } from "@calibra-facil/ui/use-mobile";
import type { PortalCertificateListItem } from "@calibra-facil/contracts/portal-client";
import { CertificateLifecyclePill } from "@/components/certificate-lifecycle-pill";
import { ListLoadError } from "@/components/list-load-error";
import { ListSearchBox } from "@/components/list-search-box";
import { PortalPage } from "@/components/portal-page";
import { RefetchErrorAlert } from "@/components/query-error-alert";
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from "@/components/stacked-rows";
import { StatusPill } from "@/components/status-pill";
import { useOverview } from "@/features/dashboard/queries";
import { AuditPacksPanel } from "@/features/certificates/audit-packs";
import {
  CopyVerificationLinkButton,
  DownloadCertificateButton,
} from "./certificate-actions";
import { useCertificates } from "./queries";
import { formatInstant } from "@calibra-facil/shared/format";

type Certificate = PortalCertificateListItem;

export type CertificatesSearch = {
  tab?: "packs";
  assetId?: number;
  q?: string;
  page?: number;
};

const PAGE_SIZE = 20;

function toDateParam(date: Date | undefined): string {
  if (!date) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function CertificateStatus({ certificate }: { certificate: Certificate }) {
  if (certificate.certificateStatus === "WITHDRAWN") {
    return <CertificateLifecyclePill status="WITHDRAWN" />;
  }
  if (certificate.isSuperseded) {
    return <CertificateLifecyclePill status="SUPERSEDED" />;
  }
  if (certificate.isAmendment) {
    const amendmentNumber = certificate.amendmentNumber ?? 1;
    return (
      <StatusPill tone="info">
        {t`Retificação nº ${amendmentNumber}`}
      </StatusPill>
    );
  }
  return <CertificateLifecyclePill status="ISSUED" />;
}

function CertificateRowActions({ certificate }: { certificate: Certificate }) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      <CopyVerificationLinkButton
        token={certificate.verificationToken}
        jobId={certificate.jobId}
        short
      />
      {certificate.certificateUrl ? (
        <DownloadCertificateButton
          id={certificate.id}
          jobId={certificate.jobId}
        />
      ) : certificate.releaseStatus === "PAYMENT_PENDING" ? (
        <StatusPill tone="warning">{t`Liberação pendente`}</StatusPill>
      ) : (
        <StatusPill tone="neutral">{t`Gerando PDF`}</StatusPill>
      )}
    </div>
  );
}

const columns: ColumnDef<Certificate>[] = [
  {
    accessorKey: "jobId",
    header: () => t`Certificado`,
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <Link
            to="/certificates/$id"
            params={{ id: row.original.jobId }}
            className="font-mono font-medium hover:underline"
          >
            {row.original.jobId}
          </Link>
        }
        secondary={
          row.original.serviceName ? (
            <TruncatedText
              size="sm"
              text={row.original.serviceName}
              className="max-xl:max-w-32"
            >
              {row.original.serviceName}
            </TruncatedText>
          ) : undefined
        }
      />
    ),
  },
  {
    accessorKey: "assetName",
    header: () => t`Instrumento`,
    meta: { cellClassName: "w-full min-w-40 max-w-0" },
    cell: ({ row }) => {
      const { assetName, assetTag, assetManufacturer } = row.original;
      const detail = assetManufacturer
        ? `${assetTag} · ${assetManufacturer}`
        : assetTag;
      return (
        <TwoLineCell
          primary={
            <TruncatedText size="lg" text={assetName} className="font-medium">
              {assetName}
            </TruncatedText>
          }
          secondary={
            <TruncatedText size="lg" text={detail}>
              <span className="font-mono">{assetTag}</span>
              {assetManufacturer ? ` · ${assetManufacturer}` : null}
            </TruncatedText>
          }
        />
      );
    },
  },
  {
    accessorKey: "approvedAt",
    header: () => t`Emitido em`,
    meta: {
      cellClassName: "text-muted-foreground",
      empty: () => t`Não emitido`,
    },
    cell: ({ row }) =>
      row.original.approvedAt ? (
        formatInstant(row.original.approvedAt, "date")
      ) : (
        <EmptyValue />
      ),
  },
  {
    accessorKey: "status",
    header: () => t`Situação`,
    cell: ({ row }) => <CertificateStatus certificate={row.original} />,
  },
  {
    id: "actions",
    cell: ({ row }) => <CertificateRowActions certificate={row.original} />,
  },
];

export function CertificatesPage({
  search,
  onSearchChange,
}: {
  search: CertificatesSearch;
  onSearchChange: (next: Partial<CertificatesSearch>) => void;
}) {
  const navigate = useNavigate();
  const { assetId, tab } = search;
  const committedSearch = search.q?.trim() ?? "";
  const urlPage = search.page ?? 1;
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const dateFrom = toDateParam(dateRange?.from);
  const dateTo = toDateParam(dateRange?.to);
  const filtered = Boolean(committedSearch || dateFrom || dateTo || assetId);

  const [searchBoxKey, setSearchBoxKey] = useState(0);
  const isMobile = useIsMobile();

  const overview = useOverview();
  const available = overview.data?.certificates.available;

  const { data, isPlaceholderData, error, refetch, isFetching } =
    useCertificates({
      page: urlPage,
      limit: PAGE_SIZE,
      search: committedSearch,
      dateFrom,
      dateTo,
      assetId,
    });
  const rows = data?.data ?? [];
  const { page, urlSync, isLoading, isEmpty } = useClampedPage({
    page: urlPage,
    pageSize: PAGE_SIZE,
    total: data?.pagination.total ?? 0,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: (next) =>
      onSearchChange({ page: next > 1 ? next : undefined }),
  });

  const assetFilterLabel = assetId
    ? (rows[0]?.assetTag ?? t`selecionado`)
    : null;

  const clearAllFilters = () => {
    setSearchBoxKey((key) => key + 1);
    setDateRange(undefined);
    onSearchChange({ q: undefined, assetId: undefined, page: undefined });
  };

  const header = (
    <PageHeader
      title={t`Documentos`}
      actions={
        tab === "packs"
          ? undefined
          : [
              {
                label: t`Baixar em lote`,
                icon: FolderArchiveIcon,
                render: <Link to="/certificates" search={{ tab: "packs" }} />,
              },
            ]
      }
      tabs={
        <PageTabs
          value={tab ?? "certificates"}
          aria-label={t`Tipos de documento`}
          items={[
            {
              value: "certificates",
              label: t`Certificados`,
              render: <Link to="/certificates" search={{}} />,
            },
            {
              value: "packs",
              label: t`Pacotes por período`,
              render: <Link to="/certificates" search={{ tab: "packs" }} />,
            },
          ]}
        />
      }
      meta={
        available !== undefined
          ? [
              {
                id: "available",
                label: plural(available, {
                  0: "0 certificados disponíveis",
                  one: "# certificado disponível",
                  other: "# certificados disponíveis",
                }),
              },
            ]
          : undefined
      }
      description={
        available === undefined
          ? t`Seus certificados de calibração e pacotes por período, para baixar e verificar.`
          : undefined
      }
    />
  );

  const failed = Boolean(error) && !data;
  const errorState = failed ? (
    <ListLoadError
      title={t`Não foi possível carregar os certificados`}
      onRetry={() => void refetch()}
      retrying={isFetching}
    />
  ) : undefined;
  const emptyState = filtered ? (
    <EmptyState
      size="sm"
      icon={CalibrationCertificateIcon}
      title={t`Nenhum resultado`}
      description={t`Nenhum certificado combina com a busca e os filtros aplicados.`}
      actions={
        <Button
          variant="outline"
          onClick={clearAllFilters}
        >{t`Limpar filtros`}</Button>
      }
    />
  ) : (
    <EmptyState
      size="sm"
      icon={CalibrationCertificateIcon}
      title={t`Nenhum certificado ainda`}
      description={t`Quando o laboratório aprovar uma calibração, o certificado aparece aqui para baixar e verificar.`}
    />
  );
  const showFooter =
    !failed && !isEmpty && data !== undefined && data.pagination.total > 0;

  if (tab === "packs") {
    return (
      <PortalPage>
        {header}
        <AuditPacksPanel />
      </PortalPage>
    );
  }

  return (
    <PortalPage>
      {header}
      {error && data ? (
        <RefetchErrorAlert
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : null}
      <ListFrame density="rich">
        <ListToolbar>
          <ListSearchBox
            key={searchBoxKey}
            committed={committedSearch}
            onCommit={(value) =>
              onSearchChange({ q: value || undefined, page: undefined })
            }
            placeholder={t`Buscar por certificado, instrumento ou serviço…`}
          />
          <DateRangePicker
            value={dateRange}
            onChange={(range) => {
              setDateRange(range);
              onSearchChange({ page: undefined });
            }}
            placeholder={t`Período de emissão`}
            className="w-full sm:w-60"
          />
          {assetFilterLabel ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onSearchChange({ assetId: undefined, page: undefined })
              }
              aria-label={t`Remover o filtro do instrumento ${assetFilterLabel}`}
            >
              <Trans>
                Instrumento{" "}
                <span className="font-mono">{assetFilterLabel}</span>
              </Trans>
              <XIcon />
            </Button>
          ) : null}
        </ListToolbar>

        {!isMobile ? (
          <DataTable
            columns={columns}
            data={rows}
            isLoading={isLoading && !failed}
            onRowClick={(certificate) =>
              void navigate({
                to: "/certificates/$id",
                params: { id: certificate.jobId },
              })
            }
            getRowProps={() => ({ tabIndex: -1 })}
            itemName={t`certificados`}
            empty={emptyState}
            error={errorState}
          />
        ) : errorState ? (
          <TableState>{errorState}</TableState>
        ) : isEmpty ? (
          <TableState>{emptyState}</TableState>
        ) : isLoading ? (
          <StackedRowsSkeleton label={t`Carregando certificados`} />
        ) : (
          <StackedRows label={t`Certificados`}>
            {rows.map((certificate) => (
              <StackedRow
                key={certificate.id}
                link={(props) => (
                  <Link
                    to="/certificates/$id"
                    params={{ id: certificate.jobId }}
                    {...props}
                  />
                )}
                icon={CalibrationCertificateIcon}
                title={
                  <span className="font-mono whitespace-nowrap">
                    {certificate.jobId}
                  </span>
                }
                subtitle={certificate.assetName}
                badge={<CertificateStatus certificate={certificate} />}
                facts={[
                  <span key="tag" className="font-mono">
                    {certificate.assetTag}
                  </span>,
                  t`Emitido em ${{ date: formatInstant(certificate.approvedAt, "date") }}`,
                ]}
              />
            ))}
          </StackedRows>
        )}
        {showFooter && data ? (
          <ListFooter>
            <ListPagination
              page={page}
              pageSize={PAGE_SIZE}
              total={data.pagination.total}
              onPageChange={(next) =>
                onSearchChange({ page: next > 1 ? next : undefined })
              }
              itemLabel={t`certificados`}
              label={t`Paginação de certificados`}
            />
          </ListFooter>
        ) : null}
      </ListFrame>
      {urlSync}
    </PortalPage>
  );
}
