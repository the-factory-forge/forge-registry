import { Toast } from "@base-ui/react/toast";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { Button } from "@/components/buttons";
import { ErrorBadge } from "@/components/status";
import { LivePreview } from "@/showroom/live-preview";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

function BackgroundActionExample({ fail }: { fail: boolean }) {
  const { add, update, close } = Toast.useToastManager();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="secondary"
      disabled={pending}
      onClick={async () => {
        if (pending) return;
        setPending(true);
        const id = add({
          title: "Background action",
          description: "Working…",
          type: "loading",
          timeout: 0,
          actionProps: { children: "Dismiss", disabled: true },
        });
        await new Promise((resolve) => setTimeout(resolve, 800));
        update(id, {
          description: fail ? "The action failed. Please try again." : "Completed",
          type: fail ? "error" : "success",
          timeout: fail ? 0 : 5000,
          actionProps: { children: "Dismiss", onClick: () => close(id) },
        });
        setPending(false);
      }}
    >
      Run background action
    </Button>
  );
}

function ActionToastExample() {
  const notify = useActionToast();
  const [pending, setPending] = useState(false);
  const [fail, setFail] = useState(false);
  const [error, setError] = useState(false);
  return (
    <ShowroomPreview
      width="narrow"
      controls={
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={fail}
            onChange={(event) => setFail(event.target.checked)}
          />
          Simulate action failures
        </label>
      }
    >
      <ShowroomIntro title="Action toast">
        Save repeatedly to stack confirmations. Hover, tap the stack or press F6 to expand it. Each
        confirmation closes after five seconds, pauses while hovered or focused, and can be
        dismissed with its Close button. Form errors stay beside the form. Background actions use
        the same toast, with their status on the left and actions on the right.
      </ShowroomIntro>
      <LivePreview title="Action toast" item="@forge/action-toast">
        <div className="min-w-0 space-y-6 p-4 sm:px-8">
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (pending) return;
              setPending(true);
              setError(false);
              await new Promise((resolve) => setTimeout(resolve, 400));
              setPending(false);
              if (fail) setError(true);
              else notify("Project updated.");
            }}
          >
            <Button variant="primary" type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
            {error && <ErrorBadge>The action failed. Please try again.</ErrorBadge>}
          </form>
          <BackgroundActionExample fail={fail} />
        </div>
      </LivePreview>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/action-toast")({
  head: ({ match }) =>
    showroomHead({
      title: "React action toast demo",
      description: "Try accessible success confirmations, dismissal and inline error recovery.",
      path: match.pathname,
      noIndex: match.status !== "success",
    }),
  component: () => (
    <ActionToastProvider>
      <ActionToastExample />
    </ActionToastProvider>
  ),
});
