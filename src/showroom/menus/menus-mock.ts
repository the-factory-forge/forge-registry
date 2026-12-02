import { menuLabelPresets } from "@/components/plugins/menus/label-presets";
import {
  nextWeekDates,
  placeMenuItems,
  reorderMenuItems,
  validateLabel,
  visibleMenuCategoryIds,
  weeklyCourses,
} from "@/components/plugins/menus/model";
import type {
  MenuCard,
  MenuCardsClient,
  MenuCategory,
  MenuItem,
  MenuLabel,
  MenusClient,
} from "@/components/plugins/menus/types";
import { createDriveMock } from "@/showroom/drive/drive-mock";

export const baseLocale = "en";

const softDrinks = [
  "Soft drinks",
  [
    ["Homemade lemonade", 650],
    ["Apple juice", 550],
  ],
] as const;

const menuSamples = [
  {
    id: "seasonal",
    name: "Seasonal menu",
    description: "A sample dinner menu.",
    displayMode: "photos",
    sections: [
      [
        "Starters",
        [
          ["Burrata with tomatoes", 1450],
          ["Roasted beet salad", 1100],
        ],
      ],
      [
        "Main courses",
        [
          ["Herb-roasted chicken", 2650],
          ["Mushroom risotto", 2350],
        ],
      ],
      [
        "Desserts",
        [
          ["Lemon tart", 850],
          ["Chocolate mousse", 950],
        ],
      ],
    ],
  },
  {
    id: "lunch",
    name: "Lunch menu",
    description: "A small menu for a weekday lunch.",
    displayMode: "lines",
    sections: [
      [
        "Small plates",
        [
          ["Tomato soup", 950],
          ["Green salad", 850],
          ["Marinated olives", 650],
        ],
      ],
      [
        "Lunch plates",
        [
          ["Grilled cheese", 1450],
          ["Lentil bowl", 1650],
          ["Fish sandwich", 1850],
        ],
      ],
      softDrinks,
    ],
  },
  {
    id: "drinks",
    name: "Drinks menu",
    description: "Alcohol-free drinks and hot drinks.",
    displayMode: "lines",
    sections: [
      softDrinks,
      [
        "Hot drinks",
        [
          ["Espresso", 350],
          ["Mint tea", 450],
        ],
      ],
    ],
  },
] as const;

