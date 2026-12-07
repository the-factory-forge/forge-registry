"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { useShowroomHeadingLinks } from "@/showroom/heading-links";
import { PreviewControls } from "@/showroom/preview-controls";

const settingsBreakpoint = "(min-width: 40rem)";

function subscribeToSettingsBreakpoint(notify: () => void) {
  const media = window.matchMedia(settingsBreakpoint);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function ShowroomIntro({
  title,
  headingId,
  children,
}: {
  title: string;
  headingId?: string;
  children: ReactNode;
}) {
  return (
    <header className="mb-6 max-w-2xl">
      <h1
        id={headingId}
        className="text-2xl font-semibold tracking-tight text-balance text-foreground"
      >
        {title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-pretty text-muted-foreground">{children}</p>
    </header>
  );
}

/** Demos supply content and controls; this frame owns preview chrome and geometry. */
export function ShowroomPreview({
  children,
  controls,
  navigation,
  notice,
  width = "standard",
}: {
  children: ReactNode;
  controls?: ReactNode;
  navigation?: ReactNode;
  notice?: ReactNode;
  width?: "standard" | "narrow" | "full";
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [settingsOverride, setSettingsOverride] = useState<boolean>();
  const wideViewport = useSyncExternalStore(
    subscribeToSettingsBreakpoint,
    () => window.matchMedia(settingsBreakpoint).matches,
    () => undefined,
  );
  const ready = wideViewport !== undefined;
  // CSS applies the same viewport default while the server markup is on screen.
  const settingsOpen = settingsOverride ?? wideViewport;
  useShowroomHeadingLinks(stage, ready);
  // Full-page examples already supply their own main landmark.
  const Content = width === "full" ? "div" : "main";
  return (
    <div
      className="showroom-frame"
      data-width={width}
      data-has-controls={Boolean(controls || navigation)}
      data-controls-open={settingsOpen}
      data-preview-ready={ready}
    >
      {(controls || navigation) && (
        <PreviewControls
          open={settingsOpen}
          onToggle={() => setSettingsOverride(!settingsOpen)}
          navigation={navigation}
          notice={notice}
        >
          {controls}
        </PreviewControls>
      )}
      <Content
        ref={stage}
        id="factory-showroom-preview"
        tabIndex={-1}
        aria-label="Component preview"
        className="showroom-stage focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {children}
      </Content>
    </div>
  );
}
