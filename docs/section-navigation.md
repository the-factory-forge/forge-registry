# Section navigation

`@forge/section-navigation` provides `sectionNavigationClass` and
`sectionNavigationLinkClass(active)` for underlined section links. [Tabs](./tabs.md) uses these
styles for both links and in-page panels. Customers,
Projects and Accounting pass their permitted sections, labels and destinations
to Tabs. Narrow rows scroll within the navigation container.

Use `tablePageClass` from `@forge/table-styles` for full directory/create/detail
page frames. It owns the common width and gutters; embedded lists keep their
parent's frame. Reuse these classes before adding another page wrapper.
