import { createFileRoute, redirect } from "@tanstack/react-router";
import { SERVICE_ORDER_STATUS } from "@calibra-facil/shared/service-orders";

/**
 * The service-order list now lives in Pedidos, filtered to orders. The route
 * stays so old links, e-mails and bookmarks land there with their filter.
 */
export const Route = createFileRoute("/_authenticated/service-orders/")({
  beforeLoad: ({ search }: { search: Record<string, unknown> }) => {
    throw redirect({
      to: "/requests",
      search: {
        tipo: "os",
        status: SERVICE_ORDER_STATUS.parse(search.status) ?? undefined,
        q:
          typeof search.q === "string" && search.q.trim() !== ""
            ? search.q
            : undefined,
      },
      replace: true,
    });
  },
});
