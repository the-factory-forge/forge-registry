# Core notifications

The [showroom](https://registry.the-corner.swiss/notifications) simulates the device control without requesting permission.
The three items install under `@components/core`. Install only the parts your host uses.

| Item                            | Purpose                                                                                                          |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `@forge/notifications`          | Device opt-in, per-recipient SQLite queue and delivery retries                                                   |
| `@forge/web-push`               | PushSettings, a scoped worker and an encrypted Node Web Push sender                                              |
| `@forge/supports-notifications` | Adapt local and imported Support activity to notifications. Includes the queue and Support storage dependencies. |

## Host integration

1. Export both tables from `createNotificationSchema(user)`, generate an additive migration and apply it before enabling writes. Keep foreign keys on. Create the queue with `createNotifications(db, { devices, deliveries })`.
2. Use `createPushSender(stableSiteSecret, httpsOrigin)` on the server. The secret must be unique per site and contain at least 32 random characters. Only expose `publicKey`. Rotating the secret requires renewed opt-in.
3. Mount `PushSettings` on the protected `/notifications` page. Pass the locale, public key, stable callbacks and a React key tied to the account. Serve `worker.js` unchanged as JavaScript at `/notifications/worker.js` over HTTPS. It handles push and notification clicks without intercepting requests. Supply a standalone web manifest and site icon for iOS Home Screen installation.
4. Bind `isRegistered`, `subscribe` and `unsubscribe` to authenticated POST operations. Take the user ID from a fresh session, validate the locale and call `parseSubscription` before saving. Block impersonation. Keep endpoints and keys out of URLs and logs. Call `revokePushSubscription(unsubscribe)` on logout.
5. Connect `supportNotifications({ enqueue: queue.enqueue, siteName, ticketPath })`. Call its `onMutation(tx, event)` alongside existing local hooks. Pass `alerts.withImports(supports.integration)` to the GitHub connector. Return a same-origin absolute path from `ticketPath(locale, id)`. The authenticated ticket page enforces read access.
6. Call `queue.process(canReceive, sender.send)` every minute. Verify current staff access in `canReceive(userId)`. Deliveries are claimed before the network call. A crash after provider acceptance can cause a retry. Notification tags group visible updates per ticket. A provider receipt does not establish that someone saw the notification.

The queue allows up to ten devices per user, processes up to twenty jobs per tick and retries temporary failures up to five attempts total. Expired devices, account removal and disabled access clear pending work. Only newly committed activity is eligible. The connector skips the author's own actions, imported bot accounts and events predating device registration. Messages omit ticket titles, comments and attachments.

## Verification

Use a disposable site. Opt in, reply and close from a second account, then confirm that both alerts open the right ticket. Repeat from GitHub with a signed webhook and replay it. Verify one delivery per registered device, then disable notifications and confirm subsequent activity stays silent.
