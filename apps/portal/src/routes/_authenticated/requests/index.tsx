import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CALIBRATION_REQUEST_STATUS } from "@calibra-facil/schemas/machines";
import {
  RequestsPage,
  type RequestsSearch,
} from "@/features/requests/requests-page";

function positivePage(value: unknown): number | undefined {
  const page = Number(value);
  return Number.isInteger(page) && page > 1 ? page : undefined;
}

export const Route = createFileRoute("/_authenticated/requests/")({
  validateSearch: (search: Record<string, unknown>): RequestsSearch => ({
    status: CALIBRATION_REQUEST_STATUS.parse(search.status) ?? undefined,
    q:
      typeof search.q === "string" && search.q.trim() !== ""
        ? search.q
        : undefined,
    page: positivePage(search.page),
  }),
  component: RequestsRoute,
});

function RequestsRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  return (
    <RequestsPage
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
