import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/buttons";
import { DataTable, tableColumn } from "@/components/data-table";
import { matchesTableSearch, TableSearch } from "@/components/table-search";
import { TableSortHeader, useTableSort } from "@/components/table-sort";
import { sortTableRows } from "@/components/utils/table-sort-state";
import {
  tableCellClass,
  tableClass,
  tablePanelClass,
  tableRowClass,
} from "@/components/utils/table-styles";
import { LivePreview } from "@/showroom/live-preview";
import { useShowroomTableSort } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { ShowroomItemPreview } from "@/showroom/showroom-item-preview";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const fields = ["name", "details"] as const;
const byName = { field: "name", direction: "asc" } as const;
function ExampleTable({
  title,
  rows,
  mode = "search",
}: {
  title: string;
  rows: string[][];
  mode?: "search" | "sort" | "data";
}) {
  const [search, setSearch] = useState("");
  const key = "table-search-" + title.toLowerCase();
  const sortProps = useShowroomTableSort(title.toLowerCase(), fields);
  const order = useTableSort(sortProps, byName, undefined, { key, fields });
  const filteredRows =
    mode === "data"
      ? rows
      : sortTableRows(
          rows.filter((row) => matchesTableSearch(search, ...row)),
          order.value ?? byName,
          (row, field) => row[field === "name" ? 0 : 1],
          (row) => row[0],
        );
  return (
    <section className={tablePanelClass} aria-label={title}>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {mode === "search" && (
          <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
            <TableSearch
              value={search}
              onValueChange={setSearch}
              label={`Search ${title.toLowerCase()}`}
            />
            <Button
              variant="primary"
              className="min-h-10 px-3 focus-visible:outline-offset-2 md:min-h-8"
              onClick={() => setSearch("")}
            >
              Show all
            </Button>
          </div>
        )}
      </header>
      <div className="overflow-x-auto">
        <DataTable
          className={tableClass}
          data={filteredRows}
          getRowId={(row) => row[0]}
          columns={[
            ...fields.map((field) =>
              tableColumn(
                field,
                mode === "data" ? (
                  <th scope="col" className={tableCellClass}>
                    {field === "name" ? "Name" : "Details"}
                  </th>
                ) : (
                  <TableSortHeader
                    field={field}
                    {...order}
                    label={field === "name" ? "Name" : "Details"}
                  />
                ),
              ),
            ),
          ]}
          headerRowClassName={tableRowClass}
          afterRows={
            filteredRows.length === 0 && (
              <tr>
                <td colSpan={2} className={tableCellClass}>
                  <output>No matches.</output>
                </td>
              </tr>
            )
          }
        >
          {(row) => (
            <tr className={tableRowClass}>
              {row.map((value, index) => (
                <td key={index} className={tableCellClass}>
                  {value}
                </td>
              ))}
            </tr>
          )}
        </DataTable>
      </div>
    </section>
  );
}

function TableSearchExample() {
  return (
    <ShowroomPreview>
      <ShowroomIntro title="Table search">
        Open or focus a search control to filter its table. Each table keeps its own search. Press
        Escape to clear the focused search.
      </ShowroomIntro>
      <div className="space-y-8">
        <LivePreview title="Table search" item="@forge/table-search">
          <div className="min-w-0 space-y-6 p-4 sm:px-8">
            <ExampleTable
              title="Employees"
              rows={[
                ["Alex Morgan", "Admin"],
                ["Sam Rivera", "Designer"],
                ["Zoë Martin", "Developer"],
              ]}
            />
            <ExampleTable
              title="Projects"
              rows={[
                ["Studio website", "Requested"],
                ["Customer portal", "Production"],
                ["Café menu", "Requested"],
              ]}
            />
          </div>
        </LivePreview>
        <ShowroomItemPreview
          id="factory-table-search-data"
          title="Data table"
          item="@forge/data-table"
        >
          <div className="p-4 sm:px-8">
            <ExampleTable
              title="Workshops"
              mode="data"
              rows={[
                ["Writing", "Room A"],
                ["Design", "Room B"],
              ]}
            />
          </div>
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-table-search-sort"
          title="Column sorting"
          item="@forge/table-sort"
        >
          <div className="p-4 sm:px-8">
            <ExampleTable
              title="Courses"
              mode="sort"
              rows={[
                ["Illustration", "Beginner"],
                ["Photography", "Advanced"],
              ]}
            />
          </div>
        </ShowroomItemPreview>
      </div>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/table-search")({
  head: ({ match }) =>
    showroomHead({
      title: "React table search demo",
      description:
        "Try an expanding React table search with independent filters, accent-insensitive matching, keyboard focus, and clear actions.",
      path: match.pathname,
      noIndex: match.status !== "success",
    }),
  component: TableSearchExample,
});
