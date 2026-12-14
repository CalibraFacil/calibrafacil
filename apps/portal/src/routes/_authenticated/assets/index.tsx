import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { FleetPage, type FleetSearch } from "@/features/fleet/fleet-page";
import { isInstrumentView } from "@/features/fleet/instrument-view";
import { isCalibrationFilter } from "@/lib/calibration-status";

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function positivePage(value: unknown): number | undefined {
  const page = Number(value);
  return Number.isInteger(page) && page > 1 ? page : undefined;
}

export const Route = createFileRoute("/_authenticated/assets/")({
  validateSearch: (search: Record<string, unknown>): FleetSearch => ({
    view: isInstrumentView(search.view) ? search.view : undefined,
    month:
      typeof search.month === "string" && MONTH_PATTERN.test(search.month)
        ? search.month
        : undefined,
    dueStatus: isCalibrationFilter(search.dueStatus)
      ? search.dueStatus
      : undefined,
    q:
      typeof search.q === "string" && search.q.trim() !== ""
        ? search.q
        : undefined,
    page: positivePage(search.page),
  }),
  component: AssetsRoute,
});

function AssetsRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  return (
    <FleetPage
      search={search}
      onSearchChange={(next) => {
        void navigate({
          from: Route.fullPath,
          search: (previous) => ({ ...previous, ...next }),
          replace: true,
        });
      }}
    />
  );
}
