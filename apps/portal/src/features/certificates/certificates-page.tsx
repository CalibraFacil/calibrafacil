import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Download04Icon } from "@hugeicons/core-free-icons";
import { CalibrationCertificateIcon } from "@calibra-facil/ui/metrology-icons";
import type { DateRange } from "react-day-picker";
import { toast } from "@calibra-facil/ui/toast-facade";
import { Button } from "@calibra-facil/ui/button";
import { DataTable } from "@calibra-facil/ui/data-table";
import { DataTableColumnHeader } from "@calibra-facil/ui/data-table-column-header";
import { DateRangePicker } from "@calibra-facil/ui/date-range-picker";
import { EmptyState } from "@calibra-facil/ui/empty";
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListToolbar,
} from "@calibra-facil/ui/list-frame";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { useClampedPage } from "@calibra-facil/ui/use-clamped-page";
import { useIsMobile } from "@calibra-facil/ui/use-mobile";
import type { PortalCertificateListItem } from "@calibra-facil/contracts/portal-client";
import { CertificateLifecyclePill } from "@/components/certificate-lifecycle-pill";
import { ListSearchBox } from "@/components/list-search-box";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { RecordIconTile } from "@/components/record-icon-tile";
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from "@/components/stacked-rows";
import { StatusPill } from "@/components/status-pill";
import { useOverview } from "@/features/dashboard/queries";
import { AuditPacksPanel } from "@/features/certificates/audit-packs";
import { portalApi } from "@/lib/portal-api";
import { useCertificates } from "./queries";
import { formatInstant, pluralize } from "@calibra-facil/shared/format";

type Certificate = PortalCertificateListItem;

/** The URL state of the list (route search params). */
export type CertificatesSearch = {
  /** Per-instrument archive: the list scoped to one asset. */
  assetId?: number;
  /** Committed search text. */
  q?: string;
  /** 1-based page; absent = 1. */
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

/** Lifecycle first (§7.8.8 / §7.10): a superseded or withdrawn certificate must read so at a glance. */
function CertificateStatus({ certificate }: { certificate: Certificate }) {
  if (certificate.certificateStatus === "WITHDRAWN") {
    return <CertificateLifecyclePill status="WITHDRAWN" />;
  }
  if (certificate.isSuperseded) {
    return <CertificateLifecyclePill status="SUPERSEDED" />;
  }
  if (certificate.isAmendment) {
    return (
      <StatusPill tone="info">
        Retificação nº {certificate.amendmentNumber ?? 1}
      </StatusPill>
    );
  }
  return <CertificateLifecyclePill status="ISSUED" />;
}

function DownloadButton({ certificate }: { certificate: Certificate }) {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    if (isDownloading || !certificate.certificateUrl) return;

    setIsDownloading(true);
    try {
      const { url, filename } = await portalApi.certificates.download({
        params: { id: certificate.id },
      });

      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      toast.error("Não foi possível baixar o certificado.", {
        description: "Tente novamente em instantes.",
      });
    } finally {
      setIsDownloading(false);
    }
  };

  if (!certificate.certificateUrl) {
    return certificate.releaseStatus === "PAYMENT_PENDING" ? (
      <StatusPill tone="warning">Liberação pendente</StatusPill>
    ) : (
      <StatusPill tone="neutral">Gerando PDF</StatusPill>
    );
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => void handleDownload()}
      loading={isDownloading}
      aria-label={`Baixar o PDF do certificado ${certificate.jobId}`}
    >
      <HugeiconsIcon icon={Download04Icon} />
      PDF
    </Button>
  );
}

