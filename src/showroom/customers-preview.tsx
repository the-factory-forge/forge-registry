"use client";

import { useNavigate } from "@tanstack/react-router";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import {
  CustomersPage,
  CustomerDetailPage,
  CustomerNewPage,
  type CustomerFormValues,
} from "@/components/plugins/customers";
import { CUSTOMER_SORT_FIELDS, customerStatuses } from "@/components/plugins/customers/types";
import { AccountingPreviewDirectory } from "@/showroom/accounting/accounting-preview";
import { usePluginsPreview } from "@/showroom/plugins-preview";
import { CustomerProjectsPreview } from "@/showroom/projects-preview";
import {
  useShowroomTablePage,
  useShowroomTableSort,
  useShowroomTableStatus,
} from "@/showroom/routing";
import { ShowroomLink as Link, useShowroomParams } from "@/showroom/routing";

const customerFields = CUSTOMER_SORT_FIELDS.filter((field) => field !== "sync");
export function CustomersPreview() {
  const state = usePluginsPreview();
  const statusFilter = useShowroomTableStatus("customers", customerStatuses);
  const order = useShowroomTableSort(
    "customers",
    state.showIntegration ? CUSTOMER_SORT_FIELDS : customerFields,
  );
  const params = useShowroomParams();
  const navigate = useNavigate();
  const { search, setSearch } = useShowroomTablePage("customers");
  const base = `/${params.locale}/customers`;
  const [customerId, tab] = params.segments ?? [];
  const { customers, setCustomers, beforeAction } = state;
  const onDelete = state.showActions
    ? async (id: string) => {
        await beforeAction();
        if ([...state.offers, ...state.invoices].some((o) => o.customerId === id)) {
          state.setNotice("This customer has accounting documents.");
          throw new Error("Customer owns accounting documents");
        }
        if (state.projects.some((project) => project.ownerId === id)) {
          state.setNotice(
            "Reassign or delete this customer's projects before deleting the customer.",
          );
          throw new Error("Customer owns projects");
        }
        setCustomers((current) => current.filter((customer) => customer.id !== id));

        if (customerId) await navigate({ href: base });
      }
    : undefined;

  const onSetVerified = state.showActions
    ? async (id: string, verified: boolean) => {
        await beforeAction();
        setCustomers((current) =>
          current.map((customer) =>
            customer.id === id ? { ...customer, emailVerified: verified } : customer,
          ),
        );
      }
    : undefined;

  if (customerId === "new")
    return (
      <CustomerNewPage
        className="showroom-page"
        linkComponent={Link}
        backHref={base}
        onCreate={async (values) => {
          await beforeAction();
          const id = crypto.randomUUID();
          setCustomers((current) => [...current, { ...values, id, emailVerified: false }]);

          await navigate({ href: `${base}/${id}` });
        }}
      />
    );

  if (customerId) {
    const customer = customers.find((entry) => entry.id === customerId);
    if (
      !customer ||
      (tab && tab !== "projects" && tab !== "accounting") ||
      (params.segments.length > 2 &&
        (tab !== "accounting" ||
          params.segments.length !== 3 ||
          !["offers", "invoices"].includes(params.segments[2])))
    )
      return (
        <PageBreadcrumb
          backLink={
            <BreadcrumbLink linkComponent={Link} href={base}>
              Back to customers
            </BreadcrumbLink>
          }
        >
          <h1 className="text-xl font-semibold">Customer page not found</h1>
        </PageBreadcrumb>
      );
    const detailAppearance = {
      className: "showroom-page",
      section:
        tab === "accounting"
          ? ("accounting" as const)
          : tab === "projects"
            ? ("projects" as const)
            : ("about" as const),
      backHref: base,
      sectionHrefs: {
        about: `${base}/${customerId}`,
        projects: `${base}/${customerId}/projects`,
        accounting: `${base}/${customerId}/accounting`,
      },
      linkComponent: Link,
    };
    if (state.directoryState === "loading")
      return <CustomerDetailPage {...detailAppearance} customer={null} />;
    return (
      <CustomerDetailPage
        {...detailAppearance}
        customer={customer}
        onDelete={onDelete}
        onSetVerified={onSetVerified}
        onSave={async (values: CustomerFormValues) => {
          await beforeAction();
          setCustomers((current) =>
            current.map((entry) => (entry.id === customerId ? { ...entry, ...values } : entry)),
          );
        }}
        accountingContent={
          <AccountingPreviewDirectory
            customerId={customerId}
            section={params.segments[2] === "invoices" ? "invoices" : "offers"}
          />
        }
        projectsContent={
          state.showProjects ? (
            <CustomerProjectsPreview customerId={customerId} />
          ) : state.showIntegration ? (
            <p>Host projects content</p>
          ) : undefined
        }
      />
    );
  }

  const query = search.trim().toLowerCase();
  return (
    <CustomersPage
      {...order}
      {...statusFilter}
      className="showroom-page"
      customers={customers.filter((customer) =>
        [customer.name, customer.companyName, customer.email].some((value) =>
          value?.toLowerCase().includes(query),
        ),
      )}
      search={search}
      onSearchChange={setSearch}
      loading={state.directoryState === "loading"}
      error={state.directoryState === "error" ? "Unable to load customers. Try again." : undefined}
      createHref={`${base}/new`}
      getCustomerHref={(customer, section) =>
        `${base}/${customer.id}${section === "about" ? "" : `/${section}`}`
      }
      linkComponent={Link}
      onDelete={onDelete}
      onSetVerified={onSetVerified}
      onImpersonate={
        state.showActions
          ? async (id) => {
              await beforeAction();
              state.setNotice(
                `Impersonation callback received for ${customers.find((customer) => customer.id === id)?.name}. No session was changed.`,
              );
            }
          : undefined
      }
      syncColumn={
        state.showIntegration
          ? { label: "Host sync", render: () => "Not connected", sortValue: () => "Not connected" }
          : undefined
      }
      toolbar={
        state.showIntegration ? (
          <span className="text-sm text-muted-foreground">Host toolbar</span>
        ) : undefined
      }
    />
  );
}
