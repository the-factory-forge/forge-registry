import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import {
  ProjectTimeDeleteButton,
  type ProjectTimeChoice,
  type ProjectTimeDeletionClient,
} from "@/components/connectors/projects-time-tracking";
import { CustomersPage, type Customer } from "@/components/plugins/customers";
import { CustomerForm } from "@/components/plugins/customers/customer-form";
import { customerLabels } from "@/components/plugins/customers/labels";
import {
  ProjectsList,
  type Project,
  type ProjectDeleteControlProps,
} from "@/components/plugins/projects";
import { projectLabels } from "@/components/plugins/projects/labels";
import { ProjectForm } from "@/components/plugins/projects/project-form";

import "../../src/styles/globals.css";

const initial = [
  {
    id: "alpha",
    name: "Alpha",
    email: "alpha@example.test",
    emailVerified: false,
    ownerId: "owner",
    status: "draft" as const,
  },
  {
    id: "beta",
    name: "Beta",
    email: "beta@example.test",
    emailVerified: false,
    ownerId: "owner",
    status: "draft" as const,
  },
];
const calls: string[] = [];
let count = 1;
const timeCalls: (ProjectTimeChoice | undefined)[] = [];
let finishRead: () => void;
const initialRead = new Promise<void>((resolve) => {
  finishRead = resolve;
});
const timeClient: ProjectTimeDeletionClient = {
  async details() {
    await initialRead;
    return { count, canManage: true, targets: [{ id: "beta", name: "Beta" }] };
  },
  async remove(_, choice) {
    timeCalls.push(choice);
    if (timeCalls.length === 1 && choice?.action === "transfer") {
      count = 2;
      return "changed";
    }
    return "deleted";
  },
};
let resolveRequest: () => void;
let rejectRequest: () => void;
const onDelete = (id: string) => {
  calls.push(id);
  return new Promise<void>((resolve, reject) => {
    resolveRequest = resolve;
    rejectRequest = () => reject(new Error("Rejected deletion"));
  });
};
function DeleteProjectWithTime(control: ProjectDeleteControlProps) {
  return <ProjectTimeDeleteButton {...control} client={timeClient} />;
}
declare global {
  interface Window {
    projectTimeTest: { calls: typeof timeCalls; finishRead: () => void };
    deletionTest: {
      calls: string[];
      rename: (id: string, name: string) => void;
      remove: (id: string) => void;
      changeView: () => void;
      revoke: () => void;
      resolve: () => void;
      reject: () => void;
    };
  }
}
const kind = new URLSearchParams(location.search).get("kind") ?? "customers";

function Fixture() {
  const [items, setItems] = useState<(Customer & Project)[]>(initial);
  const [search, setSearch] = useState("");
  const [allowed, setAllowed] = useState(true);
  useEffect(() => {
    window.projectTimeTest = { calls: timeCalls, finishRead };
    window.deletionTest = {
      calls,
      rename: (id, name) =>
        setItems((rows) => rows.map((row) => (row.id === id ? { ...row, name } : row))),
      remove: (id) => setItems((rows) => rows.filter((row) => row.id !== id)),
      changeView: () => setSearch("another view"),
      revoke: () => setAllowed(false),
      resolve: () => resolveRequest(),
      reject: () => rejectRequest(),
    };
  }, []);
  const deletion = allowed ? onDelete : undefined;
  return (
    <main>
      {kind === "customers" ? (
        <CustomersPage
          customers={items}
          search={search}
          onSearchChange={setSearch}
          createHref="#"
          getCustomerHref={() => "#"}
          onDelete={deletion}
        />
      ) : kind === "projects" || kind === "project-time" ? (
        <ProjectsList
          projects={items}
          customers={[]}
          search={search}
          onSearchChange={setSearch}
          getProjectHref={() => "#"}
          onDelete={deletion}
          deleteControl={kind === "project-time" ? DeleteProjectWithTime : undefined}
        />
      ) : kind === "customer-form" ? (
        <CustomerForm
          customer={items[0]}
          labels={customerLabels}
          onSubmit={async () => {}}
          onDelete={deletion}
        />
      ) : (
        <ProjectForm
          project={items[0]}
          labels={projectLabels}
          onSubmit={async () => {}}
          onDelete={deletion}
        />
      )}
    </main>
  );
}
createRoot(document.getElementById("factory-deletion-fixture")!).render(<Fixture />);
