"use client";
import { metaHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { Fragment, type ComponentPropsWithoutRef, type ReactNode } from "react";

const features = tableFeatures({ columnMeta: metaHelper<{ heading: ReactNode }>() });

/** Headers include their own th so sortable, selection and action headers keep their semantics. */
export function tableColumn(id: string, heading: ReactNode) {
  return { id, meta: { heading } };
}

export interface DataTableProps<T extends object> extends Omit<
  ComponentPropsWithoutRef<"table">,
  "children"
> {
  data: readonly T[];
  getRowId: (row: T, index: number) => string;
  columns: ReturnType<typeof tableColumn>[];
  caption?: ReactNode;
  headClassName?: string;
  headerRowClassName?: string;
  bodyClassName?: string;
  beforeRows?: ReactNode;
  afterRows?: ReactNode;
  footer?: ReactNode;
  children: (row: T, index: number) => ReactNode;
}

export function DataTable<T extends object>({
  data,
  getRowId,
  columns,
  caption,
  headClassName,
  headerRowClassName,
  bodyClassName,
  beforeRows,
  afterRows,
  footer,
  children,
  ...props
}: DataTableProps<T>) {
  const table = useTable({
    features,
    data,
    getRowId,
    columns: columns.filter(({ meta }) => meta.heading != null && meta.heading !== false),
  });
  return (
    <table {...props}>
      {caption}
      <thead className={headClassName}>
        {table.getHeaderGroups().map((group) => (
          <tr key={group.id} className={headerRowClassName}>
            {group.headers.map((header) => (
              <Fragment key={header.id}>{header.column.columnDef.meta?.heading}</Fragment>
            ))}
          </tr>
        ))}
      </thead>
      <tbody className={bodyClassName}>
        {beforeRows}
        {table.getRowModel().rows.map((row) => (
          <Fragment key={row.id}>{children(row.original, row.index)}</Fragment>
        ))}
        {afterRows}
      </tbody>
      {footer}
    </table>
  );
}
