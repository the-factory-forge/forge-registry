"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/buttons";
import { LoadingBadge, useLoadingActivity } from "@/components/loading-indicator";

const scope = "/notifications/";

const english = {
  title: "Push notifications",
  loading: "Checking this device…",
  on: "Enabled on this device.",
  off: "Off on this device.",
  blocked: "Allow notifications in your browser settings, then try again.",
  unsupported: "This browser does not support push notifications.",
  install:
    "Tap Share, then Add to Home Screen. Open the app from your Home Screen to enable notifications.",
  error: "Could not access your notification settings.",
  enable: "Enable",
  disable: "Disable",
  retry: "Try again",
};

const translations: Record<string, typeof english> = {
  fr: {
    title: "Notifications push",
    loading: "Vérification de cet appareil…",
    on: "Activées sur cet appareil.",
    off: "Désactivées sur cet appareil.",
    blocked: "Autorisez les notifications dans les réglages du navigateur, puis réessayez.",
    unsupported: "Ce navigateur ne prend pas en charge les notifications push.",
    install:
      "Touchez Partager, puis Sur l’écran d’accueil. Ouvrez l’application depuis cet écran pour activer les notifications.",
    error: "Impossible d’accéder aux réglages des notifications.",
    enable: "Activer",
    disable: "Désactiver",
    retry: "Réessayer",
  },
  de: {
    title: "Push-Benachrichtigungen",
    loading: "Gerät wird geprüft…",
    on: "Auf diesem Gerät aktiviert.",
    off: "Auf diesem Gerät deaktiviert.",
    blocked:
      "Erlauben Sie Benachrichtigungen in den Browsereinstellungen und versuchen Sie es erneut.",
    unsupported: "Dieser Browser unterstützt keine Push-Benachrichtigungen.",
    install:
      "Tippen Sie auf «Teilen» und dann auf «Zum Home-Bildschirm». Öffnen Sie die App von dort, um Benachrichtigungen zu aktivieren.",
    error: "Die Benachrichtigungseinstellungen sind nicht verfügbar.",
    enable: "Aktivieren",
    disable: "Deaktivieren",
    retry: "Erneut versuchen",
  },
  it: {
    title: "Notifiche push",
    loading: "Verifica del dispositivo…",
    on: "Attive su questo dispositivo.",
    off: "Disattivate su questo dispositivo.",
    blocked: "Consenti le notifiche nelle impostazioni del browser e riprova.",
    unsupported: "Questo browser non supporta le notifiche push.",
    install:
      "Tocca Condividi, poi Aggiungi alla schermata Home. Apri l’app dalla schermata Home per attivare le notifiche.",
    error: "Impossibile accedere alle impostazioni delle notifiche.",
    enable: "Attiva",
    disable: "Disattiva",
    retry: "Riprova",
  },
};

type State = "loading" | "on" | "off" | "blocked" | "unsupported" | "install" | "error";

export interface PushSettingsProps {
  locale: string;
  labels?: Partial<typeof english>;
  publicKey: string;
  isRegistered: (endpoint: string) => Promise<boolean>;
  subscribe: (subscription: {
    endpoint: string;
    keys: { auth: string; p256dh: string };
  }) => Promise<void>;
  unsubscribe: (endpoint: string) => Promise<void>;
}

export interface PushSettingsControlProps extends Pick<PushSettingsProps, "locale" | "labels"> {
  state: State;
  busy?: boolean;
  onAction: () => void;
}

export function PushSettingsControl({
  locale,
  labels,
  state,
  busy,
  onAction,
}: PushSettingsControlProps) {
  const copy = { ...(translations[locale] ?? english), ...labels };
  const action =
    state === "on"
      ? copy.disable
      : state === "off"
        ? copy.enable
        : state === "blocked" || state === "error"
          ? copy.retry
          : undefined;
  return (
    <section className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 basis-56">
        <h2 className="font-medium">{copy.title}</h2>
        <div className="mt-1 min-h-6 text-sm text-muted-foreground">
          {state === "loading" ? (
            <LoadingBadge label={copy.loading} />
          ) : (
            <output>{copy[state]}</output>
          )}
        </div>
      </div>
      {action && (
        <Button
          variant={state === "off" ? "primary" : "outline"}
          disabled={busy}
          aria-busy={busy}
          onClick={onAction}
        >
          {action}
        </Button>
      )}
    </section>
  );
}

