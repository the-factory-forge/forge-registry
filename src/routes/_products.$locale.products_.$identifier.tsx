import { createFileRoute, notFound } from "@tanstack/react-router";

import { catalogProduct, productCategoryNames, ProductDetail } from "@/components/plugins/products";
import { resolvePublicIdentifier } from "@/components/utils/public-identifier";
import { previewImageUrl } from "@/showroom/photo-library";
import { usePreviewData } from "@/showroom/preview-category-data";
import { PreviewLanguageSwitcher } from "@/showroom/preview-language-switcher";
import { ProductsPreviewNavigation } from "@/showroom/products/products-preview";
import { getProductsPreviewStore } from "@/showroom/products/products-store";
import { requireCanonicalRecord } from "@/showroom/public-record";
import { ShowroomLink, useShowroomHydrated } from "@/showroom/routing";
import { notFoundHead, showroomHead } from "@/showroom/seo";
import { ShowroomPreview } from "@/showroom/showroom-preview";

export const Route = createFileRoute("/_products/$locale/products_/$identifier")({
  preloadStaleTime: 0,
  loader: {
    staleReloadMode: "blocking",
    handler: async ({ params, location }) => {
      const { identifier, locale } = params;
      const record = await resolvePublicIdentifier(identifier, (field, value) =>
        getProductsPreviewStore().rows.find(
          (product) => product.published && product[field] === value,
        ),
      );
      const product = catalogProduct(
        requireCanonicalRecord(record, identifier, `/${locale}/products`, location),
        locale,
      );
      return {
        ...product,
        categoryNames: productCategoryNames(product, getProductsPreviewStore().categories, locale),
      };
    },
  },
  head: ({ loaderData, match }) =>
    loaderData
      ? showroomHead({
          title: loaderData.name,
          description: loaderData.description || loaderData.name,
          path: match.pathname,
        })
      : notFoundHead(),
  component: ProductDetailPreview,
});

function ProductDetailPreview() {
  const loaded = Route.useLoaderData();
  const { locale } = Route.useParams();
  const hydrated = useShowroomHydrated();
  const { categories } = usePreviewData();
  const record =
    hydrated && getProductsPreviewStore().rows.find((p) => p.id === loaded.id && p.published);
  if (hydrated && !record) throw notFound();
  const product = record ? catalogProduct(record, locale) : loaded;
  const names = record ? productCategoryNames(record, categories, locale) : loaded.categoryNames;
  return (
    <ShowroomPreview
      width="narrow"
      navigation={<ProductsPreviewNavigation />}
      controls={<PreviewLanguageSwitcher />}
    >
      <ProductDetail
        product={product}
        categoryNames={names}
        imageUrl={previewImageUrl}
        locale={locale}
        currency="CHF"
        backHref={`/${locale}/products`}
        linkComponent={ShowroomLink}
      />
    </ShowroomPreview>
  );
}
