# Supports

Supports is a staff-shared website maintenance queue. Read the
[integration guide](../../../../docs/supports.md) before changing authorization,
transport, uploads or cleanup, and the
[Supports requirements](../../../../openspec/specs/plugins/spec.md#requirement-supports-plugin)
before changing behavior.

## Flow and boundaries

- `index.tsx` composes the table, nonmodal creation panel and discussion page. `composer.tsx`
  captures the viewport without the panel and passes it to `AttachmentCrop`.
  Draft images also use this editor. Only the confirmed PNG enters the selected
  files. Replacing an image cancels any unclaimed upload and starts a new request ID.
  It retains drafts and upload request IDs across retries. The host owns routing,
  query state and refresh logic. The queue calls `onRefresh("entry")` once
  when tickets are ready and `onRefresh("manual")` from the button. Only the
  latter can trigger the host's GitHub queue retry. `types.ts` is the transport contract.
- `ui.tsx` renders Markdown without raw HTML or remote images. Attachment URLs
  are obtained through authorized reads; signed URLs never become saved content.
- `server/storage.server.ts` checks fresh staff membership before host permission
  callbacks. Customers share staff auth roles: never infer membership from role.
- Create/comment request fingerprints bind actor, operation and parsed input.
  Attachment claims and mutation receipts commit in the same transaction. Keep
  request, ticket and attachment checks inside that SQLite write transaction.
- Upload reservations commit before object writes. Unattached files belong only
  to their uploader; posting claims them for the staff-shared ticket. Cleanup
  locks and rechecks each record, retains failed work and reservation tombstones,
  and never removes committed attachments.

Keep author signatures after account deletion. Do not add edit/delete actions to posted content,
provider fields, delivery queues, notifications or connector dependencies here.
The generic transaction hook and trusted import port are documented in the guide.
For GitHub delivery and recovery, read [Supports–GitHub](../../../../docs/supports-github.md);
keep its state in connector tables and imported events out of the outbound hook.

## Checks

Run `tests/supports.test.mjs`, `tests/supports.browser.mjs` and
`tests/supports-storage/storage.integration.mjs` for affected changes. Inspect
`src/showroom/supports/supports-preview.tsx` and `supports-mock.ts` when client contracts
change. Storage fixtures own disposable databases and buckets; a working mock is
not evidence of persistence or authorization.
