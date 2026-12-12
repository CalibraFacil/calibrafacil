import { createFileRoute, redirect } from "@tanstack/react-router";

/** Reliability is a view of Instrumentos now (`/assets?view=reliability`). */
export const Route = createFileRoute("/_authenticated/reliability/")({
  beforeLoad: () => {
    throw redirect({
      to: "/assets",
      search: { view: "reliability" },
      replace: true,
    });
  },
});
