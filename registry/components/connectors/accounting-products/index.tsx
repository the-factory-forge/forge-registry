import { Button } from "@/components/buttons";
import { emptyLine, type AccountingLine } from "@/components/plugins/accounting/offers/model";
import type { CatalogProduct } from "@/components/plugins/products/model";
export function productLine(product: CatalogProduct): AccountingLine {
  return {
    ...emptyLine(),
    description: [product.name, product.description].filter(Boolean).join("\n").slice(0, 2000),
    priceMinor: product.priceMinor ?? 0,
  };
}
/** Supply the authorized, localized catalog in the same currency as the offer. */
export function AccountingProductPicker({
  products,
  onAdd,
  label = "Add product",
  emptyLabel = "No products available.",
}: {
  products: readonly CatalogProduct[];
  onAdd: (line: AccountingLine) => void;
  label?: string;
  emptyLabel?: string;
}) {
  if (!products.length) return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;

  return (
    <ul aria-label={label} className="max-h-[min(24rem,50dvh)] space-y-1 overflow-y-auto p-1">
      {products.map((product) => (
        <li key={product.id}>
          <Button
            variant="secondary"
            className="w-full justify-start border border-border px-3 py-2 text-start wrap-anywhere hover:bg-accent hover:text-accent-foreground"
            onClick={() => onAdd(productLine(product))}
          >
            <span className={product.description ? "max-w-[60%] shrink-0" : undefined}>
              {product.name}
            </span>
            {product.description && (
              <span className="min-w-0 truncate font-normal text-muted-foreground">
                {product.description}
              </span>
            )}
          </Button>
        </li>
      ))}
    </ul>
  );
}
