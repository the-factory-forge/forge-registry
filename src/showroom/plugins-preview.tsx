"use client";
import { useLocation } from "@tanstack/react-router";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  useCallback,
  type ReactNode,
} from "react";

import { Button } from "@/components/buttons";
import {
  newInvoiceInput,
  invoiceInputSchema,
  type Invoice,
  type InvoiceInput,
} from "@/components/plugins/accounting/invoices/model";
import type { Offer, OfferInput } from "@/components/plugins/accounting/offers/model";
import type { Customer } from "@/components/plugins/customers";
import {
  DriveError,
  type DriveScope,
  type DriveBrowserView,
  type DriveSpace,
} from "@/components/plugins/drive";
import type { Project } from "@/components/plugins/projects";
import { sampleOffers, showroomOfferSender } from "@/showroom/accounting/offers-samples";
import { directoryAgentOperations } from "@/showroom/directory-agent-operations";
import { DirectoryStateControl } from "@/showroom/directory-state-control";
import { createDriveMock } from "@/showroom/drive/drive-mock";
import { PluginWebMcp } from "@/showroom/plugin-webmcp";
import { ShowroomLink as Link, useShowroomParams } from "@/showroom/routing";
import { ShowroomPreview } from "@/showroom/showroom-preview";

const initialCustomers: Customer[] = [
  {
    id: "acme",
    name: "Alex Morgan",
    email: "alex@example.com",
    emailVerified: false,
    companyName: "Acme Studio",
    phoneNumber: "+41 79 123 45 67",
    street: "Rue du Rhône 10",
    city: "1204 Geneva",
    addressComplement: "Second floor",
  },
  { id: "sam", name: "Sam Rivera", email: "sam@example.com", emailVerified: true },
];

