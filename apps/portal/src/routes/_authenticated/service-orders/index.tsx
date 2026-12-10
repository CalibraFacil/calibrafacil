import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SERVICE_ORDER_STATUS } from "@calibra-facil/shared/service-orders";
import {
  ServiceOrdersPage,
  type ServiceOrdersSearch,
} from "@/features/service-orders/service-orders-page";

function positivePage(value: unknown): number | undefined {
  const page = Number(value);
  return Number.isInteger(page) && page > 1 ? page : undefined;
}

export const Route = createFileRoute("/_authenticated/service-orders/")({
  validateSearch: (search: Record<string, unknown>): ServiceOrdersSearch => ({
    status: SERVICE_ORDER_STATUS.parse(search.status) ?? undefined,
    q:
      typeof search.q === "string" && search.q.trim() !== ""
        ? search.q
        : undefined,
    page: positivePage(search.page),
  }),
  component: ServiceOrdersRoute,
});

function ServiceOrdersRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  return (
    <ServiceOrdersPage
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
