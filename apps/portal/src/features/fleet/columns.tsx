import { assetTypeLabel } from "@calibra-facil/shared/asset-type-catalog";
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

const tagColumn: ColumnDef<FleetAsset> = {
  accessorKey: "tag",
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title={t`Tag / série`} />
  ),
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
  meta: { cellClassName: "w-full min-w-48 max-w-0" },
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title={t`Instrumento`} />
  ),
  cell: ({ row }) => {
    const asset = row.original;
    const detail = [
      assetTypeLabel(asset.assetTypeSlug, asset.assetTypeName),
      asset.manufacturer,
    ]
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
  meta: { empty: () => t`Sem data prevista` },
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
  accessorKey: "lastCalibrationDate",
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title={t`Último certificado`} />
  ),
  meta: { empty: () => t`Sem certificado` },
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

export const fleetColumnsNarrow: ColumnDef<FleetAsset>[] = fleetColumns.filter(
  (column) => column !== lastCertificateColumn,
);
