import { createFileRoute } from "@tanstack/react-router";
import { FileTextIcon, HomeIcon, PlusIcon, TagsIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import type { IntranetNavGroup } from "@/components/intranet-sidebar";
import { IntranetShell } from "@/components/layouts/intranet-shell";
import { SupportCreateDialog, supportsLabels } from "@/components/plugins/supports";
import { pluginIcons } from "@/components/utils/plugin-icons";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";
import { createSupportsMock } from "@/showroom/supports/supports-mock";

import { version } from "../../package.json";

function intranetGroups(locale: string): IntranetNavGroup[] {
  return [
    {
      id: "workspace",
      label: "Workspace",
      items: [
        { id: "overview", label: "Overview", href: "#overview", icon: <HomeIcon /> },
        {
          id: "documents",
          label: "Documents",
          href: "#documents",
          icon: <FileTextIcon />,
          items: [
            { id: "handbook", label: "Handbook", href: "#documents/handbook" },
            { id: "policies", label: "Policies", href: "#documents/policies" },
          ],
        },
        {
          id: "drive",
          label: "Drive",
          href: "#drive",
          icon: <pluginIcons.drive />,
          badge: (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-status-pending px-2 py-0.5 text-xs font-medium text-status-pending-foreground">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />3
              <span className="sr-only"> unreviewed changes</span>
            </span>
          ),
        },
        { id: "calendar", label: "Calendar", href: "/calendar", icon: <pluginIcons.calendar /> },
        {
          id: "time-tracking",
          label: "Time tracking",
          href: `/${locale}/time/tracking`,
          icon: <pluginIcons.timeTracking />,
          items: [
            { id: "dashboard", label: "Team overview", href: `/${locale}/time/dashboard` },
            { id: "vacations", label: "Vacations", href: `/${locale}/time/vacations` },
            {
              id: "public-holidays",
              label: "Public holidays",
              href: `/${locale}/time/public-holidays`,
            },
          ],
        },
      ],
    },
    {
      id: "business",
      label: "Business",
      items: [
        {
          id: "customers",
          label: "Customers",
          href: `/${locale}/customers`,
          icon: <pluginIcons.customers />,
        },
        {
          id: "projects",
          label: "Projects",
          href: `/${locale}/projects`,
          icon: <pluginIcons.projects />,
        },
        {
          id: "interventions",
          label: "Interventions",
          href: "/interventions",
          icon: <pluginIcons.interventions />,
        },
        {
          id: "accounting",
          label: "Accounting",
          href: `/${locale}/accounting/offers`,
          icon: <pluginIcons.accounting />,
          items: [
            { id: "offers", label: "Offers", href: `/${locale}/accounting/offers` },
            { id: "invoices", label: "Invoices", href: `/${locale}/accounting/invoices` },
          ],
        },
        {
          id: "reservations",
          label: "Reservations",
          href: `/${locale}/admin/reservations`,
          icon: <pluginIcons.reservations />,
          items: [
            {
              id: "reservation-settings",
              label: "Reservation settings",
              href: `/${locale}/admin/reservations/settings`,
            },
          ],
        },
      ],
    },
    {
      id: "website",
      label: "Website",
      items: [
        {
          id: "blogs",
          label: "Blogs",
          href: `/${locale}/admin/blogs`,
          icon: <pluginIcons.blogs />,
        },
        {
          id: "menus",
          label: "Menus",
          href: `/${locale}/admin/menus`,
          icon: <pluginIcons.menus />,
          items: [
            {
              id: "menu-labels",
              label: "Allergens and preferences",
              href: `/${locale}/admin/menus/labels`,
            },
          ],
        },
        {
          id: "products",
          label: "Products",
          href: `/${locale}/admin/products`,
          icon: <pluginIcons.products />,
        },
      ],
    },
    {
      id: "administration",
      label: "Administration",
      items: [
        {
          id: "employees",
          label: "Employees",
          href: `/${locale}/employees`,
          icon: <pluginIcons.employees />,
        },
        { id: "auth", label: "Auth", href: `/${locale}/account`, icon: <pluginIcons.auth /> },
        { id: "categories", label: "Categories", href: "/categories", icon: <TagsIcon /> },
        { id: "mailing", label: "Mailing", href: "/mailing", icon: <pluginIcons.mailing /> },
      ],
    },
  ];
}

function subscribePath(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function IntranetExample() {
  const { locale } = Route.useParams();
  const pathname = useSyncExternalStore(
    subscribePath,
    () => window.location.hash || "#overview",
    () => "#overview",
  );
  const [showTopbar, setShowTopbar] = useState(true);
  const [showBanner, setShowBanner] = useState(true);
  const [customTopbar, setCustomTopbar] = useState(false);
  const [support] = useState(createSupportsMock);
  useEffect(() => () => support.dispose(), [support]);
  const [creating, setCreating] = useState(false);
  const [signedOut, setSignedOut] = useState(false);

  return (
    <ShowroomPreview
      width="full"
      controls={
        <>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showTopbar}
              onChange={(event) => setShowTopbar(event.target.checked)}
            />
            Show the topbar
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showBanner}
              onChange={(event) => setShowBanner(event.target.checked)}
            />
            Show the announcement banner
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={customTopbar}
              onChange={(event) => setCustomTopbar(event.target.checked)}
            />
            Use a custom topbar
          </label>
        </>
      }
    >
      <IntranetShell
        brand={{ name: "Acme workspace", href: "#overview" }}
        user={{ name: "Alex Morgan", email: "alex@example.com" }}
        groups={intranetGroups(locale)}
        footerItems={[
          { id: "settings", label: "Settings", href: "/settings", icon: <pluginIcons.settings /> },
          {
            id: "agents",
            label: "Agents",
            href: `/${locale}/agents`,
            icon: <pluginIcons.agents />,
          },
          {
            id: "supports",
            label: "Support",
            href: `/${locale}/intranet/supports`,
            icon: <pluginIcons.supports />,
            action: {
              label: supportsLabels.createTitle,
              icon: <PlusIcon aria-hidden="true" />,
              onClick: () => setCreating(true),
            },
          },
        ]}
        labels={{ footerNavigation: "Agents and Support" }}
        pathname={pathname}
        profileHref="#profile"
        version={`v${version}`}
        showTopbar={showTopbar}
        topbar={<span className="text-sm font-medium">Team workspace</span>}
        renderTopbar={
          customTopbar
            ? (toggle) => (
                <nav
                  aria-label="Workspace toolbar"
                  className="showroom-sticky z-30 flex h-12 items-center gap-3 border-b border-border bg-background backdrop-blur-sm supports-backdrop-filter:bg-background/80 print:hidden"
                >
                  {toggle}
                  <span className="font-semibold">Customer portal</span>
                  <a href="#help" className="ml-auto text-sm underline">
                    Help
                  </a>
                </nav>
              )
            : undefined
        }
        controls={<span className="text-xs text-muted-foreground">Demo account</span>}
        banner={
          showBanner && (
            <p className="border-b border-border px-4 py-2 text-sm">
              Welcome to your team&apos;s intranet.
            </p>
          )
        }
        onSignOut={() => {
          setSignedOut(true);
          return Promise.resolve();
        }}
        contentClassName="showroom-inset space-y-6"
      >
        <ShowroomIntro title="Intranet shell">
          A shared workspace layout with customer branding, navigation, a user profile, and room for
          your own page content.
        </ShowroomIntro>
        <section
          aria-label="Preview status"
          className="space-y-4 rounded-xl border border-border p-5"
        >
          <p className="text-sm text-muted-foreground">
            Current destination: <code>{pathname}</code>
          </p>
          <p className="text-sm text-muted-foreground">Drive shows 3 sample unreviewed changes.</p>
          {signedOut && <output className="block text-sm">The demo session has ended.</output>}
        </section>
        <p className="text-sm text-muted-foreground">
          The navigation toggle stays available when you hide the topbar. Use Ctrl/Cmd+B or try the
          layout on a smaller screen to open the mobile drawer.
        </p>
      </IntranetShell>
      <SupportCreateDialog
        client={support.client}
        panel={{ open: creating, onOpenChange: setCreating }}
      />
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/$locale/intranet")({
  head: ({ match }) =>
    showroomHead({
      title: "React intranet layout demo",
      description:
        "Explore a complete React workspace layout with a responsive sidebar, topbar, announcement banner, and configurable content area.",
      path: match.pathname,
      noIndex: match.status !== "success",
    }),
  component: IntranetExample,
});
