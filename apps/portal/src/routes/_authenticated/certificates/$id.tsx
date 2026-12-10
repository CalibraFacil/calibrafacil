import { createFileRoute } from "@tanstack/react-router";

import { CertificateDetailPage } from "@/features/certificates/certificate-detail-page";

export const Route = createFileRoute("/_authenticated/certificates/$id")({
  component: CertificateDetailRoute,
});

function CertificateDetailRoute() {
  const { id } = Route.useParams();
  return <CertificateDetailPage id={id} />;
}