// Module-level so the header/cell renderers are stable component types
// instead of being re-created on every render of the page.
const columns: ColumnDef<Certificate>[] = [
  {
    accessorKey: "jobId",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Certificado" />
    ),
    // A real link (open in a new tab, copy address); the row click stays.
    cell: ({ row }) => (
      <Link
        to="/certificates/$id"
        params={{ id: row.original.jobId }}
        className="font-mono text-[0.8125rem] font-medium whitespace-nowrap hover:underline"
      >
        {row.original.jobId}
      </Link>
    ),
  },
  {
    accessorKey: "assetName",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Instrumento" />
    ),
    cell: ({ row }) => (
      // Capped below xl so `truncate` can bite: a table cell otherwise grows to
      // its longest instrument name and pushes the PDF column off the edge.
      <div className="max-w-52 min-w-0 xl:max-w-md">
        <div className="truncate font-medium" title={row.original.assetName}>
          {row.original.assetName}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          <span className="font-mono">{row.original.assetTag}</span>
          {row.original.assetManufacturer
            ? ` · ${row.original.assetManufacturer}`
            : null}
        </div>
        {/* The service rides in this cell, not a column of its own: at 1024px
            with the sidebar open a separate column pushed Situação and the PDF
            off the edge, and a withdrawn certificate must read so at a glance. */}
        {row.original.serviceName ? (
          <div
            className="truncate text-xs text-muted-foreground"
            title={row.original.serviceName}
          >
            {row.original.serviceName}
          </div>
        ) : null}
      </div>
    ),
  },
  {
    accessorKey: "approvedAt",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Emitido em" />
    ),
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-muted-foreground tabular-nums">
        {formatInstant(row.original.approvedAt, "date")}
      </span>
    ),
  },
  {
    accessorKey: "status",
    header: "Situação",
    cell: ({ row }) => <CertificateStatus certificate={row.original} />,
  },
  {
    id: "actions",
    header: () => <span className="sr-only">Baixar</span>,
    cell: ({ row }) => (
      <div className="flex justify-end">
        <DownloadButton certificate={row.original} />
      </div>
    ),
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
  const { assetId } = search;
  const committedSearch = search.q?.trim() ?? "";
  const urlPage = search.page ?? 1;
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const dateFrom = toDateParam(dateRange?.from);
  const dateTo = toDateParam(dateRange?.to);
  const filtered = Boolean(committedSearch || dateFrom || dateTo || assetId);

  // Bumped by "Limpar filtros" to drop a draft the box has not committed.
  const [searchBoxKey, setSearchBoxKey] = useState(0);
  // One layout at a time: the table and the phone rows never both render.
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

  // When scoped to one instrument every row shares the asset, so the first
  // page row labels the chip; fall back to a generic label on an empty page.
  const assetFilterLabel = assetId
    ? (rows[0]?.assetTag ?? "selecionado")
    : null;

  const clearAllFilters = () => {
    setSearchBoxKey((key) => key + 1);
    setDateRange(undefined);
    onSearchChange({ q: undefined, assetId: undefined, page: undefined });
  };

  const header = (
    <PageHeader
      title="Certificados"
      media={<RecordIconTile icon={CalibrationCertificateIcon} />}
      meta={
        available !== undefined
          ? [
              {
                id: "available",
                label: pluralize(
                  available,
                  "certificado disponível",
                  "certificados disponíveis",
                ),
              },
            ]
          : undefined
      }
      description={
        available === undefined
          ? "Seus certificados de calibração, para baixar e verificar."
          : undefined
      }
    />
  );

  // A failed request with nothing to show replaces the rows (the toolbar stays,
  // so the user can loosen the filter that failed). A failed background
  // refetch keeps the rows and says so above the list.
  const failed = Boolean(error) && !data;

  return (
    <PortalPage>
      {header}
      {error && data ? (
        <RefetchErrorAlert
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : null}
      <ListFrame stickyHeader>
        <ListToolbar>
          <ListSearchBox
            key={searchBoxKey}
            committed={committedSearch}
            onCommit={(value) =>
              onSearchChange({ q: value || undefined, page: undefined })
            }
            placeholder="Buscar por certificado, instrumento ou serviço…"
          />
          <DateRangePicker
            value={dateRange}
            onChange={(range) => {
              setDateRange(range);
              onSearchChange({ page: undefined });
            }}
            placeholder="Período de emissão"
            className="w-full sm:w-60"
          />
          {assetFilterLabel ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onSearchChange({ assetId: undefined, page: undefined })
              }
              aria-label={`Remover o filtro do instrumento ${assetFilterLabel}`}
            >
              Instrumento <span className="font-mono">{assetFilterLabel}</span>
              <HugeiconsIcon icon={Cancel01Icon} />
            </Button>
          ) : null}
        </ListToolbar>

        {failed ? (
          <QueryErrorAlert
            title="Não foi possível carregar os certificados"
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        ) : isEmpty ? (
          <div className="rounded-xl border bg-card">
            {filtered ? (
              <EmptyState
                size="sm"
                icon={CalibrationCertificateIcon}
                title="Nenhum resultado"
                description="Nenhum certificado combina com a busca e os filtros aplicados."
                actions={
                  <Button variant="outline" onClick={clearAllFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={CalibrationCertificateIcon}
                title="Nenhum certificado ainda"
                description="Quando o laboratório aprovar uma calibração, o certificado aparece aqui para baixar e verificar."
              />
            )}
          </div>
        ) : (
          <>
            {!isMobile ? (
              <DataTable
                columns={columns}
                data={rows}
                isLoading={isLoading}
                onRowClick={(certificate) =>
                  void navigate({
                    to: "/certificates/$id",
                    params: { id: certificate.jobId },
                  })
                }
                itemName="certificados"
              />
            ) : isLoading ? (
              <StackedRowsSkeleton label="Carregando certificados" />
            ) : (
              <StackedRows label="Certificados">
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
                      `Emitido em ${formatInstant(certificate.approvedAt, "date")}`,
                    ]}
                  />
                ))}
              </StackedRows>
            )}
            {data && data.pagination.total > 0 ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={data.pagination.total}
                  onPageChange={(next) =>
                    onSearchChange({ page: next > 1 ? next : undefined })
                  }
                  itemLabel="certificados"
                  label="Paginação de certificados"
                />
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
      {urlSync}

      <AuditPacksPanel />
    </PortalPage>
  );
}
