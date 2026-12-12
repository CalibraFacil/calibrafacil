import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  CertificatesPage,
  type CertificatesSearch,
} from "@/features/certificates/certificates-page";

function positiveInteger(value: unknown, min: number): number | undefined {
  const number = Number(value);
  return Number.isInteger(number) && number >= min ? number : undefined;
}

export const Route = createFileRoute("/_authenticated/certificates/")({
  validateSearch: (search: Record<string, unknown>): CertificatesSearch => ({
    tab: search.tab === "packs" ? "packs" : undefined,
    /** Per-instrument archive: deep-link the list scoped to one asset. */
    assetId: positiveInteger(search.assetId, 1),
    q:
      typeof search.q === "string" && search.q.trim() !== ""
        ? search.q
        : undefined,
    page: positiveInteger(search.page, 2),
  }),
  component: CertificatesRoute,
});

function CertificatesRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  return (
    <CertificatesPage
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
