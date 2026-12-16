import { z } from "zod";

export const storeExtensionId = "cendminghofpnifmgijgjjighmidoiao";
export const unpackedExtensionId = "hlhbbgmbfabhkeijojpahcfnkehdjagl";
const extensionIds = [storeExtensionId, unpackedExtensionId];
const connectionStatus = z.object({ connected: z.boolean() });
const pairing = z.object({ nonce: z.uuidv4() });

export interface ExtensionRuntime {
  sendMessage(extensionId: string, message: { type: string }): Promise<unknown>;
}

async function messageExtension(runtime: ExtensionRuntime, id: string, type: string) {
  try {
    return await runtime.sendMessage(id, { type });
  } catch {
    // Chrome rejects the message when that build is not installed.
    return undefined;
  }
}

export async function isExtensionConnected(runtime?: ExtensionRuntime) {
  if (!runtime?.sendMessage) return false;
  for (const id of extensionIds) {
    const reply = await messageExtension(runtime, id, "forge-time-tracking:connection-status");
    if (connectionStatus.safeParse(reply).data?.connected) return true;
  }
  return false;
}

export async function requestExtensionConnection(runtime?: ExtensionRuntime) {
  if (!runtime?.sendMessage) return;
  for (const id of extensionIds) {
    const reply = await messageExtension(runtime, id, "forge-time-tracking:connect");
    const result = pairing.safeParse(reply);
    if (result.success) return `chrome-extension://${id}/connect.html#${result.data.nonce}`;
  }
}
