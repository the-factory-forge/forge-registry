import { createBlogsDriveMedia } from "@/components/connectors/blogs-drive/index";
import type {
  BlogArticle,
  BlogAsset,
  BlogCategory,
  BlogEditor,
  BlogPublication,
  BlogsClient,
  BlogHistoryVersion,
  BlogHistoryTarget,
  BlogHistoryPlan,
} from "@/components/plugins/blogs";
import {
  createArticle,
  sameBlogInputs,
  publishBlogVersion,
  deleteBlogVersion,
  blogPublicationDiscard,
  publishArticle,
  saveBlogDraft,
  unpublishArticle,
  validateCategory,
} from "@/components/plugins/blogs/model";
import { canAccessBlog } from "@/components/plugins/blogs/permissions";
import { sortBlogItems } from "@/components/plugins/blogs/utils";
import {
  articleListItem,
  blogPagePost,
  assertBlog,
  emptyContent,
  imageType,
  MAX_IMAGE_BYTES,
  publicPosts,
  slugify,
} from "@/components/plugins/blogs/utils";
import { resolvePublicIdentifier } from "@/components/utils/public-identifier";

import { createDriveMock } from "../drive/drive-mock.ts";
import { key, sampleBlogCategories } from "./blogs-categories.ts";

export const blogLocales = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
];
const initialEditor = { id: "jordan", name: "Jordan Lee" };
const date = "2026-09-10T10:00:00.000Z";
function seed() {
  const categories = sampleBlogCategories;
  const assets: BlogAsset[] = [
    { name: "the_corner-illustration_lightbulb.webp", postId: key(1), size: 44360 },
    { name: "the_corner-illustration_coffee-mug.webp", postId: key(2), size: 38376 },
    { name: "the_corner-illustration_plant-rounded.webp", postId: key(3), size: 52662 },
    { name: "the_corner-illustration_pencil-cup.webp", postId: key(1), size: 49300 },
    { name: "the_corner-illustration_desk-lamp.webp", postId: key(2), size: 41460 },
    { name: "the_corner-illustration_plant-tall.webp", postId: key(3), size: 50338 },
  ].map((asset, index) => ({
    ...asset,
    id: key(101 + index),
    contentType: "image/webp",
    createdAt: "2026-09-16T09:00:00Z",
  }));
  const articles = [
    {
      title: "Make room for better ideas",
      thumbnailAlt: "Hand-drawn lightbulb with radiating lines",
      bannerAlt: "Hand-drawn cup holding four pencils",
      summary: "A little space, a slower pace, and the habits that help thoughtful work happen.",
      markdown:
        "## Begin with a question\n\nGood ideas often start with **paying attention**. Before opening another tool, take a moment to describe the problem in plain language.\n\n> A useful question is often more valuable than a quick answer.\n\n## A small practice\n\n- Write down what you notice.\n- Talk with someone who sees things differently.\n- Make something small and learn from it.\n\n![Hand-drawn lightbulb with radiating lines](./assets/" +
        key(101) +
        ")\n\n### Keep it simple\n\nLeave room for what comes next.",
    },
    {
      title: "A quieter kind of productivity",
      thumbnailAlt: "Hand-drawn coffee mug",
      bannerAlt: "Hand-drawn adjustable desk lamp",
      summary: "Building routines that leave room for focus, curiosity, and the unexpected.",
      markdown:
        "## Protect your attention\n\nStart with one meaningful task. Leave the rest for later.\n\n### What helps\n\n1. Clear priorities\n2. Space between meetings\n3. Time to reflect",
    },
    {
      title: "Notes from our workbench",
      thumbnailAlt: "Hand-drawn potted plant with rounded leaves",
      bannerAlt: "Hand-drawn tall potted plant with pointed leaves",
      summary: "An open look at the materials, experiments, and conversations behind our work.",
      markdown:
        "## Work in progress\n\nThe best part of a studio is the work you cannot see in a finished photograph.\n\n| Practice | Purpose |\n| --- | --- |\n| Sketching | Explore possibilities |\n| Prototyping | Learn by making |",
    },
  ].map((content, index) => {
    const n = index + 1,
      id = key(n),
      image = key(100 + n),
      banner = key(103 + n);
    let article = createArticle(id, content.title, "en", initialEditor, date);
    article = saveBlogDraft(
      article,
      {
        id,
        version: 1,
        requestId: key(200 + n),
        locale: "en",
        content: {
          ...emptyContent,
          ...content,
          slug: slugify(content.title),
        },
        shared: {
          thumbnailId: image,
          bannerId: banner,
          categoryIds: [index === 2 ? key(12) : key(11)],
        },
      },
      {
        categories,
        assets: new Set([image, banner]),
        revisionId: key(300 + n),
        editor: initialEditor,
        now: date,
        headers: [],
        source: null,
      },
    ).article;
    return publishArticle(article, "en", categories, initialEditor, date);
  });
  let first = articles[0];
  first = saveBlogDraft(
    first,
    {
      id: first.id,
      version: first.version,
      requestId: key(400),
      locale: "fr",
      shared: first.shared,
      content: {
        ...emptyContent,
        title: "Faire de la place aux idées",
        slug: "faire-place-idees",
        summary: "Du temps, de l’espace et quelques habitudes pour mieux créer.",
        markdown:
          "## Commencer par une question\n\nLes bonnes idées commencent par **l’attention**. Prenez le temps de décrire le problème simplement.\n\n> Une question utile vaut parfois mieux qu’une réponse rapide.",
        thumbnailAlt: "Une ampoule dessinée à la main avec des rayons",
        bannerAlt: "Un pot contenant quatre crayons dessinés à la main",
      },
    },
    {
      categories,
      assets: new Set([key(101), key(104)]),
      revisionId: key(401),
      editor: initialEditor,
      now: date,
      headers: [],
      source: null,
    },
  ).article;
  articles[0] = publishArticle(first, "fr", categories, initialEditor, date);
  const legacy = createArticle(key(4), "An idea for tomorrow", "en", initialEditor, date);
  delete legacy.shared.author;
  articles.push(legacy);
  return { articles, categories, assets };
}
interface SharedPreviewCategories {
  categories(): BlogCategory[];
  sampleSelection(ids: string[]): string[];
  save: BlogsClient["saveCategory"];
  remove: BlogsClient["deleteCategory"];
}
export function createBlogsMock(shared?: SharedPreviewCategories) {
  const initial = seed();
  const site = { type: "workspace", id: "media" },
    other = { type: "project", id: "portal" };
  const home = { scope: site, spaceName: "Media", folderId: key(800) };
  const drive = createDriveMock([
    {
      id: home.folderId,
      name: "blogs",
      scope: site,
      kind: "folder",
      parentId: null,
      size: 0,
      contentType: "",
      state: "ready",
      updatedAt: "2026-09-16T09:00:00Z",
    },
    ...initial.assets.map((asset, index) => ({
      ...asset,
      id: key(810 + index),
      scope: index === 2 ? other : site,
      parentId: index === 2 ? null : home.folderId,
      kind: "file" as const,
      state: "ready" as const,
      updatedAt: "2026-09-16T09:00:00Z",
      uploadedAt: "2026-09-16T09:00:00Z",
      url: `/showroom/blogs/${asset.name}`,
    })),
  ]);
  const versions = new Map<string, BlogHistoryVersion[]>();
  let seededVersion = 500;
  for (const article of initial.articles) {
    const retained: BlogHistoryVersion[] = [];
    for (const [locale, translation] of Object.entries(article.translations)) {
      const state = {
        lastNumber: 0,
        lastPublicationOrder: 0,
        currentId: null as string | null,
        publishedId: null as string | null,
      };
      const capture = (published: BlogPublication | null) => {
        const content = published ?? translation.draft;
        const shared = published?.shared ?? translation.shared ?? article.shared;
        const id = key(seededVersion++);
        retained.push({
          id,
          number: ++state.lastNumber,
          locale,
          state: published ? "publication" : "draft",
          savedAt: content.updatedAt,
          savedBy: content.editor,
          author: shared.author,
          repriseId: published ? null : id,
          sourcePublicationId: state.publishedId,
          sourcePublicationOrder: state.lastPublicationOrder || null,
          publicationOrder: published ? ++state.lastPublicationOrder : null,
          publishedAt: published?.publishedAt ?? null,
          omittedAssetIds: [],
          content: structuredClone(content),
          shared: structuredClone(shared),
        });
        state.currentId = id;
        if (published) state.publishedId = id;
      };
      if (translation.published) {
        if (article.id === key(1) && locale === "en") {
          const earlierDate = "2026-09-03T10:00:00.000Z";
          capture({
            ...translation.published,
            summary: "A small practice for making time to think.",
            markdown: translation.published.markdown.replace(
              "Good ideas often start with **paying attention**.",
              "Set aside ten minutes to sketch out the problem.",
            ),
            updatedAt: earlierDate,
            publishedAt: earlierDate,
          });
        }
        capture(translation.published);
      }
      if (
        !translation.published ||
        !sameBlogInputs(
          { content: translation.draft, shared: translation.shared ?? article.shared },
          { content: translation.published, shared: translation.published.shared },
        )
      )
        capture(null);
      translation.history = state;
      translation.shared ??= structuredClone(article.shared);
    }
    versions.set(article.id, retained);
  }
  let articles = initial.articles,
    localCategories = initial.categories,
    assets = initial.assets,
    revision = 0,
    readOnly = false,
    failUpload = false;
  const categories = () => shared?.categories() ?? localCategories;
  if (shared) {
    for (const article of articles) {
      article.shared.categoryIds = shared.sampleSelection(article.shared.categoryIds);
      for (const translation of Object.values(article.translations)) {
        if (translation.shared)
          translation.shared.categoryIds = shared.sampleSelection(translation.shared.categoryIds);
        if (translation.published)
          translation.published.shared.categoryIds = shared.sampleSelection(
            translation.published.shared.categoryIds,
          );
      }
    }
  }
  const urls = new Map(initial.assets.map((a) => [a.id, `/showroom/blogs/${a.name}`]));
  const listeners = new Set<() => void>();
  const requests = new Map<string, { fingerprint: string; result: unknown }>();
  const emit = () => {
    revision++;
    for (const listener of listeners) listener();
  };
  const get = (id: string) => {
    const value = articles.find((a) => a.id === id);
    assertBlog(value, "NOT_FOUND");
    return structuredClone(value);
  };
  function client(config: {
    editor: BlogEditor;
    admin?: boolean;
    readOnly: boolean;
    fail: boolean;
    consumeUploadFailure: () => void;
    missingImages?: boolean;
  }): BlogsClient {
    async function mutate<T>(
      name: string,
      input: { requestId: string; id?: string },
      run: () => T | Promise<T>,
    ): Promise<T> {
      assertBlog(!config.readOnly, "FORBIDDEN");
      const article = input.id && !name.includes("category") ? get(input.id) : undefined;
      const permission =
        name === "save"
          ? "edit"
          : name === "unpublish"
            ? "publish"
            : name.includes("category")
              ? "manageCategories"
              : (name as "create" | "publish" | "delete" | "upload");
      assertBlog(
        canAccessBlog(
          { id: config.editor.id, admin: config.admin ?? true },
          permission,
          article?.shared.author?.id,
        ),
        "FORBIDDEN",
      );
      await new Promise((resolve) => setTimeout(resolve, 250));
      assertBlog(!config.fail, "STORAGE");
      const fingerprint = JSON.stringify([name, config.editor.id, input]),
        previous = requests.get(input.requestId);
      if (previous) {
        assertBlog(previous.fingerprint === fingerprint, "CONFLICT");
        return structuredClone(previous.result) as T;
      }
      const result = await run();
      requests.set(input.requestId, { fingerprint, result: structuredClone(result) });
      emit();
      return structuredClone(result);
    }
    function current(input: { id: string; version: number }) {
      const article = get(input.id);
      assertBlog(article.version === input.version, "CONFLICT");
      return article;
    }
    function replace(article: BlogArticle) {
      articles = articles.map((a) => (a.id === article.id ? article : a));
      return article;
    }
    function unique(article: BlogArticle, locale: string) {
      const slug = article.translations[locale]?.draft.slug;
      assertBlog(
        !slug ||
          !articles.some(
            (a) =>
              a.id !== article.id &&
              (a.translations[locale]?.draft.slug === slug ||
                a.translations[locale]?.published?.slug === slug),
          ),
        "CONFLICT",
      );
    }
    function historyVersion(input: { id: string; locale: string; versionId: string }) {
      const version = versions
        .get(input.id)
        ?.find((value) => value.id === input.versionId && value.locale === input.locale);
      assertBlog(version, "NOT_FOUND");
      return version;
    }
    function historyHeaders(id: string, locale: string) {
      return (versions.get(id) ?? [])
        .filter((version) => version.locale === locale)
        .map(({ content: _content, shared: _shared, ...header }) => structuredClone(header));
    }
    function plan(input: BlogHistoryTarget): BlogHistoryPlan {
      input = {
        id: input.id,
        version: input.version,
        locale: input.locale,
        versionId: input.versionId,
      };
      const article = current(input);
      const version = historyVersion(input);
      assertBlog(version.id === article.translations[input.locale]?.history?.currentId, "INVALID");
      assertBlog(version.shared.author, "AUTHOR_REQUIRED");
      const result = blogPublicationDiscard(version, historyHeaders(input.id, input.locale));
      const missingAssetIds = config.missingImages
        ? [
            ...new Set(
              [
                ...version.content.assetIds,
                version.shared.thumbnailId,
                version.shared.bannerId,
              ].filter((id): id is string => !!id),
            ),
          ]
        : [];
      return {
        target: input,
        ...result,
        missingAssetIds,
        token: JSON.stringify([
          article.version,
          input,
          result.discarded.map((header) => header.id),
          missingAssetIds,
        ]),
      };
    }
    function publishVersion(input: BlogHistoryTarget, missingAssetIds: string[] = []) {
      const result = publishBlogVersion(
        current(input),
        historyVersion(input),
        historyHeaders(input.id, input.locale),
        categories(),
        config.editor,
        new Date().toISOString(),
        missingAssetIds,
      );
      unique(result.article, input.locale);
      versions.set(input.id, [
        ...(versions.get(input.id) ?? []).filter(
          (version) =>
            version.id !== result.saved.id &&
            !result.discarded.some((header) => header.id === version.id),
        ),
        result.saved,
      ]);
      return replace(result.article);
    }
    function readHistory(id: string) {
      assertBlog(!config.readOnly && !config.fail, config.readOnly ? "FORBIDDEN" : "STORAGE");
      get(id);
    }
    const capabilities = {
      download: true,
      upload: !config.readOnly,
      createFolder: !config.readOnly,
      delete: false,
      rename: false,
    };
    const spaces = [
      { scope: site, name: "Media", capabilities },
      { scope: other, name: "Projects", capabilities },
    ];
    const driveClient = drive.client(spaces, config.fail, "ready");
    const images = () => drive.readyImages(spaces.map((s) => s.scope));
    return {
      covers: createBlogsDriveMedia({
        client: driveClient,
        home,
        maxBytes: MAX_IMAGE_BYTES,
        transfer: drive.transfer,
        searchImages: async ({ search }) => ({
          items: images()
            .filter((e) => e.name.toLowerCase().includes(search.toLowerCase()))
            .map(({ id, name, scope, size, contentType, uploadedAt }) => ({
              id,
              name,
              scope,
              size,
              contentType,
              uploadedAt,
            })),
        }),
        attach: (input) =>
          mutate("upload", input, () => {
            if (failUpload) {
              failUpload = false;
              config.consumeUploadFailure();
              throw Object.assign(new Error("STORAGE"), { code: "STORAGE" });
            }
            const entry = images().find((e) => e.id === input.entryId);
            assertBlog(entry, "NOT_FOUND");
            const asset = {
              id: crypto.randomUUID(),
              postId: input.id,
              name: entry.name,
              size: entry.size,
              contentType: entry.contentType,
              createdAt: new Date().toISOString(),
            };
            assets = [...assets, asset];
            urls.set(asset.id, drive.fileUrl(entry.scope, entry.id));
            return asset;
          }),
      }),
      history: {
        list: async (input) => {
          readHistory(input.id);
          return historyHeaders(input.id, input.locale);
        },
        get: async (input) => {
          readHistory(input.id);
          return structuredClone(historyVersion(input));
        },
        plan: async (input) => {
          readHistory(input.id);
          assertBlog(
            canAccessBlog(
              { id: config.editor.id, admin: config.admin ?? true },
              "publish",
              get(input.id).shared.author?.id,
            ),
            "FORBIDDEN",
          );
          return plan(input);
        },
        publish: (input) =>
          mutate("publish", input, () => {
            const latest = plan(input);
            assertBlog(latest.token === input.token, "CONFLICT");
            assertBlog(!latest.missingAssetIds.length || input.omitMissingImages, "INVALID");
            return publishVersion(input, latest.missingAssetIds);
          }),
        delete: (input) =>
          mutate("delete", input, () => {
            const article = current(input),
              target = historyVersion(input),
              headers = historyHeaders(input.id, input.locale);
            const fallbackId =
              headers
                .filter((header) => header.state === "draft" && header.id !== target.id)
                .sort((a, b) => b.number - a.number)[0]?.id ??
              article.translations[input.locale].history?.publishedId;
            const fallback = fallbackId
              ? historyVersion({ ...input, versionId: fallbackId })
              : null;
            const result = deleteBlogVersion(
              article,
              target,
              headers,
              fallback,
              config.editor,
              new Date().toISOString(),
            );
            versions.set(
              input.id,
              (versions.get(input.id) ?? []).filter((version) => version.id !== target.id),
            );
            return replace(result);
          }),
      },
      list: async (q) => {
        assertBlog(!config.fail, "STORAGE");
        const filtered = articles.filter((a) =>
          Object.values(a.translations).some((t) =>
            t.draft.title.toLowerCase().includes((q.search ?? "").toLowerCase()),
          ),
        );
        const page = q.page ?? 1,
          pageSize = q.pageSize ?? 12;
        return {
          items: sortBlogItems(
            filtered.map((a) => articleListItem(a, q.locale, categories())),
            q.sort,
            q.locale,
          ).slice((page - 1) * pageSize, page * pageSize),
          total: filtered.length,
          page,
          pageSize,
        };
      },
      get: async (id) => get(id),
      categories: async () => structuredClone(categories()),
      assets: async (id) => structuredClone(assets.filter((a) => a.postId === id)),
      create: (input) =>
        mutate("create", input, () => {
          const article = createArticle(
            crypto.randomUUID(),
            input.title,
            input.locale,
            config.editor,
            new Date().toISOString(),
            input.additionalTitles,
          );
          articles = [article, ...articles];
          return article;
        }),
      save: (input) =>
        mutate("save", input, () => {
          const previous = current(input);
          const headers = historyHeaders(input.id, input.locale);
          const source = input.origin
            ? historyVersion({ ...input, versionId: input.origin.versionId })
            : previous.translations[input.locale]?.history?.currentId
              ? historyVersion({
                  ...input,
                  versionId: previous.translations[input.locale].history!.currentId!,
                })
              : null;
          if (input.origin)
            assertBlog(
              canAccessBlog(
                { id: config.editor.id, admin: config.admin ?? true },
                "publish",
                previous.shared.author?.id,
              ),
              "FORBIDDEN",
            );
          if (input.origin && !source?.shared.author && input.shared.author)
            assertBlog(config.admin ?? true, "FORBIDDEN");
          if (
            input.shared.author &&
            input.shared.author.id !==
              (source ? source.shared.author?.id : previous.shared.author?.id)
          )
            assertBlog(
              canAccessBlog(
                { id: config.editor.id, admin: config.admin ?? true },
                "changeAuthor",
                previous.shared.author?.id,
              ),
              "FORBIDDEN",
            );
          const recorded = saveBlogDraft(previous, input, {
            categories: categories(),
            assets: new Set(assets.filter((a) => a.postId === input.id).map((a) => a.id)),
            revisionId: crypto.randomUUID(),
            editor: config.editor,
            now: new Date().toISOString(),
            headers,
            source,
          });
          unique(recorded.article, input.locale);
          if (recorded.saved)
            versions.set(input.id, [
              ...(versions.get(input.id) ?? []).filter(
                (version) => !recorded.removedIds.includes(version.id),
              ),
              recorded.saved,
            ]);
          return replace(recorded.article);
        }),
      publish: (input) =>
        mutate("publish", input, () => {
          const article = current(input),
            versionId = article.translations[input.locale]?.history?.currentId;
          assertBlog(versionId, "NOT_FOUND");
          const target = { ...input, versionId },
            latest = plan(target);
          assertBlog(!latest.missingAssetIds.length, "INVALID");
          return publishVersion(target);
        }),
      unpublish: (input) =>
        mutate("unpublish", input, () =>
          replace(
            unpublishArticle(current(input), input.locale, config.editor, new Date().toISOString()),
          ),
        ),
      delete: (input) =>
        mutate("delete", input, () => {
          current(input);
          articles = articles.filter((a) => a.id !== input.id);
          versions.delete(input.id);
        }),
      upload: (input) =>
        mutate(
          "upload",
          {
            requestId: input.requestId,
            id: input.id,
            name: input.file.name,
            size: input.file.size,
          } as { requestId: string },
          async () => {
            get(input.id);
            if (failUpload) {
              failUpload = false;
              config.consumeUploadFailure();
              throw Object.assign(new Error("STORAGE"), { code: "STORAGE" });
            }
            const bytes = new Uint8Array(await input.file.arrayBuffer());
            assertBlog(bytes.length <= MAX_IMAGE_BYTES && imageType(bytes) === input.file.type);
            const result = {
              id: crypto.randomUUID(),
              postId: input.id,
              name: input.file.name,
              contentType: input.file.type,
              size: bytes.length,
              createdAt: new Date().toISOString(),
            };
            urls.set(result.id, URL.createObjectURL(input.file));
            assets = [...assets, result];
            return result;
          },
        ),
      saveCategory: (input) =>
        mutate("category", input, () => {
          if (shared) return shared.save(input);
          const existing = localCategories.find((c) => c.id === input.id);
          if (input.id) assertBlog(existing && existing.version === input.version, "CONFLICT");
          else if (input.createId)
            assertBlog(!localCategories.some((c) => c.id === input.createId), "CONFLICT");
          const value = {
            id: input.id ?? input.createId ?? crypto.randomUUID(),
            version: (existing?.version ?? 0) + 1,
            parentId: input.parentId,
            translations: validateCategory(
              input,
              localCategories,
              blogLocales.map((l) => l.code),
            ),
          };
          localCategories = [...localCategories.filter((c) => c.id !== value.id), value];
          return value;
        }),
      deleteCategory: (input) =>
        mutate("delete-category", input, () => {
          if (shared) return shared.remove(input);
          assertBlog(
            localCategories.find((c) => c.id === input.id)?.version === input.version,
            "CONFLICT",
          );
          assertBlog(
            !localCategories.some((c) => c.parentId === input.id) &&
              !articles.some(
                (a) =>
                  a.shared.categoryIds.includes(input.id) ||
                  Object.values(a.translations).some((t) =>
                    t.published?.shared.categoryIds.includes(input.id),
                  ),
              ),
            "IN_USE",
          );
          localCategories = localCategories.filter((c) => c.id !== input.id);
        }),
    };
  }
  return {
    client,
    replaceArticles(next: BlogArticle[]) {
      articles = next;
      emit();
    },
    applyConcurrentCorrection: (id: string) => {
      const article = get(id),
        locale = Object.keys(article.translations)[0],
        translation = article.translations[locale];
      const input = {
        id: article.id,
        version: article.version,
        requestId: crypto.randomUUID(),
        locale,
        content: {
          ...translation.draft,
          summary: `Concurrent correction ${article.version}`,
        },
        shared: translation.shared ?? article.shared,
      };
      const retained = versions.get(article.id) ?? [];
      const source =
        retained.find((version) => version.id === translation.history?.currentId) ?? null;
      const result = saveBlogDraft(article, input, {
        categories: categories(),
        assets: new Set(
          assets.filter((asset) => asset.postId === article.id).map((asset) => asset.id),
        ),
        revisionId: crypto.randomUUID(),
        editor: initialEditor,
        now: new Date().toISOString(),
        headers: retained,
        source,
      });
      articles = articles.map((value) => (value.id === article.id ? result.article : value));
      if (result.saved)
        versions.set(article.id, [
          ...retained.filter((version) => !result.removedIds.includes(version.id)),
          result.saved,
        ]);
      emit();
    },
    loadHistoryExample: (id: string) => {
      let article = get(id);
      const examples: BlogHistoryVersion[] = [];
      for (const { code: locale } of blogLocales) {
        const french = locale === "fr";
        const title = french
          ? ({
              [key(1)]: "Faire de la place aux idées",
              [key(2)]: "Travailler avec plus de calme",
              [key(3)]: "Notes de notre atelier",
              [key(4)]: "Une idée pour demain",
            }[id] ?? "Un nouvel article")
          : "A new article";
        article.translations[locale] ??= createArticle(
          id,
          title,
          locale,
          initialEditor,
          new Date().toISOString(),
        ).translations[locale];
        const original = structuredClone(article.translations[locale].draft);
        const settings = structuredClone(article.translations[locale].shared ?? article.shared);
        settings.author ??= initialEditor;
        let retained: BlogHistoryVersion[] = [];
        article.translations[locale].history = {
          lastNumber: 17,
          lastPublicationOrder: 17,
          currentId: null,
          publishedId: null,
        };
        // Reset even when the previous live text already matches the first sample.
        article.translations[locale].draft.markdown = "";
        const save = (markdown: string, source?: BlogHistoryVersion) => {
          const input = {
            id: article.id,
            version: article.version,
            requestId: crypto.randomUUID(),
            locale,
            content: { ...original, markdown },
            shared: settings,
            origin: source ? { versionId: source.id } : undefined,
          };
          const previous = article,
            currentId = article.translations[locale].history!.currentId;
          const current = source ?? retained.find((version) => version.id === currentId) ?? null;
          const result = saveBlogDraft(previous, input, {
            categories: categories(),
            assets: new Set(
              assets.filter((asset) => asset.postId === article.id).map((asset) => asset.id),
            ),
            revisionId: crypto.randomUUID(),
            editor: initialEditor,
            now: new Date().toISOString(),
            headers: retained,
            source: current,
          });
          article = result.article;
          retained = retained.filter((version) => !result.removedIds.includes(version.id));
          if (result.saved) retained.push(result.saved);
        };
        for (const word of french
          ? ["l’attention", "la curiosité", "le soin", "l’écoute", "la pratique"]
          : ["attention", "curiosity", "care", "listening", "practice"]) {
          save(
            french
              ? `## Commencer par une question\n\nLes bonnes idées commencent par **${word}**. Prenez un instant pour décrire le problème simplement.\n\nGardez de la place pour la suite.`
              : `## Begin with a question\n\nGood ideas start with **${word}**. Take a moment to describe the problem in plain language.\n\nLeave room for what comes next.`,
          );
          const result = publishBlogVersion(
            article,
            retained.at(-1)!,
            retained,
            categories(),
            initialEditor,
            new Date().toISOString(),
          );
          article = result.article;
          retained[retained.length - 1] = result.saved;
        }
        const publications = [...retained];
        for (const source of [publications[0]])
          save(
            source.content.markdown.replace(
              french ? "un instant" : "a moment",
              french ? "un instant au calme" : "a quiet moment",
            ),
            source,
          );
        examples.push(...retained);
      }
      versions.set(article.id, [
        ...(versions.get(article.id) ?? []).filter(
          (version) => !blogLocales.some((locale) => locale.code === version.locale),
        ),
        ...examples,
      ]);
      articles = articles.map((value) => (value.id === article.id ? article : value));
      emit();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    // One-shot failures must not replace a client with an upload in flight.
    failNextUpload: () => {
      failUpload = true;
    },
    snapshot: () => revision,
    get,
    categories: () => structuredClone(categories()),
    assets: (id: string) => structuredClone(assets.filter((a) => a.postId === id)),
    assetUrl: (id: string) => urls.get(id) ?? "",
    readOnly: () => readOnly,
    setReadOnly(value: boolean) {
      readOnly = value;
      emit();
    },
    listPagePosts: (q: Parameters<typeof publicPosts>[1]) => publicPosts(articles, q, !readOnly),
    getPagePost: (locale: string, identifier: string) =>
      resolvePublicIdentifier(identifier, (field, value) => {
        for (const article of articles) {
          const post = blogPagePost(article, locale, !readOnly);
          if (post && post[field] === value) return post;
        }
        return null;
      }),
    all: () => structuredClone(articles),
    dispose: () => {
      drive.dispose();
      for (const url of urls.values()) if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    },
  };
}
