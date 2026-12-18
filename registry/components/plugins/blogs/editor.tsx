"use client";
import { Toast } from "@base-ui/react/toast";
import {
  HistoryIcon,
  Bold,
  Code,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  PencilIcon,
  Quote,
} from "lucide-react";
import {
  useImperativeHandle,
  useId,
  useMemo,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type SubmitEvent,
  type RefObject,
  type ReactNode,
} from "react";

import { ActionToastProvider } from "@/components/action-toast";
import {
  Attachment,
  AttachmentLibraryPicker,
  Attachments,
  attachmentLabels,
  UploadDropOverlay,
  useFileDrop,
  type AttachmentEntry,
  type AttachmentLabels,
  type AttachmentLibrary,
} from "@/components/attachments";
import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Button, IconButton } from "@/components/buttons";
import { IconTooltip } from "@/components/icon-tooltip";
import { ImageCropDialog, type ImageCropSize, type ImageCropLabels } from "@/components/image-crop";
import {
  ContentSidebarLayout,
  ContentSidebarHeader,
  contentSidebarDetailClass,
  contentSidebarBelowHeaderClass,
  useContentSidebarPreference,
} from "@/components/layouts/content-sidebar-layout";
import {
  MultilingualLayout,
  type MultilingualSelection,
} from "@/components/layouts/multilingual-layout";
import { Link } from "@/components/link";
import { useLoadingActivity, LoadingBadge } from "@/components/loading-indicator";
import { NativeSelect } from "@/components/native-select";
import {
  BlogLeaveDialog,
  useBlogEditorState,
  type BlogEditorNavigationProps,
} from "@/components/plugins/blogs/editor-navigation";
import {
  BlogHistoryPanel,
  BlogHistoryReader,
  useHistoryPublication,
} from "@/components/plugins/blogs/history";
import { blogHistoryLabel, blogsLabels, type BlogsLabels } from "@/components/plugins/blogs/labels";
import { BlogMarkdown } from "@/components/plugins/blogs/public";
import type {
  BlogArticle,
  BlogAsset,
  BlogCapabilities,
  BlogCategory,
  BlogContent,
  BlogEditor,
  BlogEditorView,
  BlogHistoryHeader,
  BlogHistoryVersion,
  BlogHistoryOrigin,
  BlogLocale,
  BlogShared,
  BlogsAppearanceProps,
  BlogsClient,
} from "@/components/plugins/blogs/types";
import {
  BlogEditorClient,
  cardClass,
  ConfirmDelete,
  errorMessage,
  Feedback,
  iconButtonClass,
  inputClass,
  pageClass,
  useBlogAction,
} from "@/components/plugins/blogs/ui";
import { blogStatusClass } from "@/components/plugins/blogs/ui";
import {
  hasUnpublishedChanges,
  validArticleSlug,
  MAX_IMAGE_BYTES,
  MAX_MARKDOWN_BYTES,
  normalizeCategories,
  safeAssetUrl,
} from "@/components/plugins/blogs/utils";
import { emptyContent } from "@/components/plugins/blogs/utils";
import { RefreshButton } from "@/components/status";
import { statusBadgeClass, StatusToggle } from "@/components/status-toggle";
import { cn } from "@/components/utils/cn";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";
import { editorActionsClass, SlugInput, useEditorValidation } from "@/components/utils/editor-form";
import type { PublicRecordPath } from "@/components/utils/public-identifier";
import { viewPreferenceKey } from "@/components/utils/view-preference";

export {
  BlogCategoryEditor,
  type BlogCategoryEditorProps,
} from "@/components/plugins/blogs/category-editor";

export interface BlogEditPageProps extends BlogsAppearanceProps, BlogEditorNavigationProps {
  /** Covers are cropped by default; false retains original uploads. */
  imageDimensions?: Partial<Record<"thumbnail" | "banner", ImageCropSize>> | false;
  authors?: BlogEditor[];
  imageCropLabels?: Partial<ImageCropLabels>;
  attachmentLabels?: Partial<AttachmentLabels>;
  client: BlogsClient;
  article: BlogArticle;
  categories: BlogCategory[];
  assets: BlogAsset[];
  locales: BlogLocale[];
  defaultLocale: string;
  /** Host-owned navigation state, such as validated URL search parameters. */
  view?: {
    state: BlogEditorView;
    onChange: (change: Partial<BlogEditorView>) => void;
  };
  backHref: string;
  /** Host route for category management; shown only to category managers. */
  categoriesHref?: string;
  getPublicPath?: PublicRecordPath;
  capabilities: BlogCapabilities;
  onSaved?: (article: BlogArticle) => void;
  /** Let the host guard navigation outside this portable editor. */
  onDirtyChange?: (dirty: boolean) => void;
  onDeleted: () => void;
}
export type BlogEditPageLoadingProps = Pick<
  BlogEditPageProps,
  "backHref" | "className" | "defaultLocale" | "labels" | "linkComponent" | "locales" | "view"
> & { article: null };

interface DraftHandle {
  leave: (next: () => void) => void;
  receive: (article: BlogArticle, previousVersion: number) => void;
}

interface DraftConnection {
  draftRef: RefObject<DraftHandle | null>;
  onCommit: DraftHandle["receive"];
}

const clean = { dirty: false, pending: false };

