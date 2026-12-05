# Blogs–Drive image references

When an editor attaches a Drive image, `attachImage` must check that the editor
can edit the article and download the Drive entry. Store the returned Blogs
asset ID in the article. Serve that asset through `blogs.readImage`. It allows
public reads only while a current publication references the asset. Other reads
require article access. This lets readers see a published cover while the
original Drive file stays private.

When changing Drive trash or deletion, keep `blogs.releaseLinkedImages(tx, ids)`
inside Drive’s deletion transaction. A draft save can race with trash, and a
retained publication can still reference a cover the editor has replaced.
Run the “Drive library” case in the [history storage tests](../../../../tests/blogs-storage/history.integration.mjs)
for either change. The [integration guide](../../../../docs/blogs-drive.md#server)
shows how the host composes the deletion guards.
