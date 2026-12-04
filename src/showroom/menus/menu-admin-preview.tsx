"use client";

import { useNavigate, useSearch } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import {
  MenuCardPreview,
  MenuWorkspace,
  MenuItemEditorPage,
  MenuItemsPage,
  MenuPrintPage,
  MenuTaxonomyPage,
  buildMenu,
  buildMenuCard,
  type MenuItem,
  type MenusClient,
} from "@/components/plugins/menus";
import { MENU_SORT_FIELDS } from "@/components/plugins/menus/admin";
import { localized, visibleMenuCategoryIds } from "@/components/plugins/menus/model";
import { MenuConfirmation } from "@/components/plugins/menus/ui";
import { ErrorBadge } from "@/components/status";
import { useShowroomDriveOrder } from "@/showroom/drive/drive-preview";
import {
  useShowroomTablePage,
  useShowroomTableSort,
  useShowroomTableStatus,
  ShowroomLink as Link,
  useShowroomParams,
  useShowroomEditorGuard,
} from "@/showroom/routing";

import { baseLocale } from "./menus-mock";
import { useMenusMock } from "./menus-preview-provider";

const editable = { upload: true, createFolder: true, rename: true, delete: true, download: true };
const locales = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
];

export function MenuAdminPreview() {
  const driveOrder = useShowroomDriveOrder();
  const visibility = useShowroomTableStatus("menuVisibility", ["visible", "hidden"] as const);
  const availability = useShowroomTableStatus("menuAvailability", [
    "available",
    "sold-out",
  ] as const);
  const { search, setSearch } = useShowroomTablePage("menuItems");
  const order = useShowroomTableSort("menuItems", MENU_SORT_FIELDS);
  const mock = useMenusMock();
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const listState = mock.listState;
  const listClient = useMemo<MenusClient>(
    () => ({
      ...mock.client,
      list: async () => {
        if (listState === "loading") return new Promise<MenuItem[]>(() => {});
        if (listState === "error") throw new Error("Simulated listing failure");
        return listState === "empty" ? [] : mock.client.list();
      },
    }),
    [mock, listState],
  );
  const { locale, segments } = useShowroomParams();
  const navigate = useNavigate();
  const query = useSearch({ strict: false });
  const directory = `/${locale}/admin/menus`;
  const scoped = segments[0] === "menu";
  const unassigned = segments[0] === "unassigned";
  const menuId = scoped ? segments[1] : undefined;
  const menu = mock.cards.find((entry) => entry.id === menuId);
  const base = scoped
    ? `${directory}/menu/${menuId}`
    : unassigned
      ? `${directory}/unassigned`
      : directory;
  const backHref = menuId
    ? `${directory}/menu/${menuId}`
    : unassigned
      ? directory
      : `${directory}/items`;
  const id = scoped ? segments[2] : unassigned ? segments[1] : segments[0];
  const item = mock.items.find(
    (entry) =>
      entry.id === id &&
      (!menu || (entry.categoryId !== null && menu.categoryIds.includes(entry.categoryId))),
  );
  const { onNavigationStateChange, blockedNavigation } = useShowroomEditorGuard();
  const fail = mock.fail;
  const driveClient = useMemo(
    () =>
      mock.drive.client(
        () =>
          mock.items.map((entry) => ({
            scope: { type: "menu-item", id: entry.id },
            name: entry.translations.en?.name ?? "Menu item",
            capabilities: editable,
          })),
        fail,
        "ready",
      ),
    [mock, fail],
  );
  const [photoPrompt, setPhotoPrompt] = useState<string>();
  const [photoPending, setPhotoPending] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  async function enablePhotos() {
    if (photoPending || !menu || menu.id !== photoPrompt) return;
    setPhotoPending(true);
    setPhotoError(false);
    try {
      await mock.client.saveCard({ ...menu, displayMode: "photos" });
      setPhotoPrompt(undefined);
    } catch {
      setPhotoError(true);
    } finally {
      setPhotoPending(false);
    }
  }
  if ((!id || id === "create-menu" || (scoped && id === "settings")) && (!scoped || menu)) {
    return (
      <MenuWorkspace
        client={mock.client}
        locale={locale}
        baseLocale={baseLocale}
        locales={locales}
        currency="CHF"
        today={today}
        labelsHref={`${directory}/labels`}
        unassignedDishHref={(id) => `${directory}/unassigned/${id}`}
        unassignedSearch={
          query.menuSearch === "unassigned" && typeof query.menuQuery === "string"
            ? query.menuQuery
            : ""
        }
        onUnassignedSearchChange={(value) =>
          void navigate({
            from: "/$locale/admin/menus/$",
            search: {
              ...query,
              menuSearch: value ? "unassigned" : undefined,
              menuQuery: value || undefined,
            },
            resetScroll: false,
            replace: true,
          })
        }
        search={
          typeof query.menuSearch === "string" && typeof query.menuQuery === "string"
            ? { menuId: query.menuSearch, value: query.menuQuery }
            : undefined
        }
        onSearchChange={(menuId, value) =>
          void navigate({
            from: "/$locale/admin/menus/$",
            search: {
              ...query,
              menuSearch: value ? menuId : undefined,
              menuQuery: value || undefined,
            },
            resetScroll: false,
            replace: true,
          })
        }
        previewHref={(id) => `${directory}/menu/${id}/preview`}
        dishHref={(id, itemId, categoryId) =>
          `${directory}/menu/${id}/${itemId ?? "new"}${categoryId ? `?category=${categoryId}` : ""}`
        }
        initialMenuId={menuId}
        initialCreate={id === "create-menu"}
        blockedNavigation={blockedNavigation}
        initialSettingsMenuId={id === "settings" ? menuId : undefined}
        key={
          id === "settings"
            ? `settings-${menuId}`
            : id === "create-menu"
              ? "create-menu"
              : "menu-workspace"
        }
        onNavigationStateChange={onNavigationStateChange}
        linkComponent={Link}
        className="showroom-page [--menu-workspace-top:var(--showroom-top-offset)]"
      />
    );
  }
  if (scoped && !menu) return <ErrorBadge>Menu not found.</ErrorBadge>;
  if (id === "card-preview" || (id === "preview" && menu)) {
    const view = buildMenuCard(
      menu ?? {
        id: "showroom-card",
        version: 1,
        position: 0,
        translations: { en: { name: "Seasonal menu", description: "A sample dinner menu." } },
        categoryIds: mock.categories.slice(0, 2).map((category) => category.id),
        published: false,
        displayMode: "photos",
        startDate: null,
        endDate: null,
      },
      mock.items,
      mock.categories,
      mock.labels,
      locale,
      baseLocale,
    );
    return (
      <div className="showroom-page space-y-4">
        {menu && (
          <div>
            <PageBreadcrumb
              backLink={
                <BreadcrumbLink linkComponent={Link} href={backHref}>
                  Back to menu
                </BreadcrumbLink>
              }
            >
              <h1 className="text-2xl font-semibold">Preview menu</h1>
            </PageBreadcrumb>
            <p className="text-sm text-muted-foreground">Private preview of the saved menu.</p>
          </div>
        )}
        <MenuCardPreview
          view={view}
          web={{
            locale,
            currency: "CHF",
            imageUrl: (itemId) =>
              mock.drive.fileUrl(
                { type: "menu-item", id: itemId },
                mock.items.find((entry) => entry.id === itemId)?.imageEntryId ?? "",
              ),
          }}
          paper={{
            locale,
            currency: "CHF",
            restaurantName: "Acme restaurant",
            backHref,
            linkComponent: Link,
          }}
        />
      </div>
    );
  }
  if (id === "print")
    return (
      <MenuPrintPage
        key={locale}
        sections={buildMenu(mock.items, mock.categories, mock.labels, locale, baseLocale)}
        locale={locale}
        currency="CHF"
        restaurantName="Acme restaurant"
        backHref={backHref}
        linkComponent={Link}
        className="showroom-page"
        labels={
          locale === "fr"
            ? {
                menu: "La carte",
                printMenu: "Imprimer le menu",
                print: "Imprimer / Enregistrer en PDF",
                preparingPrint: "Préparation de l'impression…",
                printSettings: "Paramètres d'impression",
                paperSize: "Format du papier",
                menuTitle: "Titre du menu",
                footerText: "Texte de pied de page (facultatif)",
                printHelp:
                  "Imprimez tous les plats visibles. Choisissez A4 portrait ou A5 paysage et une échelle de 100 %, puis désactivez les en-têtes et pieds de page du navigateur. Vous pouvez aussi enregistrer un PDF. Ces paramètres ne sont pas conservés.",
                printError:
                  "Impossible de préparer l'impression. Vérifiez le chargement du logo et des styles, puis réessayez.",
                printPreview: "Aperçu du menu à imprimer",
                emptyPrintMenu:
                  "Aucun plat visible à imprimer. Rendez d'abord un plat visible dans la gestion du menu.",
                back: "Plats",
                soldOut: "Épuisé",
                mildSpice: "Peu épicé",
                mediumSpice: "Épicé",
                hotSpice: "Extrêmement épicé",
              }
            : undefined
        }
      />
    );
  if (id === "taxonomy" || id === "labels")
    return (
      <MenuTaxonomyPage
        onNavigationStateChange={onNavigationStateChange}
        blockedNavigation={blockedNavigation}
        client={mock.client}
        locales={locales}
        baseLocale={baseLocale}
        backHref={id === "labels" ? directory : backHref}
        labelsOnly={id === "labels"}
        labels={
          id === "labels"
            ? {
                back: "Menus",
                allergensAndPreferences: "Allergens and preferences",
                dietary: "Dietary preferences",
              }
            : undefined
        }
        linkComponent={Link}
        className="showroom-page"
      />
    );
  const editorAppearance = {
    backHref,
    baseLocale,
    className: "showroom-page",
    currency: "CHF",
    currencyLabel: menu?.currencyLabel,
    labels: menu
      ? { back: localized(menu.translations, locale, baseLocale).name }
      : unassigned
        ? { back: "Menus" }
        : undefined,
    linkComponent: Link,
    locales,
  };
  if (item && listState === "loading")
    return <MenuItemEditorPage {...editorAppearance} item={null} />;
  if (id === "new" || item)
    return (
      <>
        <MenuItemEditorPage
          onNavigationStateChange={onNavigationStateChange}
          blockedNavigation={blockedNavigation}
          client={mock.client}
          item={item}
          categories={
            menu
              ? mock.categories.filter((category) =>
                  visibleMenuCategoryIds(menu).includes(category.id),
                )
              : mock.categories
          }
          visibleOnCreate={scoped}
          initialCategoryId={typeof query.category === "string" ? query.category : undefined}
          displayLocale={scoped ? locale : undefined}
          {...editorAppearance}
          photoSettingsHref={menu && menu.kind !== "weekly" ? `${base}/settings` : undefined}
          labelsData={mock.labels}
          labelsHref={`${directory}/${scoped || unassigned ? "labels" : "taxonomy"}`}
          driveClient={driveClient}
          driveOrder={driveOrder}
          driveTransfer={mock.drive.transfer}
          photoFolderId={typeof query.folder === "string" ? query.folder : null}
          getFolderHref={(folderId) => `${base}/${id}${folderId ? `?folder=${folderId}` : ""}`}
          onSaved={(saved, photoAdded) => {
            if (
              !blockedNavigation &&
              photoAdded &&
              menu &&
              menu.kind !== "weekly" &&
              menu.displayMode !== "photos"
            ) {
              setPhotoError(false);
              setPhotoPrompt(menu.id);
            }
            if (id === "new" && !blockedNavigation)
              void navigate({ to: `${base}/${saved.id}`, ignoreBlocker: true });
          }}
        />
        <MenuConfirmation
          open={!!menu && menu.id === photoPrompt}
          title="Show photos in this menu?"
          description="The photo is saved. This setting applies to the whole menu."
          confirm="Show photos"
          cancel="Keep lines"
          pending={photoPending}
          error={photoError ? "Could not change the display. The photo is still saved." : undefined}
          onCancel={() => setPhotoPrompt(undefined)}
          onConfirm={() => void enablePhotos()}
        />
      </>
    );
  if (id !== "items") return <ErrorBadge>Menu item not found.</ErrorBadge>;
  return (
    <MenuItemsPage
      {...order}
      search={search}
      onSearchChange={setSearch}
      visibilityFilter={visibility.statusFilter}
      onVisibilityFilterChange={visibility.onStatusFilterChange}
      availabilityFilter={availability.statusFilter}
      onAvailabilityFilterChange={availability.onStatusFilterChange}
      labels={
        locale === "fr"
          ? {
              filterByVisibility: "Filtrer par visibilité",
              allVisibilities: "Toutes les visibilités",
              hidden: "Masqué",
              filterByAvailability: "Filtrer par disponibilité",
              allAvailabilities: "Toutes les disponibilités",
              available: "Disponible",
              visible: "Visible sur le menu",
              unavailable: "Épuisé",
            }
          : undefined
      }

      client={listClient}
      baseLocale={baseLocale}
      newHref={`${base}/new`}
      taxonomyHref={`${base}/taxonomy`}
      printHref={`${base}/print`}
      getEditHref={(entry) => `${base}/${entry.id}`}
      linkComponent={Link}
      className="showroom-page"
    />
  );
}
