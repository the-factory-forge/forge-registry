"use client";
import { GripVerticalIcon, PlusIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useId, useRef, useState } from "react";
import type { ComponentType, PointerEvent, ReactNode, Ref, SubmitEvent } from "react";
import { createPortal } from "react-dom";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Button, IconButton } from "@/components/buttons";
import { IconTooltip } from "@/components/icon-tooltip";
import type { LinkProps } from "@/components/link";
import { cn } from "@/components/utils/cn";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";
import { editorInvalidClass } from "@/components/utils/editor-form";
import type { CategoryMove } from "@/components/utils/named-category";
import { tablePageClass } from "@/components/utils/table-styles";

const categoryLayoutTransition = { layout: { duration: 0.2, ease: "easeOut" as const } };
const panelClass = "min-w-0 rounded-xl border border-border bg-card p-6 text-card-foreground";
export const categoryInputClass = cn(
  "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive md:text-sm",
  editorInvalidClass,
);

type CategoryManagerItem = {
  id: string;
  parentId?: string | null;
  name: string;
  disabled?: boolean;
};

type DropTarget = { targetId: string; placement: CategoryMove["placement"] };

export interface CategoryManagerProps {
  categories: readonly CategoryManagerItem[];
  selectedId?: string | null;
  draft?: { parentId?: string; name: string };
  onSelect: (id: string) => void;
  title: string;
  backLabel: string;
  backHref?: string;
  linkComponent?: ComponentType<LinkProps>;
  onCreate?: () => void;
  onCreateChild?: (parentId: string) => void;
  addChildLabel?: (name: string) => string;
  onMove?: (sourceId: string, drop: DropTarget) => void;
  moveLabel?: (name: string) => string;
  moveHelp?: string;
  createLabel: string;
  createDisabled?: boolean;
  emptyLabel?: string;
  disabled?: boolean;
  className?: string;
  rootRef?: Ref<HTMLElement>;
  actionStatus?: ReactNode;
  feedback?: ReactNode;
  children: ReactNode;
}

