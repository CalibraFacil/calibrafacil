import { createFileRoute, redirect } from "@tanstack/react-router";

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * The calendar is a view of Instrumentos now (`/assets?view=calendar`); the
 * old address, with its month, keeps working.
 */
export const Route = createFileRoute("/_authenticated/calendar/")({
  beforeLoad: ({ search }) => {
    const month =
      typeof search === "object" &&
      search !== null &&
      "month" in search &&
      typeof search.month === "string" &&
      MONTH_PATTERN.test(search.month)
        ? search.month
        : undefined;
    throw redirect({
      to: "/assets",
      search: { view: "calendar", month },
      replace: true,
    });
  },
});
