import { getRouteApi } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { BackArrow, backLinkClass, PageBreadcrumb } from "@/components/back-link";
import { Button } from "@/components/buttons";
import { createAgentConversationsOperation } from "@/components/connectors/agents-conversations/server";
import { AgentDrivePicker } from "@/components/connectors/agents-drive";
import { LoadingBadge, LoadingSkeleton } from "@/components/loading-indicator";
import { AgentsPage } from "@/components/plugins/agents";
import { ErrorBadge } from "@/components/status";
import { createAgentsMock } from "@/showroom/agents/agents-mock";
import { McpDemoSettings } from "@/showroom/agents/mcp-demo-settings";
import { PluginWebMcp } from "@/showroom/plugin-webmcp";
import { ShowroomPreview } from "@/showroom/showroom-preview";

const agentsRoute = getRouteApi("/$locale/agents");

export function AgentsPreview() {
  const search = agentsRoute.useSearch();
  const navigate = agentsRoute.useNavigate();
  const { locale } = agentsRoute.useParams();
  const [mock] = useState(() => createAgentsMock(`/${locale}/agents`));
  const [fail, setFail] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [revision, setRevision] = useState(0);
  mock.configure({ fail, readOnly });
  const operation = createAgentConversationsOperation<undefined>({
    authorizeOperation: async () => true,
    client: () => mock.client,
    authorize: async () => true,
  });
  for (const tool of operation.tools)
    if (tool.kind === "write") tool.authorize = async () => !readOnly;
  return (
    <>
      <PluginWebMcp
        operations={[operation]}
        revision={`${readOnly}`}
        context={{
          plugin: "agents",
          operationId: search.operation,
          conversationId: search.conversation,
        }}
        onChange={() => setRevision((value) => value + 1)}
      />
      <ShowroomPreview
        controls={
          <div className="space-y-4 text-sm">
            <p>
              This uses a deterministic mock, sample records and browser-session storage. No model
              or live plugin is connected.
            </p>
            <p>
              Try “list” for a read, or enter a new name to review a proposed change. Conversations
              and attachments survive reload in this browser session.
            </p>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={fail}
                onChange={(event) => setFail(event.target.checked)}
              />
              Simulate failure
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={readOnly}
                onChange={(event) => setReadOnly(event.target.checked)}
              />
              Read-only tools
            </label>
            <p>
              Production hosts supply the authenticated runtime, PostgreSQL store and private
              attachment storage. Install only the plugin connectors the website needs.
            </p>
          </div>
        }
      >
        {search.record ? (
          <SampleRecord
            key={search.record}
            mock={mock}
            id={search.record}
            onClose={() =>
              void navigate({
                search: (current) => ({ ...current, record: undefined }),
                resetScroll: false,
              })
            }
          />
        ) : (
          <AgentsPage
            className="h-[calc(100dvh-8rem)]"
            refreshVersion={revision}
            drivePicker={({ onPick }) => <AgentDrivePicker client={mock.drive} onPick={onPick} />}
            client={mock.client}
            settings={readOnly ? undefined : mock.settings}
            connectionSettings={<McpDemoSettings simulated={!import.meta.env.DEV} />}
            labels={{
              settingsDescription:
                "One shared AI connection serves all employees in your intranet. Try this demo with the API key “demo”, then load and save a sample model. No AI provider is contacted.",
              keyHelp: "",
              settingsError:
                "Demo request failed. Use the sample key “demo” and turn off “Simulate failure”, then retry. Saved settings are unchanged.",
              settingsSaved:
                "Demo settings saved. The next sample response will show the selected model.",
            }}
            operationId={search.operation ?? null}
            conversationId={search.conversation ?? null}
            onSelectionChange={({ operationId, conversationId }) => {
              void navigate({
                search: (current) => ({
                  ...current,
                  operation: operationId ?? undefined,
                  conversation: conversationId ?? undefined,
                  record: undefined,
                }),
                resetScroll: false,
              });
            }}
          />
        )}
      </ShowroomPreview>
    </>
  );
}

function SampleRecord({
  mock,
  id,
  onClose,
}: {
  mock: ReturnType<typeof createAgentsMock>;
  id: string;
  onClose: () => void;
}) {
  const [record, setRecord] = useState<Awaited<ReturnType<typeof mock.record>>>();
  useEffect(() => {
    let disposed = false;
    void mock.record(id).then((value) => {
      if (!disposed) setRecord(value);
    });
    return () => {
      disposed = true;
    };
  }, [mock, id]);
  return (
    <section aria-label="Sample record" className="space-y-6">
      <PageBreadcrumb
        backLink={
          <Button variant="plain" onClick={onClose} className={backLinkClass}>
            <BackArrow />
            Back to chat
          </Button>
        }
      >
        <h1 className="text-2xl font-semibold">Sample record</h1>
      </PageBreadcrumb>
      <div className="space-y-2">
        {record === undefined && <LoadingSkeleton className="h-5 w-40" />}
        <p className="text-sm text-muted-foreground">{record?.operation}</p>
        <p className="text-lg break-words">
          {record === undefined ? (
            <LoadingBadge label="Loading…" />
          ) : (
            (record?.name ?? <ErrorBadge>This sample record is unavailable.</ErrorBadge>)
          )}
        </p>
      </div>
    </section>
  );
}
