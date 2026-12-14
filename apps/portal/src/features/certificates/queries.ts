import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { PortalCertificateDetail } from "@calibra-facil/contracts/portal-client";
import { keepPreviousDataInScope } from "@calibra-facil/shared/query-scope";

import { usePortalKeys } from "@/lib/portal-keys";
import { retryUnlessClientError } from "@/lib/api-fetch";
import { portalAuditPacksApi } from "@/lib/portal-clients/audit-packs";
import { portalCertificatesApi } from "@/lib/portal-clients/certificates";

export type CertificatesFilters = {
  page: number;
  limit: number;
  search: string;
  dateFrom: string;
  dateTo: string;
  assetId: number | undefined;
};

export function useCertificates(filters: CertificatesFilters) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.certificatesPage(filters),
    queryFn: () =>
      portalCertificatesApi.list({
        query: {
          page: filters.page,
          limit: filters.limit,
          query: filters.search || undefined,
          dateFrom: filters.dateFrom || undefined,
          dateTo: filters.dateTo || undefined,
          assetId: filters.assetId || undefined,
        },
      }),
    placeholderData: keepPreviousDataInScope(keys.certificates),
    retry: retryUnlessClientError,
  });
}

export function useCertificateDetail(id: string) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.certificate(id),
    queryFn: (): Promise<PortalCertificateDetail> =>
      portalCertificatesApi.get({ params: { id } }),
    retry: retryUnlessClientError,
  });
}

export function useAuditPacks() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.auditPacks,
    queryFn: () => portalAuditPacksApi.list(),
    refetchInterval: (query) =>
      query.state.data?.data.some(
        (pack) => pack.status === "PENDING" || pack.status === "PROCESSING",
      )
        ? 5_000
        : false,
  });
}

type AuditPackRequest = Parameters<
  typeof portalAuditPacksApi.request
>[0]["body"];

export function useRequestAuditPack(callbacks: {
  onSuccess: () => void;
  onError: (error: Error) => void;
}) {
  const queryClient = useQueryClient();
  const keys = usePortalKeys();
  return useMutation({
    mutationFn: (body: AuditPackRequest) =>
      portalAuditPacksApi.request({ body }, { serverErrorMessage: true }),
    onSuccess: async () => {
      callbacks.onSuccess();
      await queryClient.invalidateQueries({ queryKey: keys.auditPacks });
    },
    onError: callbacks.onError,
  });
}