function usePreviewState() {
  const { locale } = useShowroomParams();
  const [driveMock] = useState(createDriveMock);
  useEffect(() => () => driveMock.dispose(), [driveMock]);
  const [showDrive, setShowDrive] = useState(true);
  const [customers, setCustomers] = useState(initialCustomers);
  const [offers, setOffers] = useState(() => sampleOffers(initialCustomers));
  const currentOffers = useRef(offers);
  const nextOfferNumber = useRef(Math.max(0, ...offers.map((o) => o.number)) + 1);
  const [invoices, setInvoices] = useState<Invoice[]>(() => {
    const content = {
      ...newInvoiceInput("2026-11-11"),
      title: "Website delivery",
      lines: [
        {
          description: "Website delivery",
          unit: "project",
          quantityMilli: 1000,
          priceMinor: 69000,
          discountBps: 0,
          taxBps: 810,
        },
      ],
    };
    return [
      {
        id: "delivery",
        number: 1,
        customerId: "acme",
        currency: "CHF",
        version: 1,
        sourceOfferId: null,
        content,
        issued: {
          ...showroomOfferSender,
          content,
          number: 1,
          currency: "CHF",
          locale: "en-CH",
          issuedAt: "2026-11-11T10:00:00Z",
          token: "delivery-issued",
          recipient: initialCustomers[0],
        },
        payments: [{ id: "deposit", amountMinor: 20000, date: "2026-11-12" }],
        sentAt: null,
      },
    ];
  });
  const currentInvoices = useRef(invoices);
  const nextInvoiceNumber = useRef(2);
  function replaceInvoices(next: Invoice[]) {
    currentInvoices.current = next;
    setInvoices(next);
  }
  function addInvoice(
    customerId: string,
    content: InvoiceInput,
    currency = "CHF",
    sourceOfferId: string | null = null,
  ) {
    const record: Invoice = {
      id: crypto.randomUUID(),
      number: nextInvoiceNumber.current++,
      currency,
      customerId,
      sourceOfferId,
      content: invoiceInputSchema.parse(content),
      payments: [],
      issued: null,
      version: 1,
      sentAt: null,
    };
    replaceInvoices([...currentInvoices.current, record]);
    return record;
  }
  function convertOffer(id: string, today: string) {
    const offer = currentOffers.current.find((o) => o.id === id);
    if (!offer) throw new Error("NOT_FOUND");
    return (
      currentInvoices.current.find((i) => i.sourceOfferId === id) ??
      addInvoice(offer.customerId, newInvoiceInput(today, offer), offer.currency, id)
    );
  }
  function updateInvoice(
    id: string,
    version: number,
    change: (invoice: Invoice) => Invoice | null,
  ) {
    const invoice = currentInvoices.current.find((i) => i.id === id);
    if (!invoice || invoice.version !== version) throw new Error("CONFLICT");
    const next = change(invoice);
    replaceInvoices(
      currentInvoices.current.flatMap((i) => (i.id === id ? (next ? [next] : []) : [i])),
    );
  }
  function replaceOffers(next: Offer[]) {
    currentOffers.current = next;
    setOffers(next);
  }
  function updateOffer(id: string, version: number, change: (offer: Offer) => Offer | null) {
    const current = currentOffers.current.find((o) => o.id === id);
    if (!current || current.version !== version) throw new Error("CONFLICT");
    const next = change(current);
    if (!next)
      replaceInvoices(
        currentInvoices.current.map((i) =>
          i.sourceOfferId === id ? { ...i, sourceOfferId: null } : i,
        ),
      );
    replaceOffers(currentOffers.current.flatMap((o) => (o.id === id ? (next ? [next] : []) : [o])));
  }
  function addOffer(id: string, customerId: string, draft: OfferInput) {
    replaceOffers([
      ...currentOffers.current,
      {
        id,
        customerId,
        draft,
        number: nextOfferNumber.current++,
        currency: "CHF",
        issued: null,
        version: 1,
        status: "draft",
        sentAt: null,
      },
    ]);
  }
  const [projects, setProjects] = useState<Project[]>([
    {
      id: "website",
      name: "Studio website",
      ownerId: "acme",
      status: "requested",
      description: "A new website for Acme Studio.",
      assigneeId: "jordan",
    },
    {
      id: "portal",
      name: "Customer portal",
      ownerId: "acme",
      status: "production",
    },
  ]);
  const [showProjects, setShowProjects] = useState(true);
  const [failActions, setFailActions] = useState(false);
  const [showActions, setShowActions] = useState(true);
  const [showIntegration, setShowIntegration] = useState(false);
  const [directoryState, setDirectoryState] = useState("ready");
  const [notice, setNotice] = useState("");
  const driveView = useRef<DriveBrowserView | undefined>(undefined);
  const onDriveViewChange = useCallback((view: DriveBrowserView | undefined) => {
    driveView.current = view;
  }, []);
  const [agentRevision, setAgentRevision] = useState(0);
  const driveClient = useMemo(() => {
    const writable = {
      upload: true,
      createFolder: true,
      rename: true,
      delete: true,
      download: true,
      restore: true,
    };
    const readOnly = {
      upload: false,
      createFolder: false,
      rename: false,
      delete: false,
      download: true,
    };
    const spaces: DriveSpace[] = [
      ...projects.map((project) => {
        const customer = customers.find((customer) => customer.id === project.ownerId);
        return {
          scope: { type: "project", id: project.id },
          name: project.name,
          href: `/${locale}/projects/${project.id}`,
          owner: customer
            ? { name: customer.companyName || customer.name, image: customer.image }
            : undefined,
          capabilities: writable,
        };
      }),
      {
        scope: { type: "workspace", id: "handbook" },
        name: "Team handbook",
        capabilities: readOnly,
      },
    ];
    return driveMock.client(spaces, failActions, directoryState);
  }, [projects, customers, locale, driveMock, failActions, directoryState]);
  async function beforeAction() {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (failActions) throw new Error("Simulated host failure");
  }
  return {
    invoices,
    addInvoice,
    convertOffer,
    updateInvoice,
    offers,
    addOffer,
    updateOffer,
    driveMock,
    driveClient,
    onDriveViewChange,
    getDriveView: () => driveView.current,
    agentRevision,
    setAgentRevision,
    showDrive,
    setShowDrive,
    projects,
    setProjects,
    showProjects,
    setShowProjects,
    customers,
    setCustomers,
    failActions,
    setFailActions,
    showActions,
    setShowActions,
    showIntegration,
    setShowIntegration,
    directoryState,
    setDirectoryState,
    notice,
    setNotice,
    beforeAction,
    async renameDriveSpace(scope: DriveScope, name: string) {
      await beforeAction();
      if (scope.type !== "project" || !projects.some((project) => project.id === scope.id))
        throw new DriveError("FORBIDDEN");
      setProjects((current) =>
        current.map((project) => (project.id === scope.id ? { ...project, name } : project)),
      );
    },
  };
}

