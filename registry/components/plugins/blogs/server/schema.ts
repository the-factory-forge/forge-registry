import { sql } from "drizzle-orm";
import {
  check,
  primaryKey,
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

import type {
  BlogArticle,
  BlogHistoryHeader,
  BlogHistoryVersion,
  BlogPublication,
} from "@/components/plugins/blogs/types";
import { sharedCategories as blogsCategories } from "@/components/utils/category-schema";

export { blogsCategories };

/** Markdown and metadata snapshots are stored together so publication is a single atomic update. */
export const blogsArticles = sqliteTable("blogs_article", {
  id: text("id").primaryKey(),
  version: integer("version").notNull(),
  document: text("document", { mode: "json" }).$type<BlogArticle>().notNull(),
  authorIds: text("author_ids", { mode: "json" }).$type<string[]>().notNull().default([]),
  categoryIds: text("category_ids", { mode: "json" }).$type<string[]>().notNull().default([]),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
export const blogsHistory = sqliteTable(
  "blogs_history",
  {
    id: text("id").primaryKey(),
    articleId: text("article_id")
      .notNull()
      .references(() => blogsArticles.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    number: integer("number").notNull(),
    header: text("header", { mode: "json" }).$type<BlogHistoryHeader>().notNull(),
    authorId: text("author_id").generatedAlwaysAs(sql`header->'author'->>'id'`),
    assetIds: text("asset_ids", { mode: "json" }).$type<string[]>().notNull().default([]),
    payload: text("payload", { mode: "json" })
      .$type<Pick<BlogHistoryVersion, "content" | "shared">>()
      .notNull(),
  },
  (table) => [
    uniqueIndex("blogs_history_article_locale_number").on(
      table.articleId,
      table.locale,
      table.number,
    ),
    check("blogs_history_number_check", sql`${table.number} > 0`),
  ],
);
export const blogsObjects = sqliteTable(
  "blogs_object",
  {
    id: text("id").primaryKey(),
    articleId: text("article_id").notNull(),
    key: text("key").notNull().unique(),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    state: text("state").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
    checkedAt: integer("checked_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
  },
  (t) => [
    check("blogs_object_kind_check", sql`${t.kind} = 'image'`),
    index("blogs_object_article").on(t.articleId),
    index("blogs_object_cleanup").on(t.createdAt),
  ],
);
export const blogsMutations = sqliteTable("blogs_mutation", {
  id: text("id").primaryKey(),
  actorId: text("actor_id").notNull(),
  fingerprint: text("fingerprint").notNull(),
  result: text("result", { mode: "json" }).notNull(),
});

/** Query projections are replaced in the same transaction as their article document. */
export const blogsTranslations = sqliteTable(
  "blogs_translation",
  {
    articleId: text("article_id")
      .notNull()
      .references(() => blogsArticles.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    kind: text("kind").$type<"draft" | "publication">().notNull(),
    slug: text("slug").notNull(),
    searchText: text("search_text").notNull(),
    publication: text("publication", { mode: "json" }).$type<BlogPublication>(),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    categoryIds: text("category_ids", { mode: "json" }).$type<string[]>().notNull().default([]),
  },
  (t) => [
    primaryKey({ columns: [t.articleId, t.locale, t.kind] }),
    index("blogs_translation_slug").on(t.locale, t.slug),
    index("blogs_translation_publication").on(t.locale, t.kind, t.publishedAt),
    check("blogs_translation_kind", sql`${t.kind} in ('draft', 'publication')`),
  ],
);
export const blogsPublicationCategories = sqliteTable(
  "blogs_publication_category",
  {
    articleId: text("article_id")
      .notNull()
      .references(() => blogsArticles.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    categoryId: text("category_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.locale, t.categoryId] })],
);

export type BlogArticleRecord = typeof blogsArticles.$inferSelect;
export type BlogHistoryRecord = typeof blogsHistory.$inferSelect;
export type BlogTranslationRecord = typeof blogsTranslations.$inferSelect;
export type BlogCategoryRecord = typeof blogsCategories.$inferSelect;
export type BlogObjectRecord = typeof blogsObjects.$inferSelect;
export type BlogMutationRecord = typeof blogsMutations.$inferSelect;
export type BlogPublicationCategoryRecord = typeof blogsPublicationCategories.$inferSelect;
