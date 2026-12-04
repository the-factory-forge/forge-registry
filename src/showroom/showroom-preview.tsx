"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { usePanelPreference, viewPreferenceKey } from "@/components/utils/view-preference";
import { useShowroomHeadingLinks } from "@/showroom/heading-links";
import { PreviewControls } from "@/showroom/preview-controls";

const subscribeReady = () => () => {};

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
  const initialSettingsOpen = useSyncExternalStore(
    subscribeReady,
    () => window.matchMedia("(min-width: 40rem)").matches,
    () => null,
  );
  const [initialDefault, setInitialDefault] = useState<boolean | null>(null);
  if (initialDefault === null && initialSettingsOpen !== null) {
    setInitialDefault(initialSettingsOpen);
  }
  // Keep this visit’s initial layout while the reviewer resizes the preview.
  const [settingsOpen, setSettingsOpen] = usePanelPreference(
    viewPreferenceKey("showroom", "preview", "settings"),
    initialDefault ?? true,
  );
  const ready = useSyncExternalStore(
    subscribeReady,
    () => true,
    () => false,
  );
  useShowroomHeadingLinks(stage, initialDefault !== null);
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
          onToggle={() => setSettingsOpen(!settingsOpen)}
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
