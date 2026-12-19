import { Link as RouterLink, notFound, useNavigate } from "@tanstack/react-router";
import { createContext, useContext, useState, type ReactNode } from "react";

import {
  ProductCatalog,
  ProductDirectory,
  productCatalogSearchLimit,
  type ProductCategory,
  ProductForm,
  catalogProduct,
  defaultProductSort,
  productSortFields,
  productStatuses,
  type Product,
} from "@/components/plugins/products";
import { TablePagination } from "@/components/table-pagination";
import { publicRecordPath } from "@/components/utils/public-identifier";
import { sortTableRows } from "@/components/utils/table-sort-state";
import { isLocale } from "@/lib/i18n/config";
import { DirectoryStateControl } from "@/showroom/directory-state-control";
import { previewImageUrl, previewImageDetails, uploadPreviewPhoto } from "@/showroom/photo-library";
import { usePreviewData } from "@/showroom/preview-category-data";
import { PreviewNavigationSections } from "@/showroom/preview-controls";
import { PreviewLanguageSwitcher } from "@/showroom/preview-language-switcher";
import {
  ShowroomLink,
  useShowroomParams,
  categoryHref,
  useClearRetiredCategory,
  useShowroomHydrated,
  useShowroomQuery,
  useShowroomTableStatus,
  useShowroomTablePage,
  useShowroomTableSort,
} from "@/showroom/routing";
import { ShowroomPreview } from "@/showroom/showroom-preview";
import { frenchSlugLinkLabels } from "@/showroom/slug-link-labels";

import { sampleProducts } from "./products-samples";
import {
  createProductsPreviewActions,
  getProductsPreviewStore,
  type PreviewClient,
} from "./products-store";

const productLocales = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
];

const ProductsContext = createContext<{
  products: Product[];
  categories: ProductCategory[];
  client: PreviewClient;
  fail: boolean;
  setFail: (value: boolean) => void;
} | null>(null);

export function ProductsPreviewProvider({ children }: { children: ReactNode }) {
  const [productsStore] = useState(getProductsPreviewStore);
  const { categories } = usePreviewData();
  const hydrated = useShowroomHydrated();
  const [{ rows: products, fail }, setSnapshot] = useState(() => ({
    ...productsStore,
    fail: false,
  }));
  const [actions] = useState(() => createProductsPreviewActions(productsStore, setSnapshot));
  return (
    <ProductsContext.Provider
      value={{ products: hydrated ? products : sampleProducts, categories, fail, ...actions }}
    >
      {children}
    </ProductsContext.Provider>
  );
}

export function ProductsPreviewNavigation() {
  const { locale, segments } = useShowroomParams();
  return (
    <PreviewNavigationSections
      publicLinks={<ShowroomLink href={`/${locale}/products`}>Cards</ShowroomLink>}
      adminLinks={
        <>
          <RouterLink
            to="/$locale/admin/products/$"
            params={{ locale, _splat: "" }}
            activeOptions={{ exact: segments[0] === "categories" }}
          >
            Table
          </RouterLink>
          <ShowroomLink href={categoryHref(locale)}>Categories</ShowroomLink>
        </>
      }
    />
  );
}

