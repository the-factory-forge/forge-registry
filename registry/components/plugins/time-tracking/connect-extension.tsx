"use client";
import { useState } from "react";

import { Button } from "@/components/buttons";
import {
  requestExtensionConnection,
  storeExtensionId,
  type ExtensionRuntime,
} from "@/components/plugins/time-tracking/browser-extension";
import { extensionLabels } from "@/components/plugins/time-tracking/labels";

export function ConnectTimeTrackingExtension({
  labels,
}: {
  labels?: Partial<typeof extensionLabels>;
}) {
  const [status, setStatus] = useState<"idle" | "pending" | "unavailable">("idle");
  const l = { ...extensionLabels, ...labels };
  async function connect() {
    setStatus("pending");
    const { chrome } = window as Window & { chrome?: { runtime?: ExtensionRuntime } };
    const confirmation = await requestExtensionConnection(chrome?.runtime);
    if (!confirmation) {
      setStatus("unavailable");
      return;
    }
    setStatus("idle");
    window.location.assign(confirmation);
  }
  return (
    <div className="text-end">
      <Button disabled={status === "pending"} onClick={() => void connect()}>
        {l.connectExtension}
      </Button>
      <output className="block text-sm text-muted-foreground">
        {status === "pending" && l.openingExtension}
        {status === "unavailable" && (
          <>
            {l.extensionUnavailable}{" "}
            <a
              className="text-primary underline"
              href={`https://chromewebstore.google.com/detail/${storeExtensionId}`}
            >
              {l.extensionStore}
            </a>
          </>
        )}
      </output>
    </div>
  );
}