// The intranet can live outside the worker scope, so serviceWorker.ready may never resolve.
async function manager() {
  const registration = await navigator.serviceWorker.register(`${scope}worker.js`, { scope });
  const worker = registration.active ?? registration.installing ?? registration.waiting;
  if (!worker) throw new Error("Missing worker");
  if (worker.state !== "activated") {
    await new Promise<void>((resolve, reject) => {
      const check = () => {
        if (worker.state !== "activated" && worker.state !== "redundant") return;
        worker.removeEventListener("statechange", check);
        if (worker.state === "activated") resolve();
        else reject(new Error("Worker installation failed"));
      };
      worker.addEventListener("statechange", check);
      check();
    });
  }
  return registration.pushManager;
}

function keyBytes(key: string) {
  return Uint8Array.from(atob(key.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
}

async function inspect(
  publicKey: string,
  isRegistered: PushSettingsProps["isRegistered"],
): Promise<State> {
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (ios && !window.matchMedia("(display-mode: standalone)").matches) return "install";
  if (
    !window.isSecureContext ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  )
    return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  const current = await (await manager()).getSubscription();
  if (!current) return "off";
  const key = current.options.applicationServerKey;
  const expected = keyBytes(publicKey);
  if (
    !key ||
    key.byteLength !== expected.length ||
    !new Uint8Array(key).every((byte, index) => byte === expected[index])
  )
    return "off";
  return (await isRegistered(current.endpoint)) ? "on" : "off";
}

async function enable({ publicKey, subscribe, unsubscribe }: PushSettingsProps): Promise<State> {
  const permission =
    Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
  const push = await manager();
  // An existing endpoint may belong to a different account or a previous VAPID key.
  await disable(push, unsubscribe);
  const current = await push.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(publicKey),
  });
  const { auth, p256dh } = current.toJSON().keys ?? {};
  if (!auth || !p256dh) throw new Error("Missing subscription keys");
  await subscribe({ endpoint: current.endpoint, keys: { auth, p256dh } });
  return "on";
}

async function disable(push: PushManager, unsubscribe: PushSettingsProps["unsubscribe"]) {
  const current = await push.getSubscription();
  if (current) {
    await unsubscribe(current.endpoint);
    if (!(await current.unsubscribe())) throw new Error("Unable to revoke subscription");
  }
}

/** Revoke this browser's endpoint on sign-out, even if the server session has expired. */
export async function revokePushSubscription(unsubscribe?: PushSettingsProps["unsubscribe"]) {
  try {
    const registration = await navigator.serviceWorker?.getRegistration(scope);
    if (registration?.scope === new URL(scope, location.origin).href) {
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await Promise.allSettled([
          subscription.unsubscribe(),
          unsubscribe?.(subscription.endpoint),
        ]);
      }
    }
  } catch {
    // Browser permission changes and service worker failures must not prevent sign-out.
  }
}

export function PushSettings(props: PushSettingsProps) {
  const { locale, labels, publicKey, isRegistered } = props;
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  useLoadingActivity(busy || state === "loading");
  useEffect(() => {
    let active = true;
    void inspect(publicKey, isRegistered).then(
      (result) => {
        if (active) setState(result);
      },
      () => {
        if (active) setState("error");
      },
    );
    return () => {
      active = false;
    };
  }, [publicKey, isRegistered]);

  async function update() {
    setBusy(true);
    try {
      if (state === "off") setState(await enable(props));
      else if (state === "on") {
        await disable(await manager(), props.unsubscribe);
        setState("off");
      } else setState(await inspect(publicKey, isRegistered));
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PushSettingsControl
      locale={locale}
      labels={labels}
      state={state}
      busy={busy}
      onAction={() => void update()}
    />
  );
}