function Editor({ props }: { props: BlogEditPageProps | BlogEditPageLoadingProps }) {
  const [local, setLocal] = useState<MultilingualSelection>({ active: props.defaultLocale });
  const value = props.view
    ? { active: props.view.state.locale, pinned: props.view.state.pinned }
    : local;
  const [commit, setCommit] = useState<{ article: BlogArticle; client: BlogsClient }>();
  const [activeState, setActiveState] = useState(clean);
  const [pinnedState, setPinnedState] = useState(clean);
  const activeRef = useRef<DraftHandle>(null);
  const pinnedRef = useRef<DraftHandle>(null);
  const pending = activeState.pending || pinnedState.pending;
  const { onNavigationStateChange, onDirtyChange, blockedNavigation } = props.article ? props : {};
  // Report synchronously so a confirmed departure clears the host guard
  // before navigation resumes, even when a pane is about to unmount.
  const report = useMemo(() => {
    const states = { active: clean, pinned: clean };
    function update(pane: keyof typeof states, state: typeof clean) {
      states[pane] = state;
      const dirty = states.active.dirty || states.pinned.dirty;
      onDirtyChange?.(dirty);
      onNavigationStateChange?.({ dirty, pending: states.active.pending || states.pinned.pending });
      if (pane === "active") setActiveState(state);
      else setPinnedState(state);
    }
    return {
      active: (state: typeof clean) => update("active", state),
      pinned: (state: typeof clean) => update("pinned", state),
    };
  }, [onDirtyChange, onNavigationStateChange]);

  function leaveEditor(next: () => void) {
    if (pending) return;
    if (!activeRef.current) return next();
    activeRef.current.leave(() => {
      if (pinnedRef.current) pinnedRef.current.leave(next);
      else next();
    });
  }
  function select(next: MultilingualSelection) {
    if (pending) return;
    const guard =
      next.pinned === value.pinned && activeRef.current ? activeRef.current.leave : leaveEditor;
    guard(() => {
      if (props.view)
        props.view.onChange({
          locale: next.active,
          pinned: next.pinned,
          versionId: null,
          compare: false,
        });
      else setLocal(next);
    });
  }
  const labels = { ...blogsLabels, ...props.labels };
  const backLink = (
    <BlogEditorBackLink {...props} onLeave={props.article === null ? undefined : leaveEditor} />
  );
  useLoadingActivity(props.article === null);
  return (
    <MultilingualLayout
      locales={props.locales}
      value={value}
      onValueChange={select}
      label={labels.language}
      pinLabel={labels.pinLanguage}
      unpinLabel={labels.unpinLanguage}
    >
      {(locale) => {
        const pinned = locale === value.pinned;
        const other = pinned ? activeState : pinnedState;
        // Resolve one dirty language at a time before releasing a blocked host transition.
        const handleBlock = pinned ? !activeState.dirty : activeState.dirty;
        const blocked = handleBlock ? blockedNavigation : undefined;
        return (
          <div className={cn(contentSidebarDetailClass, "space-y-6 pt-2")} inert={other.pending}>
            {props.article === null ? (
              <div className="@container/blog-editor space-y-6">
                <header className="flex min-h-10 items-start justify-between gap-3 md:min-h-9">
                  <PageBreadcrumb backLink={backLink}>
                    <div
                      aria-hidden="true"
                      className="my-1.5 h-6 w-64 max-w-full rounded bg-foreground/15 motion-safe:animate-pulse"
                    />
                  </PageBreadcrumb>
                  <LoadingBadge
                    label={
                      props.labels?.loadingStatus ??
                      props.labels?.loading ??
                      blogsLabels.loadingStatus
                    }
                  />
                </header>
                <BlogDetailsCard labels={labels} disabled />
              </div>
            ) : (
              <BlogEditorClient value={props.client}>
                <EditorForm
                  {...props}
                  article={
                    commit?.client === props.client &&
                    commit.article.version > props.article.version
                      ? commit.article
                      : props.article
                  }
                  backLink={backLink}
                  locale={locale}
                  languageName={
                    value.pinned ? props.locales.find((l) => l.code === locale)?.name : undefined
                  }
                  pinned={pinned}
                  view={pinned ? undefined : props.view}
                  draftRef={pinned ? pinnedRef : activeRef}
                  leaveEditor={leaveEditor}
                  onNavigationStateChange={pinned ? report.pinned : report.active}
                  blockedNavigation={
                    blocked && other.dirty ? { ...blocked, proceed: () => {} } : blocked
                  }
                  capabilities={{
                    ...props.capabilities,
                    delete: props.capabilities.delete && !pinned && !other.dirty,
                  }}
                  onCommit={(article, previousVersion) => {
                    setCommit({ article, client: props.client });
                    const sibling = pinned ? activeRef : pinnedRef;
                    sibling.current?.receive(article, previousVersion);
                  }}
                />
              </BlogEditorClient>
            )}
          </div>
        );
      }}
    </MultilingualLayout>
  );
}
function BlogEditorBackLink({
  linkComponent: BlogLink = Link,
  backHref,
  labels: overrides,
  onLeave,
}: Pick<BlogEditPageProps, "linkComponent" | "backHref" | "labels"> & {
  onLeave?: (next: () => void) => void;
}) {
  return (
    <BreadcrumbLink
      linkComponent={BlogLink}
      href={backHref}
      onClick={
        onLeave
          ? (event) => {
              if (
                event.defaultPrevented ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey ||
                event.button !== 0
              )
                return;
              event.preventDefault();
              onLeave(() => window.location.assign(backHref));
            }
          : undefined
      }
    >
      {{ ...blogsLabels, ...overrides }.back}
    </BreadcrumbLink>
  );
}
type BlogDetailsKey = "title" | "slug" | "summary";

function BlogDetailsCard({
  labels,
  disabled,
  editor,
}: {
  labels: BlogsLabels;
  disabled: boolean;
  editor?: {
    id: string;
    fields: Pick<ReturnType<typeof useEditorValidation>, "field" | "message">;
    content: BlogContent;
    publicPath?: string;
    onChange: (key: BlogDetailsKey, value: string) => void;
  };
}) {
  const loadingSlugId = `factory-blog-slug-${useId()}`;
  const slugId = editor ? `${editor.id}-slug` : loadingSlugId;
  function inputProps(key: BlogDetailsKey) {
    return {
      disabled,
      "aria-label": labels[key],
      ...editor?.fields.field(`${editor.id}-${key}`),
      value: editor?.content[key] ?? "",
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        editor?.onChange(key, event.target.value),
    };
  }
  return (
    <fieldset className={cn(cardClass, "grid min-w-0 gap-5 @min-[32rem]/blog-editor:grid-cols-2")}>
      <label className="space-y-2 text-sm font-medium">
        <span>{labels.title}</span>
        <input maxLength={250} className={inputClass} {...inputProps("title")} />
        {editor?.fields.message(`${editor.id}-title`)}
      </label>
      <div className="min-w-0 space-y-2 text-sm font-medium">
        <label htmlFor={slugId}>{labels.slug}</label>
        <SlugInput
          publicPath={editor?.publicPath}
          maxLength={120}
          className={inputClass}
          {...inputProps("slug")}
          id={slugId}
          linkLabels={labels.slugLink}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
        />
        {editor?.fields.message(slugId)}
      </div>
      <label className="space-y-2 text-sm font-medium @min-[32rem]/blog-editor:col-span-2">
        <span>{labels.summary}</span>
        <textarea
          rows={3}
          maxLength={2000}
          className={cn(inputClass, "h-auto py-3")}
          {...inputProps("summary")}
        />
        {editor?.fields.message(`${editor.id}-summary`)}
      </label>
    </fieldset>
  );
}

export const blogHistoryPreferenceKey = viewPreferenceKey("blogs", "editor", "history");

