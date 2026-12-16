# Workflow Steps

Install `@forge/workflow-steps` to guide people through a form they can revisit. Pass stable, unique step IDs, titles, optional statuses and content. The first step starts open. Each numbered circle and its status sit in a native summary. The summaries toggle independently, and collapsed content retains its local inputs.

```tsx
import { WorkflowSteps } from "@/components/workflow-steps";

<WorkflowSteps
  steps={[
    {
      id: "details",
      title: "Details",
      status: saved ? "Saved" : "Draft",
      content: (advance) => <DetailsForm onSaved={advance} />,
    },
    { id: "review", title: "Review", content: <Review /> },
  ]}
/>;
```

Call `advance()` after the current step succeeds. It closes the open panels, opens the next one and focuses its heading. Use `openStepIds` and `onOpenStepIdsChange` for controlled expansion. The host supplies each step's contents and eligibility rules.

Try the [Workflow Steps showroom](https://registry.the-corner.swiss/workflow-steps).
