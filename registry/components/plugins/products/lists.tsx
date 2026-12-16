"use client";
import { PencilIcon, PlusIcon, RefreshCwIcon, SettingsIcon } from "lucide-react";
import { useRef, type ComponentType, type MouseEventHandler, type ReactNode } from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { IconButton } from "@/components/buttons";
import { CategorySidebar } from "@/components/category-sidebar";
import { DataTable, tableColumn } from "@/components/data-table";
import { IconTooltip } from "@/components/icon-tooltip";
import { Image } from "@/components/image";
import { Link, type LinkProps } from "@/components/link";
import {
  LoadingBadge,
  useLoadingActivity,
  LoadingTableRows,
  LoadingSkeleton,
} from "@/components/loading-indicator";
import {
  productCategoryName,
  productCategoryNames,
  productCatalogSearchLimit,
  type ProductCategory,
  defaultProductSort,
  productPriceFormat,
  productSortFields,
  type ProductStatus,
  formatProductPrice,
  type CatalogProduct,
  type Product,
  type ProductsClient,
  type ProductSort,
} from "@/components/plugins/products/model";
import { productsLabels, type ProductListProps } from "@/components/plugins/products/presentation";
import { ProductGallery } from "@/components/plugins/products/product-media";
import { PublicListingHeader } from "@/components/public-listing-header";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { ErrorBadge } from "@/components/status";
import { statusBadgeClass, StatusToggle } from "@/components/status-toggle";
import { TableSearch } from "@/components/table-search";
import { TableSortHeader, useTableSort, type TableSortProps } from "@/components/table-sort";
import {
  TableStatusFilter,
  useTableStatusFilter,
  type TableStatusFilterProps,
} from "@/components/table-status-filter";
import { cn } from "@/components/utils/cn";
import {
  iconButtonClass,
  outlineButtonClass,
  primaryClass,
} from "@/components/utils/table-controls";
import {
  tableClass,
  tableCellClass,
  tableHeaderClass,
  tableRowClass,
  tableActionCellClass,
  tableActionsClass,
  tableActionHeaderClass,
  pluginPageClass,
  pluginTitleClass,
  tablePanelClass,
} from "@/components/utils/table-styles";
import { useOptimisticAction } from "@/components/utils/use-optimistic-action";
import { viewPreferenceKey } from "@/components/utils/view-preference";

function ListState({
  loading,
  error,
  onRetry,
  labels,
}: Pick<ProductListProps, "loading" | "error" | "onRetry"> & { labels: typeof productsLabels }) {
  if (error)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <ErrorBadge>{labels.readError}</ErrorBadge>
        {onRetry && (
          <IconButton onClick={onRetry} label={labels.retry}>
            <RefreshCwIcon aria-hidden="true" className="shrink-0" />
          </IconButton>
        )}
      </div>
    );
  return loading ? <LoadingBadge label={labels.loading} /> : null;
}