const PreviewContext = createContext<ReturnType<typeof usePreviewState> | null>(null);

export function usePluginsPreview() {
  const state = useContext(PreviewContext);
  if (!state) throw new Error("Missing plugins preview provider");
  return state;
}

export const previewAssignees = [
  { id: "jordan", name: "Jordan Lee", email: "jordan@example.com" },
  { id: "taylor", name: "Taylor Casey", email: "taylor@example.com" },
];

export function PluginsPreviewProvider({ children }: { children: ReactNode }) {
  const path = useLocation({ select: (location) => location.pathname });
  const plugin = path.split("/")[2];
  const state = usePreviewState();
  const { locale, segments } = useShowroomParams();
  return (
    <PreviewContext.Provider value={state}>
      <PluginWebMcp
        operations={directoryAgentOperations(state)}
        revision={`${state.showActions}:${state.showDrive}`}
        context={() => ({
          plugin,
          recordId: path.split("/")[3],
          drive: state.getDriveView(),
        })}
        onChange={() => state.setAgentRevision((value) => value + 1)}
      />
      <ShowroomPreview
        navigation={
          <>
            <Link href={`/${locale}/customers`} className="underline">
              Customer directory
            </Link>
            <div>
              <h3 id="factory-preview-accounting-heading" className="font-semibold">
                Accounting
              </h3>
              <ul
                aria-labelledby="factory-preview-accounting-heading"
                className="mt-2 grid gap-2 ps-4"
              >
                <li>
                  <Link
                    href={`/${locale}/accounting/offers`}
                    aria-current={plugin === "accounting" && !segments.length ? "page" : undefined}
                  >
                    Offers
                  </Link>
                </li>
                <li>
                  <Link href={`/${locale}/accounting/invoices`}>Invoices</Link>
                </li>
              </ul>
            </div>
            <Link href={`/${locale}/projects`} className="underline">
              Project directory
            </Link>
            <Link href={`/${locale}/drive`} className="underline">
              Drive directory
            </Link>
          </>
        }
        controls={
          <>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={state.showDrive}
                onChange={(event) => state.setShowDrive(event.target.checked)}
              />
              Drive integration
            </label>
            <Button
              variant="link"
              className="underline"
              onClick={() => {
                state.driveMock.failUpload();
                state.setNotice("The next upload will fail once; retry will succeed.");
              }}
            >
              Fail next upload
            </Button>
            <Button
              variant="link"
              className="underline"
              onClick={() => {
                state.driveMock.failDeletion();
                state.setNotice("The next deletion will pause; retry will finish it.");
              }}
            >
              Interrupt next deletion
            </Button>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={state.showProjects}
                onChange={(event) => state.setShowProjects(event.target.checked)}
              />
              Projects integration
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={state.failActions}
                onChange={(event) => state.setFailActions(event.target.checked)}
              />
              Simulate action failures
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={state.showActions}
                onChange={(event) => state.setShowActions(event.target.checked)}
              />
              Account actions
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={state.showIntegration}
                onChange={(event) => state.setShowIntegration(event.target.checked)}
              />
              Host integration example
            </label>
            <DirectoryStateControl
              value={state.directoryState}
              onChange={state.setDirectoryState}
            />
          </>
        }
      >
        {state.notice && <output className="mb-4 block text-sm">{state.notice}</output>}
        {children}
      </ShowroomPreview>
    </PreviewContext.Provider>
  );
}
