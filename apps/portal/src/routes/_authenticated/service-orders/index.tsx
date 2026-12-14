import { createFileRoute, redirect } from "@tanstack/react-router";
import { SERVICE_ORDER_STATUS } from "@calibra-facil/shared/service-orders";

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
