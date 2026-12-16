/** The host owns outer gutters. Keep list and editor edges aligned. */
export const pluginPageClass =
  "mx-auto w-full min-w-0 max-w-7xl font-sans [&_h1]:font-sans [&_h2]:font-sans [&_h3]:font-sans";
// Match ChildHeader even inside a compact PageBreadcrumb.
export const pluginDetailTitleClass = "min-w-0 text-xl! font-semibold! sm:text-2xl!";
export const pluginTitleClass = "font-sans text-base font-semibold";

/** Shared layout for plugin data tables, based on the employee directory. */
export const tablePanelClass =
  "min-w-0 rounded-xl border border-border bg-card p-6 text-card-foreground";
export const tableClass =
  "w-full min-w-[36rem] border-separate border-spacing-0 caption-bottom text-sm";
export const tableHeaderClass = "h-10 px-2 text-left align-middle font-medium whitespace-nowrap";
// Text-only cells ellipsize. Controls and their focus rings can use the table's scroll area.
export const tableRowClass =
  "group border-b border-border whitespace-nowrap hover:bg-muted/50 [&>*]:[border-bottom:inherit] [&>td:not(:has(*))]:max-w-72 [&>td:not(:has(*))]:truncate";
export const tableCellClass = "p-2 align-middle";
export const tableActionCellClass =
  "w-px p-2 text-right align-middle whitespace-nowrap sticky right-0 z-10 bg-card backdrop-blur-sm group-hover:bg-muted supports-[backdrop-filter]:bg-card/80 supports-[backdrop-filter]:group-hover:bg-muted/80";
export const tableActionHeaderClass = `${tableActionCellClass} h-10 font-medium`;
export const tableActionsClass = "flex min-w-max items-center justify-end gap-2";
export const tableFooterClass = "mt-5 flex flex-wrap items-center justify-end gap-3";

export const tablePageClass = "mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6";
