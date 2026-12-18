import { useNavigate, useSearch, useLocation } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { createSupportsAgentOperation } from "@/components/connectors/agents-supports/server";
import { SupportGithubSendButton } from "@/components/connectors/supports-github";
import { IntranetShell } from "@/components/layouts/intranet-shell";
import {
  SUPPORT_DEFAULT_SORT,
  SupportCreateDialog,
  supportsLabels,
  SupportDetailPage,
  SupportsPage,
  type SupportDetail,
  type SupportPage,
} from "@/components/plugins/supports";
import { pluginIcons } from "@/components/utils/plugin-icons";
import { DirectoryStateControl } from "@/showroom/directory-state-control";
import { PluginWebMcp } from "@/showroom/plugin-webmcp";
import { ShowroomLink, useShowroomParams } from "@/showroom/routing";
import { ShowroomPreview } from "@/showroom/showroom-preview";
import { createSupportsMock } from "@/showroom/supports/supports-mock";

export function SupportsPreview() {
  const [creating, setCreating] = useState(false);
  const [mock] = useState(createSupportsMock);
  const { locale, segments } = useShowroomParams();
  const id = segments[0];
  const base = `/${locale}/intranet/supports`;
  const navigate = useNavigate({ from: "/$locale/intranet/supports/$" });
  const location = useLocation();
  const query = useSearch({ from: "/_supports/$locale/intranet_/supports/$" });
  const search = query.search ?? "";
  const status = query.status;
  const page = Number(query.page ?? 1);
  const urlSort = useMemo(
    () =>
      query.sort && query.direction ? { field: query.sort, direction: query.direction } : undefined,
    [query.sort, query.direction],
  );
  const sort = urlSort ?? SUPPORT_DEFAULT_SORT;
  const [list, setList] = useState<SupportPage>({ items: [], total: 0 });
  const [detail, setDetail] = useState<SupportDetail>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [mode, setMode] = useState("ready");
  const [fail, setFail] = useState(false);
  const [delay, setDelay] = useState(false);
  const generation = useRef(0);
  const load = useCallback(
    async (cursor?: string, signal?: AbortSignal) => {
      const current = ++generation.current;
      await Promise.resolve();
      if (signal?.aborted) return;
      setLoading(true);
      setError(false);
      try {
        if (mode === "loading") return;
        if (mode === "error" || segments.length > 1) throw new Error("Unavailable");
        if (id) {
          const result = await mock.client.get(id, cursor);
          if (current === generation.current && !signal?.aborted)
            setDetail((previous) => ({
              ...result,
              activity:
                cursor && previous?.ticket.id === id
                  ? [...previous.activity, ...result.activity]
                  : result.activity,
            }));
        } else {
          const result =
            mode === "empty"
              ? { items: [], total: 0 }
              : await mock.client.list({ search, status, page, sort });
          if (current === generation.current && !signal?.aborted) setList(result);
        }
      } catch {
        if (current === generation.current && !signal?.aborted) setError(true);
      } finally {
        if (current === generation.current && !signal?.aborted && mode !== "loading")
          setLoading(false);
      }
    },
    [mock, id, search, status, page, sort, mode, segments.length],
  );
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(undefined, controller.signal));
    return () => controller.abort();
  }, [load]);
  useEffect(() => () => mock.dispose(), [mock]);
  async function refresh(source: "entry" | "manual") {
    if (source === "entry") return load();
    const current = generation.current;
    setRetrying(true);
    try {
      await mock.retryPending();
      if (current === generation.current) await load();
    } catch {
      if (current === generation.current) setError(true);
    } finally {
      setRetrying(false);
    }
  }
  function pendingBadge(ticketId: string) {
    if (!mock.pendingTicketIds.has(ticketId)) return undefined;
    return (
      <SupportGithubSendButton
        badge
        failed
        canWrite={!loading && !retrying}
        ticketId={ticketId}
        client={mock.github}
        action="retry"
        onChanged={() => void load()}
      />
    );
  }
  const listState = `${location.searchStr}${location.hash ? `#${location.hash}` : ""}`;
  const backHref = `${base}${listState}`;
  return (
    <>
      <PluginWebMcp
        operations={[
          createSupportsAgentOperation<undefined>({
            client: () => mock.client,
            authorize: async () => true,
          }),
        ]}
        context={{ plugin: "supports", recordId: id, search, status, page }}
        onChange={() => load()}
      />
      <ShowroomPreview
        width="full"
        controls={
          <>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={fail}
                onChange={(event) => {
                  mock.setFailures(event.target.checked);
                  setFail(event.target.checked);
                }}
              />
              Simulate action failures
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={delay}
                onChange={(event) => {
                  mock.setDelay(event.target.checked);
                  setDelay(event.target.checked);
                }}
              />
              Delay actions
            </label>
            <DirectoryStateControl
              label="List state"
              value={mode}
              onChange={setMode}
              includeEmpty
            />
          </>
        }
      >
        <IntranetShell
          brand={{ name: "Example workspace", href: `/${locale}/intranet` }}
          user={{ name: "Alex Morgan", email: "alex@example.com" }}
          profileHref={`/${locale}/account`}
          onSignOut={async () => {}}
          pathname={location.pathname}
          linkComponent={ShowroomLink}
          groups={[
            {
              id: "workspace",
              items: [
                {
                  id: "profile",
                  label: "Profile settings",
                  href: `/${locale}/account`,
                  icon: <pluginIcons.auth />,
                },
                {
                  id: "employees",
                  label: "Employees",
                  href: `/${locale}/employees`,
                  icon: <pluginIcons.employees />,
                },
              ],
            },
          ]}
          footerItems={[
            {
              id: "supports",
              label: "Support",
              href: base,
              icon: <pluginIcons.supports />,
              action: {
                label: supportsLabels.createTitle,
                icon: <PlusIcon aria-hidden="true" />,
                onClick: () => setCreating(true),
              },
            },
          ]}
          showTopbar={false}
          contentClassName="showroom-inset pt-0!"
        >
          {id ? (
            mode === "loading" || (detail?.ticket.id !== id && !error) ? (
              <SupportDetailPage ticket={null} backHref={backHref} linkComponent={ShowroomLink} />
            ) : detail?.ticket.id === id ? (
              <SupportDetailPage
                client={mock.client}
                ticket={detail.ticket}
                statusBadge={pendingBadge(detail.ticket.id)}
                activity={detail.activity}
                backHref={backHref}
                linkComponent={ShowroomLink}
                onChanged={() => void load()}
                onLoadMore={detail.nextCursor ? () => void load(detail.nextCursor) : undefined}
                loading={loading}
                error={error}
              />
            ) : (
              <div role="alert">
                <PageBreadcrumb
                  backLink={
                    <BreadcrumbLink linkComponent={ShowroomLink} href={backHref}>
                      Back to support
                    </BreadcrumbLink>
                  }
                >
                  <h1 className="text-xl font-semibold">Ticket not found</h1>
                </PageBreadcrumb>
                <p>Demo tickets reset on reload.</p>
              </div>
            )
          ) : (
            <SupportsPage
              client={mock.client}
              tickets={mode === "empty" || mode === "loading" ? [] : list.items}
              total={mode === "empty" ? 0 : list.total}
              search={search}
              page={page}
              status={status}
              renderStatus={pendingBadge}
              onStatusChange={(value) =>
                void navigate({
                  search: (previous) => ({ ...previous, status: value, page: undefined }),
                  resetScroll: false,
                  hash: true,
                })
              }
              sort={urlSort}
              onSortChange={(next, source) =>
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    sort: next.field,
                    direction: next.direction,
                    page: source === "restore" ? previous.page : undefined,
                  }),
                  resetScroll: false,
                  hash: true,
                  replace: source === "restore",
                })
              }
              onSearchChange={(value) =>
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    search: value || undefined,
                    page: undefined,
                  }),
                  replace: true,
                  resetScroll: false,
                  hash: true,
                })
              }
              onPageChange={(value) =>
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    page: value === 1 ? undefined : String(value),
                  }),
                  resetScroll: false,
                  hash: true,
                })
              }
              onChanged={() => void load()}
              getTicketHref={(ticket) => `${base}/${ticket.id}${listState}`}
              onCreate={() => setCreating(true)}
              linkComponent={ShowroomLink}
              loading={loading || retrying}
              error={error}
              onRefresh={(source) => void refresh(source)}
            />
          )}
        </IntranetShell>
        <SupportCreateDialog
          client={mock.client}
          panel={{ open: creating, onOpenChange: setCreating }}
          onCreated={(ticket) =>
            void navigate({
              to: "/$locale/intranet/supports/$",
              params: { locale, _splat: ticket.id },
              search: true,
              hash: true,
            })
          }
        />
      </ShowroomPreview>
    </>
  );
}
