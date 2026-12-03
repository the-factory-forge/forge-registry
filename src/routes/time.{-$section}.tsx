import { createFileRoute, redirect } from "@tanstack/react-router";

import { timeSearch, timeSection } from "@/showroom/time-routing";

export const Route = createFileRoute("/time/{-$section}")({
  validateSearch: timeSearch,
  beforeLoad: ({ params, search, location }) => {
    throw redirect({
      to: "/$locale/time/$",
      params: { locale: "en", _splat: timeSection(params.section) },
      search,
      hash: location.hash,
      replace: true,
    });
  },
});
