import { useState } from "react";
import { createRoot } from "react-dom/client";

import { EmployeeEditPage } from "@/components/plugins/employees/employee-edit-page";
import type { Employee } from "@/components/plugins/employees/schema";

import "../../src/styles/globals.css";

const employee: Employee = {
  id: "employee",
  name: "Sam Rivera",
  email: "sam@example.test",
  role: "employee",
  emailVerified: true,
  websitePublished: false,
};

function Fixture() {
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState("admin");
  return (
    <main className="space-y-6 p-4 sm:p-8">
      <div className="flex flex-wrap gap-3">
        <button
          onClick={() => {
            setLoaded(true);
            setLoading(false);
          }}
        >
          Finish loading
        </button>
        <button onClick={() => setLoading(true)}>Refresh data</button>
        <button onClick={() => setRole("employee")}>Remove access</button>
      </div>
      <EmployeeEditPage
        employee={loaded ? employee : undefined}
        loading={loading}
        currentUserId="admin"
        currentUserRole={role}
        backHref="#directory"
        onUpdate={async () => {
          throw new Error("Loading must not submit");
        }}
        timeContent={
          <section className="space-y-4 rounded-2xl border border-border p-6">
            <h2>Time entries</h2>
            <a href="#timesheet">Timesheet</a>
          </section>
        }
      />
    </main>
  );
}

createRoot(document.getElementById("factory-test-root")!).render(<Fixture />);
