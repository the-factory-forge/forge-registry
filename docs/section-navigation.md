# Section navigation

`@forge/section-navigation` provides `sectionNavigationClass` and
`sectionNavigationLinkClass(active)` for underlined section links. Customers,
Projects and Accounting share this source. Hosts retain labels, links, routing
and `aria-current="page"`; narrow navigation scrolls within its container.

Use `tablePageClass` from `@forge/table-styles` for full directory/create/detail
page frames. It owns the common width and gutters; embedded lists keep their
parent's frame. Reuse these classes before adding another page wrapper.