export function createMenusMock(composed = false) {
  const drive = createDriveMock([
    {
      id: "40000000-0000-4000-8000-000000000001",
      scope: { type: "menu-item", id: "30000000-0000-4000-8000-000000000001" },
      parentId: null,
      kind: "file",
      name: "burrata-with-tomatoes.png",
      size: 1380907,
      contentType: "image/png",
      updatedAt: "2026-10-08T00:00:00Z",
      state: "ready",
      url: "/showroom/menus/burrata-with-tomatoes.png",
    },
  ]);
  let categories: MenuCategory[] = [
    {
      id: "10000000-0000-4000-8000-000000000001",
      position: 0,
      translations: { en: "Starters", fr: "Entrées" },
    },
    {
      id: "10000000-0000-4000-8000-000000000002",
      position: 1,
      translations: { en: "Main courses", fr: "Plats principaux" },
    },
    {
      id: "10000000-0000-4000-8000-000000000003",
      position: 2,
      translations: { en: "Drinks", fr: "Boissons" },
    },
  ];
  let labels: MenuLabel[] = menuLabelPresets.map(({ id, kind, position, translations }) => ({
    id,
    kind,
    position,
    translations: { ...translations },
  }));
  let items: MenuItem[] = [
    {
      id: "30000000-0000-4000-8000-000000000001",
      version: 1,
      categoryId: categories[0].id,
      priceMinor: 1450,
      position: 0,
      visible: true,
      soldOut: false,
      imageEntryId: "40000000-0000-4000-8000-000000000001",
      labelIds: [labels[0].id, labels[1].id],
      translations: {
        en: { name: "Burrata with tomatoes", description: "Basil, olive oil, and toasted bread." },
        fr: { name: "Burrata aux tomates", description: "Basilic, huile d'olive et pain grillé." },
      },
    },
    {
      id: "30000000-0000-4000-8000-000000000002",
      version: 1,
      categoryId: categories[1].id,
      priceMinor: 2850,
      sizes: [
        {
          id: "regular",
          priceMinor: 2850,
          translations: { en: "Regular", fr: "Normale" },
        },
        {
          id: "large",
          priceMinor: 3450,
          translations: { en: "Large", fr: "Grande" },
        },
      ],
      position: 0,
      visible: true,
      soldOut: true,
      spiceLevel: 2,
      imageEntryId: null,
      labelIds: [labels[0].id, labels[2].id, labels[3].id],
      translations: {
        en: { name: "House pasta", description: "Seasonal vegetables and herb sauce." },
      },
    },
    {
      id: "30000000-0000-4000-8000-000000000003",
      version: 1,
      categoryId: categories[2].id,
      priceMinor: 650,
      position: 0,
      visible: false,
      soldOut: false,
      imageEntryId: null,
      labelIds: [],
      translations: { en: { name: "Homemade lemonade", description: "Fresh lemon and mint." } },
    },
  ];
  let cards: MenuCard[] = [];
  const nextWeeks = new Map<string, MenuCard>();
  if (composed) {
    const [burrata, pasta] = items;
    const byName = new Map<string, MenuCategory>();
    const dishList: MenuItem[] = [];
    const uuid = (prefix: string, index: number) =>
      `${prefix}0000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
    cards = menuSamples.map((sample, position) => ({
      id: uuid("5", position),
      version: 1,
      position,
      translations: { en: { name: sample.name, description: sample.description } },
      categoryIds: sample.sections.map(([name, dishes]) => {
        const existing = byName.get(name);
        if (existing) return existing.id;
        const category = {
          id: uuid("1", byName.size),
          version: 1,
          position: byName.size,
          translations: { en: name },
        };
        byName.set(name, category);
        dishes.forEach(([name, priceMinor], position) => {
          const id = uuid("3", dishList.length);
          dishList.push({
            id,
            version: 1,
            categoryId: category.id,
            priceMinor,
            position,
            visible: true,
            soldOut: false,
            imageEntryId: id === burrata.id ? burrata.imageEntryId : null,
            labelIds:
              name === "Burrata with tomatoes"
                ? burrata.labelIds
                : name === "Mushroom risotto"
                  ? pasta.labelIds.slice(2)
                  : [],
            translations:
              id === burrata.id ? burrata.translations : { en: { name, description: "" } },
          });
        });
        return category.id;
      }),
      displayMode: sample.displayMode,
      published: true,
      startDate: null,
      endDate: null,
    }));
    categories = [...byName.values()];
    items = dishList;
  }
  const getCard = (id: string, version?: number) => {
    const card = cards.find((entry) => entry.id === id);
    if (!card || (version !== undefined && card.version !== version)) throw new Error("Conflict");
    return card;
  };
  const putCard = (card: MenuCard) => {
    cards = [...cards.filter((entry) => entry.id !== card.id), card].sort(
      (a, b) => a.position - b.position,
    );
  };
  const weeklyCategories = (card: MenuCard) => {
    const sections = [...(card.weeklySections ?? [])];
    for (const day of card.weekdays ?? []) {
      for (const course of weeklyCourses) {
        if (sections.some((section) => section.day === day && section.course === course)) continue;
        const categoryId = crypto.randomUUID();
        categories.push({
          id: categoryId,
          version: 1,
          position: categories.length,
          translations: { en: { starter: "Starters", main: "Mains", dessert: "Desserts" }[course] },
        });
        sections.push({ categoryId, day, course });
      }
    }
    return {
      ...card,
      weeklySections: sections,
      categoryIds: sections.map((section) => section.categoryId),
    };
  };
  const listeners = new Set<() => void>();
  let revision = 0;
  let fail = false;
  let listState = "ready";
  const emit = () => {
    revision++;
    listeners.forEach((listener) => listener());
  };
  const mutate = async () => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (fail) throw new Error("Simulated storage failure");
  };
  const client: MenusClient & MenuCardsClient = {
    async listCards() {
      return structuredClone(cards);
    },
    async saveCard(input) {
      await mutate();
      const existing = input.id ? getCard(input.id, input.version) : undefined;
      let card = {
        ...structuredClone(input),
        id: existing?.id ?? crypto.randomUUID(),
        version: (existing?.version ?? 0) + 1,
      };
      if (card.kind === "weekly") card = weeklyCategories(card);
      putCard(card);
      emit();
      return structuredClone(card);
    },
    async removeCard(id, version) {
      await mutate();
      getCard(id, version);
      cards = cards.filter((card) => card.id !== id);
      emit();
    },
    async listItems(id) {
      const categoryIds = visibleMenuCategoryIds(getCard(id));
      return structuredClone(
        items.filter((item) => item.categoryId !== null && categoryIds.includes(item.categoryId)),
      ).sort((a, b) => a.position - b.position);
    },
    async placeItems(groups) {
      await mutate();
      const moved = placeMenuItems(items, groups);
      const byId = new Map(moved.map((item) => [item.id, item]));
      items = items.map((item) => byId.get(item.id) ?? item);
      emit();
      return structuredClone(moved);
    },
    async nextWeek(id, version, requestId) {
      await mutate();
      const replay = nextWeeks.get(requestId);
      if (replay) return structuredClone(replay);
      const source = getCard(id, version);
      if (source.kind !== "weekly" || !source.endDate || !source.weekdays?.length)
        throw new Error("Missing weekly dates");
      const card = weeklyCategories({
        ...source,
        ...nextWeekDates(source.endDate, source.weekdays),
        id: crypto.randomUUID(),
        version: 1,
        position: Math.max(-1, ...cards.map(({ position }) => position)) + 1,
        published: false,
        weeklySections: [],
        categoryIds: [],
      });
      putCard(card);
      nextWeeks.set(requestId, card);
      emit();
      return structuredClone(card);
    },
    async list() {
      return structuredClone(items).sort(
        (a, b) => a.position - b.position || a.id.localeCompare(b.id),
      );
    },
    async get(id) {
      const item = items.find((entry) => entry.id === id);
      if (!item) throw new Error("Missing item");
      return structuredClone(item);
    },
    async categories() {
      return structuredClone(categories);
    },
    async labels() {
      return structuredClone(
        [...labels].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)),
      );
    },
    async create(input, options) {
      await mutate();
      const item = {
        ...structuredClone(input),
        id: crypto.randomUUID(),
        version: 1,
        visible: options?.visibleOnCreate === true && input.visible,
        imageEntryId: null,
      };
      items = [...items, item];
      emit();
      return structuredClone(item);
    },
    async save(id, version, input) {
      await mutate();
      const current = items.find((item) => item.id === id);
      if (!current || current.version !== version) throw new Error("Conflict");
      if (
        input.categoryId !== null &&
        !categories.some((category) => category.id === input.categoryId)
      )
        throw new Error("Missing category");
      const item = { ...structuredClone(input), id, version: version + 1 };
      items = items.map((entry) => (entry.id === id ? item : entry));
      emit();
      return structuredClone(item);
    },
    async reorder(order) {
      await mutate();
      items = reorderMenuItems(items, order);
      emit();
      return structuredClone(items);
    },
    async remove(id, scope) {
      await mutate();
      const item = items.find((entry) => entry.id === id);
      if (!item) throw new Error("Missing item");
      if (
        scope &&
        (item.version !== scope.version ||
          ("categoryId" in scope
            ? item.categoryId !== null
            : item.categoryId === null ||
              !getCard(scope.menuId).categoryIds.includes(item.categoryId)))
      )
        throw new Error("Conflict");
      if (item.imageEntryId) throw new Error("In use");
      drive.assertEmpty({ type: "menu-item", id });
      items = items.filter((item) => item.id !== id);
      emit();
    },
    async saveCategory(input) {
      await mutate();
      const existing = categories.find((entry) => entry.id === input.id);
      if (
        input.id &&
        (!existing || (input.version !== undefined && existing.version !== input.version))
      )
        throw new Error("Conflict");
      const card = input.menu ? getCard(input.menu.id, input.menu.version) : undefined;
      const { position, translations, descriptions } = input;
      const category = {
        id: input.id ?? crypto.randomUUID(),
        version: (existing?.version ?? 0) + 1,
        position,
        translations,
        descriptions,
      };
      if (card && !card.categoryIds.includes(category.id))
        putCard({
          ...card,
          version: card.version + 1,
          categoryIds: [...card.categoryIds, category.id],
        });
      categories = [...categories.filter((entry) => entry.id !== category.id), category];
      emit();
      return structuredClone(category);
    },
    async removeCategory(id, menu, options) {
      await mutate();
      const current = menu ? getCard(menu.id, menu.version) : undefined;
      const members = items.filter((item) => item.categoryId === id);
      if (
        !categories.some((category) => category.id === id) ||
        (current && (!current.categoryIds.includes(id) || current.kind === "weekly")) ||
        (!options && members.length > 0) ||
        cards.some((card) => card.id !== current?.id && card.categoryIds.includes(id))
      )
        throw new Error("In use");
      if (
        options &&
        (options.items?.length !== members.length ||
          new Set(options.items.map((item) => item.id)).size !== members.length ||
          members.some(
            (item) =>
              !options.items?.some(
                (expected) => expected.id === item.id && expected.version === item.version,
              ),
          ))
      )
        throw new Error("Conflict");
      if (options?.deleteItems) {
        for (const item of members) {
          if (item.imageEntryId) throw new Error("In use");
          drive.assertEmpty({ type: "menu-item", id: item.id });
        }
      }
      items = options?.deleteItems
        ? items.filter((item) => item.categoryId !== id)
        : items.map((item) =>
            item.categoryId === id
              ? { ...item, categoryId: null, version: item.version + 1 }
              : item,
          );
      if (current)
        putCard({
          ...current,
          version: current.version + 1,
          categoryIds: current.categoryIds.filter((categoryId) => categoryId !== id),
        });
      categories = categories.filter((category) => category.id !== id);
      emit();
    },
    async saveLabel(input) {
      await mutate();
      const label = {
        id: input.id ?? crypto.randomUUID(),
        ...validateLabel(input, baseLocale),
        icon:
          input.icon === undefined
            ? (labels.find((label) => label.id === input.id)?.icon ?? null)
            : input.icon,
      };
      labels = [...labels.filter((entry) => entry.id !== label.id), label];
      emit();
      return structuredClone(label);
    },
    async removeLabel(id) {
      await mutate();
      if (items.some((item) => item.labelIds.includes(id))) throw new Error("In use");
      labels = labels.filter((label) => label.id !== id);
      emit();
    },
  };
  return {
    drive,
    get cards() {
      return cards;
    },
    client,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    snapshot: () => revision,
    get items() {
      return items;
    },
    get categories() {
      return categories;
    },
    get labels() {
      return labels;
    },
    get listState() {
      return listState;
    },
    setListState(value: string) {
      listState = value;
      emit();
    },
    setFail(value: boolean) {
      fail = value;
      emit();
    },
    get fail() {
      return fail;
    },
  };
}
