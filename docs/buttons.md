# Buttons

Install `@forge/buttons` and import `Button`, `IconButton` or `buttonStyles` from
`@/components/buttons`. The [Buttons showroom](/buttons) demonstrates the variants
and lists button uses by source file.

Use `Button` for a visible label, including labels with a leading icon. It defaults
to an outline and `type="button"`. Set `type="submit"` for form submissions.
Choose `primary` for the main action, `secondary` for a transparent button whose
text turns primary on hover, `link` for a text action and `destructive` for removal.
In admin forms, use `primary` for Save and the default outline for Cancel.
Use `plain` when a calendar cell, status badge or other composite owns its shape.

Use `IconButton label={translatedName}` around a decorative icon. Its label
provides both the accessible name and the hover or keyboard tooltip. For a
control whose text appears at a breakpoint or in an expanded state, compose
`Button` with [IconTooltip](./icon-tooltip.md) and disable the hint while text is visible.

Use [RefreshButton](./status.md) for data refresh and reload. It shows a
spinning refresh icon while loading and a labeled retry button on failure.
Keep the Retry label on actions that repeat a failed write.

Install `@forge/split-button` when a primary action has related alternatives.
The main label runs the primary action and the adjacent chevron opens the menu.
Pass a translated `menuLabel` for the chevron and compose the menu with
`DropdownMenuItem`. Native button props such as `type`, `form` and `onClick`
apply to the primary segment. `disabled` disables both segments. Use
`menuFinalFocus` if closing the menu needs to focus a different element.
Try both actions in the [Buttons showroom](/buttons#factory-split-button-preview).

```tsx
import { DropdownMenuItem } from "@/components/dropdown-menu";
import { SplitButton } from "@/components/split-button";

<SplitButton
  type="submit"
  menuLabel="Publishing options"
  menu={<DropdownMenuItem onClick={saveDraft}>Save as draft</DropdownMenuItem>}
>
  Publish
</SplitButton>;
```

Install `@forge/dialog-close-button` for standard dialog headers. Place
`<DialogCloseButton label={labels.close} disabled={pending} />` beside the title
inside the Base UI dialog. Pass the dialog’s existing dismissal guard to `disabled`.

Apply `buttonStyles(variant, size)` to navigation links and library-owned
triggers. Keep navigation as links, and let dialogs, tabs and menus own their
keyboard behavior. Text and icon sizes are `default` and `icon`.

The catalog’s Actions button previews `ContentSidebarToggle`. Click it to reveal
the label and click again to return to the icon-only state. The transition
respects reduced motion. Install and wire it with the
[content sidebar layout](./content-sidebar-layout.md).
