import { createNotificationSchema } from "../../registry/components/core/notifications/schema.ts";
import { user } from "./auth.schema.fixture.ts";

export { user };
export const { devices, deliveries } = createNotificationSchema(user);
export * from "../../registry/components/plugins/supports/server/schema.ts";
export { pluginLocks } from "../../registry/components/utils/database.ts";
