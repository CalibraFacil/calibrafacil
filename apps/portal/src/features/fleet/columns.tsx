import { type ColumnDef } from "@tanstack/react-table";
import { Link } from "@tanstack/react-router";
import { HugeiconsIcon } from "@hugeicons/react";
import { RepeatIcon } from "@hugeicons/core-free-icons";

import { Button } from "@calibra-facil/ui/button";
import { DataTableColumnHeader } from "@calibra-facil/ui/data-table-column-header";
import { StatusPill } from "@/components/status-pill";
import { getInstrumentStatus } from "@/lib/calibration-status";
import { assetFamilyIcon } from "@/lib/asset-family-icon";
import type { FleetAsset } from "./types";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";

/**
 * Sortable column ids deliberately match the `sortBy` values accepted by
 * `/api/portal/assets` — the page maps the table's sorting state straight to
 * query params. Columns outside that enum keep `enableSorting: false`.
 */
export const fleetColumns: ColumnDef<FleetAsset>[] = [
  {
    accessorKey: "tag",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Tag / série" />
    ),
    // Both identifiers in one column: the table has to fit beside an open
    // sidebar at 1024px without sideways scrolling, so serial number and tag
    // share a cell instead of taking two.
    cell: ({ row }) => (
      <div className="font-mono text-xs">
        <p className="font-medium whitespace-nowrap">{row.original.tag}</p>
        <p
          className="text-muted-foreground max-w-32 truncate"
          title={`Nº de série ${row.original.serialNumber}`}
        >
          {row.original.serialNumber}
        </p>
      </div>
    ),
  },
  {
    accessorKey: "name",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Instrumento" />
    ),
    cell: ({ row }) => (
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <HugeiconsIcon
            icon={assetFamilyIcon(row.original.assetTypeSlug)}
            aria-hidden
            className="size-4.5"
          />
        </span>
        <div className="min-w-0">
          {/* Wrapping, not truncating: a nowrap line sets the column's
              minimum width to the whole name and pushes the table wider than
              the page column at 1024px. */}
          <p className="line-clamp-2 font-medium">{row.original.name}</p>
          <p className="text-muted-foreground line-clamp-2 text-xs">
            {row.original.assetTypeName}
            {row.original.manufacturer ? ` · ${row.original.manufacturer}` : ""}
          </p>
        </div>
      </div>
    ),
  },
  {
    // Sorting by the last calibration date orders the fleet by how recently
    // each instrument was certified — the server has no per-certificate sort.
    accessorKey: "lastCalibrationDate",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Último certificado" />
    ),
    cell: ({ row }) => {
      const certificate = row.original.lastCertificate;
      if (!certificate) {
        return <span className="text-muted-foreground text-sm">—</span>;
      }
      return (
        <div className="text-sm">
          <Link
            to="/certificates/$id"
            params={{ id: certificate.jobId }}
            className="font-mono whitespace-nowrap hover:underline"
          >
            {certificate.jobId}
          </Link>
          <p className="text-muted-foreground text-xs">
            {formatInstant(certificate.approvedAt, "date-medium")}
          </p>
        </div>
      );
    },
  },
  {
    accessorKey: "nextCalibrationDate",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Próx. calibração" />
    ),
    cell: ({ row }) => {
      const status = getInstrumentStatus({
        nextCalibrationDate: row.original.nextCalibrationDate,
      });
      // The instrument's overall status (it can be "no laboratório") leads;
      // the date and its distance follow, so the old Status column is not
      // needed to fit the table beside an open sidebar.
      const overall = getInstrumentStatus(row.original);
      return (
        <div className="flex flex-col items-start gap-1 text-sm">
          <StatusPill tone={overall.tone}>{overall.label}</StatusPill>
          <span className="whitespace-nowrap tabular-nums">
            {formatCalendarDate(
              row.original.nextCalibrationDate,
              "date-medium",
            )}
          </span>
          {status.daysDelta !== null ? (
            <p className="text-muted-foreground text-xs">
              {status.description}
            </p>
          ) : null}
        </div>
      );
    },
  },
  {
    id: "actions",
    header: () => <span className="sr-only">Ações</span>,
    cell: ({ row }) => (
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Solicitar calibração de ${row.original.name}`}
        render={
          <Link to="/requests/new" search={{ assetIds: [row.original.id] }} />
        }
      >
        <HugeiconsIcon icon={RepeatIcon} />
      </Button>
    ),
  },
];
