import { useNavigate } from "@tanstack/react-router";

import { AccountingProductPicker } from "@/components/connectors/accounting-products";
import {
  InvoicesList,
  InvoiceDetail,
  InvoiceEditor,
  invoiceFilters,
  invoiceSortFields,
  invoiceDefaultSort,
  invoiceRow,
  formatInvoiceNumber,
  overdueInvoice,
  reviseInvoice,
  changeInvoicePayment,
  type Invoice,
  type InvoiceInput,
} from "@/components/plugins/accounting";
import { catalogProduct, productPriceFormat } from "@/components/plugins/products/model";
import { sortTableRows } from "@/components/utils/table-sort-state";
import { showroomOfferSender } from "@/showroom/accounting/offers-samples";
import { usePluginsPreview } from "@/showroom/plugins-preview";
import { getProductsPreviewStore } from "@/showroom/products/products-store";
import {
  ShowroomLink,
  useShowroomParams,
  useShowroomQuery,
  useShowroomTablePage,
  useShowroomTableSort,
  useShowroomTableStatus,
} from "@/showroom/routing";
function localDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Zurich",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function InvoicesDirectory({ customerId }: { customerId?: string }) {
  const state = usePluginsPreview(),
    { locale } = useShowroomParams(),
    base = "/" + locale + "/accounting/invoices";
  const paging = useShowroomTablePage("invoices"),
    order = useShowroomTableSort("invoices", invoiceSortFields),
    filter = useShowroomTableStatus("invoices", invoiceFilters);
  const q = paging.search.trim().toLowerCase(),
    today = localDate();
  const rows = state.invoices
    .filter((i) => !customerId || i.customerId === customerId)
    .map((i) =>
      invoiceRow(
        i,
        state.customers.find((c) => c.id === i.customerId)!,
      ),
    )
    .filter(
      (row) =>
        (!filter.statusFilter ||
          (filter.statusFilter === "overdue"
            ? overdueInvoice(row, today)
            : row.status === filter.statusFilter)) &&
        [formatInvoiceNumber(row.number), String(row.number), row.title, row.customer].some((s) =>
          s.toLowerCase().includes(q),
        ),
    );
  const sorted = sortTableRows(
    rows,
    order.sort ?? invoiceDefaultSort,
    (r, f) => r[f],
    (r) => r.id,
    locale,
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / 10)),
    page = Math.min(pageCount, paging.page);
  return (
    <InvoicesList
      {...order}
      rows={sorted.slice((page - 1) * 10, page * 10)}
      customerId={customerId}
      locale={locale}
      linkComponent={ShowroomLink}
      search={paging.search}
      onSearchChange={paging.setSearch}
      status={filter.statusFilter}
      onStatusChange={filter.onStatusFilterChange}
      getCustomerHref={(id) => "/" + locale + "/customers/" + id}
      getInvoiceHref={(id) => base + "/" + id}
      createHref={
        state.showActions
          ? base + "/new" + (customerId ? "?customerId=" + encodeURIComponent(customerId) : "")
          : undefined
      }
      loading={state.directoryState === "loading"}
      error={state.directoryState === "error" ? "Unable to load invoices." : undefined}
      pagination={{
        page,
        pageCount,
        previousDisabled: page === 1,
        nextDisabled: page === pageCount,
        onPrevious: () => paging.setPage(page - 1),
        onNext: () => paging.setPage(page + 1),
      }}
    />
  );
}
export function InvoicesPreview() {
  const state = usePluginsPreview(),
    { locale, segments } = useShowroomParams(),
    { query, update: updateQuery } = useShowroomQuery(),
    navigate = useNavigate();
  const [, id, tab] = segments,
    base = "/" + locale + "/accounting/invoices",
    today = localDate();
  const invoice = state.invoices.find((i) => i.id === id);
  const owner =
    invoice?.customerId ?? (typeof query.customerId === "string" ? query.customerId : undefined);
  const customer = state.customers.find((c) => c.id === owner);
  const to = (href: string) => navigate({ href });
  async function update(version: number, apply: (i: Invoice) => Invoice | null) {
    await state.beforeAction();
    if (!state.showActions || !invoice) throw new Error("FORBIDDEN");
    state.updateInvoice(invoice.id, version, apply);
  }
  async function save(version: number, content: InvoiceInput, issue: boolean) {
    if (!invoice || !customer) throw new Error("NOT_FOUND");
    const old = invoice.issued;
    const next = reviseInvoice(
      invoice,
      content,
      issue || old
        ? {
            ...showroomOfferSender,
            customer: old && !old.content.address ? old.recipient : customer,
            locale,
            token: crypto.randomUUID(),
            issuedAt: new Date().toISOString(),
          }
        : undefined,
    );
    await update(version, () => next);
  }
  if (
    (id !== "new" && !invoice) ||
    segments.length > 3 ||
    (tab && (tab !== "edit" || !invoice)) ||
    (owner && !customer)
  )
    return <p>Invoice not found.</p>;
  if (id === "new" || tab === "edit")
    return (
      <div className="showroom-page">
        {state.showActions ? (
          <InvoiceEditor
            collaborators={[
              { id: "alex", name: "Alex Martin" },
              { id: "sam", name: "Sam Rey" },
            ]}
            key={id + ":" + owner}
            invoice={invoice}
            locale={locale}
            today={today}
            currency="CHF"
            sender={showroomOfferSender}
            customers={state.customers}
            customerId={owner}
            linkComponent={ShowroomLink}
            getCustomerHref={(id) => "/" + locale + "/customers/" + id}
            backHref={
              invoice
                ? base + "/" + id
                : owner
                  ? "/" + locale + "/customers/" + owner + "/accounting/invoices"
                  : base
            }
            renderProductPicker={(onAdd, defaultTaxBps) => (
              <AccountingProductPicker
                priceLabel={(p) =>
                  p.priceMinor === null
                    ? "—"
                    : productPriceFormat("CHF", locale).format(p.priceMinor / 100)
                }
                onAdd={(line) => onAdd({ ...line, taxBps: defaultTaxBps })}
                products={getProductsPreviewStore().rows.map((row) => catalogProduct(row, locale))}
              />
            )}
            onSave={async (customerId, values, version) => {
              if (invoice) {
                await save(version!, values, false);
                await to(base + "/" + id);
              } else {
                await state.beforeAction();
                await to(base + "/" + state.addInvoice(customerId, values).id);
              }
            }}
          />
        ) : (
          <p>Invoice editing is unavailable.</p>
        )}
      </div>
    );
  if (!invoice || !customer) return <p>Invoice not found.</p>;
  const can = state.showActions;
  async function generatePdf() {
    const issued = invoice?.issued;
    if (!issued || !customer) throw new Error("NOT_ISSUED");
    const { invoicePdf } = await import("@/showroom/accounting/accounting-pdf");
    return invoicePdf(issued, issued.recipient);
  }
  return (
    <div className="showroom-page">
      <InvoiceDetail
        collaborators={[
          { id: "alex", name: "Alex Martin" },
          { id: "sam", name: "Sam Rey" },
        ]}
        section={invoice.issued && query.section === "payments" ? "payments" : "lines"}
        onSectionChange={(section) =>
          updateQuery({ section: section === "lines" ? undefined : section })
        }
        invoice={invoice}
        customer={customer}
        locale={locale}
        today={today}
        linkComponent={ShowroomLink}
        customerHref={"/" + locale + "/customers/" + owner}
        backHref={base}
        customers={state.customers}
        onSave={can ? (version, content) => save(version, content, false) : undefined}
        renderProductPicker={(onAdd, defaultTaxBps) => (
          <AccountingProductPicker
            priceLabel={(p) =>
              p.priceMinor === null
                ? "—"
                : productPriceFormat("CHF", locale).format(p.priceMinor / 100)
            }
            onAdd={(line) => onAdd({ ...line, taxBps: defaultTaxBps })}
            products={getProductsPreviewStore().rows.map((row) => catalogProduct(row, locale))}
          />
        )}

        sender={showroomOfferSender}
        onGenerateDraftPdf={async (doc) => {
          const { invoicePdf } = await import("@/showroom/accounting/accounting-pdf");
          return invoicePdf(doc, doc.recipient, true);
        }}
        onGeneratePdf={generatePdf}
        onIssue={can ? (v) => save(v, invoice.content, true) : undefined}
        onSavePayment={
          can
            ? (v, p, input) =>
                update(v, (row) =>
                  changeInvoicePayment(row, p ?? crypto.randomUUID(), input, p ? "edit" : "add"),
                )
            : undefined
        }
        onRemovePayment={
          can
            ? (v, p) => update(v, (row) => changeInvoicePayment(row, p, null, "remove"))
            : undefined
        }
        onSend={
          can
            ? async (token) => {
                if (invoice.issued?.token !== token) throw new Error("CONFLICT");
                if (!invoice.issued.recipient.email?.trim())
                  throw new Error("RECIPIENT_EMAIL_REQUIRED");
                await generatePdf();
                await update(invoice.version, (row) => {
                  if (row.issued?.token !== token) throw new Error("CONFLICT");
                  return { ...row, sentAt: new Date().toISOString() };
                });
                state.setNotice(
                  "Simulated email to " +
                    invoice.issued.recipient.email +
                    " with the issued PDF attached.",
                );
              }
            : undefined
        }
        onDelete={
          can
            ? async (_id, v) => {
                await update(v, () => null);
                await to(base);
              }
            : undefined
        }
      />
    </div>
  );
}