export function CategoryManager({
  categories,
  selectedId,
  draft,
  onSelect,
  title,
  backLabel,
  backHref,
  linkComponent,
  onCreate,
  onCreateChild,
  addChildLabel = (name) => `Add subcategory to ${name}`,
  onMove,
  moveLabel = (name) => `Move ${name}`,
  moveHelp = "Drag categories to reorder or move a subcategory. Use Up and Down to reorder with the keyboard.",
  createLabel,
  createDisabled,
  emptyLabel,
  disabled,
  className,
  rootRef,
  actionStatus,
  feedback,
  children,
}: CategoryManagerProps) {
  const guideId = `factory-category-guide-${useId()}`;
  const reducedMotion = useReducedMotion();
  const rowLayout = onMove && !reducedMotion ? "position" : false;
  const tree = useRef<HTMLElement>(null);
  const drag = useRef<
    | {
        id: string;
        pointerId: number;
        startX: number;
        startY: number;
        width: number;
        height: number;
        active: boolean;
      }
    | undefined
  >(undefined);
  const [dragPreview, setDragPreview] = useState<{
    id: string;
    container: HTMLElement;
    x: number;
    y: number;
    width: number;
    height: number;
    target?: DropTarget;
  }>();
  const draggedCategory =
    onMove &&
    !disabled &&
    categories.find((category) => category.id === dragPreview?.id && !category.disabled);
  const parents = categories.filter((category) => !category.parentId);
  const childrenByParent = new Map<string, CategoryManagerItem[]>();
  for (const category of categories) {
    if (!category.parentId) continue;
    const siblings = childrenByParent.get(category.parentId) ?? [];
    siblings.push(category);
    childrenByParent.set(category.parentId, siblings);
  }

  function clearDrag() {
    drag.current = undefined;
    setDragPreview(undefined);
  }

  function targetAt(event: PointerEvent, category: CategoryManagerItem): DropTarget | undefined {
    const row = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-category-row]");
    if (!row || !tree.current?.contains(row)) return;
    const target = categories.find((item) => item.id === row.dataset.categoryRow);
    if (!target || target.disabled || target.id === category.id) return;
    if (category.parentId && !target.parentId) {
      return target.id !== category.parentId
        ? { targetId: target.id, placement: "inside" }
        : undefined;
    }
    if (Boolean(category.parentId) !== Boolean(target.parentId)) return;
    const { top, height } = row.getBoundingClientRect();
    return {
      targetId: target.id,
      placement: event.clientY < top + height / 2 ? "before" : "after",
    };
  }

  function updateDrag(event: PointerEvent<HTMLButtonElement>, category: CategoryManagerItem) {
    const current = drag.current;
    if (current?.id !== category.id || current.pointerId !== event.pointerId) return;
    if (disabled || category.disabled) {
      clearDrag();
      return;
    }
    if (
      !current.active &&
      Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < 5
    )
      return;
    current.active = true;

    const width = Math.min(current.width, window.innerWidth - 16);
    const above = event.clientY - current.height - 12;
    setDragPreview({
      id: current.id,
      container: document.body,
      x: Math.max(8, Math.min(event.clientX + 16, window.innerWidth - width - 8)),
      y: Math.max(
        8,
        Math.min(above >= 8 ? above : event.clientY + 12, window.innerHeight - current.height - 8),
      ),
      width,
      height: current.height,
      target: targetAt(event, category),
    });
  }

  function categoryRow(category: CategoryManagerItem) {
    const target = draggedCategory ? dragPreview?.target : undefined;
    const placement = target?.targetId === category.id && target.placement;
    const inactive = disabled || category.disabled;
    return (
      <div
        data-category-row={category.id}
        className={cn(
          "group/category relative flex min-w-0 items-center gap-1 rounded-md",
          selectedId === category.id && "bg-primary/10 text-primary",
          draggedCategory && draggedCategory.id === category.id && "opacity-40",
          placement === "inside" && "outline-2 outline-primary",
          (placement === "after" || placement === "before") &&
            "after:pointer-events-none after:absolute after:inset-x-0 after:h-0.5 after:bg-primary",
          placement === "before" && "after:top-0",
          placement === "after" && "after:bottom-0",
        )}
      >
        {onMove && (
          <IconTooltip label={moveLabel(category.name)} disabled={inactive || !!draggedCategory}>
            <Button
              aria-label={moveLabel(category.name)}
              size="icon"
              variant="secondary"
              aria-describedby={guideId + "-move"}
              aria-disabled={inactive || undefined}
              className={cn(
                "shrink-0 touch-none aria-disabled:text-muted-foreground",
                selectedId !== category.id &&
                  "pointer-events-none opacity-0 group-focus-within/category:pointer-events-auto group-focus-within/category:opacity-100 group-hover/category:pointer-events-auto group-hover/category:opacity-100",
              )}
              onPointerDown={(event) => {
                if (inactive || drag.current || event.button !== 0 || !event.isPrimary) return;
                const row = event.currentTarget.closest("[data-category-row]");
                if (!row) return;
                const { width, height } = row.getBoundingClientRect();
                event.currentTarget.setPointerCapture(event.pointerId);
                event.currentTarget.focus({ preventScroll: true });
                drag.current = {
                  id: category.id,
                  pointerId: event.pointerId,
                  startX: event.clientX,
                  startY: event.clientY,
                  width,
                  height,
                  active: false,
                };
              }}
              onPointerMove={(event) => updateDrag(event, category)}
              onPointerUp={(event) => {
                const current = drag.current;
                if (current?.id !== category.id || current.pointerId !== event.pointerId) return;
                const target = current.active && !inactive && targetAt(event, category);
                clearDrag();
                if (current.active) event.currentTarget.blur();
                if (target) onMove(category.id, target);
              }}
              onPointerCancel={clearDrag}
              onLostPointerCapture={clearDrag}
              onKeyDown={(event) => {
                if (event.key === "Escape" && drag.current) {
                  const { pointerId } = drag.current;
                  clearDrag();
                  if (event.currentTarget.hasPointerCapture(pointerId))
                    event.currentTarget.releasePointerCapture(pointerId);
                }
                if (inactive || drag.current || !["ArrowUp", "ArrowDown"].includes(event.key))
                  return;
                event.preventDefault();
                const siblings = category.parentId
                  ? (childrenByParent.get(category.parentId) ?? [])
                  : parents;
                const previous = event.key === "ArrowUp";
                const index = siblings.findIndex((item) => item.id === category.id);
                const target = siblings[index + (previous ? -1 : 1)];
                if (target && !target.disabled)
                  onMove(category.id, {
                    targetId: target.id,
                    placement: previous ? "before" : "after",
                  });
              }}
            >
              <GripVerticalIcon className="size-4" aria-hidden="true" />
            </Button>
          </IconTooltip>
        )}
        {categoryButton(category)}
        {!category.parentId && onCreateChild && (
          <IconButton
            label={addChildLabel(category.name)}
            variant="secondary"
            disabled={inactive}
            className={cn(
              "shrink-0",
              selectedId !== category.id &&
                "group-focus-within/category:pointer-events-auto group-focus-within/category:opacity-100 group-hover/category:pointer-events-auto group-hover/category:opacity-100 pointer-fine:pointer-events-none pointer-fine:opacity-0",
            )}
            onClick={() => onCreateChild(category.id)}
          >
            <PlusIcon className="size-4" aria-hidden="true" />
          </IconButton>
        )}
      </div>
    );
  }

  function categoryButton(category: CategoryManagerItem) {
    return (
      <Button
        variant="secondary"
        aria-current={selectedId === category.id ? "page" : undefined}
        className={cn(
          "w-full min-w-0 justify-start text-start wrap-anywhere whitespace-normal aria-[current=page]:bg-transparent aria-[current=page]:font-semibold aria-[current=page]:text-primary",
          onMove && "ps-0",
          category.parentId ? "font-normal text-muted-foreground" : "font-semibold",
        )}
        disabled={disabled || category.disabled}
        onClick={() => onSelect(category.id)}
      >
        {category.name}
      </Button>
    );
  }

  const draftRow = draft && (
    <li className={draft.parentId ? "-ms-px border-s border-primary ps-2" : undefined}>
      <span
        aria-current="page"
        className={cn(
          "block rounded-md bg-primary/10 px-3 py-1.5 text-sm font-semibold wrap-anywhere text-primary",
          onMove && "ps-9",
        )}
      >
        {draft.name}
      </span>
    </li>
  );

  const createButton = onCreate && (
    <Button
      variant="primary"
      className={actionStatus ? "shrink-0" : undefined}
      disabled={disabled || createDisabled}
      onClick={onCreate}
    >
      <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
      {createLabel}
    </Button>
  );

  return (
    <section
      ref={rootRef}
      tabIndex={rootRef ? -1 : undefined}
      className={cn(tablePageClass, className)}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <PageBreadcrumb
          backLink={
            backHref && (
              <BreadcrumbLink href={backHref} linkComponent={linkComponent}>
                {backLabel}
              </BreadcrumbLink>
            )
          }
        >
          <h1
            className={
              backHref
                ? "font-serif text-3xl font-semibold"
                : "min-w-0 text-xl font-semibold wrap-anywhere sm:text-2xl"
            }
          >
            {title}
          </h1>
        </PageBreadcrumb>
        {actionStatus ? (
          <div className="ms-auto flex min-w-0 items-center gap-2">
            {actionStatus}
            {createButton}
          </div>
        ) : (
          createButton
        )}
      </header>
      {feedback}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <nav
          ref={tree}
          aria-label={title}
          className={cn(panelClass, "self-start lg:col-start-2 lg:row-start-1")}
        >
          {onMove && (
            <p id={guideId + "-move"} className="sr-only">
              {moveHelp}
            </p>
          )}
          {categories.length || draft ? (
            <ul className="space-y-2">
              {parents.map((parent) => {
                const nested = childrenByParent.get(parent.id) ?? [];
                return (
                  <motion.li
                    key={parent.id}
                    layout={rowLayout}
                    layoutDependency={categories}
                    transition={categoryLayoutTransition}
                  >
                    {categoryRow(parent)}
                    {(nested.length > 0 || draft?.parentId === parent.id) && (
                      <ul className="ms-3 mt-1 space-y-1 border-s border-border">
                        {nested.map((child) => (
                          <motion.li
                            key={child.id}
                            layout={rowLayout}
                            layoutId={rowLayout ? `${guideId}-row-${child.id}` : undefined}
                            layoutDependency={categories}
                            transition={categoryLayoutTransition}
                            className="relative ps-2"
                          >
                            {child.id === selectedId && (
                              <motion.span
                                aria-hidden="true"
                                layout={reducedMotion ? false : "position"}
                                layoutId={reducedMotion ? undefined : guideId}
                                transition={categoryLayoutTransition}
                                className="pointer-events-none absolute inset-y-0 -start-px w-px bg-primary motion-reduce:transform-none!"
                              />
                            )}
                            {categoryRow(child)}
                          </motion.li>
                        ))}
                        {draft?.parentId === parent.id && draftRow}
                      </ul>
                    )}
                  </motion.li>
                );
              })}
              {!draft?.parentId && draftRow}
            </ul>
          ) : (
            emptyLabel && <p className="text-sm text-muted-foreground">{emptyLabel}</p>
          )}
        </nav>
        {children}
      </div>
      {dragPreview &&
        draggedCategory &&
        createPortal(
          <div
            data-category-drag-preview
            aria-hidden="true"
            className={cn(
              "pointer-events-none fixed z-50 flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1 text-sm wrap-anywhere text-card-foreground shadow-lg select-none",
              draggedCategory.parentId ? "text-muted-foreground" : "font-semibold",
            )}
            style={{
              left: dragPreview.x,
              top: dragPreview.y,
              width: dragPreview.width,
              minHeight: dragPreview.height,
            }}
          >
            <GripVerticalIcon className="size-4 shrink-0 text-primary" />
            <span className="min-w-0">{draggedCategory.name}</span>
          </div>,
          dragPreview.container,
        )}
    </section>
  );
}

export interface CategoryEditorFormProps {
  title: string;
  actions?: ReactNode;
  disabled?: boolean;
  formRef?: Ref<HTMLFormElement>;
  headingRef?: Ref<HTMLHeadingElement>;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  feedback?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function CategoryEditorForm({
  title,
  actions,
  disabled,
  formRef,
  headingRef,
  onSubmit,
  feedback,
  footer,
  children,
}: CategoryEditorFormProps) {
  return (
    <form
      ref={formRef}
      onKeyDownCapture={submitFormOnShortcut}
      onSubmit={onSubmit}
      className={cn(panelClass, "space-y-5")}
    >
      <header className="flex items-start justify-between gap-3">
        <h2
          ref={headingRef}
          tabIndex={headingRef ? -1 : undefined}
          className="min-w-0 text-lg font-semibold"
        >
          {title}
        </h2>
        {actions}
      </header>
      <fieldset disabled={disabled} className="space-y-5">
        {children}
      </fieldset>
      {feedback}
      {footer}
    </form>
  );
}

export function CategoryLanguageFields({ name, children }: { name: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4 rounded-2xl border border-border p-4 sm:grid-cols-2">
      <legend className="px-2 text-sm font-medium">{name}</legend>
      {children}
    </fieldset>
  );
}
