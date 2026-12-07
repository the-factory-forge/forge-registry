import { createFileRoute } from "@tanstack/react-router";
import { ArrowRightIcon, SearchIcon } from "lucide-react";

import { Button } from "@/components/buttons";
import { TableSearch } from "@/components/table-search";
import { categoryIcons, examples, type Category } from "@/showroom/examples";
import { ShowroomLink as Link } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { ShowroomPreview } from "@/showroom/showroom-preview";

const types: (Category | "All")[] = [
  "All",
  ...[...new Set(examples.map(({ category }) => category))].sort(),
];

function measureFilterBar(bar: HTMLDivElement | null) {
  if (!bar) return;
  const stage = bar.parentElement;
  const update = () =>
    stage?.style.setProperty("--showroom-filter-height", `${bar.offsetHeight}px`);
  update();
  const observer = new ResizeObserver(update);
  observer.observe(bar);
  return () => observer.disconnect();
}

function Home() {
  const { category, search = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const type = types.find((option) => option === category) ?? "All";
  const query = search.trim().toLowerCase();
  const visibleExamples = examples.filter(
    (example) =>
      (type === "All" || example.category === type) &&
      [example.title, ...(example.tags ?? []), ...example.keywords].some((value) =>
        value.toLowerCase().includes(query),
      ),
  );

  function updateFilters(filters: { category?: Category; search?: string }) {
    void navigate({
      search: (previous) => ({ ...previous, ...filters }),
      replace: true,
      resetScroll: false,
    });
  }

  return (
    <ShowroomPreview>
      <header className="max-w-3xl pt-4 pb-8 @min-[40rem]/showroom:pt-8 @min-[40rem]/showroom:pb-10">
        <h1 className="text-3xl font-semibold tracking-tight text-balance text-foreground @min-[40rem]/showroom:text-4xl">
          Showcase
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-pretty text-muted-foreground">
          Preview reusable React components, page layouts, intranet plugins, and connectors. Install
          editable source in your project through the Forge shadcn registry.
        </p>
      </header>

      <div
        ref={measureFilterBar}
        className="showroom-sticky z-30 flex flex-wrap items-center justify-between gap-4 border-y border-border/70 bg-background py-4 backdrop-blur-sm supports-[backdrop-filter]:bg-background/80 print:static"
      >
        <fieldset className="flex max-w-full min-w-0 gap-2 overflow-x-auto p-1">
          <legend className="sr-only">Filter by type</legend>
          {types.map((option) => {
            const Icon = option === "All" ? null : categoryIcons[option];

            return (
              <Button
                variant="plain"
                key={option}
                aria-pressed={type === option}
                data-showroom-category={option === "All" ? undefined : option}
                onClick={() => updateFilters({ category: option === "All" ? undefined : option })}
                onFocus={({ currentTarget }) => {
                  if (currentTarget.matches(":focus-visible")) {
                    currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                  }
                }}
                className={`inline-flex min-h-11 shrink-0 cursor-pointer scroll-mx-1 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none ${
                  option !== "All"
                    ? "border-transparent bg-showroom-category text-showroom-category-foreground hover:border-showroom-category-foreground aria-pressed:border-showroom-category-foreground aria-pressed:bg-showroom-category-foreground aria-pressed:text-showroom-category"
                    : type === option
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-transparent bg-background text-muted-foreground hover:border-border hover:bg-primary/5 hover:text-foreground"
                }`}
              >
                {Icon && <Icon className="size-4" aria-hidden="true" />}
                {option}
                <span aria-hidden="true" className="text-xs tabular-nums">
                  {option === "All"
                    ? examples.length
                    : examples.filter((example) => example.category === option).length}
                </span>
              </Button>
            );
          })}
        </fieldset>
        <TableSearch
          value={search}
          onValueChange={(value) => updateFilters({ search: value || undefined })}
          label="Search examples"
          placeholder="Search titles or keywords..."
          alwaysExpanded
          size="default"
          className="w-full @min-[40rem]/showroom:w-72 [&_input]:text-base @min-[48rem]/showroom:[&_input]:text-sm"
        />
      </div>

      <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 py-4">
        <output aria-atomic="true" className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground tabular-nums">{visibleExamples.length}</span>
          {" of "}
          {examples.length} examples
        </output>
      </div>

      <section
        aria-label="Examples"
        className="grid grid-cols-1 gap-4 pb-8 @min-[40rem]/showroom:grid-cols-2 @min-[64rem]/showroom:grid-cols-3"
      >
        {visibleExamples.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-border px-6 py-14 text-center">
            <SearchIcon className="mx-auto mb-4 size-6 text-muted-foreground" aria-hidden="true" />
            <output className="block text-lg font-semibold text-foreground">
              No examples found.
            </output>
            <p className="mt-2 text-sm text-muted-foreground">
              Try another keyword, or clear the search and select All.
            </p>
          </div>
        )}
        {visibleExamples.map((example) => {
          const Icon = example.icon ?? categoryIcons[example.category];

          return (
            <Link
              key={example.href}
              href={example.href}
              className="group flex min-w-0 flex-col rounded-2xl border border-border/70 bg-card p-5 text-card-foreground transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none @min-[40rem]/showroom:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="flex min-w-0 items-center gap-3 text-lg font-semibold text-card-foreground group-hover:text-primary">
                  <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
                  {example.title}
                </h2>
                <span
                  data-showroom-category={example.category}
                  className="rounded-md bg-showroom-category px-2 py-1 text-xs font-medium text-showroom-category-foreground"
                >
                  {example.category}
                </span>
              </div>
              <p className="mt-4 flex-1 text-sm leading-relaxed text-pretty text-muted-foreground">
                {example.description}
              </p>
              {example.tags && (
                <ul
                  aria-label={`Included in ${example.title}`}
                  className="mt-4 flex flex-wrap gap-2"
                >
                  {example.tags.map((tag) => (
                    <li
                      key={tag}
                      className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground"
                    >
                      {tag}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-primary">
                Open {example.category.toLowerCase()}{" "}
                <ArrowRightIcon
                  aria-hidden="true"
                  className="size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:translate-x-1 motion-safe:group-focus:translate-x-1"
                />
              </p>
            </Link>
          );
        })}
      </section>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/")({
  head: ({ match }) =>
    showroomHead({
      title: "Reusable React components and plugins",
      description:
        "Explore React components, page layouts, and intranet plugins from The Corner Factory. Preview demos and install editable source through shadcn.",
      path: match.pathname,
      noIndex: match.status !== "success",
    }),
  component: Home,
});
