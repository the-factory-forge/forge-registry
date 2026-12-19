import { createECDH, ECDH, hkdfSync } from "node:crypto";

import { generateRequestDetails } from "web-push";
import { z } from "zod";

// The browser supplies the destination of an authenticated outbound POST.
// Never accept arbitrary URLs or follow redirects from a push service.
function isPushEndpoint(value: string) {
  if (value.length > 4096) return false;
  const url = URL.parse(value);
  return Boolean(
    url &&
    url.href === value &&
    url.protocol === "https:" &&
    !url.port &&
    !url.username &&
    !url.password &&
    !url.hash &&
    url.pathname !== "/" &&
    (url.hostname === "fcm.googleapis.com" ||
      url.hostname === "updates.push.services.mozilla.com" ||
      url.hostname.endsWith(".push.apple.com") ||
      url.hostname.endsWith(".notify.windows.com")),
  );
}

function isPublicKey(value: string) {
  if (value.length !== 87) return false;
  try {
    const bytes = Buffer.from(value, "base64url");
    return bytes[0] === 4 && ECDH.convertKey(bytes, "prime256v1").toString("base64url") === value;
  } catch {
    return false;
  }
}

const subscriptionSchema = z.object({
  endpoint: z.string().refine(isPushEndpoint),
  keys: z.object({
    // Canonical, unpadded encoding of the browser's 16-byte auth secret.
    auth: z
      .string()
      .refine(
        (value) =>
          value.length === 22 && Buffer.from(value, "base64url").toString("base64url") === value,
      ),
    p256dh: z.base64url().refine(isPublicKey),
  }),
});

export type PushSubscriptionData = z.infer<typeof subscriptionSchema>;

export function parseSubscription(value: unknown): PushSubscriptionData {
  const parsed = subscriptionSchema.safeParse(value);
  if (!parsed.success) throw new Error("Invalid push subscription.");
  return parsed.data;
}

type PushPayload = { title: string; body: string; url: string; tag: string };
type Delivery = "sent" | "expired" | "retry" | "failed";

const contactSchema = z.string().refine((value) => {
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.search || url.hash) return false;
  return (
    url.protocol === "https:" ||
    (url.protocol === "mailto:" && z.email().safeParse(url.pathname).success)
  );
});

/** Server only. The host must keep the site secret stable across deployments. */
export function createPushSender(secret: string, subject: string) {
  if (!z.string().min(32).safeParse(secret).success || !contactSchema.safeParse(subject).success) {
    throw new Error("Invalid Web Push configuration.");
  }

  const key = createECDH("prime256v1");
  const seed = Buffer.from(hkdfSync("sha256", secret, "", "forge/web-push/vapid/v1", 32));
  key.setPrivateKey(seed);
  const publicKey = key.getPublicKey().toString("base64url");
  const vapidDetails = { publicKey, privateKey: seed.toString("base64url"), subject };

  async function send(subscription: PushSubscriptionData, payload: PushPayload): Promise<Delivery> {
    let request;
    try {
      request = generateRequestDetails(parseSubscription(subscription), JSON.stringify(payload), {
        TTL: 3600,
        vapidDetails,
      });
    } catch {
      return "failed";
    }

    try {
      const response = await fetch(request.endpoint, {
        method: request.method,
        headers: request.headers,
        body: new Uint8Array(request.body),
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      });
      void response.body?.cancel().catch(() => {});
      const { status } = response;
      if (response.ok) return "sent";
      if (status === 404 || status === 410) return "expired";
      if (status === 408 || status === 429 || status >= 500) return "retry";
      return "failed";
    } catch {
      return "retry";
    }
  }

  return { publicKey, send };
}