function EditorForm({
  languageName,
  pinned,
  leaveEditor,
  onCommit,
  backLink,
  client,
  article,
  categories,
  assets: initialAssets,
  categoriesHref,
  getPublicPath,
  locale,
  view,
  capabilities,
  onSaved,
  blockedNavigation,
  onNavigationStateChange,
  onDeleted,
  draftRef,
  formatDate = (iso: string) => new Date(iso).toLocaleString(),
  labels: overrides,
  assetUrl,
  imageComponent,
  linkComponent: BlogLink = Link,
  maxImageBytes = MAX_IMAGE_BYTES,
  maxMarkdownBytes = MAX_MARKDOWN_BYTES,
  imageDimensions = {
    thumbnail: { width: 1200, height: 900 },
    banner: { width: 1600, height: 900 },
  },
  authors = [],
  imageCropLabels,
  attachmentLabels: attachmentOverrides,
}: BlogEditPageProps &
  DraftConnection & {
    languageName?: string;
    pinned: boolean;
    leaveEditor: (next: () => void) => void;
    backLink: ReactNode;
    locale: string;
  }) {
  const labels = { ...blogsLabels, ...overrides },
    id = `factory-blog-form-${useId()}`,
    textarea = useRef<HTMLTextAreaElement>(null);
  const [preferredHistoryOpen, setPreferredHistoryOpen] = useContentSidebarPreference(
    blogHistoryPreferenceKey,
    false,
  );
  const [localSelection, setLocalSelection] = useState<
    Pick<BlogEditorView, "versionId" | "compare">
  >({
    versionId: null,
    compare: false,
  });
  const [historyDismissed, setHistoryDismissed] = useState(false);
  const historyOpen = view?.state.historyOpen ?? (preferredHistoryOpen && !historyDismissed);
  function chooseHistoryOpen(open: boolean) {
    setPreferredHistoryOpen(open);
    setHistoryDismissed(false);
    view?.onChange({ historyOpen: open });
  }
  function changeHistory(change: Partial<Omit<BlogEditorView, "locale">>) {
    if (view) {
      view.onChange(change);
    } else {
      const { historyOpen: nextOpen, ...selection } = change;
      if (nextOpen === false && historyOpen) setHistoryDismissed(true);
      setLocalSelection((previous) => ({ ...previous, ...selection }));
    }
  }
  const selection = view?.state ?? localSelection;
  const draft = useBlogDraft({
    onCommit,
    client,
    article,
    locale,
    selection: client.history ? selection : { versionId: null, compare: false },
    changeHistory,
    labels,
    draftRef,
    onSaved,
    blockedNavigation,
    onNavigationStateChange,
  });
  const { base, content, shared, dirty, origin, pending, status, publication, history } = draft;
  const {
    headers,
    selectedId,
    selected,
    bodyLoading,
    bodyError,
    compareWorking,
    mode: historyMode,
    loading: historyLoading,
    error: historyError,
  } = history;
  const { add: addToast } = Toast.useToastManager();
  const [assets, setAssets] = useState(initialAssets);
  const library = useMemo<AttachmentLibrary>(
    () =>
      client.covers?.library ?? {
        initialPath: [],
        list: async ({ search }) => ({
          items: assets
            .filter((asset) => asset.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
            .map((asset) => ({
              ...asset,
              uploadedAt: asset.createdAt,
              preview: safeAssetUrl(assetUrl(asset.id)),
            })),
        }),
      },
    [client.covers, assets, assetUrl],
  );
  const contentArea = useRef<HTMLDivElement>(null);
  const historyId = `${id}-history`;
  const { formRef, ...fields } = useEditorValidation();
  const [validation, setValidation] = useState("");
  const [asDraft, setAsDraft] = useState(false);
  const [crop, setCrop] = useState<{
    file: File;
    target: "thumbnailId" | "bannerId";
    dimensions: ImageCropSize;
  } | null>(null);
  type CoverTarget = "thumbnailId" | "bannerId";
  const [attempt, setAttempt] = useState<{
    target: CoverTarget;
    source: File | AttachmentEntry;
    state: "uploading" | "error";
  } | null>(null);
  const mediaLabels = {
    ...attachmentLabels,
    noImage: labels.noImage,
    photo: labels.photo ?? blogsLabels.photo,
    change: labels.changePhoto ?? blogsLabels.changePhoto,
    alt: labels.alt,
    download: labels.downloadImage ?? blogsLabels.downloadImage,
    remove: labels.removeImage,
    uploading: labels.uploading,
    ...attachmentOverrides,
  };
  const [previousClient, setPreviousClient] = useState(client);
  if (previousClient !== client) {
    setPreviousClient(client);
    setAssets(initialAssets);
    setAttempt(null);
    setCrop(null);
    setValidation("");
  }
  const readOnly = !capabilities.edit;
  const publishOnSave = capabilities.publish && !asDraft;
  const pristine = !publishOnSave && !!base.translations[locale] && !dirty;
  function field<K extends keyof BlogContent>(key: K, value: BlogContent[K]) {
    setValidation("");
    fields.clear(`${id}-${key}`);
    draft.editContent(key, value);
  }
  function sharedField<K extends keyof BlogShared>(key: K, value: BlogShared[K]) {
    setValidation("");
    if (key === "categoryIds") fields.clear(`${id}-category`);
    draft.editShared(key, value);
  }
  function cancelEdits() {
    if (pending) return;
    draft.discardEdits();
    fields.setIssues({});
    setValidation("");
    setAttempt(null);
  }
  function validate(publishing = false) {
    const issues: Record<string, string> = {};
    if (publishing) {
      if (!shared.author) issues[`${id}-author`] = labels.AUTHOR_REQUIRED;
      for (const key of ["title", "markdown"] as const) {
        if (!content[key].trim()) issues[`${id}-${key}`] = labels.fieldRequired;
      }
      for (const category of categories) {
        if (
          shared.categoryIds.includes(category.id) &&
          !category.translations[locale]?.name.trim()
        ) {
          issues[`${id}-category.${category.id}`] = labels.categoryTranslationRequired;
        }
      }
    }
    if (
      !validArticleSlug(
        content.slug,
        base.translations[locale],
        origin ? selected?.content.slug : undefined,
      )
    ) {
      issues[`${id}-slug`] = labels.slugInvalid;
    }
    if (new TextEncoder().encode(content.markdown).length > maxMarkdownBytes) {
      issues[`${id}-markdown`] = labels.contentTooLong;
    }
    return fields.validate(issues);
  }
  async function save(event?: SubmitEvent<HTMLFormElement>, continueNavigation = false) {
    event?.preventDefault();
    if (pending || readOnly || pristine) return false;
    const publishing = publishOnSave && !continueNavigation;
    if (!validate(publishing)) {
      draft.leave.cancel();
      return false;
    }
    return draft.save(continueNavigation, publishing);
  }
  async function publish(remove = false) {
    if (pending) return;
    if (dirty) {
      setValidation(labels.unsaved);
      return;
    }
    if (!remove && !validate(true)) return;
    await draft.publish(remove);
  }
  function insert(prefix: string, suffix: string, formatSelection = (text: string) => text) {
    const target = textarea.current;
    if (!target) return;
    const { value, selectionStart, selectionEnd } = target;
    const selection = formatSelection(value.slice(selectionStart, selectionEnd));
    field(
      "markdown",
      value.slice(0, selectionStart) + prefix + selection + suffix + value.slice(selectionEnd),
    );
    requestAnimationFrame(() => {
      if (!draft.isCurrent()) return;
      target.focus();
      const start = selectionStart + prefix.length;
      target.setSelectionRange(start, start + selection.length);
    });
  }
  function validateUpload(file: File) {
    if (
      !file.size ||
      file.size > maxImageBytes ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      addToast({ title: labels.INVALID, description: labels.imageHint, type: "error" });
      return false;
    }
    return true;
  }
  function insertImage(id: string) {
    insert("![", `](./assets/${id})`, (text) => text.replace(/[\\[\]]/g, "\\$&"));
  }
  function pickInlineImage(source: File | AttachmentEntry, placement: "cursor" | "end" = "cursor") {
    if (pending || readOnly) return;
    if (source instanceof File) {
      if (!capabilities.upload || !validateUpload(source)) return;
    } else if (!client.covers) {
      insertImage(source.id);
      return;
    }
    void draft.upload(source, "inline", (asset) => {
      setAssets((previous) => [...previous.filter((a) => a.id !== asset.id), asset]);
      if (placement === "end" && textarea.current) {
        const { value } = textarea.current;
        const separator =
          !value || value.endsWith("\n\n") ? "" : value.endsWith("\n") ? "\n" : "\n\n";
        field("markdown", value + separator + `![](./assets/${asset.id})`);
      } else {
        insertImage(asset.id);
      }
    });
  }
  const markdownDrop = useFileDrop(
    !readOnly && capabilities.upload && !pending
      ? (file) => pickInlineImage(file, "end")
      : undefined,
  );
  async function attachCover(source: File | AttachmentEntry, target: CoverTarget) {
    if (pending || readOnly || (source instanceof File && !capabilities.upload)) return false;
    setAttempt({ target, source, state: "uploading" });
    const asset = await draft.upload(
      source,
      target,
      (result) => {
        setAssets((previous) => [...previous.filter((a) => a.id !== result.id), result]);
        sharedField(target, result.id);
        setCrop(null);
      },
      crop?.target === target,
    );
    if (draft.isCurrent()) setAttempt(asset ? null : { target, source, state: "error" });
    return !!asset;
  }
  function selectImage(file: File, target: "thumbnailId" | "bannerId") {
    if (pending || readOnly || !capabilities.upload) return;
    const dimensions =
      imageDimensions && imageDimensions[target === "thumbnailId" ? "thumbnail" : "banner"];
    if (!validateUpload(file)) return;
    if (dimensions) setCrop({ file, target, dimensions });
    else void attachCover(file, target);
  }
  function imageField(
    target: "thumbnailId" | "bannerId",
    alt: "thumbnailAlt" | "bannerAlt",
    label: string,
  ) {
    const imageId = shared[target];
    const imageUrl = imageId ? safeAssetUrl(assetUrl(imageId)) : "";
    const current = assets.find((asset) => asset.id === imageId);
    const active = attempt?.target === target ? attempt : null;
    const name = current?.name ?? (imageId ? label : (active?.source.name ?? mediaLabels.noImage));
    return (
      <Attachments
        label={label}
        labels={mediaLabels}
        locale={locale}
        readOnly={readOnly}
        disabled={pending}
        imageComponent={imageComponent}
        name={name}
        image={
          imageId
            ? { name, src: imageUrl, size: current?.size, uploadedAt: current?.createdAt }
            : undefined
        }
        alt={content[alt]}
        onAltChange={(text) => field(alt, text)}
        download={{
          scope: client,
          onError: () => addToast({ title: labels.error, type: "error" }),
        }}
        state={active?.state ?? (imageId ? "done" : "idle")}
        description={
          active
            ? `${active.source.name} · ${active.state === "uploading" ? labels.uploading : mediaLabels.failed}`
            : undefined
        }
        inputLabel={`${labels.upload} — ${label}`}
        library={library}
        onPick={(item) => {
          if (client.covers) void attachCover(item, target);
          else {
            setAttempt(null);
            sharedField(target, item.id);
          }
        }}
        onFile={capabilities.upload ? (file) => selectImage(file, target) : undefined}
        onRemove={
          imageId
            ? () => {
                setAttempt(null);
                sharedField(target, null);
              }
            : undefined
        }
        onRetry={
          active?.state === "error" ? () => void attachCover(active.source, target) : undefined
        }
      />
    );
  }
  const categoryCheckbox = (category: BlogCategory) => (
    <label
      className={cn(
        "flex min-w-0 items-start gap-2 text-sm",
        fields.issues[`${id}-category.${category.id}`] && "text-destructive",
        category.parentId ? "text-muted-foreground" : "font-medium",
      )}
    >
      <input
        {...fields.field(`${id}-category.${category.id}`)}
        aria-label={
          category.translations[locale]?.name ?? Object.values(category.translations)[0]?.name
        }
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed aria-invalid:outline-2 aria-invalid:outline-destructive"
        checked={shared.categoryIds.includes(category.id)}
        onChange={(e) => {
          const ids = e.target.checked
            ? [...shared.categoryIds, category.id]
            : shared.categoryIds.filter(
                (value) =>
                  value !== category.id &&
                  categories.find((c) => c.id === value)?.parentId !== category.id,
              );
          sharedField("categoryIds", normalizeCategories(ids, categories));
        }}
      />
      <span className="min-w-0 wrap-anywhere">
        {category.translations[locale]?.name ?? Object.values(category.translations)[0]?.name}
        {fields.message(`${id}-category.${category.id}`)}
      </span>
    </label>
  );
  function historyPanelAfterSelection() {
    return historyOpen && window.matchMedia("(min-width: 1024px)").matches;
  }
  function focusHistoryContent() {
    requestAnimationFrame(() => contentArea.current?.focus());
  }
  function inspect(header: BlogHistoryHeader, mode: "read" | "compare" = "read") {
    history.inspect(header, mode, historyPanelAfterSelection(), focusHistoryContent);
  }
  function resume(version: BlogHistoryVersion) {
    history.resume(version, () => {
      setValidation("");
      requestAnimationFrame(() => contentArea.current?.focus());
    });
  }
  const translationHistory = base.translations[locale]?.history;
  const currentId = translationHistory?.currentId ?? null;
  const publishedId = translationHistory?.publishedId ?? null;
  const currentHeader = headers.find((header) => header.id === currentId);
  const liveHeader = headers.find((header) => header.id === publishedId);
  const publishSavedVersion =
    client.history && capabilities.publish && !dirty && currentId !== publishedId && currentHeader
      ? () => void draft.publish()
      : undefined;
  const workingPreview = dirty ? { origin, header: currentHeader } : undefined;
  const workingVersion: BlogHistoryVersion = {
    ...(currentHeader ?? {
      id: "working",
      number: 0,
      state: "draft",
      locale,
      savedAt: base.updatedAt,
      savedBy: base.editor,
      author: shared.author,
      repriseId: null,
      sourcePublicationId: null,
      sourcePublicationOrder: null,
      publicationOrder: null,
      publishedAt: null,
      omittedAssetIds: [],
    }),
    content: {
      ...base.translations[locale]?.draft,
      ...content,
      revisionId: null,
      assetIds: assets.map((asset) => asset.id),
      editor: base.editor,
      updatedAt: base.updatedAt,
    },
    shared,
    author: shared.author,
  };
  const viewingHistory = Boolean(selectedId || compareWorking);
  const showRecovery = draft.feedback?.error || publication.feedback?.error;
  return (
    <>
      {publication.dialog}
      <BlogLeaveDialog
        open={draft.replacement.requested}
        pending={pending}
        labels={labels}
        title={labels.replaceDraftTitle}
        description={labels.replaceDraftDescription}
        discardLabel={labels.replaceDraft}
        onCancel={draft.replacement.cancel}
        onDiscard={draft.replacement.confirm}
      />
      <BlogLeaveDialog
        open={draft.leave.requested}
        title={languageName ? `${labels.unsavedTitle} · ${languageName}` : undefined}
        pending={pending}
        labels={labels}
        feedback={draft.feedback}
        saveLabel={labels.saveDraft}
        onCancel={draft.leave.cancel}
        onDiscard={draft.leave.discard}
        onSave={() => void save(undefined, true)}
      />
      <ContentSidebarLayout
        className={contentSidebarBelowHeaderClass}
        renderHeader={() => (
          <ContentSidebarHeader
            toggle={
              client.history
                ? {
                    label: labels.history,
                    icon: HistoryIcon,
                    open: historyOpen,
                    onOpenChange: chooseHistoryOpen,
                    "aria-controls": historyOpen ? historyId : undefined,
                  }
                : undefined
            }
          >
            <PageBreadcrumb
              backLink={backLink}
              className="grow basis-full @min-[40rem]/sidebar-detail:basis-72"
            >
              <h1 className="font-serif text-sm font-bold wrap-anywhere">
                {content.title || labels.newPost}
              </h1>
            </PageBreadcrumb>
            <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
              {!viewingHistory &&
                (capabilities.publish ? (
                  <StatusToggle
                    label={labels.publicationStatus}
                    pressed={status !== "draft"}
                    disabled={pending || dirty || !base.translations[locale]}
                    onPressedChange={(pressed) => void publish(!pressed)}
                    className={blogStatusClass[status]}
                  >
                    {labels[status === "changed" ? "draft" : status]}
                  </StatusToggle>
                ) : (
                  <span
                    className={cn(
                      statusBadgeClass,
                      "before:size-1.5 before:shrink-0 before:rounded-full before:bg-current",
                      blogStatusClass[status],
                    )}
                  >
                    {labels[status === "changed" ? "draft" : status]}
                  </span>
                ))}
              {client.history && (showRecovery || draft.refreshing || draft.refreshError) && (
                <RefreshButton
                  label={labels.refreshArticle}
                  loadingLabel={labels.loading}
                  loading={draft.refreshing}
                  error={draft.refreshError}
                  errorLabel={labels.refreshError}
                  disabled={pending && !draft.refreshing}
                  onRefresh={() => void draft.refresh()}
                />
              )}
              {viewingHistory && (
                <Button disabled={pending} onClick={history.returnToDraft}>
                  {labels.returnToDraft}
                </Button>
              )}
            </div>
          </ContentSidebarHeader>
        )}
        sidebar={
          client.history &&
          historyOpen && (
            <BlogHistoryPanel
              id={historyId}
              headers={headers}
              selectedId={selectedId}
              currentId={currentId}
              publishedId={publishedId}
              loading={historyLoading}
              error={historyError}
              labels={labels}
              onSelect={inspect}
              onCompare={(header) => inspect(header, "compare")}
              onCompareWorking={() => {
                history.compareDraft(historyPanelAfterSelection());
                focusHistoryContent();
              }}
              onRetry={history.retry}
              disabled={pending}
              dirty={dirty}
              formatDate={(iso) => formatDate(iso, locale)}
              working={workingPreview}
              onPublish={publishSavedVersion}
              onUnpublish={capabilities.publish ? () => void publish(true) : undefined}
              onDelete={capabilities.delete ? history.delete : undefined}
              onDeleted={history.accept}
            />
          )
        }
      >
        <div
          ref={contentArea}
          tabIndex={-1}
          className="@container/blog-editor flex min-w-0 flex-col gap-6 focus-visible:outline-2 focus-visible:outline-ring"
        >
          {viewingHistory && (
            <div className="flex min-h-80 flex-1 flex-col" aria-busy={bodyLoading}>
              {bodyLoading && <LoadingBadge label={labels.loading} />}
              {bodyError && (
                <div className="space-y-3">
                  <Feedback message={bodyError} error />
                  <p className="text-sm">{labels.versionMissing}</p>
                  <Button onClick={history.retry}>{labels.retry}</Button>
                </div>
              )}
              {(selected || compareWorking) && (
                <BlogHistoryReader
                  key={selected?.id ?? "working"}
                  version={selected ?? workingVersion}
                  working={compareWorking && (dirty || !currentHeader)}
                  mode={historyMode}
                  publication={base.translations[locale]?.published}
                  liveLabel={liveHeader ? blogHistoryLabel(liveHeader, labels) : labels.live}
                  labels={labels}
                  categories={categories}
                  assetUrl={assetUrl}
                  imageComponent={imageComponent}
                  linkComponent={BlogLink}
                  formatDate={formatDate}
                  disabled={pending}
                  onCompareToggle={
                    selected?.state === "publication" && selected.id !== publishedId
                      ? history.toggleCompare
                      : undefined
                  }
                  onResume={selected && capabilities.publish ? () => resume(selected) : undefined}
                  onPublish={
                    selected?.state === "draft" && selected.id === currentId
                      ? publishSavedVersion
                      : undefined
                  }
                />
              )}
            </div>
          )}
          <div hidden={viewingHistory} className="space-y-6">
            {dirty && origin && (
              <p className="rounded-lg bg-primary/10 p-3 text-sm text-foreground">
                {labels.unsavedDraft} ·{" "}
                {labels.resumedFrom(
                  headers.find((header) => header.id === origin.versionId)
                    ? blogHistoryLabel(
                        headers.find((header) => header.id === origin.versionId)!,
                        labels,
                      )
                    : labels.sourceUnavailable,
                )}
              </p>
            )}
            {crop && !readOnly && capabilities.upload && (
              <ImageCropDialog
                file={crop.file}
                {...crop.dimensions}
                maxFileBytes={maxImageBytes}
                labels={imageCropLabels}
                feedback={
                  attempt?.target === crop.target && (
                    <Attachment
                      name={attempt.source.name}
                      state={attempt.state}
                      description={
                        attempt.state === "error" ? mediaLabels.failed : labels.uploading
                      }
                    />
                  )
                }
                onCancel={() => {
                  setCrop(null);
                  setAttempt(null);
                }}
                onConfirm={async (file) => {
                  if (!validateUpload(file) || !(await attachCover(file, crop.target)))
                    throw new Error("Upload failed");
                }}
              />
            )}
            {readOnly && <Feedback message={labels.readOnly} />}
            <form
              onKeyDownCapture={submitFormOnShortcut}
              ref={formRef}
              noValidate
              onSubmit={(e) => void save(e)}
              className="space-y-6"
              aria-busy={pending}
            >
              <BlogDetailsCard
                labels={labels}
                disabled={pending || readOnly}
                editor={{
                  id,
                  fields,
                  content,
                  onChange: field,
                  publicPath: getPublicPath?.(locale, { id: base.id, slug: content.slug }),
                }}
              />
              <fieldset className={cn(cardClass, "space-y-5")}>
                <legend className="sr-only">{labels.shared}</legend>
                <h2
                  id={pinned ? `${id}-settings` : "factory-blog-post-settings"}
                  className="text-lg font-semibold"
                >
                  {labels.shared}
                </h2>
                <label className="grid gap-2 text-sm font-medium">
                  <span>{labels.author}</span>
                  <NativeSelect
                    aria-label={labels.author}
                    className={inputClass}
                    {...fields.field(`${id}-author`)}
                    value={shared.author?.id ?? ""}
                    disabled={
                      pending ||
                      readOnly ||
                      !capabilities.changeAuthor ||
                      !authors.length ||
                      (!!origin && !shared.author && !capabilities.reviewLegacyAuthor)
                    }
                    onChange={(event) => {
                      const author = authors.find((person) => person.id === event.target.value);
                      if (author) {
                        fields.clear(`${id}-author`);
                        sharedField("author", author);
                      }
                    }}
                  >
                    {!shared.author && (
                      <option value="" disabled>
                        {labels.selectAuthor}
                      </option>
                    )}
                    {shared.author &&
                      !authors.some((person) => person.id === shared.author?.id) && (
                        <option value={shared.author.id}>{shared.author.name}</option>
                      )}
                    {authors.map((author) => (
                      <option key={author.id} value={author.id}>
                        {author.name}
                      </option>
                    ))}
                  </NativeSelect>
                  {fields.message(`${id}-author`)}
                  {!shared.author && !fields.field(`${id}-author`)["aria-invalid"] && (
                    <span className="font-normal text-muted-foreground">
                      {labels.AUTHOR_REQUIRED}
                    </span>
                  )}
                </label>
                <div className="grid gap-6 @min-[32rem]/blog-editor:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                  {imageField("thumbnailId", "thumbnailAlt", labels.thumbnail)}
                  {imageField("bannerId", "bannerAlt", labels.banner)}
                </div>
                <fieldset disabled={pending || readOnly} className="space-y-3">
                  <legend className="mb-3 text-sm font-medium">
                    <span className="inline-flex items-center gap-2">
                      {labels.categories}
                      {capabilities.manageCategories && categoriesHref && (
                        <IconTooltip label={labels.manageCategories}>
                          <BlogLink
                            href={categoriesHref}
                            className={iconButtonClass}
                            aria-label={labels.manageCategories}
                            onClick={(event) => {
                              if (
                                event.defaultPrevented ||
                                event.metaKey ||
                                event.ctrlKey ||
                                event.shiftKey ||
                                event.altKey ||
                                event.button !== 0 ||
                                (!dirty && !pending)
                              )
                                return;
                              event.preventDefault();
                              leaveEditor(() => window.location.assign(categoriesHref));
                            }}
                          >
                            <PencilIcon className="size-4 shrink-0" aria-hidden="true" />
                          </BlogLink>
                        </IconTooltip>
                      )}
                    </span>
                  </legend>
                  <ul className="grid gap-4 @min-[32rem]/blog-editor:grid-cols-2">
                    {categories
                      .filter((category) => !category.parentId)
                      .map((parent) => {
                        const children = categories.filter(
                          (category) => category.parentId === parent.id,
                        );
                        return (
                          <li key={parent.id} className="min-w-0">
                            {categoryCheckbox(parent)}
                            {children.length > 0 && (
                              <ul className="mt-2 ml-2 space-y-2 border-l border-border pl-4">
                                {children.map((child) => (
                                  <li key={child.id}>{categoryCheckbox(child)}</li>
                                ))}
                              </ul>
                            )}
                          </li>
                        );
                      })}
                  </ul>
                </fieldset>
              </fieldset>
              <div className={cn(cardClass, "relative isolate space-y-4")} {...markdownDrop.props}>
                {markdownDrop.dragging && <UploadDropOverlay label={mediaLabels.uploadNew} />}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label htmlFor={`${id}-markdown`} className="text-lg font-semibold">
                    {labels.markdown}
                  </label>
                  <fieldset aria-label={labels.markdown} className="flex flex-wrap gap-1">
                    {[
                      { label: labels.bold, icon: Bold, prefix: "**", suffix: "**" },
                      { label: labels.italic, icon: Italic, prefix: "*", suffix: "*" },
                      { label: labels.heading, icon: Heading2, prefix: "\n## ", suffix: "" },
                      { label: labels.link, icon: Link2, prefix: "[", suffix: "](https://)" },
                      { label: labels.list, icon: List, prefix: "\n- ", suffix: "" },
                      { label: labels.quote, icon: Quote, prefix: "\n> ", suffix: "" },
                      { label: labels.code, icon: Code, prefix: "`", suffix: "`" },
                    ].map((tool) => (
                      <IconButton
                        variant="secondary"
                        key={tool.label}
                        disabled={pending || readOnly}
                        label={tool.label}
                        onClick={() => insert(tool.prefix, tool.suffix)}
                      >
                        <tool.icon aria-hidden="true" />
                      </IconButton>
                    ))}
                    {!readOnly && (
                      <AttachmentLibraryPicker
                        trigger={
                          <IconButton label={labels.insertImage} variant="secondary">
                            <ImagePlus aria-hidden="true" />
                          </IconButton>
                        }
                        library={library}
                        locale={locale}
                        labels={mediaLabels}
                        disabled={pending}
                        finalFocus={textarea}
                        onPick={pickInlineImage}
                        onFile={capabilities.upload ? pickInlineImage : undefined}
                      />
                    )}
                  </fieldset>
                </div>
                <div className="grid min-w-0 gap-6 @min-[40rem]/blog-editor:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-2">
                    <textarea
                      ref={textarea}
                      {...fields.field(`${id}-markdown`)}
                      className={cn(
                        inputClass,
                        "h-auto min-h-64 grow resize-y rounded-2xl py-4 font-mono text-sm leading-6",
                      )}
                      value={content.markdown}
                      disabled={pending || readOnly}
                      spellCheck={false}
                      onChange={(e) => field("markdown", e.target.value)}
                    />
                    {fields.message(`${id}-markdown`)}
                  </div>
                  <section
                    aria-label={labels.preview}
                    className="min-w-0 rounded-2xl border border-border p-4"
                  >
                    <h2
                      id={pinned ? `${id}-preview` : "factory-blog-editor-preview"}
                      className="mb-4 text-xs font-medium tracking-wide text-muted-foreground uppercase"
                    >
                      {labels.preview}
                    </h2>
                    <BlogMarkdown
                      className="blog-draft-preview"
                      maxMarkdownBytes={maxMarkdownBytes}
                      markdown={content.markdown}
                      assetIds={assets.map((a) => a.id)}
                      assetUrl={assetUrl}
                      imageComponent={imageComponent}
                      linkComponent={BlogLink}
                    />
                  </section>
                </div>
              </div>
              <Feedback message={validation} error />
              <Feedback {...draft.feedback} />
              {dirty && <Feedback message={labels.unsaved} />}
              <div className={editorActionsClass}>
                {(capabilities.delete || (!readOnly && dirty)) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {capabilities.delete && (
                      <ConfirmDelete
                        labels={labels}
                        title={labels.deleteTitle}
                        label={labels.delete}
                        visibleLabel={
                          overrides?.deleteAction ?? overrides?.delete ?? labels.deleteAction
                        }
                        description={labels.deleteDescription}
                        disabled={pending}
                        onDelete={(requestId) =>
                          client.delete({ id: base.id, version: base.version, requestId })
                        }
                        onDeleted={onDeleted}
                      />
                    )}
                    {!readOnly && dirty && (
                      <Button disabled={pending} onClick={cancelEdits}>
                        {labels.cancel}
                      </Button>
                    )}
                  </div>
                )}
                {(!readOnly || (capabilities.publish && status !== "published")) && (
                  <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
                    {!readOnly && capabilities.publish && (
                      <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-50">
                        <input
                          type="checkbox"
                          className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          checked={asDraft}
                          disabled={pending}
                          onChange={(event) => setAsDraft(event.target.checked)}
                        />
                        {labels.asDraft}
                      </label>
                    )}
                    <Button
                      variant="primary"
                      type={readOnly ? "button" : "submit"}
                      disabled={
                        pending || (readOnly ? dirty || !base.translations[locale] : pristine)
                      }
                      onClick={readOnly ? () => void publish() : undefined}
                    >
                      {pending
                        ? labels.pending
                        : readOnly || publishOnSave
                          ? labels.publish
                          : labels.save}
                    </Button>
                  </div>
                )}
              </div>
            </form>
          </div>
          <Feedback {...publication.feedback} />
        </div>
      </ContentSidebarLayout>
    </>
  );
}

