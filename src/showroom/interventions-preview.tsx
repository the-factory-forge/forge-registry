import { useLayoutEffect, useRef, useState } from "react";

import { NativeSelect } from "@/components/native-select";
import {
  InterventionDetail,
  InterventionEditor,
  InterventionsList,
  interventionDraftSchema,
  interventionInvitation,
  reviseIntervention,
  type Intervention,
  type InterventionDraft,
  type InterventionDelivery,
} from "@/components/plugins/interventions";
import { TablePagination } from "@/components/table-pagination";
import { sortTableRows } from "@/components/utils/table-sort-state";
import { DirectoryStateControl } from "@/showroom/directory-state-control";
import {
  useShowroomQuery,
  useShowroomTablePage,
  useShowroomTableSort,
  useShowroomEditorGuard,
} from "@/showroom/routing";
import { ShowroomPreview } from "@/showroom/showroom-preview";

const project = { address: "12 Riverside Road, Lausanne" };
const createGuestId = () => crypto.randomUUID();
const people = [
  { id: "10000000-0000-4000-8000-000000000001", name: "Alex Martin", email: "alex@example.test" },
  {
    id: "10000000-0000-4000-8000-000000000002",
    name: "Camille Laurent",
    email: "camille@example.test",
  },
  { id: "10000000-0000-4000-8000-000000000003", name: "Sam Dubois", email: "sam@example.test" },
  ...Array.from({ length: 17 }, (_, i) => ({
    id: `10000000-0000-4000-8000-${String(i + 4).padStart(12, "0")}`,
    name: `Team member ${i + 4}`,
    email: `member${i + 4}@example.test`,
  })),
];
const initial: Intervention[] = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    revision: 1,
    title: "Technical visit · Riverside residence",
    location: project.address,
    siteContact: { name: "Robin Lee", phone: "+41 21 555 01 02", email: "robin@example.test" },
    startsAt: "2026-12-14T08:00:00.000Z",
    endsAt: "2026-12-14T10:00:00.000Z",
    participants: people.slice(0, 2),
    notes: "Check access and take measurements on site.",
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    revision: 1,
    title: "Follow-up · Park workshop",
    location: "8 Park Road, Sion",
    startsAt: "2026-12-15T13:00:00.000Z",
    endsAt: "2026-12-15T14:00:00.000Z",
    participants: [people[2]],
    notes: "",
  },
];
const fields = ["title", "startsAt", "location"] as const;
export function InterventionsPreview() {
  const guard = useShowroomEditorGuard(
    (a, b) => a.intervention !== b.intervention || a.edit !== b.edit,
  );
  const [records, setRecords] = useState(initial);
  const [deliveries, setDeliveries] = useState<Record<string, InterventionDelivery[]>>({});
  const current = useRef(records);
  useLayoutEffect(() => {
    current.current = records;
  }, [records]);
  const { query, update } = useShowroomQuery();
  const selected = typeof query.intervention === "string" ? query.intervention : undefined;

  const [mode, setMode] = useState("ready");
  const [fail, setFail] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [reviewId, setReviewId] = useState<string>();
  const [invitations, setInvitations] = useState(true);
  const [participants, setParticipants] = useState("few");
  const { search, setSearch, page, setPage } = useShowroomTablePage("interventions");
  const order = useShowroomTableSort("interventions", fields);
  const record = records.find((item) => item.id === selected);
  const back = () => update({ intervention: undefined, edit: undefined });
  const open = (id: string, review = false) => {
    setReviewId(review ? id : undefined);
    update({ intervention: id, edit: undefined });
  };
  const beforeAction = async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (fail) throw new Error("example_failure");
  };
  const save = async (draft: InterventionDraft, revision?: number) => {
    await beforeAction();
    const existing = current.current.find((item) => item.id === selected);
    const next = existing
      ? reviseIntervention(existing, draft, revision ?? 0)
      : { ...interventionDraftSchema.parse(draft), id: crypto.randomUUID(), revision: 1 };
    setRecords((items) =>
      existing ? items.map((item) => (item.id === next.id ? next : item)) : [...items, next],
    );
    return next;
  };
  const sampleDelivery = (saved: Intervention, status: InterventionDelivery["status"]) =>
    saved.participants.map((p) => ({
      participantId: p.id,
      email: p.email,
      revision: saved.revision,
      status,
    }));
  const rows = sortTableRows(
    mode === "empty"
      ? []
      : records.filter((item) =>
          [item.title, item.location, ...item.participants.map((p) => p.name)].some((value) =>
            value.toLowerCase().includes(search.toLowerCase()),
          ),
        ),
    order.sort ?? { field: "startsAt", direction: "asc" },
    (item, field) => item[field],
    (item) => item.id,
  );
  return (
    <ShowroomPreview
      notice="Local example. Data resets on reload; no email is sent."
      controls={
        <>
          <DirectoryStateControl value={mode} onChange={setMode} includeEmpty />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={readOnly}
              onChange={(e) => setReadOnly(e.target.checked)}
            />
            Read-only
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
            Simulate action failures
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={invitations}
              onChange={(e) => setInvitations(e.target.checked)}
            />
            Invitation connector
          </label>
          {record && invitations && (
            <label htmlFor="factory-interventions-delivery">
              Simulated email status
              <NativeSelect
                id="factory-interventions-delivery"
                value={deliveries[record.id]?.[0]?.status ?? "not-sent"}
                onChange={(e) =>
                  setDeliveries((value) => ({
                    ...value,
                    [record.id]: sampleDelivery(
                      record,
                      e.target.value as InterventionDelivery["status"],
                    ),
                  }))
                }
              >
                <option value="not-sent">Not sent</option>
                <option value="pending">Queued</option>
                <option value="sent">Sent</option>
                <option value="delivered">Delivered</option>
                <option value="failed">Failed</option>
              </NativeSelect>
            </label>
          )}
          <label htmlFor="factory-interventions-participant-count">
            Participant sample
            <NativeSelect
              id="factory-interventions-participant-count"
              value={participants}
              onChange={(e) => {
                const count = e.target.value;
                setParticipants(count);
                setRecords((items) =>
                  items.map((item) =>
                    item.id === initial[0].id
                      ? {
                          ...item,
                          revision: item.revision + 1,
                          participants: people.slice(0, count === "many" ? 20 : 2),
                        }
                      : item,
                  ),
                );
              }}
            >
              <option value="few">Small team</option>
              <option value="many">Large team (20)</option>
            </NativeSelect>
          </label>
        </>
      }
    >
      <div className="showroom-transient-content showroom-page" lang="en">
        {selected ? (
          selected === "new" && !readOnly ? (
            <InterventionEditor
              initialLocation={project.address}
              createGuestId={createGuestId}
              people={people}
              {...guard}
              onSaved={(next) => open(next.id)}
              onCreatedForReview={invitations ? (next) => open(next.id, true) : undefined}
              onBack={back}
              onSave={save}
            />
          ) : record ? (
            <InterventionDetail
              createGuestId={createGuestId}
              key={`${record.id}-${readOnly}`}
              intervention={record}
              initialInvitationReview={record.id === reviewId}
              people={people}
              {...guard}
              onBack={back}
              getInterventionUrl={(saved) =>
                typeof window === "undefined"
                  ? undefined
                  : new URL(`/interventions?intervention=${saved.id}`, window.location.origin).href
              }
              onSave={readOnly ? undefined : save}
              deliveries={
                invitations
                  ? (deliveries[record.id] ?? sampleDelivery(record, "not-sent"))
                  : undefined
              }
              labels={{
                sendInvitation: "Simulate sending",
                invitationSent: "Invitation simulated · no email sent",
              }}
              organizer={{ name: "Taylor Smith", email: "taylor@example.test" }}
              onInvite={
                !invitations || readOnly
                  ? undefined
                  : async (id, revision) => {
                      await beforeAction();
                      const saved = current.current.find((item) => item.id === id);
                      if (!saved || saved.revision !== revision)
                        throw new Error("intervention_conflict");
                      interventionInvitation(saved);
                      setDeliveries((value) => ({ ...value, [id]: sampleDelivery(saved, "sent") }));
                    }
              }
            />
          ) : (
            <p>Intervention not found.</p>
          )
        ) : (
          <InterventionsList
            interventions={
              mode === "loading" || mode === "error" ? [] : rows.slice((page - 1) * 10, page * 10)
            }
            loading={mode === "loading"}
            error={mode === "error"}
            onRetry={() => setMode("ready")}
            onCreate={readOnly ? undefined : () => open("new")}
            onOpen={(item) => open(item.id)}
            search={search}
            onSearchChange={setSearch}
            sort={order.sort}
            onSortChange={order.onSortChange}
            pagination={
              <TablePagination
                page={page}
                pageCount={Math.max(1, Math.ceil(rows.length / 10))}
                onPrevious={() => setPage(page - 1)}
                onNext={() => setPage(page + 1)}
                previousDisabled={page <= 1}
                nextDisabled={page * 10 >= rows.length}
              />
            }
          />
        )}
      </div>
    </ShowroomPreview>
  );
}
