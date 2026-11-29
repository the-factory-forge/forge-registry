"use client";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";

import { IconButton } from "@/components/buttons";
import { cn } from "@/components/utils/cn";
import { tableFooterClass } from "@/components/utils/table-styles";

export interface TablePaginationProps {
  summary?: ReactNode;
  /** Current page, including cursor paging when the total is unknown. */
  page?: number;
  /** Omit when the total is unknown. */
  pageCount?: number;
  onPrevious: () => void;
  onNext: () => void;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
  disabled?: boolean;
  label?: string;
  previousLabel?: string;
  nextLabel?: string;
  className?: string;
}

export function TablePagination({
  summary,
  page,
  pageCount,
  onPrevious,
  onNext,
  previousDisabled = false,
  nextDisabled = false,
  disabled = false,
  label = "Pagination",
  previousLabel = "Previous page",
  nextLabel = "Next page",
  className,
}: TablePaginationProps) {
  return (
    <nav aria-label={label} className={cn(tableFooterClass, className)}>
      {summary != null && (
        <span className="min-w-0 text-sm text-muted-foreground tabular-nums">{summary}</span>
      )}
      <div className="flex shrink-0 items-center gap-2">
        <IconButton
          className="group/pagination"
          disabled={disabled || previousDisabled}
          onClick={onPrevious}
          label={previousLabel}
        >
          <ChevronLeftIcon
            className="size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-[:enabled:focus-visible]/pagination:-translate-x-0.5 motion-safe:group-[:enabled:hover]/pagination:-translate-x-0.5"
            aria-hidden="true"
          />
        </IconButton>
        {page != null && (
          <span
            className="min-w-9 text-center text-sm whitespace-nowrap text-muted-foreground tabular-nums"
            aria-live="polite"
            aria-atomic="true"
          >
            {pageCount == null ? page : `${page}/${pageCount}`}
          </span>
        )}
        <IconButton
          className="group/pagination"
          disabled={disabled || nextDisabled}
          onClick={onNext}
          label={nextLabel}
        >
          <ChevronRightIcon
            className="size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-[:enabled:focus-visible]/pagination:translate-x-0.5 motion-safe:group-[:enabled:hover]/pagination:translate-x-0.5"
            aria-hidden="true"
          />
        </IconButton>
      </div>
    </nav>
  );
}
