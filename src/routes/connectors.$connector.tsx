import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";

import { BexioContactLinkCard, BexioSyncAllButton } from "@/components/connectors/customers-bexio";
import { ProjectDrive, projectDriveScope } from "@/components/connectors/projects-drive";
import { CustomerDetailPage } from "@/components/plugins/customers";
import { ProjectDetailPage, type Project } from "@/components/plugins/projects";
import { ErrorBadge } from "@/components/status";
import { OffersPreview } from "@/showroom/accounting/offers-preview";
import { SwissQrPreview } from "@/showroom/accounting/swiss-qr-preview";
import { createCustomersBexioMock } from "@/showroom/customers-bexio-mock";
import { createDriveMock } from "@/showroom/drive/drive-mock";
import {
  documentsSearch,
  ProjectDocumentsPreview,
} from "@/showroom/drive/project-documents-preview";
import {
  DriveTranscriptionPreview,
  useDriveTranscriptionPreview,
} from "@/showroom/drive/transcription-preview";
import { PluginPreviewFrame, PluginsPreviewProvider } from "@/showroom/plugins-preview";
import { ShowroomLink } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { SettingsPreview } from "@/showroom/settings-preview";
import { ShowroomPreview } from "@/showroom/showroom-preview";
import { SupportsGithubPreview } from "@/showroom/supports/supports-github-preview";
const connectors = {
  "accounting-settings": {
    title: "Accounting–Settings",
    description: "Verify the issuer and payment details.",
    adapters: [],
  },
  "drive-transcription": {
    title: "Drive–Transcription",
    description: "Listen to Drive audio, transcribe on demand and correct its saved text.",
    adapters: [],
  },
  "accounting-swiss-qr": {
    title: "Accounting–Swiss QR",
    description: "Append a validated Swiss payment sheet to an issued CHF invoice.",
    adapters: [],
  },
  "accounting-products": {
    title: "Accounting–Products",
    description: "Add catalog products to priced offers and invoices.",
    adapters: [],
  },
  "accounting-mailing": {
    title: "Accounting–Mailing",
    description: "Send the current customer document with its issued PDF attached.",
    adapters: [],
  },
  "supports-github": {
    title: "Supports–GitHub",
    description: "Synchronize staff support discussions with private GitHub issues.",
    adapters: [],
  },
  "customers-bexio": {
    title: "Customers–Bexio",
    description:
      "Link customers to Bexio, sync saved changes automatically, or import contacts in bulk.",
    adapters: [
      "BexioCredentialProvider — server-side access token",
      "BexioBulkContactClient — Bexio contact and relationship API",
      "createBexioCustomerProvisioner — transactional account creation and retry",
      "ForgeCustomerAdapter / ForgeCustomerImportAdapter — authorized customer reads and atomic updates",
      "createBexioContactLinkStore — durable links with database-enforced person uniqueness",
      "BexioHostAdapter — permissions and serialized writes",
    ],
  },
  "projects-drive": {
    title: "Projects–Drive",
    description:
      "Attach files and audio notes to a project, preview photos and manage its Drive space.",
    adapters: [
      "DriveClient — authenticated file operations",
      "Host scope resolver — project existence and permissions",
      "Host route adapter — folder URLs and navigation",
      "Host rename callback — project name updates",
    ],
  },
};
export const Route = createFileRoute("/connectors/$connector")({
  beforeLoad: ({ params }) => {
    if (!Object.hasOwn(connectors, params.connector)) throw notFound();
  },
  validateSearch: documentsSearch.extend({
    person: z.string().max(200).optional().catch(undefined),
    company: z.string().max(200).optional().catch(undefined),
    section: z.enum(["about", "details", "files"]).optional().catch(undefined),
  }),
  head: ({ match, params }) =>
    showroomHead({
      title: `${connectors[params.connector as keyof typeof connectors]?.title ?? "Connector"} demo`,
      description:
        connectors[params.connector as keyof typeof connectors]?.description ??
        "Explore Forge connectors with mock data.",
      path: match.pathname,
    }),
  component: ConnectorRoute,
});
function ConnectorRoute() {
  const { connector } = Route.useParams();
  if (connector === "accounting-settings") return <SettingsPreview billing />;
  if (connector === "accounting-products" || connector === "accounting-mailing")
    return (
      <PluginsPreviewProvider>
        <PluginPreviewFrame>
          <OffersPreview example={connector === "accounting-products" ? "products" : "mailing"} />
        </PluginPreviewFrame>
      </PluginsPreviewProvider>
    );
  if (connector === "drive-transcription") return <DriveTranscriptionPreview />;
  if (connector === "accounting-swiss-qr") return <SwissQrPreview />;
  if (connector === "supports-github") return <SupportsGithubPreview />;
  return <ConnectorExample key={connector} connector={connector as keyof typeof connectors} />;
}
function ConnectorExample({ connector }: { connector: keyof typeof connectors }) {
  const metadata = connectors[connector];
  const query = Route.useSearch();
  const navigate = Route.useNavigate();
  const base = `/connectors/${connector}`;
  const [fail, setFail] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [bexio] = useState(createCustomersBexioMock);
  const [drive] = useState(createDriveMock);
  const [, refresh] = useState(0);
  const [bexioRevision, setBexioRevision] = useState(0);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [project, setProject] = useState<Project>({
    id: "portal",
    name: "Customer portal",
    ownerId: "acme",
    status: "done",
    description: "Shared documents for the customer portal.",
  });
  useEffect(() => () => drive.dispose(), [drive]);
  bexio.configure({ fail, readOnly });
  const driveClient = useMemo(
    () =>
      drive.client(
        [
          {
            scope: projectDriveScope(project),
            name: project.name,
            capabilities: {
              upload: !readOnly,
              createFolder: !readOnly,
              rename: !readOnly,
              delete: !readOnly,
              download: true,
              restore: !readOnly,
            },
          },
        ],
        fail,
        "ready",
      ),
    [drive, project, readOnly, fail],
  );
  const renderFileContent = useDriveTranscriptionPreview({ driveClient, readOnly, fail });
  return (
    <ShowroomPreview
      controls={
        <div className="space-y-4">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={fail}
              onChange={(event) => setFail(event.target.checked)}
            />
            Simulate action failures
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={readOnly}
              onChange={(event) => setReadOnly(event.target.checked)}
            />
            Read-only connection
          </label>
          <details>
            <summary className="cursor-pointer font-medium">Adapters and installation</summary>
            <div className="mt-3 space-y-4">
              <p className="font-mono text-xs break-words">
                pnpm dlx shadcn add @forge/{connector}
              </p>
              <ul className="space-y-3">
                {metadata.adapters.map((adapter) => (
                  <li key={adapter}>{adapter}</li>
                ))}
              </ul>
              {connector === "customers-bexio" && (
                <p>
                  Install @forge/customers-bexio-server for the guarded Bexio service. This preview
                  uses in-memory adapters.
                </p>
              )}
              <a
                className="underline underline-offset-4"
                href={`https://github.com/the-factory-forge/forge-registry/blob/main/docs/${connector}.md`}
              >
                Host setup guide
              </a>
            </div>
          </details>
        </div>
      }
    >
      {connector !== "projects-drive" && (
        <p className="mb-6 text-sm text-muted-foreground">{metadata.description}</p>
      )}
      {connector === "customers-bexio" ? (
        <CustomerDetailPage
          customer={{ ...bexio.customer }}
          section={query.section === "about" ? "about" : "sync"}
          backHref="/?category=Connector"
          sectionHrefs={{
            about: `${base}?section=about`,
            projects: "/en/customers/acme/projects",
            sync: base,
          }}
          linkComponent={ShowroomLink}
          onSave={async (values) => {
            if (readOnly) throw new Error("Read-only customer");
            Object.assign(bexio.customer, values);
            refresh((value) => value + 1);
            setSyncWarning(await bexio.syncSavedCustomer());
          }}
          syncContent={
            <div className="space-y-8">
              <BexioContactLinkCard
                key={bexioRevision}
                customerId={bexio.customer.id}
                actions={bexio.actions}
                canWrite={!readOnly}
                search={{ person: query.person ?? "", company: query.company ?? "" }}
                onSearchChange={(type, value) => {
                  void navigate({
                    search: (previous) => ({ ...previous, [type]: value || undefined }),
                    hash: true,
                    resetScroll: false,
                  });
                }}
                onChanged={() => {
                  setSyncWarning(null);
                  refresh((value) => value + 1);
                }}
              />
              <BexioSyncAllButton
                syncAll={bexio.directoryActions.syncAllContacts}
                canWrite={!readOnly}
                onSynced={() => {
                  setSyncWarning(null);
                  setBexioRevision((value) => value + 1);
                  refresh((value) => value + 1);
                }}
              />
            </div>
          }
        />
      ) : (
        <ProjectDetailPage
          project={project}
          section={query.section === "details" ? "details" : "drive"}
          sectionHrefs={{ details: `${base}?section=details`, drive: base }}
          linkComponent={ShowroomLink}
          onSave={async (values) => {
            if (readOnly || fail) throw new Error("Simulated host failure");
            setProject((previous) => ({ ...previous, ...values }));
          }}
          driveContent={
            query.section === "files" ? (
              <ProjectDrive
                project={project}
                client={driveClient}
                transferUpload={drive.transfer}
                parentId={query.folder}
                getFolderHref={(id) =>
                  `${base}?section=files${id ? `&folder=${encodeURIComponent(id)}` : ""}`
                }
                linkComponent={ShowroomLink}
                onRenameSpace={
                  readOnly
                    ? undefined
                    : async (name) => {
                        if (fail) throw new Error("Simulated host failure");
                        setProject((previous) => ({ ...previous, name }));
                      }
                }
              />
            ) : (
              <ProjectDocumentsPreview
                project={project}
                client={driveClient}
                transferUpload={drive.transfer}
                baseHref={base}
                manageHref={`${base}?section=files`}
                renderFileContent={renderFileContent}
              />
            )
          }
        />
      )}
      {connector === "customers-bexio" && (
        <div className="mt-4 min-h-6 text-sm" aria-live="polite">
          {syncWarning && <ErrorBadge>{syncWarning}</ErrorBadge>}
        </div>
      )}
    </ShowroomPreview>
  );
}
