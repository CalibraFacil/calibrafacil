import { lazy, Suspense } from "react";
import {
  Outlet,
  createRootRouteWithContext,
  useRouterState,
} from "@tanstack/react-router";
import { QueryClientProvider } from "@tanstack/react-query";

import type { QueryClient } from "@tanstack/react-query";

import { BrandingProvider } from "@/features/branding/branding-context";
import { routeTitle } from "@/lib/route-registry";
import {
  prefetchBranding,
  settleBrandingForFirstPaint,
} from "@/features/branding/queries";

const ToastProvider = lazy(() =>
  import("@calibra-facil/ui/toast").then((module) => ({
    default: module.ToastProvider,
  })),
);

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
}>()({
  beforeLoad: ({ context }) => {
    void prefetchBranding(context.queryClient);
  },
  loader: ({ context }) => settleBrandingForFirstPaint(context.queryClient),
  component: RootComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pageTitle = useRouterState({
    select: (state) => routeTitle(state.location.pathname),
  });

  return (
    <QueryClientProvider client={queryClient}>
      <BrandingProvider pageTitle={pageTitle}>
        <Outlet />
        <Suspense fallback={null}>
          <ToastProvider position="top-center" />
        </Suspense>
      </BrandingProvider>
    </QueryClientProvider>
  );
}
