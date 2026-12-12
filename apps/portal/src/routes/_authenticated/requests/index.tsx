import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CALIBRATION_REQUEST_STATUS } from "@calibra-facil/schemas/machines";
import { SERVICE_ORDER_STATUS } from "@calibra-facil/shared/service-orders";
import {
  RequestsPage,
  type RequestsSearch,
} from "@/features/requests/requests-page";

function positivePage(value: unknown): number | undefined {
  const page = Number(value);
  return Number.isInteger(page) && page > 1 ? page : undefined;
}

function parseTipo(value: unknown): RequestsSearch["tipo"] {
  return value === "solicitacao" || value === "os" ? value : undefined;
}

/** A status only means something with its kind: each kind has its own machine. */
function parseStatus(
  tipo: RequestsSearch["tipo"],
  value: unknown,
): RequestsSearch["status"] {
  if (tipo === "solicitacao")
    return CALIBRATION_REQUEST_STATUS.parse(value) ?? undefined;
  if (tipo === "os") return SERVICE_ORDER_STATUS.parse(value) ?? undefined;
  return undefined;
}

export const Route = createFileRoute("/_authenticated/requests/")({
  validateSearch: (search: Record<string, unknown>): RequestsSearch => {
    const tipo = parseTipo(search.tipo);
    return {
      tipo,
      status: parseStatus(tipo, search.status),
      q:
        typeof search.q === "string" && search.q.trim() !== ""
          ? search.q
          : undefined,
      page: positivePage(search.page),
    };
  },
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
