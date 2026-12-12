import { useQueries, useQuery } from "@tanstack/react-query";
import type { PortalServiceOrderDetail } from "@calibra-facil/contracts/portal-client";

import { retryUnlessClientError } from "@/lib/api-fetch";
import { usePortalKeys } from "@/lib/portal-keys";
import { portalApi } from "@/lib/portal-api";
import { useOotEvents } from "@/features/reliability/queries";
import { useOotNotifications } from "@/features/out-of-tolerance/queries";
import {
  serviceOrderMatchesAsset,
  type Asset,
  type InstrumentTimelineSources,
} from "./instrument-timeline";

/**
 * How many of the customer's most recent requests the instrument page opens to
 * find the ones naming this instrument. The request list does not say which
 * instruments a request holds (only its detail does) and takes no `assetId`
 * filter [API], so the page reads one detail per request: bounded here.
 */
export const TIMELINE_REQUEST_LIMIT = 20;
const SERVICE_ORDER_LIMIT = 50;

/**
 * The sources of the instrument timeline (`buildInstrumentTimeline`). Each
 * query shares its key and response shape with the page that owns it (the
 * request and service-order lists and details, the out-of-tolerance lists),
 * so opening one of those pages next reads from the cache.
 */
export function useInstrumentTimelineSources(asset: Asset) {
  const keys = usePortalKeys();

  const requestFilters = {
    page: 1,
    limit: TIMELINE_REQUEST_LIMIT,
    search: "",
    statusFilter: "",
  };
  const requestsQuery = useQuery({
    queryKey: keys.requestsPage(requestFilters),
    queryFn: () =>
      portalApi.requests.list({
        query: { page: 1, limit: TIMELINE_REQUEST_LIMIT },
      }),
    retry: retryUnlessClientError,
  });
  const requestIds = (requestsQuery.data?.data ?? []).map((request) =>
    String(request.id),
  );
  const requestDetails = useQueries({
    queries: requestIds.map((id) => ({
      queryKey: keys.requestDetail(id),
      queryFn: () => portalApi.requests.get({ params: { id } }),
      retry: retryUnlessClientError,
    })),
  });

  // The list searches the instrument's serial (or its name when it has none)
  // server-side; the exact match is `serviceOrderMatchesAsset`.
  const search = asset.serialNumber.trim() || asset.name.trim();
  const orderFilters = {
    page: 1,
    limit: SERVICE_ORDER_LIMIT,
    search,
    statusFilter: "",
  };
  const ordersQuery = useQuery({
    queryKey: keys.serviceOrdersPage(orderFilters),
    queryFn: () =>
      portalApi.serviceOrders.list({
        query: { page: 1, limit: SERVICE_ORDER_LIMIT, query: search },
      }),
    retry: retryUnlessClientError,
  });
  const matchedOrders = (ordersQuery.data?.data ?? []).filter((order) =>
    serviceOrderMatchesAsset(order, asset),
  );
  const orderDetails = useQueries({
    queries: matchedOrders.map((order) => ({
      queryKey: keys.serviceOrder(order.publicId),
      queryFn: async () => {
        const result = await portalApi.serviceOrders.get({
          params: { id: order.publicId },
        });
        return result.data;
      },
      retry: retryUnlessClientError,
    })),
  });

  const ootEventsQuery = useOotEvents();
  const ootNoticesQuery = useOotNotifications();

  const serviceOrderDetails = new Map<string, PortalServiceOrderDetail>();
  matchedOrders.forEach((order, index) => {
    const detail = orderDetails[index]?.data;
    if (detail) serviceOrderDetails.set(order.publicId, detail);
  });

  const sources: InstrumentTimelineSources = {
    asset,
    requests: requestDetails.flatMap((query) =>
      query.data ? [query.data] : [],
    ),
    serviceOrders: ordersQuery.data?.data ?? [],
    serviceOrderDetails,
    ootEvents: ootEventsQuery.data ?? [],
    ootNotices: ootNoticesQuery.data?.data ?? [],
  };

  const queries = [
    requestsQuery,
    ordersQuery,
    ootEventsQuery,
    ootNoticesQuery,
    ...requestDetails,
    ...orderDetails,
  ];

  return {
    sources,
    /** Some source has not answered yet (the timeline shows a skeleton row). */
    isLoading: queries.some((query) => query.isPending && query.isFetching),
    /** Some source failed: the timeline says it may be incomplete. */
    isError: queries.some((query) => query.isError),
    retry: () => {
      for (const query of queries) {
        if (query.isError) void query.refetch();
      }
    },
    /** The customer has more requests than the page opened. */
    requestsTruncated:
      (requestsQuery.data?.pagination.total ?? 0) > TIMELINE_REQUEST_LIMIT,
    /**
     * The sources the rail's next action reads (orders, out-of-tolerance
     * events and notices) have answered, or failed.
     */
    actionReady: [ordersQuery, ootEventsQuery, ootNoticesQuery].every(
      (query) => !query.isPending,
    ),
  };
}
