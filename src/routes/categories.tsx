import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import {
  CategoryEditorPage,
  type CategoryEditorPageProps,
} from "@/components/category-editor-page";
import { blogLocales } from "@/showroom/blogs/blogs-mock";
import { LivePreview } from "@/showroom/live-preview";
import { usePreviewData } from "@/showroom/preview-category-data";
import { PreviewNavigationSections } from "@/showroom/preview-controls";
import { ShowroomLink, useShowroomEditorGuard } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { removePreviewCategory, savePreviewCategory } from "@/showroom/shared-categories";
import { ShowroomPreview } from "@/showroom/showroom-preview";
import { frenchSlugLinkLabels } from "@/showroom/slug-link-labels";

const title = "Categories";
const description =
  "Manage shared categories for Products, Blogs and Time Tracking with the React category editor.";

const frenchLabels: CategoryEditorPageProps["labels"] = {
  back: "Tous les composants",
  cancel: "Annuler",
  categories: "Catégories",
  categoryConflict: "Cette catégorie a changé. Rouvrez-la pour vérifier sa nouvelle version.",
  categoryDeleteError: "Impossible de supprimer cette catégorie.",
  categoryDeleted: "Catégorie supprimée.",
  categoryInUse: "Cette catégorie est utilisée.",
  categoryNameTaken: "Ce nom existe déjà sous le même parent.",
  categorySaved: "Catégorie enregistrée.",
  close: "Fermer",
  confirmDelete: "Supprimer",
  createAction: "Créer",
  deleteCategory: "Supprimer la catégorie",
  deleteDescription: (name) => `Supprimer définitivement « ${name} » ?`,
  deleting: "Suppression…",
  replacement: "Catégorie de remplacement",
  noReplacement: "Aucune (catégorie inutilisée)",
  chooseReplacement: "Choisir une catégorie",
  replaceDescription:
    "Les affectations et les sous-catégories seront déplacées vers cette catégorie.",
  replacementError: "Impossible de supprimer la catégorie. Vérifiez le remplacement choisi.",
  slug: "Slug",
  unsavedTitle: "Conserver vos modifications ?",
  unsavedDescription: "Enregistrez ou abandonnez vos modifications avant de continuer.",
  discardChanges: "Abandonner les modifications",
  pending: "Enregistrement…",
  editCategory: "Modifier la catégorie",
  mainCategory: "Catégorie principale",
  name: "Nom",
  newCategory: "Nouvelle catégorie",
  noCategories: "Aucune catégorie.",
  parentCategory: "Catégorie parente",
  save: "Enregistrer",
  saveError: "Échec de l’enregistrement. Vos modifications sont conservées.",
};

function CategoriesExample() {
  const { lang } = Route.useSearch();
  const locale = lang ?? "en";
  const { categories } = usePreviewData();
  const [readOnly, setReadOnly] = useState(false);
  const [fail, setFail] = useState(false);
  const guard = useShowroomEditorGuard();
  const actions = useMemo<
    Pick<CategoryEditorPageProps, "onSave" | "onDelete" | "onReplace">
  >(() => {
    if (readOnly) return {};
    const run = async <T,>(action: () => Promise<T>) => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (fail) throw new Error("Sample write rejected");
      return action();
    };
    return {
      onSave: (...args) => run(() => savePreviewCategory(...args)),
      onDelete: (...args) => run(() => removePreviewCategory(...args)),
      onReplace: (...args) => run(() => removePreviewCategory(...args)),
    };
  }, [readOnly, fail]);
  return (
    <ShowroomPreview
      navigation={
        <PreviewNavigationSections
          adminLinks={
            <>
              <ShowroomLink href={`/${locale}/admin/products`}>Products</ShowroomLink>
              <ShowroomLink href={`/${locale}/admin/blogs`}>Blogs</ShowroomLink>
              <ShowroomLink href={`/${locale}/time/tracking`}>Time Tracking</ShowroomLink>
            </>
          }
        />
      }
      controls={
        <>
          <ShowroomLink href={locale === "en" ? "/categories?lang=fr" : "/categories"}>
            {locale === "en" ? "Français" : "English"}
          </ShowroomLink>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={readOnly}
              onChange={(e) => setReadOnly(e.target.checked)}
            />
            Read-only
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
            Simulate action failures
          </label>
        </>
      }
    >
      <LivePreview
        labelledBy="factory-category-editor-preview-label"
        title={title}
        item="@forge/category-editor"
      >
        <span id="factory-category-editor-preview-label" hidden>
          {title}
        </span>
        <div className="min-w-0 p-4 sm:px-8">
          <CategoryEditorPage
            {...guard}
            categories={categories}
            locales={blogLocales}
            locale={locale}
            className="showroom-page"
            backHref="/"
            labels={locale === "fr" ? frenchLabels : { back: "All components" }}
            linkComponent={ShowroomLink}
            getPublicPath={(language, { id, slug }) =>
              `/${language}/blogs?${new URLSearchParams({ category: slug || id })}`
            }
            slugLinkLabels={locale === "fr" ? frenchSlugLinkLabels : undefined}
            {...actions}
          />
        </div>
      </LivePreview>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/categories")({
  validateSearch: (search: Record<string, unknown>): { lang?: string } => ({
    lang: search.lang === "fr" ? "fr" : undefined,
  }),
  head: () => showroomHead({ title, description, path: "/categories" }),
  component: CategoriesExample,
});
