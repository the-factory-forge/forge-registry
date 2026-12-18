import type { BlogHistoryHeader } from "@/components/plugins/blogs/types";
import type { SlugLinkLabels } from "@/components/utils/editor-form";
import { tableSelectionLabels } from "@/components/utils/table-selection-labels";

export const blogsLabels = {
  ...tableSelectionLabels,
  clearSearch: "Clear search",
  blogs: "Blog posts",
  publicTitle: "Our blog",
  createAction: "Create",
  newPost: "New post",
  create: "Create draft",
  edit: "Edit",
  back: "Posts",
  categories: "Categories",
  manageCategories: "Manage categories",
  search: "Search posts",
  searchSubmit: "Search",
  allCategories: "All categories",
  clearCategory: "Clear category filter",
  popularCategories: "Categories",
  empty: "No posts found.",
  loading: "Loading…",
  loadingStatus: "loading",
  retry: "Retry",
  error: "Something went wrong. Please try again.",
  title: "Title",
  slug: "Slug",
  summary: "Summary",
  language: "Language",
  languages: "Languages",
  author: "Author",
  selectAuthor: "Select an author",
  AUTHOR_REQUIRED:
    "An administrator must select and save a confirmed author before publishing this older article.",
  HISTORY_CONFIRMATION_REQUIRED:
    "Review the versions to remove before publishing this historical state.",
  editor: "Last modified by",
  modified: "Updated",
  publishedDate: "Published",
  actions: "Actions",
  draft: "Draft",
  published: "Published",
  filterByStatus: "Filter by status",
  allStatuses: "All statuses",
  publicationStatus: "Publication status",
  changed: "Unpublished changes",
  missing: "Not translated",
  save: "Save",
  asDraft: "As draft",
  saveDraft: "Save draft",
  publish: "Publish",
  unpublish: "Unpublish",
  saved: "Draft saved.",
  publishedSuccess: "This language is now published.",
  unpublishedSuccess: "This language is no longer public.",
  pending: "Please wait…",
  delete: "Delete post",
  deleteAction: "Delete",
  deleteCategory: "Delete category",
  cancel: "Cancel",
  close: "Close",
  deleteTitle: "Delete post",
  deleteDescription:
    "This removes every translation and publication. Its images and Markdown will be cleaned up. This cannot be undone.",
  deleteCategoryTitle: "Delete category",
  deleteCategoryDescription:
    "Only categories without children or article assignments can be deleted.",
  confirmDelete: "Delete permanently",
  thumbnail: "Thumbnail",
  banner: "Banner",
  alt: "Alternative text",
  noImage: "No image",
  upload: "Upload image",
  photo: "Photo",
  changePhoto: "Change",
  uploading: "Uploading…",
  uploaded: "Image uploaded.",
  removeImage: "Remove image",
  downloadImage: "Download image",
  shared: "Post settings",
  sharedHint:
    "These settings belong to this language. Publishing leaves other languages unchanged.",
  markdown: "Content",
  preview: "Preview",
  bold: "Bold",
  italic: "Italic",
  heading: "Heading",
  link: "Link",
  list: "List",
  quote: "Quote",
  code: "Code",
  insertImage: "Insert image",
  imageHint: "JPEG, PNG or WebP. Default maximum: 10 MiB.",
  readMore: "Read more",
  previous: "Previous",
  next: "Next",
  totalItems: "posts",
  readOnly: "You have read-only access.",
  newCategory: "New category",
  categoryName: "Category name",
  parent: "Parent category",
  noParent: "Main category",
  categorySaved: "Category saved.",
  categoryDeleted: "Category deleted.",
  saveCategory: "Save category",
  unsaved: "You have unsaved changes. Save before publishing or switching language.",
  addTranslation: "Add translation",
  translationHint: "Write this language version and save it as a draft.",
  required: "Complete the required fields.",
  fieldRequired: "This field is required to publish.",
  slugInvalid:
    "Use lowercase letters, numbers, and single hyphens between words. Article IDs are reserved.",
  contentTooLong: "The content exceeds the allowed size. Shorten it before saving.",
  categoryTranslationRequired:
    "Translate this category’s name in Manage categories, or deselect it.",
  publicationHint:
    "Publishing requires a title, content, and translated names for selected categories.",
  CONFLICT:
    "This record changed or a slug is already in use. Your draft is preserved; reload the latest record before retrying.",
  INVALID: "Check your fields, image format, and file sizes.",
  FORBIDDEN: "You do not have permission to perform this action.",
  NOT_FOUND: "This record or asset is unavailable.",
  IN_USE: "This category still has children or article assignments.",
  STORAGE_NOT_CONFIGURED: "Image storage is not configured. Your draft is preserved.",
  STORAGE: "Storage is unavailable. Your draft is preserved; please retry.",
  history: "History",
  closeHistory: "Close history",
  historyEmpty: "No saved versions in this language yet.",
  historyReadOnly: "Read-only version. Your working draft is preserved.",
  currentDraft: "Working draft",
  returnToDraft: "Return to working draft",
  unsavedDraft: "Unsaved draft",
  read: "Read",
  compare: "Compare",
  compareDraft: "Compare draft",
  noLiveComparison: "Publish this language before comparing it with a live version.",
  noChanges: "No changes from the live publication.",
  live: "Live",
  publication: "Publication",
  publications: "Publications",
  drafts: "Drafts",
  signature: "Article signature",
  savedBy: "Saved by",
  unknownAuthor: "Unconfirmed author",
  sourceUnavailable: "Source unavailable",
  newReprise: "Resume as draft",
  continueDraft: "Edit this draft",
  replaceDraftTitle: "Replace the current draft?",
  replaceDraftDescription:
    "Resuming this version will replace the current draft. Its changes will be lost when you save. Live content stays unchanged.",
  replaceDraft: "Replace draft",
  publishVersion: "Publish",
  deleteVersion: "Delete version",
  deleteDraft: "Delete draft",
  versionDeleted: "Version deleted.",
  versionMissing:
    "This version is no longer available. Return to your draft or select another version.",
  historyDeleteDescription:
    "This removes only the selected saved version. Live content is preserved. This cannot be undone.",
  publishReview: "Review publication",
  publishReviewDescription:
    "Only this language changes. The following saved versions will be permanently removed after publication succeeds.",
  noVersionsRemoved: "No saved version will be removed.",
  missingImages:
    "Some illustrations are missing. You can publish the text without them or return to the draft to replace them.",
  omitMissingImages: "Publish without the missing illustrations",
  imageUnavailable: "Image unavailable",
  removed: "Removed",
  added: "Added",
  unchanged: "Unchanged",
  refreshArticle: "Refresh article",
  noCategories: "No categories",
  refreshPlan: "Refresh confirmation",
  refreshedPlan: "The confirmation now uses the latest article state. Review it before publishing.",
  unsavedTitle: "Keep your changes?",
  unsavedDescription: "Save this draft or discard its changes before continuing.",
  discardChanges: "Discard changes",
  versionLabel: (number: number) => `v${number}`,
  historyCounts: (publications: number, drafts: number) =>
    `Publications ${publications} / 5 · Drafts ${drafts} / 1`,
  resumedFrom: (source: string) => `From ${source}`,
  repriseLabel: (version: string) => `Reprise ${version}`,
  compareWith: (version: string) => `Compared with live ${version}`,
  comparisonTitle: (live: string, selected: string) => `${live} (live) → ${selected}`,
  comparedFields:
    "Title, slug, summary, author, categories and illustrations are compared. Unchanged fields are hidden.",
  pageLabel: (page: number, total: number) => `Page ${page} of ${total}`,
  categoryCount: (name: string, count: number) => `${name} (${count})`,
};
export type BlogsLabels = Omit<
  typeof blogsLabels,
  | "filterByStatus"
  | "allStatuses"
  | "clearCategory"
  | "close"
  | "createAction"
  | "loadingStatus"
  | "photo"
  | "changePhoto"
  | "downloadImage"
  | "deleteAction"
> & {
  refreshError?: string;
  slugLink?: SlugLinkLabels;
  pinLanguage?: (name: string) => string;
  unpinLanguage?: (name: string) => string;
  filterByStatus?: string;
  allStatuses?: string;

  loadingStatus?: string;
  photo?: string;
  changePhoto?: string;
  downloadImage?: string;
  deleteAction?: string;
  clearCategory?: string;
  close?: string;
  createAction?: string;
};

export function blogHistoryLabel(
  version: Pick<BlogHistoryHeader, "state" | "publicationOrder" | "number">,
  labels: BlogsLabels,
) {
  return version.state === "draft"
    ? labels.draft
    : labels.versionLabel(version.publicationOrder ?? version.number);
}