function ProductOverview({
  product,
  format,
  heading,
}: {
  product: CatalogProduct;
  format: Intl.NumberFormat;
  heading: ReactNode;
}) {
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {heading}
        {product.priceMinor !== null && (
          <span className="font-medium tabular-nums">
            {formatProductPrice(product.priceMinor, format)}
          </span>
        )}
      </div>
      {product.description && (
        <p className="wrap-anywhere whitespace-pre-line text-muted-foreground">
          {product.description}
        </p>
      )}
      {product.characteristics.length > 0 && (
        <dl className="divide-y divide-border text-sm">
          {product.characteristics.map((pair, i) => (
            <div key={i} className="grid grid-cols-2 gap-3 py-2 wrap-anywhere">
              <dt className="text-muted-foreground">{pair.label}</dt>
              <dd>{pair.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

export interface ProductDetailProps extends Pick<
  ProductListProps,
  "currency" | "locale" | "labels" | "className" | "imageUrl"
> {
  product: CatalogProduct;
  categoryNames?: readonly string[];
  backHref: string;
  linkComponent?: ComponentType<LinkProps>;
}

export function ProductDetail({
  product,
  categoryNames,
  currency,
  locale = "en",
  labels,
  imageUrl,
  className,
  backHref,
  linkComponent,
}: ProductDetailProps) {
  const gallery = product.media?.gallery ?? [];
  return (
    <article className={cn("mx-auto max-w-2xl space-y-5", className)}>
      {product.media?.banner && (
        <Image
          src={imageUrl?.(product.media.banner.src) ?? product.media.banner.src}
          alt={product.media.banner.alt}
          width={1200}
          height={600}
          priority
          className="aspect-2/1 w-full rounded-xl object-cover"
        />
      )}
      <ProductOverview
        product={product}
        format={productPriceFormat(currency, locale)}
        heading={
          <PageBreadcrumb
            backLink={
              <BreadcrumbLink href={backHref} linkComponent={linkComponent}>
                {labels?.back ?? productsLabels.back}
              </BreadcrumbLink>
            }
          >
            <h1 className="min-w-0 text-3xl font-semibold tracking-tight wrap-anywhere">
              {product.name}
            </h1>
          </PageBreadcrumb>
        }
      />
      {!!categoryNames?.length && (
        <dl className="text-sm">
          <dt className="font-medium">{labels?.categories ?? productsLabels.categories}</dt>
          <dd>{categoryNames.join(", ")}</dd>
        </dl>
      )}
      {gallery.length > 0 && (
        <ProductGallery
          key={product.id}
          photos={gallery}
          name={product.name}
          imageUrl={imageUrl}
          labels={{ ...productsLabels, ...labels }}
        />
      )}
    </article>
  );
}

export interface ProductCatalogProps extends ProductListProps {
  search?: string;
  onSearchChange?: (search: string) => void;
  categories?: readonly ProductCategory[];
  categoryId?: string;
  onCategoryChange?: (id: string | undefined) => void;
  products: readonly CatalogProduct[];
  getProductHref?: (product: CatalogProduct) => string;
  linkComponent?: ComponentType<LinkProps>;
}
export function ProductCatalog({
  search = "",
  onSearchChange,
  categories,
  categoryId,
  onCategoryChange,
  products,
  getProductHref,
  imageUrl,
  linkComponent: HostLink = Link,
  currency,
  locale = "en",
  labels: overrides,
  loading,
  error,
  onRetry,
  pagination,
  className,
}: ProductCatalogProps) {
  const labels = { ...productsLabels, ...overrides };
  const format = productPriceFormat(currency, locale);
  useLoadingActivity(Boolean(loading));
  return (
    <section className={cn("min-w-0 space-y-10", className)}>
      <PublicListingHeader
        key={locale}
        title={labels.catalog}
        search={
          onSearchChange && {
            label: labels.search,
            value: search,
            categoryId,
            maxLength: productCatalogSearchLimit,
            onSearchChange,
          }
        }
      />
      <div
        className={cn(
          "grid items-start gap-10",
          onCategoryChange && !!categories?.length && "lg:grid-cols-[minmax(0,1fr)_16rem]",
        )}
      >
        {onCategoryChange && !!categories?.length && (
          <CategorySidebar
            categories={categories
              .filter((category) => !category.parentId)
              .flatMap((parent) => [
                parent,
                ...categories.filter((child) => child.parentId === parent.id),
              ])
              .map((category) => ({
                id: category.id,
                parentId: category.parentId,
                label: productCategoryName(category, locale),
              }))}
            categoryId={categoryId}
            onCategoryChange={onCategoryChange}
            title={labels.categories}
            navigationLabel={labels.categories}
            clearLabel={labels.allCategories}
            preferenceKey={viewPreferenceKey("products", "catalog", "categories")}
          />
        )}
        <div className="min-w-0 space-y-5">
          <ListState {...{ loading, error, onRetry, labels }} />
          {!error &&
            (products.length ? (
              <ul className="grid gap-4 sm:grid-cols-2">
                {products.map((p) => (
                  <li
                    key={p.id}
                    className="relative min-w-0 space-y-3 rounded-2xl border border-border bg-card p-5 text-card-foreground"
                  >
                    {p.media?.thumbnail && (
                      <Image
                        src={imageUrl?.(p.media.thumbnail.src) ?? p.media.thumbnail.src}
                        alt={p.media.thumbnail.alt}
                        width={600}
                        height={400}
                        className="aspect-3/2 w-full rounded-lg object-cover"
                      />
                    )}
                    <ProductOverview
                      product={p}
                      format={format}
                      heading={
                        <h2 className="min-w-0 text-xl font-semibold wrap-anywhere">
                          {getProductHref ? (
                            <HostLink
                              href={getProductHref(p)}
                              className="rounded-sm after:absolute after:inset-0 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              {p.name}
                            </HostLink>
                          ) : (
                            p.name
                          )}
                        </h2>
                      }
                    />
                  </li>
                ))}
              </ul>
            ) : loading ? (
              <div aria-busy="true" className="grid gap-4 sm:grid-cols-2">
                {[0, 1].map((item) => (
                  <div
                    key={item}
                    className="space-y-3 rounded-2xl border border-border bg-card p-5"
                  >
                    <LoadingSkeleton className="aspect-3/2 w-full" />
                    <LoadingSkeleton className="h-7 w-3/4" />
                    <LoadingSkeleton className="h-16 w-full" />
                  </div>
                ))}
              </div>
            ) : (
              <output>{search || categoryId ? labels.searchEmpty : labels.catalogEmpty}</output>
            ))}
          {!error && !loading && pagination}
        </div>
      </div>
    </section>
  );
}

export interface ProductDirectoryProps
  extends
    ProductListProps,
    TableSortProps<ProductSort["field"]>,
    TableStatusFilterProps<ProductStatus> {
  products: readonly Product[];
  onSortChange: NonNullable<TableSortProps<ProductSort["field"]>["onSortChange"]>;
  search?: string;
  onSearchChange?: (value: string) => void;
  categories?: readonly ProductCategory[];
  categoriesHref?: string;
  createHref?: string;
  getEditHref?: (id: string) => string;
  onSetPublished?: ProductsClient["setPublished"];
  onDelete?: ProductsClient["delete"];
  linkComponent?: ComponentType<LinkProps>;
}

function ProductRow({
  categoryNames,
  product,
  format,
  labels,
  HostLink,
  editHref,
  loading,
  onSetPublished,
  onDelete,
}: {
  categoryNames?: string;
  product: Product;
  format: Intl.NumberFormat;
  labels: typeof productsLabels;
  HostLink: ComponentType<LinkProps>;
  editHref?: string;
  loading: boolean;
  onSetPublished?: ProductsClient["setPublished"];
  onDelete?: MouseEventHandler<HTMLButtonElement>;
}) {
  const action = useOptimisticAction(product, onSetPublished);
  const notify = useActionToast();
  const changeVisibility = async (next: boolean) => {
    if (!onSetPublished || action.pending || loading) return;
    try {
      await action.run(
        (current) => ({ ...current, published: next }),
        () => onSetPublished(product.id, product.version, next),
        () => notify(next ? labels.publishedNotice : labels.hiddenNotice),
      );
    } catch {
      /* The mutation owns the inline error and rollback. */
    }
  };
  const published = action.value.published;
  const status = published ? labels.published : labels.private;
  const statusClass = published
    ? "bg-status-success text-status-success-foreground"
    : "bg-status-not-started text-status-not-started-foreground";
  return (
    <tr className={tableRowClass}>
      <th scope="row" className={cn(tableCellClass, "text-left font-medium")}>
        {editHref ? (
          <HostLink
            href={editHref}
            title={product.name}
            className="block max-w-72 truncate rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {product.name}
          </HostLink>
        ) : (
          <span className="block max-w-72 truncate" title={product.name}>
            {product.name}
          </span>
        )}
        {Boolean(action.error) && <ErrorBadge>{labels.visibilityError}</ErrorBadge>}
      </th>
      {categoryNames !== undefined && (
        <td className={tableCellClass}>
          <p className="max-w-48 truncate" title={categoryNames}>
            {categoryNames || "—"}
          </p>
        </td>
      )}
      <td className={tableCellClass}>
        {product.priceMinor === null ? "—" : formatProductPrice(product.priceMinor, format)}
      </td>
      <td className={tableCellClass}>
        {onSetPublished ? (
          <StatusToggle
            label={labels.publicationStatus}
            pressed={published}
            onPressedChange={(next) => void changeVisibility(next)}
            disabled={action.pending || loading}
            className={statusClass}
          >
            {status}
          </StatusToggle>
        ) : (
          <span className={cn(statusBadgeClass, statusClass)}>{status}</span>
        )}
      </td>
      <td className={tableActionCellClass}>
        <div className={tableActionsClass}>
          {editHref && (
            <IconTooltip label={labels.edit}>
              <HostLink href={editHref} className={iconButtonClass} aria-label={labels.edit}>
                <PencilIcon aria-hidden="true" className="shrink-0" />
              </HostLink>
            </IconTooltip>
          )}
          {onDelete && (
            <RecordDeleteButton
              label={labels.deleteProduct}
              disabled={action.pending || loading}
              onClick={onDelete}
            />
          )}
        </div>
      </td>
    </tr>
  );
}

export function ProductDirectory(props: ProductDirectoryProps) {
  return (
    <ActionToastProvider closeLabel={props.labels?.close ?? productsLabels.close}>
      <ProductDirectoryContent {...props} />
    </ActionToastProvider>
  );
}

function ProductDirectoryContent({
  products,
  currency,
  locale = "en",
  labels: overrides,
  loading,
  error,
  onRetry,
  pagination,
  className,
  categories,
  categoriesHref,
  createHref,
  getEditHref,
  onSetPublished,
  onDelete,
  linkComponent: HostLink = Link,
  search = "",
  onSearchChange,
  statusFilter: controlledStatus,
  onStatusFilterChange,
  ...sortProps
}: ProductDirectoryProps) {
  const labels = { ...productsLabels, ...overrides };
  const statusFilter = useTableStatusFilter({
    statusFilter: controlledStatus,
    onStatusFilterChange,
  });
  const { status } = statusFilter;
  const headers = useTableSort(sortProps, defaultProductSort, undefined, {
    owner: "products",
    key: "directory",
    fields: productSortFields,
  });
  const format = productPriceFormat(currency, locale);
  useLoadingActivity(Boolean(loading));
  const root = useRef<HTMLElement>(null);
  const deletion = useRecordDeletion({
    items: status
      ? products.filter((product) => product.published === (status === "published"))
      : products,
    scope: status,
    getName: (product) => product.name,
    onDelete:
      onDelete &&
      (async (id) => {
        const product = products.find((row) => row.id === id);
        if (!product) throw new Error("Product is unavailable");
        await onDelete(id, product.version);
      }),
    label: labels.deleteProduct,
    labels: {
      deleteDescription: labels.deleteDescription,
      cancel: labels.cancel,
      close: labels.close,
      confirmDelete: labels.confirmDelete,
      pending: labels.deleting,
      deleted: labels.deleted,
      actionError: labels.deleteError,
    },
    disabled: loading || error,
    returnFocus: root,
  });
  return (
    <section ref={root} tabIndex={-1} className={cn(pluginPageClass, "space-y-6", className)}>
      <div className={cn(tablePanelClass, "space-y-5")}>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className={pluginTitleClass}>{labels.products}</h1>
          <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
            {onSearchChange && (
              <TableSearch
                value={search}
                onValueChange={onSearchChange}
                maxLength={250}
                label={labels.search}
                clearLabel={labels.clearSearch}
              />
            )}
            <TableStatusFilter
              {...statusFilter}
              label={labels.filterByStatus}
              allLabel={labels.allStatuses}
              options={[
                {
                  value: "published",
                  label: labels.published,
                  className: "bg-status-success text-status-success-foreground",
                },
                {
                  value: "private",
                  label: labels.private,
                  className: "bg-status-not-started text-status-not-started-foreground",
                },
              ]}
            />
            {categoriesHref && (
              <HostLink href={categoriesHref} className={outlineButtonClass}>
                <SettingsIcon aria-hidden="true" className="size-4 shrink-0" />
                {labels.categories}
              </HostLink>
            )}
            {createHref && (
              <HostLink className={primaryClass} href={createHref}>
                <PlusIcon aria-hidden="true" className="size-4 shrink-0" />
                {overrides?.createAction ??
                  overrides?.product ??
                  overrides?.add ??
                  productsLabels.createAction}
              </HostLink>
            )}
          </div>
        </header>
        <div className="relative overflow-x-auto">
          <DataTable
            className={tableClass}
            aria-busy={Boolean(loading)}
            data={!error ? deletion.items : []}
            getRowId={(product) => product.id}
            columns={[
              tableColumn(
                "name",
                <TableSortHeader {...headers} field="name" label={labels.name} />,
              ),
              tableColumn(
                "categories",
                categories && (
                  <th scope="col" className={tableHeaderClass}>
                    {labels.categories}
                  </th>
                ),
              ),
              tableColumn(
                "priceMinor",
                <TableSortHeader {...headers} field="priceMinor" label={labels.price} />,
              ),
              tableColumn(
                "published",
                <TableSortHeader {...headers} field="published" label={labels.status} />,
              ),
              tableColumn(
                "actions",
                <th scope="col" className={tableActionHeaderClass}>
                  <span className="sr-only">{labels.actions}</span>
                </th>,
              ),
            ]}
            caption={
              loading &&
              deletion.items.length > 0 && (
                <caption className="caption-bottom py-2 text-end">
                  <LoadingBadge label={labels.loading} />
                </caption>
              )
            }
            headerRowClassName={tableRowClass}
            bodyClassName="[&_tr:last-child]:border-0"
            beforeRows={
              loading && !deletion.items.length && !error ? (
                <LoadingTableRows columns={categories ? 5 : 4} label={labels.loading} />
              ) : (
                (error || !deletion.items.length) && (
                  <tr>
                    <td colSpan={categories ? 5 : 4} className={cn(tableCellClass, "py-8")}>
                      {error || loading ? (
                        <ListState {...{ loading, error, onRetry, labels }} />
                      ) : (
                        <p className="text-muted-foreground">
                          {search.trim() || status ? labels.searchEmpty : labels.empty}
                        </p>
                      )}
                    </td>
                  </tr>
                )
              )
            }
          >
            {(product) => (
              <ProductRow
                categoryNames={
                  categories && productCategoryNames(product, categories, locale).join(", ")
                }
                {...{ product, format, labels, HostLink, onSetPublished }}
                loading={Boolean(loading)}
                editHref={getEditHref?.(product.id)}
                onDelete={onDelete && ((event) => deletion.open(product.id, event.currentTarget))}
              />
            )}
          </DataTable>
        </div>
        {pagination}
      </div>
      {deletion.dialog}
    </section>
  );
}
