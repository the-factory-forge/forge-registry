"use client";
import { useEffect, useState } from "react";

import { Button } from "@/components/buttons";
import {
  isExtensionConnected,
  requestExtensionConnection,
  storeExtensionId,
  type ExtensionRuntime,
} from "@/components/plugins/time-tracking/browser-extension";
import { extensionLabels } from "@/components/plugins/time-tracking/labels";

// Bundle the extension favicon so installed trackers need no host asset.
const cornerIcon =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAARGVYSWZNTQAqAAAACAABh2kABAAAAAEAAAAaAAAAAAADoAEAAwAAAAEAAQAAoAIABAAAAAEAAAAgoAMABAAAAAEAAAAgAAAAAKyGYvMAAAHJaVRYdFhNTDpjb20uYWRvYmUueG1wAAAAAAA8eDp4bXBtZXRhIHhtbG5zOng9ImFkb2JlOm5zOm1ldGEvIiB4OnhtcHRrPSJYTVAgQ29yZSA2LjAuMCI+CiAgIDxyZGY6UkRGIHhtbG5zOnJkZj0iaHR0cDovL3d3dy53My5vcmcvMTk5OS8wMi8yMi1yZGYtc3ludGF4LW5zIyI+CiAgICAgIDxyZGY6RGVzY3JpcHRpb24gcmRmOmFib3V0PSIiCiAgICAgICAgICAgIHhtbG5zOmV4aWY9Imh0dHA6Ly9ucy5hZG9iZS5jb20vZXhpZi8xLjAvIj4KICAgICAgICAgPGV4aWY6Q29sb3JTcGFjZT4xPC9leGlmOkNvbG9yU3BhY2U+CiAgICAgICAgIDxleGlmOlBpeGVsWERpbWVuc2lvbj45NjwvZXhpZjpQaXhlbFhEaW1lbnNpb24+CiAgICAgICAgIDxleGlmOlBpeGVsWURpbWVuc2lvbj45NjwvZXhpZjpQaXhlbFlEaW1lbnNpb24+CiAgICAgIDwvcmRmOkRlc2NyaXB0aW9uPgogICA8L3JkZjpSREY+CjwveDp4bXBtZXRhPgomMvFNAAACbUlEQVRYCe1XO6saURA+aqImSLT0gUXQUkEs/AGicBtbQZDkD9gI+QliZSdYCtqkS2VhL+oP0E4sRBEVNaKQxsdkZuPuPeo+w92b4mZg9szOnDPft+e5h7G3LhauA96j/REVOJ8ZJmH+Qj1S8nf0uEoGywrqaxD4hjg/CJcn8AnfP5PzFYSwBLGKBpYXzjbblLB4AmaDyub/T+Cf9wC/CmTHSM4ZDodZPp9niUSCud1utt1uWa/XY41Gg83nc7kmunxfsBbtAaqazWZhuVyCnIxGI4jFYqrtr/kJ60E0CcTjcTgcDgI2laVSCXK5HNRqNTgej4K/3++D0+nUIvF3BJrNpvThhULhBqRer0uxZDJ5E8NPvX83TsDlcsF4PBZANpsN+P3+m6RerxdSqRSk02kIBAI3MTUCuiehx+NhpCRIgO33e8EWH4vFgpEaFd0ETqcTO5/PQn673c5sNtsDltX6vKovl8tDXM7x3OL2YHqou16v2WQyEfw+n4/RUuQFVwfrdDqs2+2yTIYOVuOSwCY/URXHr1gsShOt1WoBEgGLxQKhUAgGg4EQw56CaDSqmOOaX3YSEuUnVEUSNBHb7bZEYjqdAm5AsFqtJF+lUtECp7giAU0SOBGhWq0CDokESgaRKJfL4HA4DBHgf8kIXBTqie+of6a96OXKYDDIIpGIsBXvdjs2HA7ZbDbjaqiaXzHaVK2BQdXhwLieL1WqIw0BvwruCbXRkUPd3Qde8l2NAOGYTkKLgOkk9BAwlYReAi9NQsLVfRYQAxRxTtAF5oPgMf6gpS+dZEr7gFZausIZJS/mJEzpaiY63275GxDQodb9e3EiAAAAAElFTkSuQmCC";

declare const chrome: { runtime?: ExtensionRuntime } | undefined;

function extensionRuntime() {
  return typeof chrome === "undefined" ? undefined : chrome.runtime;
}

export function ConnectTimeTrackingExtension({
  labels,
}: {
  labels?: Partial<typeof extensionLabels>;
}) {
  const [connected, setConnected] = useState<boolean>();
  const [status, setStatus] = useState<"idle" | "pending" | "unavailable">("idle");
  useEffect(() => {
    let revision = 0;
    async function checkConnection() {
      const current = ++revision;
      const active = await isExtensionConnected(extensionRuntime());
      if (current !== revision) return;
      setConnected(active);
      if (active) setStatus("idle");
    }
    // Pairing returns via browser history. The toolbar can disconnect while the tracker is open.
    void checkConnection();
    window.addEventListener("pageshow", checkConnection);
    window.addEventListener("focus", checkConnection);
    return () => {
      revision++;
      window.removeEventListener("pageshow", checkConnection);
      window.removeEventListener("focus", checkConnection);
    };
  }, []);

  if (connected !== false) return null;

  const l = { ...extensionLabels, ...labels };
  async function connect() {
    setStatus("pending");
    const confirmation = await requestExtensionConnection(extensionRuntime());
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
        <img
          src={cornerIcon}
          alt=""
          width={20}
          height={20}
          className="size-5 shrink-0 dark:invert"
        />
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
