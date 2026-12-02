"use client";

import { ChevronDownIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

import { IconButton } from "@/components/buttons";
import {
  MenuCardPage,
  isMenuCardPublic,
  MenuPage,
  buildMenu,
  buildMenuCard,
} from "@/components/plugins/menus";
import { useShowroomParams } from "@/showroom/routing";

import { baseLocale } from "./menus-mock";
import { useMenusMock } from "./menus-preview-provider";

export function MenuPublicPreview() {
  const { segments } = useShowroomParams();
  return segments[0] === "showcase" ? <ComposedPublicPreview /> : <FlatPublicPreview />;
}

function ComposedPublicPreview() {
  const mock = useMenusMock("workspace");
  const { locale } = useShowroomParams();
  const [open, setOpen] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const menus = mock.cards.filter((menu) => isMenuCardPublic(menu, today));
  useLayoutEffect(() => {
    trigger.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return (
    <section className="showroom-page mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6">
      <h1 className="font-serif text-3xl font-semibold">Our menus</h1>
      {menus.length === 0 && <p className="text-muted-foreground">Menus are being prepared.</p>}
      {menus.map((menu) => {
        const view = buildMenuCard(
          menu,
          mock.items,
          mock.categories,
          mock.labels,
          locale,
          baseLocale,
        );
        const expanded = open === menu.id;
        return (
          <section key={menu.id} className="border-t border-border">
            <div className="flex min-h-12 items-center justify-between gap-2 px-3">
              <h2 className="font-serif text-lg font-semibold">{view.card.name}</h2>
              <IconButton
                variant="plain"
                label={view.card.name}
                id={`factory-public-menu-trigger-${menu.id}`}
                aria-controls={`factory-public-menu-panel-${menu.id}`}
                aria-expanded={expanded}
                onClick={(event) => {
                  trigger.current = event.currentTarget;
                  setOpen(expanded ? undefined : menu.id);
                }}
              >
                <ChevronDownIcon
                  className={expanded ? "size-4 rotate-180" : "size-4"}
                  aria-hidden="true"
                />
              </IconButton>
            </div>
            <div
              id={`factory-public-menu-panel-${menu.id}`}
              aria-labelledby={`factory-public-menu-trigger-${menu.id}`}
              hidden={!expanded}
            >
              {expanded && (
                <MenuCardPage
                  view={view}
                  locale={locale}
                  currency="CHF"
                  hideHeading
                  sectionHeadingLevel={3}
                  imageUrl={(itemId) =>
                    mock.drive.fileUrl(
                      { type: "menu-item", id: itemId },
                      mock.items.find((item) => item.id === itemId)?.imageEntryId ?? "",
                    )
                  }
                />
              )}
            </div>
          </section>
        );
      })}
    </section>
  );
}

function FlatPublicPreview() {
  const mock = useMenusMock("legacy");
  const { locale } = useShowroomParams();
  const sections = buildMenu(mock.items, mock.categories, mock.labels, locale, baseLocale);
  return (
    <MenuPage
      sections={sections}
      locale={locale}
      currency="CHF"
      imageUrl={(itemId) =>
        mock.drive.fileUrl(
          { type: "menu-item", id: itemId },
          mock.items.find((item) => item.id === itemId)?.imageEntryId ?? "",
        )
      }
      className="showroom-page [--menu-top-offset:var(--showroom-top-offset)] [--showroom-filter-height:3.5rem] [&_img[src='/showroom/menus/burrata-with-tomatoes.png']]:object-contain [&_img[src='/showroom/menus/burrata-with-tomatoes.png']]:mix-blend-multiply dark:[&_img[src='/showroom/menus/burrata-with-tomatoes.png']]:mix-blend-screen dark:[&_img[src='/showroom/menus/burrata-with-tomatoes.png']]:invert"
      labels={
        locale === "fr"
          ? {
              categories: "Catégories",
              sizes: "Tailles",
              price: "Prix",
              allergens: "Allergènes",
              dietary: "Régimes alimentaires",
              mildSpice: "Peu épicé",
              mediumSpice: "Épicé",
              hotSpice: "Extrêmement épicé",
              excludeAllergens: "Exclure les allergènes",
              allergenFilterHelp: "Masquer les plats contenant un allergène sélectionné.",
              dietaryFilterHelp: "Afficher les plats avec tous les régimes sélectionnés.",
              clearFilters: "Effacer les filtres",
              matchingItems: "Plats correspondants",
              noFilterMatches: "Aucun plat ne correspond à ces filtres.",
            }
          : undefined
      }
    />
  );
}
