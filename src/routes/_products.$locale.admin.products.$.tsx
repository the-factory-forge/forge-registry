import { createFileRoute, redirect } from "@tanstack/react-router";

import { ProductsPreview } from "@/showroom/products/products-preview";
import { showroomHead } from "@/showroom/seo";

export const Route = createFileRoute("/_products/$locale/admin/products/$")({
  beforeLoad: ({ params }) => {
    if (params._splat?.replace(/\/$/, "") === "categories")
      throw redirect({
        to: "/categories",
        search: { lang: params.locale === "fr" ? "fr" : undefined },
        replace: true,
      });
  },
  head: ({ match }) =>
    showroomHead({
      title: "Product administration demo",
      description: "Try adding, editing and publishing products in a sample catalog.",
      path: match.pathname,
      noIndex: true,
    }),
  component: () => <ProductsPreview staff />,
});