export function BlogEditPage(props: BlogEditPageProps | BlogEditPageLoadingProps) {
  return (
    <ActionToastProvider>
      <section className={cn(pageClass, props.className)}>
        <Editor key={props.article?.id} props={props} />
      </section>
    </ActionToastProvider>
  );
}

/** Private editor session: the owner remounts it when the article or language changes. */
function useBlogDraft({
  onCommit,
  client,
  article,
  locale,
  selection: { versionId: selectedId, compare },
  changeHistory,
  labels,
  draftRef,
  onSaved,
  blockedNavigation,
  onNavigationStateChange,
}: DraftConnection & {
  client: BlogsClient;
  article: BlogArticle;
  locale: string;
  selection: Pick<BlogEditorView, "versionId" | "compare">;
  changeHistory: (change: Partial<Omit<BlogEditorView, "locale">>) => void;
  labels: BlogsLabels;
  onSaved?: (article: BlogArticle) => void;
  blockedNavigation?: { proceed: () => void; reset: () => void };
  onNavigationStateChange?: (state: { dirty: boolean; pending: boolean }) => void;
}) {
  const action = useBlogAction(labels);
  const [base, setBaseState] = useState(article);
  const baseRef = useRef(base);
  const [content, setContent] = useState<BlogContent>(() => ({
    ...emptyContent,
    ...article.translations[locale]?.draft,
  }));
  const [shared, setShared] = useState<BlogShared>(() =>
    structuredClone(article.translations[locale]?.shared ?? article.shared),
  );
  const [origin, setOrigin] = useState<BlogHistoryOrigin>();
  const dirty =
    !!origin ||
    JSON.stringify([content, shared]) !==
      JSON.stringify([
        { ...emptyContent, ...base.translations[locale]?.draft },
        base.translations[locale]?.shared ?? base.shared,
      ]);
  const replacementConsent = useRef<{ version: number; scope: typeof action.scope } | null>(null);
  const [replacement, setReplacement] = useState<{
    version: number;
    scope: typeof action.scope;
    next: () => void;
  } | null>(null);
  const [leave, setLeave] = useState<(() => void) | null>(null);
  const [historyResult, setHistoryResult] = useState<{
    client?: BlogsClient;
    version?: number;
    locale?: string;
    refresh?: number;
    headers: BlogHistoryHeader[];
    error?: unknown;
  }>({ headers: [] });
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [bodyResult, setBodyResult] = useState<{
    client: BlogsClient;
    version: number;
    id: string;
    refresh: number;
    value?: BlogHistoryVersion;
    error?: unknown;
  }>();
  const compareWorking = compare && !selectedId;
  const publication = useHistoryPublication(client, labels, accept);
  const pending = action.pending || publication.pending;
  const editor = useBlogEditorState(dirty, pending, onNavigationStateChange);
  const [optimisticStatus, setOptimisticStatus] = useState<{
    scope: typeof action.scope;
    value: "draft" | "changed" | "published";
  }>();
  const status = publication.publishing
    ? "published"
    : action.pending && optimisticStatus?.scope === action.scope
      ? optimisticStatus.value
      : !base.translations[locale]?.published
        ? "draft"
        : hasUnpublishedChanges(base, locale)
          ? "changed"
          : "published";

  function guard(next: () => void) {
    if (pending) return;
    if (dirty) setLeave(() => next);
    else next();
  }
  useImperativeHandle(draftRef, () => ({
    leave: guard,
    // Both languages write the same article version. Only advance past a known
    // sibling write against our exact base, never a refresh or an external edit.
    receive(result, previousVersion) {
      if (previousVersion !== baseRef.current.version) return;
      setBase(result);
      if (!dirty) resetEdits(result);
    },
  }));

  const historyLoading =
    !!client.history &&
    (historyResult.client !== client ||
      historyResult.version !== base.version ||
      historyResult.locale !== locale ||
      historyResult.refresh !== historyRefresh);
  const bodyLoading =
    !!selectedId &&
    (bodyResult?.id !== selectedId ||
      bodyResult.client !== client ||
      bodyResult.version !== base.version ||
      bodyResult.refresh !== historyRefresh);
  const selected =
    !bodyLoading && bodyResult?.id === selectedId ? (bodyResult.value ?? null) : null;
  useLoadingActivity(historyLoading || bodyLoading);

  useEffect(() => {
    if (!client.history) return;
    let active = true;
    void client.history.list({ id: base.id, locale }).then(
      (headers) => {
        if (active)
          setHistoryResult({
            client,
            version: base.version,
            locale,
            refresh: historyRefresh,
            headers,
          });
      },
      (error: unknown) => {
        if (active)
          setHistoryResult((previous) => ({
            ...previous,
            client,
            version: base.version,
            locale,
            refresh: historyRefresh,
            error,
          }));
      },
    );
    return () => {
      active = false;
    };
  }, [client, base.id, base.version, locale, historyRefresh]);

  useEffect(() => {
    if (!selectedId || !client.history) return;
    let active = true;
    void client.history.get({ id: base.id, locale, versionId: selectedId }).then(
      (value) => {
        if (active)
          setBodyResult({
            client,
            version: base.version,
            id: selectedId,
            refresh: historyRefresh,
            value,
          });
      },
      (error: unknown) => {
        if (active)
          setBodyResult({
            client,
            version: base.version,
            id: selectedId,
            refresh: historyRefresh,
            error,
          });
      },
    );
    return () => {
      active = false;
    };
  }, [client, base.id, base.version, locale, selectedId, historyRefresh]);

  function returnToDraft() {
    if (selectedId || compare) changeHistory({ versionId: null, compare: false });
    setBodyResult(undefined);
  }
  function resetEdits(article: BlogArticle) {
    replacementConsent.current = null;
    setReplacement(null);
    setOrigin(undefined);
    setContent({ ...emptyContent, ...article.translations[locale]?.draft });
    setShared(structuredClone(article.translations[locale]?.shared ?? article.shared));
  }
  function setBase(result: BlogArticle) {
    // Navigation can resume before React renders the accepted revision.
    baseRef.current = result;
    setBaseState(result);
  }
  function accept(result: BlogArticle, keepView = false, written = true) {
    const previousVersion = baseRef.current.version;
    if (written && result.version > previousVersion) onCommit(result, previousVersion);
    setBase(result);
    if (!keepView) returnToDraft();
    resetEdits(result);
    onSaved?.(result);
  }
  function requestReplacement(next: () => void) {
    setReplacement({ version: baseRef.current.version, scope: action.scope, next });
  }
  async function save(continueNavigation: boolean, publishOnSave: boolean) {
    if (pending) return false;
    if (publishOnSave && !dirty && base.translations[locale]) {
      await publish();
      return true;
    }
    if (
      origin &&
      (replacementConsent.current?.version !== base.version ||
        replacementConsent.current.scope !== action.scope)
    ) {
      requestReplacement(() => void save(continueNavigation, publishOnSave));
      return false;
    }
    const next = continueNavigation ? (blockedNavigation?.proceed ?? leave) : null;
    setOptimisticStatus({
      scope: action.scope,
      value: base.translations[locale]?.published ? "changed" : "draft",
    });
    const result = await action.run(
      JSON.stringify(["save", base.version, locale, content, shared, origin]),
      (requestId) =>
        client.save({
          id: base.id,
          version: base.version,
          locale,
          content,
          shared,
          origin,
          requestId,
        }),
      publishOnSave ? undefined : labels.saved,
      (saved) => {
        accept(saved, !!next);
        if (publishOnSave) void publish(false, saved);
        if (continueNavigation) {
          setLeave(null);
          if (next) editor.resume(next);
        }
      },
    );
    return !!result;
  }
  async function publish(remove = false, article = base) {
    const versionId = article.translations[locale]?.history?.currentId;
    if (!remove && client.history && versionId) {
      await publication.prepare({ id: article.id, version: article.version, locale, versionId });
      return;
    }
    setOptimisticStatus({ scope: action.scope, value: remove ? "draft" : "published" });
    await action.run(
      JSON.stringify([remove ? "unpublish" : "publish", article.version, locale]),
      (requestId) =>
        client[remove ? "unpublish" : "publish"]({
          id: article.id,
          version: article.version,
          locale,
          requestId,
        }),
      remove ? labels.unpublishedSuccess : labels.publishedSuccess,
      accept,
    );
  }
  function refresh() {
    return action.run(
      "refresh-article",
      () => client.get(base.id),
      undefined,
      (latest) => {
        if (dirty || selectedId) {
          setBase(latest);
          if (!dirty) {
            setContent({ ...emptyContent, ...latest.translations[locale]?.draft });
            setShared(structuredClone(latest.translations[locale]?.shared ?? latest.shared));
          }
        } else accept(latest, false, false);
      },
    );
  }

  return {
    base,
    content,
    shared,
    dirty,
    origin,
    pending,
    status,
    refreshing: action.key === "refresh-article" && action.pending,
    refreshError: action.key === "refresh-article" ? action.feedback?.message : undefined,
    feedback: action.key === "refresh-article" ? undefined : action.feedback,
    isCurrent: action.isCurrent,
    publication,
    save,
    publish,
    refresh,
    discardEdits: () => {
      resetEdits(base);
      action.clearFeedback();
    },
    editContent: <K extends keyof BlogContent>(key: K, value: BlogContent[K]) => {
      setContent((previous) => ({ ...previous, [key]: value }));
    },
    editShared: <K extends keyof BlogShared>(key: K, value: BlogShared[K]) => {
      setShared((previous) => ({ ...previous, [key]: value }));
    },
    upload: (
      file: File | AttachmentEntry,
      target: "thumbnailId" | "bannerId" | "inline",
      onUploaded: (asset: BlogAsset) => void,
      fromCrop = false,
    ) => {
      return action.run(
        JSON.stringify(
          file instanceof File
            ? ["upload", file.name, file.size, file.lastModified, target]
            : ["library", file.id, target],
        ),
        (requestId) => {
          if (!(file instanceof File))
            return client.covers!.attach({ id: base.id, entryId: file.id, requestId });
          const media = target === "inline" ? client : (client.covers ?? client);
          return media.upload({ id: base.id, file, requestId });
        },
        file instanceof File ? labels.uploaded : undefined,
        onUploaded,
        file instanceof File ? { description: labels.imageHint, aboveDialog: fromCrop } : undefined,
      );
    },
    replacement: {
      requested:
        !!replacement && replacement.scope === action.scope && replacement.version === base.version,
      cancel: () => setReplacement(null),
      confirm: () => {
        if (
          pending ||
          !replacement ||
          replacement.scope !== action.scope ||
          replacement.version !== base.version
        )
          return;
        replacementConsent.current = { version: base.version, scope: action.scope };
        setReplacement(null);
        replacement.next();
      },
    },
    leave: {
      requested: !!leave || !!blockedNavigation,
      cancel: () => {
        if (pending) return;
        setLeave(null);
        blockedNavigation?.reset();
      },
      discard: () => {
        if (pending) return;
        const next = blockedNavigation?.proceed ?? leave;
        accept(base, !!next);
        setLeave(null);
        if (next) editor.resume(next);
      },
    },
    history: {
      headers: historyResult.headers,
      loading: historyLoading,
      error:
        !historyLoading && historyResult.error
          ? errorMessage(historyResult.error, labels)
          : undefined,
      selectedId,
      selected,
      bodyLoading,
      bodyError:
        !bodyLoading && bodyResult?.error ? errorMessage(bodyResult.error, labels) : undefined,
      compareWorking,
      mode: compare ? ("compare" as const) : ("read" as const),
      toggleCompare: () => changeHistory({ compare: !compare }),
      retry: () => {
        setHistoryRefresh((value) => value + 1);
      },
      returnToDraft,
      compareDraft: (historyOpen: boolean) =>
        changeHistory({ versionId: null, compare: true, historyOpen }),
      inspect: (
        header: BlogHistoryHeader,
        mode: "read" | "compare",
        historyOpen: boolean,
        onEntered: () => void,
      ) => {
        guard(() => {
          const currentId = baseRef.current.translations[locale]?.history?.currentId;
          const isDefault =
            mode === "read" && header.state === "publication" && header.id === currentId;
          changeHistory({
            versionId: isDefault ? null : header.id,
            compare: mode === "compare",
            historyOpen,
          });
          onEntered();
        });
      },
      resume: (version: BlogHistoryVersion, onEntered: () => void) => {
        guard(() => {
          if (version.state === "draft") {
            returnToDraft();
            onEntered();
            return;
          }
          const apply = () => {
            setContent({ ...version.content });
            setShared(structuredClone(version.shared));
            setOrigin({ versionId: version.id });
            replacementConsent.current = { version: baseRef.current.version, scope: action.scope };
            returnToDraft();
            onEntered();
          };
          const translation = baseRef.current.translations[locale];
          const current = historyResult.headers.find(
            (header) => header.id === translation?.history?.currentId,
          );
          const hasDraft = current
            ? current.state === "draft"
            : !!translation?.history?.currentId &&
              translation.history.currentId !== translation.history.publishedId;
          if (hasDraft) requestReplacement(apply);
          else apply();
        });
      },
      accept,
      delete: (version: BlogHistoryHeader, requestId: string) =>
        client.history!.delete({
          id: base.id,
          version: base.version,
          locale,
          versionId: version.id,
          requestId,
        }),
    },
  };
}
