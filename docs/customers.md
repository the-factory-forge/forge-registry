# Customers plugin

Creation collects contact details only. Hosts that grant account access issue a
single-use invitation so the recipient chooses their own password.

Install the complete feature UI into an initialized shadcn project:

```bash
pnpm dlx shadcn@4.22.1 add @forge/customers
```

All plugin files install under your components alias at `plugins/customers/`.
Import the three pages and their types from `@/components/plugins/customers`.
The item includes Base UI and Lucide dependencies and the Forge `cn` and
`ui-shims` items. Review shim changes when updating an existing installation.
The plugin needs React and Tailwind 4 with standard semantic theme tokens;
it does not depend on the showroom CSS, providers, or framework.

When Accounting is installed, hosts can add customer-scoped Offers and Invoices with creation links. See [Accounting integration](./accounting.md#ui-and-routes).

## Pages and host integration

| Component            | Required host inputs                                                                        | Optional integration                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `CustomersPage`      | `customers`, `search`, `onSearchChange`, `createHref`, `getCustomerHref(customer, section)` | `loading`, `error`, `onDelete(id)`, `onSetVerified(id, verified)`, `onImpersonate(id)`, `toolbar`, `syncColumn: { label, render(customer) }` |
| `CustomerDetailPage` | `customer`, `backHref`, `sectionHrefs`, `onSave(values)`                                    | `section` (defaults to `about`), `onDelete(id)`, `emailChangeDescription`, `projectsContent`, `accountingContent`, `syncContent`             |
| `CustomerNewPage`    | `backHref`, `onCreate(values)`                                                              | —                                                                                                                                            |

Every page accepts `className`, `labels: Partial<CustomersLabels>`, and
`linkComponent`. All callback mutations return `Promise<void>`: resolve only
after success, and reject on failure. The component prevents duplicate
submissions and displays overridable generic feedback. If an SDK returns an
error object instead of rejecting, check it and throw in the host callback.

The host loads and filters customers, refreshes data after mutations, and owns
navigation after creation, deletion, or impersonation. The plugin makes no API
calls and does not assume an auth provider or database. TanStack Query manages temporary UI mutations.
Omitted action callbacks hide their controls. This is UI configuration, not an
authorization boundary: enforce access on every server operation.

```tsx
import {
  CustomerDetailPage,
  type Customer,
  type CustomerFormValues,
} from "@/components/plugins/customers";

export function CustomerScreen({
  customer,
  save,
}: {
  customer: Customer;
  save: (values: CustomerFormValues) => Promise<void>;
}) {
  const base = `/internal/customers/${encodeURIComponent(customer.id)}`;
  return (
    <CustomerDetailPage
      customer={customer}
      backHref="/internal/customers"
      sectionHrefs={{ about: base, projects: `${base}/projects` }}
      onSave={save}
    />
  );
}
```

Use `section="projects"` or `section="sync"` on those host routes. Projects is empty unless `projectsContent` is supplied. The Sync tab is hidden
when `sectionHrefs.sync` is omitted. Existing integrations can supply that URL and
`syncContent`; loading the content does not change the navigation. To embed a customer-owned project list, see the [projects integration guide](./projects.md#customer-composition). Installing customers alone does not install projects. There is no project model,
sync service, invitation UI, or Bexio dependency. The host may provide a sync
column and toolbar independently of the detail content.

Links default to the Forge Link shim. For client navigation pass a stable
adapter preserving `LinkProps` from `@/components/link`; for TanStack Router,
map `href` to `to`. Define adapters outside rendering components. Actual route
files belong to the consuming app and are not installed by the registry.

While the first customer request is pending, pass `customer={null}` with the same
Back link and section links to show the loading summary and disabled contact
fields. Supply the record and its callbacks when the request succeeds.

## Form and data contract

`Customer` includes `id`, `name`, `email`, `emailVerified`, optional `image` and
`banned`, and optional nullable `companyName`, `phoneNumber`, `street`, `city`,
and `addressComplement`. Company name takes precedence over contact name in the
summary and directory. `city` retains TC's combined postal-code/city field.

The creation header shows an avatar that updates as contact and company fields
are typed. Initials use company name first, then contact name, then email; empty
fields show `?`. Its size stays fixed while the draft changes.

`CustomerFormValues` contains strings for the seven editable contact/company/
address fields. Empty optional fields submit as empty strings; map these to
database nulls in the host if needed. Name and email are trimmed on submission.
`CustomerCreateValues` contains the same contact fields; no creation or edit
submission contains a password. Name and a valid email are required on creation and editing. Hosts own invitation
issuance, delivery, expiry and acceptance. Existing email-less website records
remain untouched pending a separate adoption decision; never invent placeholder
addresses or silently attach existing accounts.

The form retains failed submissions and drafts across same-customer rerenders.
Changing the customer ID resets the form. To deliberately reload an existing
customer's form from fresh server values, remount `CustomerDetailPage` with a
host-controlled React key. Navigating away from About discards its unsaved draft.
Only pass `emailChangeDescription` when the host implements the described
session or verification behavior.

All copy, including dynamic delete confirmation, can
be overridden through `labels`. The UI uses accessible native fields, Base UI
avatars and deletion dialogs, and live status/error messages.

## Preview and validation

Run `pnpm dev` and visit `/en/customers`. Linked examples cover the directory,
`/en/customers/new`, `/en/customers/acme`, and its `/projects` section. Projects integration is enabled by default with
customer-owned sample records; the unused Sync section is not shown.
The showroom controls demonstrate failures, loading/error states, action
visibility, and host slots. In-memory demo customer data survives client-side
navigation and resets on reload. Demo callbacks do not retain
change real accounts.

Run `pnpm test`, and with the showroom running, `pnpm test:browser` (set
`TEST_BASE_URL` for another port). Follow the contributor validation workflow
before publishing. Verify installation in a temporary shadcn consumer using
the local `@forge` namespace and typecheck the installed files. Updates copy
source; host adapters should stay outside the managed plugin directory.

## Action confirmations

Successful updates use the shared [action toast](./action-toast.md). Errors stay
with the form. The dependency installs automatically; wrap the persistent host
layout in `ActionToastProvider` to retain confirmations across navigation and
translate its Close label. Existing callback and label props are unchanged.

## Optimistic updates

See the [optimistic action contract](./optimistic-actions.md) for immediate UI
changes, rollback, server-confirmed operations and host callback requirements.
The plugin installs its TanStack Query dependency through `@forge/optimistic-action`.

## Change email verification from a badge

The Verified/Unverified badge opens a menu in both the customer header and the
dedicated Status table column. Override its heading with `labels.status`. Customer
names link to About; the row keeps project navigation, edit and delete actions.
Supply `onSetVerified(customerId, verified)` to `CustomerDetailPage` or
`CustomersPage` to enable it. Without the callback the badge is read-only.
This replaces the table's separate verification icon with a visible status label.
Banned remains informational; no account enable/disable action is added.

Selection updates immediately, disables competing saves while pending and rolls
back on rejection. Errors appear in the menu for retry; successful changes show
the existing toast. Unsaved contact fields remain intact. Hosts must authorize
verification writes and reject failed requests. The `verification(name)` label
provides the translated accessible name. The shared [status picker](./status.md#status-picker) installs with Customers and Projects.

## Optional persistence companion

Install `@forge/customers-storage` for `createCustomersSchema(user)`,
`createCustomersService(options)`, validation/options and inferred profile types.
Compose the actual host user table and follow the [persistence guide](./persistence.md).
The service offers `list`, `get`, `create`, `update`, `setVerified`, `remove` and
`resendInvitation` through `client(context)`. It normalizes optional contact fields
to null and maps failures to `INVALID`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`,
`IN_USE` or `STORAGE`. Return only these safe codes from the host transport.

Identity/profile writes share the supplied transaction-bound Better Auth adapter.
Creation returns `{ customer, invitationSent }`; failed delivery retains the
account for retry. Roles stay admin/user; profile membership determines customer
access and must exclude the account from employee adapters. Invitations,
impersonation and external integrations remain host-owned.

`list({ search?, pageSize?, cursor? })` returns `{ items, nextCursor }`; it defaults
to 50 candidates, caps pages at 100 and authorizes each returned customer. Keep
Next available for an empty page with a cursor. Use the host URL for search/page
state and compose the shared `TablePagination` around the directory. See the
[bounded directory contract](./persistence.md#bounded-customer-and-project-directories).

When creation's response is lost or invitation delivery fails, find the saved
customer by email and use `resendInvitation`. Manual recovery is the default;
guaranteed eventual delivery needs a host-owned outbox. Profile-only edits preserve
pending invitations because they do not invoke identity mutation hooks.

## Directory sorting

The Customer heading compares the displayed company or contact name. Email and Status also support sorting. A host displaying a synchronization column can supply `syncColumn.sortValue(customer)` for its rendered value. Bind `sort` and `onSortChange` to the host URL and supply the complete matching directory.
