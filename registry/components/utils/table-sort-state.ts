import {
  constructTable,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_basic,
  tableFeatures,
} from "@tanstack/table-core";
import { storeReactivityBindings } from "@tanstack/table-core/store-reactivity-bindings";

const sortingFeatures = tableFeatures({
  coreReactivityFeature: storeReactivityBindings(),
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
});

export interface TableSort<Field extends string> {
  field: Field;
  direction: "asc" | "desc";
}

export interface TableSortProps<Field extends string> {
  sort?: TableSort<Field>;
  onSortChange?: (sort: TableSort<Field>, source?: "select" | "restore") => void;
  sortLabels?: Partial<typeof tableSortLabels>;
  /** Override the built-in key for independent instances of the same table. */
  sortStorageKey?: string;
}

export type TableSortValue = string | number | null | undefined;

/** Sort the complete result before taking a page. Empty cells stay last in both directions. */
export function sortTableRows<Row, Field extends string>(
  rows: readonly Row[],
  sort: TableSort<Field> | undefined,
  value: (row: Row, field: Field) => TableSortValue,
  id: (row: Row) => string,
  locale = "en",
) {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
  const table = constructTable({
    features: sortingFeatures,
    data: rows.map((row) => {
      const key = sort && value(row, sort.field);
      return { row, id: id(row), key: key === "" ? undefined : (key ?? undefined) };
    }),
    columns: [
      {
        accessorKey: "key",
        sortUndefined: "last",
        sortFn: (a, b) => {
          const left = a.original.key;
          const right = b.original.key;
          return typeof left === "number" && typeof right === "number"
            ? left - right || 0
            : collator.compare(String(left), String(right));
        },
      },
      { accessorKey: "id", sortFn: sortFn_basic },
    ],
    initialState: {
      sorting: [
        ...(sort ? [{ id: "key", desc: sort.direction === "desc" }] : []),
        { id: "id", desc: false },
      ],
    },
  });
  return table.getRowModel().rows.map(({ original }) => original.row);
}

export const tableSortLabels = {
  sortAscending: "Sort ascending",
  sortDescending: "Sort descending",
  /** @deprecated Headers now toggle between ascending and descending. */
  sortClear: "Clear sort",
  /** @deprecated Headers now toggle between ascending and descending. */
  sortDefault: "Restore default order",
};

export function initialSortDirection(field: unknown, defaultSort?: TableSort<string>) {
  return defaultSort && field === defaultSort.field ? defaultSort.direction : "asc";
}

/** Use the effective order before paginating, including when no header is active. */
export function resolveTableSort<Field extends string>(
  value?: TableSort<Field>,
  defaultSort?: TableSort<Field>,
) {
  return value ?? defaultSort ?? ({ field: "id", direction: "asc" } as const);
}

export function nextTableSort<Field extends string>(
  field: Field,
  value?: TableSort<Field>,
  defaultSort?: TableSort<Field>,
): TableSort<Field> {
  const active = value ?? defaultSort;
  if (active?.field === field)
    return { field, direction: active.direction === "asc" ? "desc" : "asc" };
  return { field, direction: initialSortDirection(field, defaultSort) };
}
