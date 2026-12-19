# Native select

Install with `shadcn add @forge/native-select`. The item declares Lucide and
`@forge/cn`; it requires the host's existing semantic theme and Tailwind setup.

`NativeSelect` and `NativeSelectProps` wrap a native HTML select. Standard select
props, including children, refs, labels, form attributes, validation, values and
change handlers, pass through to the control. Apply existing field presentation
with `className`; the wrapper fills its container and can shrink on narrow screens.

Single-choice controls use a decorative 16px chevron inset 12px from the inline
end. A 40px end padding leaves room between selected text and the arrow. Positioning
follows the host's text direction. Disabled fields dim the arrow; forced-colors
mode restores the native indicator. Multiple selections and visible listboxes
retain native presentation without the decorative arrow.

The [showroom example](https://registry.the-corner.swiss/native-select) demonstrates
selection, long labels and disabled fields. The homepage lists it under Component.
Employees, Projects, Drive, Blogs, Menus and Reservations use the same item;
refresh their source installs to receive it. Existing deployed sites need their
own reviewed installation and deployment.

## Searchable picker dialog

Use `@forge/picker-dialog` for complex choices. Inside a Base UI `Dialog.Root`,
render `PickerDialog` with a title and close label. Pass `PickerList` the available
options with an ID, name and optional detail. The list searches both text fields.
The caller can apply a choice immediately or keep a `selectedId` for confirmation.
Typing a new search clears a pending selection through `onSelect(null)`.

See **Add participant** in [Interventions](https://registry.the-corner.swiss/interventions?intervention=new)
and **Category** in [Menus](https://registry.the-corner.swiss/en/admin/menus).
