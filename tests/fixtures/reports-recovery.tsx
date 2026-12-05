import { createRoot } from "react-dom/client";

import {
  applyReportChange,
  emptyReport,
  ReportWorkflow,
  type ReportWorkflowProps,
} from "@/components/plugins/reports";

const root = createRoot(document.body.appendChild(document.createElement("main")));
let records = [emptyReport(), emptyReport()];
let active = 0;
let access = false;
let load = true;
let settle: ((accepted: boolean) => void) | undefined;

function render() {
  const index = active;
  const onChange: ReportWorkflowProps["onChange"] = async (change, revision) => {
    const success = await new Promise<boolean>((resolve) => {
      settle = resolve;
    });
    settle = undefined;
    if (!success) throw new Error("Rejected write");
    const next = applyReportChange(records[index], change, revision);
    records = records.map((report, i) => (i === index ? next : report));
    render();
  };
  root.render(
    <ReportWorkflow
      scopeKey={String(index)}
      report={access ? records[index] : null}
      loading={load}
      canEdit={access}
      canApprove={false}
      onChange={onChange}
    />,
  );
}

export function show(index: number, permitted: boolean, loading: boolean) {
  active = index;
  access = permitted;
  load = loading;
  render();
}

export function finish(success: boolean) {
  if (!settle) throw new Error("No pending report change");
  settle(success);
}

render();
