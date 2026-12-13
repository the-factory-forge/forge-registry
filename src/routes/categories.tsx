import { createFileRoute, redirect, useMatch } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import {
  CategoryEditorPage,
  type CategoryEditorPageProps,
} from "@/components/category-editor-page";
import { blogLocales } from "@/showroom/blogs/blogs-mock";
import { LivePreview } from "@/showroom/live-preview";
import { usePreviewData } from "@/showroom/preview-category-data";
import { PreviewNavigationSections } from "@/showroom/preview-controls";
import { ShowroomLink, useShowroomEditorGuard, useShowroomHydrated } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import {
  movePreviewCategory,
  removePreviewCategory,
  savePreviewCategory,
} from "@/showroom/shared-categories";
import { ShowroomPreview } from "@/showroom/showroom-preview";
import { frenchSlugLinkLabels } from "@/showroom/slug-link-labels";

const title = "Categories";
const description =
  "Manage shared categories for Products, Blogs and Time Tracking with the React category editor.";

const frenchLabels: CategoryEditorPageProps["labels"] = {
  cancel: "Annuler",
  categories: "Catégories",
  categoryConflict: "Cette catégorie a changé. Rouvrez-la pour vérifier sa nouvelle version.",
  categoryDeleteError: "Impossible de supprimer cette catégorie.",
  categoryDeleted: "Catégorie supprimée.",
  categoryInUse: "Impossible de mettre à jour toutes les références à cette catégorie.",
  categoryParentTranslationRequired:
    "Traduisez la nouvelle catégorie parente dans chaque langue de publication de cette catégorie.",
  categoryNameTaken: "Ce nom existe déjà sous le même parent.",
  categorySaved: "Catégorie enregistrée.",
  close: "Fermer",
  confirmDelete: "Supprimer",
  createAction: "Catégorie",
  addChild: (name) => `Ajouter une sous-catégorie à ${name}`,
  moveCategory: (name) => `Déplacer ${name}`,
  moveHelp:
    "Faites glisser les catégories pour les réorganiser ou déplacer une sous-catégorie. Au clavier, utilisez Haut et Bas pour réorganiser ou modifiez la catégorie parente dans le formulaire.",
  categoryMoved: "Ordre des catégories enregistré.",
  moveError: "Impossible de déplacer la catégorie. Réessayez.",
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
  const { lang, parent } = Route.useSearch();
  const categoryId = useMatch({
    from: "/categories/$categoryId",
    shouldThrow: false,
    select: (match) => match.params.categoryId,
  });
  const hydrated = useShowroomHydrated();
  const navigate = Route.useNavigate();
  const categoryPath = categoryId ? `/categories/${encodeURIComponent(categoryId)}` : "/categories";
  const locale = lang ?? "en";
  const { categories } = usePreviewData();
  const [readOnly, setReadOnly] = useState(false);
  const [fail, setFail] = useState(false);
  const guard = useShowroomEditorGuard((current, next) => current.parent !== next.parent);
  const actions = useMemo<
    Pick<CategoryEditorPageProps, "onSave" | "onDelete" | "onReplace" | "onMove">
  >(() => {
    if (readOnly) return {};
    const run = async <T,>(action: () => Promise<T>) => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (fail) throw new Error("Sample write rejected");
      return action();
    };
    return {
      onMove: (input) => run(() => movePreviewCategory(input)),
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
          <ShowroomLink
            href={
              categoryPath +
              (locale === "en" ? "?lang=fr" : "") +
              (categoryId === "new" && parent
                ? (locale === "en" ? "&" : "?") + new URLSearchParams({ parent })
                : "")
            }
          >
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
            selection={{
              // Existing browser records can differ from the server's sample tree.
              id: hydrated || categoryId === "new" ? categoryId : undefined,
              parentId: parent,
              onChange: (id, change) => {
                const options = {
                  replace: true,
                  ignoreBlocker: change?.afterMutation,
                  resetScroll: false,
                  hashScrollIntoView: false,
                  search: (previous: { lang?: string }) => ({
                    ...previous,
                    parent: id === "new" ? change?.parentId : undefined,
                  }),
                  hash: true,
                } as const;
                void navigate({
                  ...options,
                  to: "/categories/$categoryId",
                  params: { categoryId: id ?? "new" },
                });
              },
            }}
            locales={blogLocales}
            locale={locale}
            className="showroom-page"
            labels={locale === "fr" ? frenchLabels : undefined}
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
  validateSearch: (search: Record<string, unknown>): { lang?: string; parent?: string } => ({
    lang: search.lang === "fr" ? "fr" : undefined,
    parent: typeof search.parent === "string" ? search.parent : undefined,
  }),
  beforeLoad: ({ location, search }) => {
    if (location.pathname === "/categories" || location.pathname === "/categories/")
      throw redirect({
        to: "/categories/$categoryId",
        params: { categoryId: "new" },
        search,
        hash: location.hash,
        replace: true,
      });
  },
  head: () => showroomHead({ title, description, path: "/categories" }),
  component: CategoriesExample,
});
