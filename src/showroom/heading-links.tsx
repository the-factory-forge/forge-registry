import { Toast } from "@base-ui/react/toast";
import { useLocation } from "@tanstack/react-router";
import { useEffect, type RefObject } from "react";

import { slugify } from "@/components/utils/public-identifier";

const secondaryContent = [
  "aside",
  "nav",
  "dialog",
  "[popover]",
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="log"]',
  '[contenteditable]:not([contenteditable="false"])',
  ".sr-only",
  ".blog-draft-preview",
  ".showroom-transient-content",
].join(",");

const interactive = "a[href],button,summary,input,select,textarea,[role=button]";
const messages = {
  en: {
    action: "Copy section link",
    copied: "Section link copied.",
    feedback: "copied",
    failed: "Couldn’t copy the link. Copy it from the address bar.",
  },
  fr: {
    action: "Copier le lien de la section",
    copied: "Lien de la section copié.",
    feedback: "copié",
    failed: "Impossible de copier le lien. Copiez-le depuis la barre d’adresse.",
  },
};

const generatedIds = new WeakMap<HTMLHeadingElement, string>();

function prepareHeadings(stage: HTMLElement, action: string, feedback: string) {
  let target: HTMLHeadingElement | undefined;
  const used = new Set<string>();
  for (const heading of stage.querySelectorAll("h2")) {
    if (heading.closest(secondaryContent) || heading.parentElement?.closest(interactive)) continue;
    const title = heading.textContent?.trim();
    if (!title) continue;
    const existing = heading.querySelector<HTMLAnchorElement>("a[data-section-anchor]");
    let id = existing?.id || heading.id;
    const generatedId = generatedIds.get(heading) === heading.id;
    if (!existing && (generatedId || !/^factory-[\p{L}\p{N}-]+$/u.test(id))) {
      const base = `factory-section-${slugify(title) || "heading"}`;
      id = base;
      let suffix = 1;
      while (used.has(id) || hasAuthoredId(id, heading)) id = `${base}-${++suffix}`;
      if (!heading.id || generatedId) {
        heading.id = id;
        generatedIds.set(heading, id);
      }
    }
    used.add(id);
    heading.dataset.showroomHeading = id;
    heading.dataset.copyLabel = feedback;
    if (location.hash === `#${encodeURIComponent(id)}` && heading.getClientRects().length)
      target = heading;
    if (existing) continue;

    // Overlay a native link without reparenting text or controls owned by React.
    let link = heading.querySelector<HTMLAnchorElement>(":scope > a[data-heading-link]");
    if (!link) {
      link = document.createElement("a");
      link.dataset.headingLink = "";
      heading.append(link);
    }
    if (heading.id !== id) link.id = id;
    else link.removeAttribute("id");
    link.setAttribute("href", `#${encodeURIComponent(id)}`);
    link.setAttribute("aria-labelledby", heading.id);
    link.setAttribute("aria-description", action);
    link.toggleAttribute(
      "data-beside-control",
      Array.from(heading.querySelectorAll(interactive)).some((control) => control !== link),
    );
  }
  return target;
}

function hasAuthoredId(id: string, heading: HTMLElement) {
  const other = document.getElementById(id);
  return (
    other &&
    other !== heading &&
    !(other instanceof HTMLHeadingElement && generatedIds.get(other) === id) &&
    !other.hasAttribute("data-heading-link")
  );
}

export function useShowroomHeadingLinks(ref: RefObject<HTMLElement | null>, layoutReady: boolean) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { add } = Toast.useToastManager();
  useEffect(() => {
    if (!layoutReady || !ref.current) return;
    const stage = ref.current;
    const labels = messages[pathname.split("/")[1] === "fr" ? "fr" : "en"];
    let restored: Element | null = null;
    let frame = 0;
    let active = true;
    let copiedHeading: HTMLHeadingElement | null = null;
    let copyTimeout: ReturnType<typeof setTimeout> | undefined;
    const announcement = document.createElement("span");
    announcement.className = "sr-only";
    announcement.setAttribute("role", "status");
    stage.append(announcement);

    function hideCopied() {
      clearTimeout(copyTimeout);
      copiedHeading?.removeAttribute("data-copied");
      copiedHeading = null;
      announcement.textContent = "";
    }

    function refresh() {
      const target = prepareHeadings(stage, labels.action, labels.feedback);
      if (target && target !== restored)
        target.scrollIntoView({ block: "start", behavior: "instant" });
      restored = target ?? null;
    }
    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        refresh();
      });
    }

    async function activate(event: MouseEvent | KeyboardEvent) {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const heading = target.closest<HTMLHeadingElement>("h2[data-showroom-heading]");
      if (!heading) return;
      const key = heading.dataset.showroomHeading!;
      const link = target.closest("a[data-heading-link], a[data-section-anchor]");
      if (event instanceof KeyboardEvent && (event.key !== "Enter" || target !== heading)) return;
      if (!link) {
        const control = target.closest(interactive);
        if (control && heading.contains(control)) return;
        event.preventDefault();
        event.stopPropagation();
        window.location.hash = encodeURIComponent(key);
        heading.scrollIntoView({ block: "start" });
      }
      const url = new URL(window.location.href);
      url.hash = encodeURIComponent(key);
      try {
        await navigator.clipboard.writeText(url.href);
        if (!active || !heading.isConnected) return;
        hideCopied();
        copiedHeading = heading;
        heading.setAttribute("data-copied", "");
        announcement.textContent = labels.copied;
        copyTimeout = setTimeout(hideCopied, 3000);
      } catch {
        if (!active) return;
        hideCopied();
        add({ type: "error", title: labels.failed });
      }
    }

    const observer = new MutationObserver((changes) => {
      if (
        changes.some(
          (change) =>
            (change.target instanceof Element
              ? change.target
              : change.target.parentElement
            )?.closest("h2") ||
            [...change.addedNodes, ...change.removedNodes].some(
              (node) => node instanceof Element && (node.matches("h2") || node.querySelector("h2")),
            ) ||
            (change.type === "attributes" &&
              change.target instanceof Element &&
              change.target.querySelector("h2")),
        )
      )
        schedule();
    });
    observer.observe(stage, {
      subtree: true,
      childList: true,
      characterData: true,
      attributeFilter: ["hidden", "open"],
    });
    stage.addEventListener("click", activate, true);
    stage.addEventListener("keydown", activate, true);
    window.addEventListener("hashchange", schedule);
    schedule();
    return () => {
      active = false;
      hideCopied();
      announcement.remove();
      observer.disconnect();
      cancelAnimationFrame(frame);
      stage.removeEventListener("click", activate, true);
      stage.removeEventListener("keydown", activate, true);
      window.removeEventListener("hashchange", schedule);
    };
  }, [add, pathname, ref, layoutReady]);
}
