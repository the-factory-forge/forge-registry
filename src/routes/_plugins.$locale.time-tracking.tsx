import { createFileRoute, redirect } from "@tanstack/react-router";

import { timeSearch } from "@/showroom/time-routing";

export const Route = createFileRoute("/_plugins/$locale/time-tracking")({
  validateSearch: (s) => ({
    ...timeSearch(s),
    tab: s.tab === "public-holidays" ? "public-holidays" : undefined,
  }),
  beforeLoad: ({ params, search, location }) => {
    const { tab, ...rest } = search;
    throw redirect({
      to: "/$locale/time/$",
      params: { locale: params.locale, _splat: tab ?? "tracking" },
      search: rest,
      hash: location.hash,
      replace: true,
    });
  },
});
