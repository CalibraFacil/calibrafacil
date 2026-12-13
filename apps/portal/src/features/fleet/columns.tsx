import { t } from "@lingui/core/macro";
import { type ColumnDef } from "@tanstack/react-table";
import { Link } from "@tanstack/react-router";
import { RepeatIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import { DataTableColumnHeader } from "@calibra-facil/ui/data-table-column-header";
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from "@calibra-facil/ui/table-cells";
import { StatusPill } from "@/components/status-pill";
import { getInstrumentStatus } from "@/lib/calibration-status";
import { assetFamilyIcon } from "@/lib/asset-family-icon";
import type { FleetAsset } from "./types";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";

/**
 * The fleet list is a `rich` table (two-line identity rows, 56 px).
 *
 * Sortable column ids deliberately match the `sortBy` values accepted by
 * `/api/portal/assets` — the page maps the table's sorting state straight to
 * query params. Columns outside that enum keep `enableSorting: false`.
 */
const tagColumn: ColumnDef<FleetAsset> = {
  accessorKey: "tag",
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title={t`Tag / série`} />
  ),
  // Identifiers: mono and never truncated (the column takes the width it
  // needs); both in one cell so the table fits beside an open sidebar.
  cell: ({ row }) => (
    <TwoLineCell
      primary={
        <span className="font-mono font-medium">{row.original.tag}</span>
      }
      secondary={<span className="font-mono">{row.original.serialNumber}</span>}
    />
  ),
};

const nameColumn: ColumnDef<FleetAsset> = {
  accessorKey: "name",
  // The elastic column: it takes the width the others leave and truncates, so
  // the table fits beside an open sidebar without scrolling sideways.
  meta: { cellClassName: "w-full min-w-48 max-w-0" },
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title={t`Instrumento`} />
  ),
  // The identity cell holds the row's real link (open in a new tab, copy
  // address); the row click is a convenience for the mouse.
  cell: ({ row }) => {
    const asset = row.original;
    const detail = [asset.assetTypeName, asset.manufacturer]
      .filter(Boolean)
      .join(" · ");
    const FamilyIcon = assetFamilyIcon(asset.assetTypeSlug);
    return (
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <FamilyIcon aria-hidden className="size-4.5" />
        </span>
        <TwoLineCell
          primary={
            <TruncatedText size="lg" text={asset.name} className="font-medium">
              <Link
                to="/assets/$id"
                params={{ id: asset.publicId }}
                className="hover:underline"
              >
                {asset.name}
              </Link>
            </TruncatedText>
          }
          secondary={
            detail ? (
              <TruncatedText size="lg" text={detail}>
                {detail}
              </TruncatedText>
            ) : undefined
          }
        />
      </div>
    );
  },
};

const statusColumn: ColumnDef<FleetAsset> = {
  id: "status",
  header: () => t`Situação`,
  enableSorting: false,
  // The instrument's overall status (it can be "no laboratório") leads.
  cell: ({ row }) => {
    const overall = getInstrumentStatus(row.original);
    return <StatusPill tone={overall.tone}>{overall.label}</StatusPill>;
  },
};

const nextCalibrationColumn: ColumnDef<FleetAsset> = {
  accessorKey: "nextCalibrationDate",
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title={t`Próx. calibração`} />
  ),
  cell: ({ row }) => {
    const { nextCalibrationDate } = row.original;
    if (!nextCalibrationDate) return <EmptyValue />;
    const status = getInstrumentStatus({ nextCalibrationDate });
    return (
      <TwoLineCell
        primary={formatCalendarDate(nextCalibrationDate, "date-medium")}
        secondary={status.daysDelta !== null ? status.description : undefined}
      />
    );
  },
};

const lastCertificateColumn: ColumnDef<FleetAsset> = {
  // Sorting by the last calibration date orders the fleet by how recently
  // each instrument was certified — the server has no per-certificate sort.
  accessorKey: "lastCalibrationDate",
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title={t`Último certificado`} />
  ),
  cell: ({ row }) => {
    const certificate = row.original.lastCertificate;
    if (!certificate) return <EmptyValue />;
    return (
      <TwoLineCell
        primary={
          <Link
            to="/certificates/$id"
            params={{ id: certificate.jobId }}
            className="font-mono hover:underline"
          >
            {certificate.jobId}
          </Link>
        }
        secondary={formatInstant(certificate.approvedAt, "date-medium")}
      />
    );
  },
};

const actionsColumn: ColumnDef<FleetAsset> = {
  id: "actions",
  // No header: DataTable names the column "Ações" for screen readers.
  enableSorting: false,
  cell: ({ row }) => (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={t`Solicitar calibração de ${{ name: row.original.name }}`}
      render={
        <Link to="/requests/new" search={{ assetIds: [row.original.id] }} />
      }
    >
      <RepeatIcon />
    </Button>
  ),
};

export const fleetColumns: ColumnDef<FleetAsset>[] = [
  tagColumn,
  nameColumn,
  statusColumn,
  nextCalibrationColumn,
  lastCertificateColumn,
  actionsColumn,
];

/**
 * Below `xl` (the page column is narrow beside an open sidebar) the
 * "Último certificado" column is left out instead of scrolling the table
 * sideways; the certificate stays one click away on the instrument's page.
 */
export const fleetColumnsNarrow: ColumnDef<FleetAsset>[] = fleetColumns.filter(
  (column) => column !== lastCertificateColumn,
);
