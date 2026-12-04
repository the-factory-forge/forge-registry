# Tabs

Install `@forge/tabs` to navigate between a record’s sections. Each item has a
stable value, a translated label and a URL. Pass the current route’s section as
`value`. Supply a client-side router adapter through `linkComponent` and keep
`Tabs` mounted across selections to slide the underline between links. It follows
the new link’s width over 200 ms and snaps into place with reduced motion.

```tsx
import { Tabs } from "@/components/tabs";

<Tabs
  label="Project sections"
  linkComponent={RouterLink}
  value={section}
  items={[
    { value: "overview", label: "Overview", href: projectHref },
    { value: "visits", label: "Visits", href: visitsHref, indicator: { count: 0 } },
    {
      value: "report",
      label: "Report",
      href: reportHref,
      indicator: { tone: "neutral", label: "Not started" },
    },
    { value: "documents", label: "Documents", href: documentsHref, disabled: true },
  ]}
/>;
```

Pass only permitted sections. Set `disabled: true` to show an unavailable section.
It is skipped during keyboard navigation. Omit the indicator while its value is unknown.
A count of zero stays visible. A status dot exposes its description to assistive
technology and shows it on hover and keyboard focus.

Try the [Tabs showroom](https://registry.the-corner.swiss/tabs).
