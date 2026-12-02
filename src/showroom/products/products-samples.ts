import type { Product, ProductCategory } from "@/components/plugins/products/model";

const cover = {
  src: "/showroom/products/linen-notebook.jpg",
  alt: "Closed notebook with a natural linen cover",
};
const spread = {
  src: "/showroom/products/linen-notebook-open.jpg",
  alt: "Open notebook showing blank pages and a stitched binding",
};
const rulerPhoto = {
  src: "/showroom/products/maple-ruler.jpg",
  alt: "Pale maple ruler with engraved metric markings",
};

const stationery = "00000000-0000-4000-8000-000000000001";
const notebooks = "00000000-0000-4000-8000-000000000002";
const rulers = "00000000-0000-4000-8000-000000000003";
export const sampleCategories: ProductCategory[] = [
  {
    id: stationery,
    version: 1,
    parentId: null,
    name: "Stationery",
    translations: { fr: "Papeterie" },
  },
  {
    id: notebooks,
    version: 1,
    parentId: stationery,
    name: "Notebooks",
    translations: { fr: "Carnets" },
  },
  {
    id: rulers,
    version: 1,
    parentId: stationery,
    name: "Rulers",
    translations: { fr: "Règles" },
  },
];
export const sampleProducts: Product[] = [
  {
    id: "a44eec85-9fed-4455-a2e4-ae84fef3bd72",
    version: 1,
    name: "Linen notebook",
    categoryIds: [stationery, notebooks],
    slug: "linen-notebook",
    media: { thumbnail: cover, banner: cover, gallery: [spread, cover] },
    description: "A clothbound notebook with unlined pages.",
    characteristics: [
      { label: "Format", value: "A5" },
      { label: "Pages", value: "120" },
    ],
    translations: {
      fr: {
        name: "Carnet en lin",
        description: "Un carnet relié en toile aux pages sans lignes.",
        characteristics: [
          { label: "Format", value: "A5" },
          { label: "Pages", value: "120" },
        ],
      },
    },
    priceMinor: 1800,
    published: true,
  },
  {
    id: "22964586-c4e4-40b5-9841-40be4bb076dd",
    version: 1,
    name: "Maple ruler",
    categoryIds: [stationery, rulers],
    slug: "maple-ruler",
    media: { thumbnail: rulerPhoto, banner: rulerPhoto },
    description: "A solid maple ruler with engraved metric markings.",
    characteristics: [
      { label: "Length", value: "30 cm" },
      { label: "Material", value: "Maple" },
    ],
    translations: {
      fr: {
        name: "Règle en érable",
        description: "Une règle en érable massif aux graduations gravées.",
        characteristics: [
          { label: "Longueur", value: "30 cm" },
          { label: "Matière", value: "Érable" },
        ],
      },
    },
    priceMinor: 900,
    published: true,
  },
  {
    id: "bc6d89e3-0747-462d-9bc7-aae0d3969120",
    version: 1,
    name: "Pencil case",
    description: "",
    characteristics: [],
    priceMinor: null,
    published: false,
  },
];
