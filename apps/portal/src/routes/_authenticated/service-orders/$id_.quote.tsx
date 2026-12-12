import { createFileRoute } from "@tanstack/react-router";
import { QuoteApprovalPage } from "@/features/service-orders/quote-approval-page";

export const Route = createFileRoute(
  "/_authenticated/service-orders/$id_/quote",
)({ component: QuoteApprovalRoute });

function QuoteApprovalRoute() {
  const { id } = Route.useParams();

  return <QuoteApprovalPage id={id} />;
}
