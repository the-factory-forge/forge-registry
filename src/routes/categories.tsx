import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { CategoryEditorPage } from "@/components/category-editor-page";
import {
  CategoryError,
  validateCategory,
  type NamedCategory,
} from "@/components/utils/named-category";
import { LivePreview } from "@/showroom/live-preview";
import { ShowroomLink } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { ShowroomPreview } from "@/showroom/showroom-preview";

const title = "Category editor";
const description = "Manage two-level categories with translated names and confirmed deletion.";
const locales = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
];
const planningId = "00000000-0000-4000-8000-000000000001";
const sampleCategories: NamedCategory[] = [
  {
    id: planningId,
    name: "Planning",
    translations: { fr: "Planification" },
    parentId: null,
    version: 1,
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Research",
    translations: { fr: "Recherche" },
    parentId: planningId,
    version: 1,
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Operations",
    translations: { fr: "Opérations" },
    parentId: null,
    version: 1,
  },
];

function CategoriesExample() {
  const [categories, setCategories] = useState(sampleCategories);

  return (
    <ShowroomPreview>
      <LivePreview
        labelledBy="category-editor-preview-label"
        title={title}
        item="@forge/category-editor"
      >
        <span id="category-editor-preview-label" hidden>
          {title}
        </span>
        <div className="min-w-0 p-4 sm:px-8">
          <CategoryEditorPage
            categories={categories}
            locales={locales}
            className="showroom-page"
            backHref="/"
            labels={{ back: "All components" }}
            linkComponent={ShowroomLink}
            onSave={async (input, current) => {
              const category = {
                ...validateCategory(input, categories, current),
                id: current?.id ?? crypto.randomUUID(),
                version: (current?.version ?? 0) + 1,
              };
              setCategories(
                current
                  ? categories.map((item) => (item.id === current.id ? category : item))
                  : [...categories, category],
              );
              return category;
            }}
            onDelete={async (id, version) => {
              if (categories.find((category) => category.id === id)?.version !== version)
                throw new CategoryError("CONFLICT");
              if (categories.some((category) => category.parentId === id))
                throw new CategoryError("CATEGORY_IN_USE");
              setCategories(categories.filter((category) => category.id !== id));
            }}
          />
        </div>
      </LivePreview>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/categories")({
  head: () => showroomHead({ title, description, path: "/categories" }),
  component: CategoriesExample,
});
