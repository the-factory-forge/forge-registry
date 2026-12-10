export const storeExtensionId = "cendminghofpnifmgijgjjighmidoiao";
export const unpackedExtensionId = "hlhbbgmbfabhkeijojpahcfnkehdjagl";

export interface ExtensionRuntime {
  sendMessage(extensionId: string, message: { type: string }): Promise<unknown>;
}

export async function requestExtensionConnection(runtime?: ExtensionRuntime) {
  if (!runtime?.sendMessage) return;
  for (const id of [storeExtensionId, unpackedExtensionId]) {
    try {
      const reply = await runtime.sendMessage(id, { type: "forge-time-tracking:connect" });
      if (
        typeof reply === "object" &&
        reply !== null &&
        "nonce" in reply &&
        typeof reply.nonce === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reply.nonce)
      ) {
        return `chrome-extension://${id}/connect.html#${reply.nonce}`;
      }
    } catch {
      // Chrome rejects the message when that build is not installed.
    }
  }
}
