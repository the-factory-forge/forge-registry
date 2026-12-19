# Status

Install `@forge/status` and import the components from `@/components/status`.
The [Status showroom](https://registry.the-corner.swiss/status) demonstrates each indicator in both themes.

| Component       | Use                                                                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `StatusBadge`   | A visible status label. Set `tone` to `neutral`, `pending`, `success`, `error` or `info`. Add `withDot` for the dotted table style.                                                              |
| `LoadingBadge`  | Pass a translated `label` for an in-progress operation. The gray spinner stays still when reduced motion is enabled.                                                                             |
| `ErrorBadge`    | Pass the failure message as children. Use `polite` for an existing failure displayed as status. Place any retry control beside the badge.                                                        |
| `RefreshButton` | Use for data refresh and reload. It shows pending and retry states in the button.                                                                                                                |
| `StatusCount`   | A neutral numeric badge beside a label. Pass the number as `count`, including zero.                                                                                                              |
| `StatusDot`     | A 6px progress indicator. Pass a translated `label` for a standalone dot. When a link supplies the status description or adjacent text names the state, omit `label` to keep the dot decorative. |
| `StatusToggle`  | A binary action with a stable accessible label. Pass `pressed` and `onPressedChange` and display the current state as its children.                                                              |

Hosts supply translated status text, counts and workflow rules. For a dot beside a
navigation label, expose the status description on the link and show it on hover
and keyboard focus with `IconTooltip`. Pass `className="-translate-y-1"` to a
count or dot in an inline flex row to raise it above the label's baseline.

For `RefreshButton`, supply a translated `label`, `loadingLabel` and `onRefresh`.
Pass `loading` for the duration of the read. On failure pass the translated
message as `error`. The button announces the message and shows `errorLabel`
(default **Error**) with a slashed refresh icon. Its accessible name also
identifies the action. Set `retryLabel` if the retry action has a different name.

Supply `onRetry` for a distinct recovery action. With only `onRetry`, the
button appears during loading and on failure. Without either callback, the
component shows a loading or error badge. Avoid repeating the same feedback
in the table or form.

Existing `@forge/status-toggle` installations can keep their import path.

## Status picker

Install `@forge/status-picker` to offer a choice of statuses in a table row or detail header.
Use it for choices such as project status or email verification.

```tsx
import { StatusPicker } from "@/components/status-picker";

<StatusPicker
  label="Project status"
  value={project.status}
  options={[
    { value: "open", label: "Open", tone: "neutral" },
    { value: "in-progress", label: "In progress", tone: "pending" },
    { value: "done", label: "Done", tone: "success" },
    { value: "canceled", label: "Canceled", tone: "error" },
  ]}
  onChange={canEdit ? saveStatus : undefined}
/>;
```

The host supplies the current value, translated labels and permitted choices. Omit
`onChange` for a read-only badge. Pass a state setter for a draft or return a
promise for a save. The picker disables choices while saving and keeps the menu
open on rejection so the user can retry. Set `errorMessage` to translate the
inline error and `successMessage` to show a confirmation toast.