export function ProductsPreview({ staff = false }: { staff?: boolean }) {
  const state = useContext(ProductsContext);
  if (!state) throw new Error("Products preview provider required");
  const { products, categories, client, fail, setFail } = state;
  const { locale, segments } = useShowroomParams();
  const navigate = useNavigate();
  const { query, update } = useShowroomQuery();
  const statusFilter = useShowroomTableStatus("products", productStatuses);
  const sorting = useShowroomTableSort("products", productSortFields);
  const { page, setPage, search, setSearch } = useShowroomTablePage(staff ? "products" : "catalog");
  const [view, setView] = useState("ready");

  const publicHref = "/" + locale + "/products";
  const adminHref = "/" + locale + "/admin/products";
  const id = segments[0];
  const record = products.find((p) => p.id === id);

  const isEditor = staff && Boolean(id);
  const publishedIds = new Set(
    products.filter((p) => p.published).flatMap((p) => p.categoryIds ?? []),
  );
  const publicCategories = categories.filter((c) => publishedIds.has(c.id));
  const categoryId = publicCategories.find((c) => c.id === query.category)?.id;
  useClearRetiredCategory(!staff && query.category !== undefined && !categoryId, publicHref);
  if (!isLocale(locale) || segments.length > 1 || (id && id !== "new" && !record)) throw notFound();
  const trimmedSearch = search.trim();
  const activeSearch =
    !staff && trimmedSearch.length > productCatalogSearchLimit ? "" : trimmedSearch;
  const searchText = activeSearch.toLocaleLowerCase(locale);
  const rows = sortTableRows(
    view === "empty"
      ? []
      : products.filter((p) =>
          staff
            ? (!statusFilter.statusFilter ||
                p.published === (statusFilter.statusFilter === "published")) &&
              p.name.toLocaleLowerCase(locale).includes(searchText)
            : p.published &&
              (!categoryId || p.categoryIds?.includes(categoryId)) &&
              (!searchText ||
                catalogProduct(p, locale).name.toLocaleLowerCase(locale).includes(searchText)),
        ),
    staff ? (sorting.sort ?? defaultProductSort) : defaultProductSort,
    (p, field) => (field === "published" ? Number(p.published) : p[field]),
    (p) => p.id,
    locale,
  );
  const size = 10;
  const pageCount = Math.max(1, Math.ceil(rows.length / size));
  const pageNumber = Math.min(page, pageCount);
  const list = {
    products: rows.slice((pageNumber - 1) * size, pageNumber * size),
    currency: "CHF",
    locale,
    loading: view === "loading",
    error: view === "error",
    onRetry: () => setView("ready"),
    pagination: (staff || pageCount > 1) && (
      <TablePagination
        summary={
          staff && view !== "error" && view !== "loading"
            ? rows.length + (rows.length === 1 ? " product" : " products")
            : undefined
        }
        disabled={view === "loading" || view === "error"}
        page={pageNumber}
        pageCount={pageCount}
        previousLabel={staff ? "Previous" : undefined}
        nextLabel={staff ? "Next" : undefined}
        previousDisabled={pageNumber === 1}
        nextDisabled={pageNumber === pageCount}
        onPrevious={() => setPage(pageNumber - 1)}
        onNext={() => setPage(pageNumber + 1)}
      />
    ),
  };
  return (
    <ShowroomPreview
      navigation={<ProductsPreviewNavigation />}
      controls={
        <div className="grid gap-4">
          <PreviewLanguageSwitcher />
          {!isEditor && (
            <DirectoryStateControl
              label="List state"
              value={view}
              onChange={setView}
              includeEmpty
            />
          )}
          {staff && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
              Simulate a failed save
            </label>
          )}
        </div>
      }
    >
      {isEditor ? (
        <ProductForm
          labels={
            locale === "fr"
              ? {
                  slugLink: frenchSlugLinkLabels,
                  pinLanguage: (name) => `Épingler ${name}`,
                  unpinLanguage: (name) => `Détacher ${name}`,
                }
              : undefined
          }
          getPublicPath={(language, record) => publicRecordPath(`/${language}/products`, record)}
          categories={categories}
          product={record}
          currency="CHF"
          locale={locale}
          locales={productLocales}
          uploadImage={uploadPreviewPhoto}
          imageDetails={previewImageDetails}
          imageUrl={previewImageUrl}
          client={client}
          backHref={adminHref}
          linkComponent={ShowroomLink}
          onSaved={() => void navigate({ to: adminHref })}
        />
      ) : staff ? (
        <ProductDirectory
          className="showroom-page"
          {...list}
          {...sorting}
          {...statusFilter}
          search={search}
          onSearchChange={setSearch}
          linkComponent={ShowroomLink}
          categories={categories}
          categoriesHref={categoryHref(locale)}
          createHref={adminHref + "/new"}
          getEditHref={(id) => adminHref + "/" + id}
          onSetPublished={client.setPublished}
          onDelete={client.delete}
        />
      ) : (
        <ProductCatalog
          search={activeSearch}
          onSearchChange={setSearch}
          categories={publicCategories}
          categoryId={categoryId}
          onCategoryChange={(id) => update({ category: id, catalogPage: undefined })}
          imageUrl={previewImageUrl}
          {...list}
          products={list.products.map((p) => catalogProduct(p, locale))}
          getProductHref={(p) => publicRecordPath(publicHref, p)}
          linkComponent={ShowroomLink}
        />
      )}
    </ShowroomPreview>
  );
}
