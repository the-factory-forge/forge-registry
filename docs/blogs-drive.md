# Blogs and Drive

Install `@forge/blogs-drive` for the editor and `@forge/blogs-drive-server` for server integration. Both storage services use the same PostgreSQL database and their existing scoped object stores. The connector adds no tables. Upgrade all storage services and maintenance workers before creating linked covers. Older workers only understand Blogs-owned S3 keys.

## Server

Compose these services once on the server. Use the same authenticated scope resolver as the Drive UI. Forward the authenticated session from host routes.

```ts
const drive = createDriveStorage({
  ...driveOptions,
  canDelete: async (actor, scope, ids, tx) =>
    (await otherDeleteGuards(actor, scope, ids, tx)) && blogs.releaseLinkedImages(tx, ids),
});
const library = createBlogsDriveLibrary({
  db,
  drive,
  resolveScope: driveOptions.resolveScope,
  maxBytes: maxImageBytes,
});
const blogs = createBlogsStorage({ ...blogOptions, linkedImages: library.linkedImages });
```

Compose existing guards, or call only `blogs.releaseLinkedImages(tx, ids)` when Blogs owns the only guard. Keep the guard on all Drive instances that can remove entries. Use the existing storage startup checks. Expose authenticated host calls for `library.searchImages(session, query)` and `blogs.attachImage(session, input)`. A selection requires blog editing and Drive download permission. New file uploads additionally use Drive upload permission. The blog image endpoint continues to call `blogs.readImage(id, optionalSession)`. Only images in current publications become public. Drive credentials and signed URLs stay out of article content.

## Editor

During host setup call `ensureBlogsDriveHome(drive.client(setupActor), siteMediaScope)`. It finds or creates the real top-level `blogs` folder, including concurrent setup. Pass its returned location to the editor. Re-run setup if the host removes or relocates the designated folder.

```ts
const covers = createBlogsDriveMedia({
  client: authenticatedDriveClient,
  home,
  maxBytes: maxImageBytes,
  attach: attachBlogImage,
  searchImages: searchDriveImages,
});
const client = { ...authenticatedBlogsClient, covers };
```

The Photo menu opens the library at **Drive → site media → blogs**. The toggle
beside Search switches between the list and gallery in the open picker. Gallery
previews use the authenticated Drive client’s `getDownload({ scope, entryId,
preview: true })`. Forward the preview flag through host adapters. For gallery
previews in Drive-wide search, return the scope, content type and size supplied
by `library.searchImages`.

Click an ancestor to browse elsewhere. At Drive, search includes filenames in nested folders across downloadable spaces. The editor keeps alternative text per article language. New covers use the configured crop and land in `blogs` even if the last selection came from another space. When a filename already exists, the new upload receives a suffix.

Removing a cover or deleting an article releases its reference. Other articles, translations and retained history still protect the file. Drive owns the bytes and regular Drive deletion remains available once all references are released. Existing article-owned images and inline Markdown uploads keep their original storage.

Try the Photo menu on an existing article in the [Blogs showroom](https://registry.the-corner.swiss/en/admin/blogs).
