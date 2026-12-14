import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/reliability/")({
  beforeLoad: () => {
    throw redirect({
      to: "/assets",
      search: { view: "reliability" },
      replace: true,
    });
  },
});
