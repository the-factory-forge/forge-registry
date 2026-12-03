"use client";
import type { ReactNode } from "react";

import {
  CategoryEditorPage,
  type CategoryEditorPageProps,
} from "@/components/category-editor-page";
import type { ProductCategory } from "@/components/plugins/products/model";
import { productsLabels, type ProductsLabels } from "@/components/plugins/products/presentation";

export function ProductCategoryTree({
  categories,
  render,
}: {
  categories: readonly ProductCategory[];
  render: (category: ProductCategory) => ReactNode;
}) {
  const children = new Map<string | null, ProductCategory[]>();
  for (const category of categories) {
    const group = children.get(category.parentId);
    if (group) group.push(category);
    else children.set(category.parentId, [category]);
  }
  return (
    <ul className="space-y-2">
      {children.get(null)?.map((parent) => (
        <li key={parent.id}>
          {render(parent)}
          {children.has(parent.id) && (
            <ul className="ms-3 mt-1 space-y-1 border-s ps-4">
              {children.get(parent.id)?.map((child) => (
                <li key={child.id}>{render(child)}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

export interface ProductCategoriesPageProps extends Omit<CategoryEditorPageProps, "labels"> {
  labels?: ProductsLabels;
}
export function ProductCategoriesPage(props: ProductCategoriesPageProps) {
  return <CategoryEditorPage {...props} labels={{ ...productsLabels, ...props.labels }} />;
}
