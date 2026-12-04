import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";

import { Button } from "@/components/buttons";
import { CookieBanner, type ConsentState } from "@/components/cookie-banner";
import { LoadingBadge } from "@/components/loading-indicator";
import { ManageCookiesButton } from "@/components/manage-cookies-button";
import { ErrorBadge } from "@/components/status";
import { createConsentAnalytics } from "@/components/utils/consent-analytics";
import { LivePreview } from "@/showroom/live-preview";
import { showroomHead } from "@/showroom/seo";
import { ShowroomItemPreview } from "@/showroom/showroom-item-preview";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

function CookieBannerPage() {
  const [appliedConsent, setAppliedConsent] = useState<ConsentState | null>(null);
  const [showAnalytics, setShowAnalytics] = useState(true);
  const [showMarketing, setShowMarketing] = useState(true);

  const fail = useRef(false);
  const [attempts, setAttempts] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [eventResult, setEventResult] = useState("");
  // The factory stores loadScript; it reads the ref only after a consent event.
  // oxlint-disable-next-line react/refs
  const [analytics] = useState(() =>
    createConsentAnalytics({
      measurementId: "G-SHOWROOM",
      adsId: "AW-123456789",
      adsConversionLabel: "showroom",
      // Exercise the real consent controller without contacting a tracking provider.
      loadScript: async () => {
        setAttempts((count) => count + 1);
        await new Promise((resolve) => setTimeout(resolve, 400));
        if (fail.current) throw new Error("Preview load failure");
      },
    }),
  );
  function applyConsent(consent: ConsentState) {
    setAppliedConsent(consent);
    setLoadError(false);
    void analytics.updateConsent(consent).catch(() => setLoadError(true));
  }

  return (
    <ShowroomPreview
      width="narrow"
      controls={
        <>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={showAnalytics}
              onChange={(event) => setShowAnalytics(event.target.checked)}
            />
            Offer analytics cookies
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={showMarketing}
              onChange={(event) => setShowMarketing(event.target.checked)}
            />
            Offer marketing cookies
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              onChange={(event) => {
                fail.current = event.target.checked;
              }}
            />
            Simulate analytics loading failure
          </label>
        </>
      }
    >
      <ShowroomIntro title="Cookie banner">
        Change cookie preferences and inspect how consent controls analytics. Use the preview
        controls to test optional categories and loading failures.
      </ShowroomIntro>
      <div className="space-y-8">
        <LivePreview title="Cookie banner" item="@forge/cookie-banner">
          <div className="min-w-0 space-y-6 p-4 sm:px-8">
            <section className="rounded-xl border border-border p-6">
              <h2 className="text-lg font-semibold">Cookie preferences</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                The shared analytics loader follows your saved choices. This preview uses a local
                simulation and sends no requests to Google.
              </p>

              <div className="mt-4 text-sm text-muted-foreground">
                {appliedConsent ? (
                  <output aria-label="Applied cookie preferences">
                    Analytics: {appliedConsent.analytics ? "granted" : "denied"}; marketing:{" "}
                    {appliedConsent.marketing ? "granted" : "denied"}
                  </output>
                ) : (
                  <LoadingBadge label="Loading saved preferences…" />
                )}
              </div>
            </section>
            <section className="rounded-xl border border-border p-6">
              <h2 className="text-lg font-semibold">Consent-driven analytics</h2>
              <output className="mt-3 block text-sm" aria-label="Script load attempts">
                Script load attempts: {attempts}
              </output>
              {loadError && (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <ErrorBadge>The analytics script could not load.</ErrorBadge>
                  <Button
                    className="px-3 py-2"
                    onClick={() => {
                      if (appliedConsent) applyConsent(appliedConsent);
                    }}
                  >
                    Retry analytics loading
                  </Button>
                </div>
              )}
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  className="px-3 py-2"
                  onClick={() =>
                    setEventResult(
                      analytics.trackEvent("preview_click")
                        ? "Analytics event accepted."
                        : "Analytics event blocked.",
                    )
                  }
                >
                  Try analytics event
                </Button>
                <Button
                  className="px-3 py-2"
                  onClick={() =>
                    setEventResult(
                      analytics.trackAdsConversion("phone")
                        ? "Conversion accepted."
                        : "Conversion blocked.",
                    )
                  }
                >
                  Try conversion
                </Button>
              </div>
              <output className="mt-3 block text-sm" aria-label="Tracking result">
                {eventResult}
              </output>
            </section>

            <CookieBanner
              consentKey="forge-cookie-banner-preview"
              text="We use cookies to improve your experience and analyze site traffic."
              acceptSelectionLabel="Custom selection"
              cancelLabel="Cancel"
              confirmLabel="Confirm selection"
              showAnalytics={showAnalytics}
              showMarketing={showMarketing}
              onConsentChange={applyConsent}
              acceptAllLabel="Accept all"
              policyLabel="Privacy policy"
              privacyHref="#privacy"
            />
          </div>
        </LivePreview>
        <ShowroomItemPreview
          id="factory-manage-cookies"
          title="Manage cookies button"
          item="@forge/manage-cookies-button"
        >
          <div className="p-4 sm:px-8">
            <ManageCookiesButton
              label="Open cookie banner"
              className="rounded-lg border border-border px-4 py-2 font-semibold text-foreground hover:bg-muted hover:text-foreground"
            />
          </div>
        </ShowroomItemPreview>
      </div>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/cookie-banner")({
  head: ({ match }) =>
    showroomHead({
      title: "Cookie consent banner demo",
      description:
        "Preview a reusable React cookie banner with consent categories, saved preferences, analytics callbacks, and loading retries.",
      path: match.pathname,
      noIndex: match.status !== "success",
    }),
  component: CookieBannerPage,
});
