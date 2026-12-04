import type { BlogCategory } from "@/components/plugins/blogs/types";

export const key = (n: number) => `b1000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const sampleBlogCategories: BlogCategory[] = [
  {
    id: key(10),
    version: 1,
    parentId: null,
    translations: {
      en: { name: "Ideas & practice", slug: "ideas-practice" },
      fr: { name: "Idées et pratique", slug: "idees-pratique" },
    },
  },
  {
    id: key(11),
    version: 1,
    parentId: key(10),
    translations: {
      en: { name: "Design", slug: "design" },
      fr: { name: "Design", slug: "design" },
    },
  },
  {
    id: key(12),
    version: 1,
    parentId: null,
    translations: {
      en: { name: "Inside the studio", slug: "studio" },
      fr: { name: "Au studio", slug: "studio" },
    },
  },
];
