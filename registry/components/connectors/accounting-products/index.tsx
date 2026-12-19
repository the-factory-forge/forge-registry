import { ChevronDownIcon, SearchIcon } from "lucide-react";
import { useContext, useState, useRef, useId, type FocusEvent, type KeyboardEvent } from "react";

import { Button } from "@/components/buttons";
import { AccountingTaxContext } from "@/components/plugins/accounting/editor";
import { emptyLine, type AccountingLine } from "@/components/plugins/accounting/offers/model";
import type { CatalogProduct } from "@/components/plugins/products/model";
type PricedProduct = CatalogProduct & { taxBps?: number };
export function productLine(product: PricedProduct, defaultTaxBps = 0): AccountingLine {
  return {
    ...emptyLine(),
    taxBps: product.taxBps ?? defaultTaxBps,
    description: [product.name, product.description].filter(Boolean).join("\n").slice(0, 2000),
    priceMinor: product.priceMinor ?? 0,
  };
}
/** Supply the authorized, localized catalog in the same currency as the offer. */
export function AccountingProductPicker({
  products,
  onAdd,
  label = "Search or browse products",
  priceLabel,
  emptyLabel = "No products available.",
}: {
  products: readonly PricedProduct[];
  onAdd: (line: AccountingLine) => void;
  label?: string;
  priceLabel?: (product: CatalogProduct) => string;
  emptyLabel?: string;
}) {
  const defaultTaxBps = useContext(AccountingTaxContext);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const listId = `factory-accounting-products-${useId()}`;
  function leave(e: FocusEvent<HTMLElement>) {
    if (!e.currentTarget.closest("fieldset")?.contains(e.relatedTarget)) setOpen(false);
  }
  function closeList(e: KeyboardEvent) {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      e.preventDefault();
      setOpen(false);
      search.current?.focus();
    }
  }
  if (!products.length) return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;

  const matches = products.filter((p) =>
    [p.name, p.description]
      .join(" ")
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <fieldset aria-label={label} className="relative">
      <div className="flex items-center gap-2 rounded-md border border-border px-2 focus-within:ring-2 focus-within:ring-primary">
        <SearchIcon className="size-4 shrink-0" />
        <input
          type="search"
          onBlur={leave}
          className="h-10 min-w-0 flex-1 outline-none"
          aria-label={label}
          aria-expanded={open}
          role="combobox"
          ref={search}
          aria-controls={open ? listId : undefined}
          placeholder={label}
          value={query}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            closeList(e);
            if (e.key === "Enter" || e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              if (open)
                e.currentTarget
                  .closest("div")
                  ?.nextElementSibling?.querySelector("button")
                  ?.focus();
            }
          }}
        />
        <button
          type="button"
          onBlur={leave}
          onKeyDown={closeList}
          aria-label={label}
          aria-expanded={open}
          className="rounded p-2 hover:bg-muted"
          onClick={() => setOpen(!open)}
        >
          <ChevronDownIcon className="size-4" />
        </button>
      </div>
      {open && (
        <ul
          id={listId}
          aria-label={label}
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-lg border border-border bg-card p-1 shadow-lg"
        >
          {!matches.length && <li className="p-3">{emptyLabel}</li>}
          {matches.map((product) => (
            <li key={product.id}>
              <Button
                variant="secondary"
                className="w-full justify-start border-transparent px-3 py-2 text-start font-normal wrap-anywhere shadow-none hover:bg-accent hover:text-accent-foreground"
                type="button"
                onBlur={leave}
                onKeyDown={closeList}
                onClick={() => {
                  onAdd(productLine(product, defaultTaxBps));
                  search.current?.focus();
                  setQuery("");
                  setOpen(false);
                }}
              >
                <span className={product.description ? "max-w-[60%] shrink-0" : undefined}>
                  {product.name}
                </span>
                {product.description && (
                  <span className="min-w-0 truncate font-normal text-muted-foreground">
                    {product.description}
                  </span>
                )}
                {priceLabel && (
                  <span className="ms-auto text-xs text-muted-foreground tabular-nums">
                    {priceLabel(product)}
                  </span>
                )}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
