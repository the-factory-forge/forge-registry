export * from "./auth.schema.fixture.ts";
export {
  products,
  productCategoryAssignments,
} from "../../registry/components/plugins/products/server/schema.ts";
export * from "../../registry/components/plugins/supports/server/schema.ts";
export * from "./agent-key.schema.fixture.ts";
export * from "../../registry/components/plugins/drive/server/schema.ts";
export {
  blogsArticles,
  blogsHistory,
  blogsObjects,
  blogsMutations,
  blogsTranslations,
  blogsPublicationCategories,
} from "../../registry/components/plugins/blogs/server/schema.ts";
export {
  sharedCategories,
  categoryImports,
} from "../../registry/components/utils/category-schema.ts";
export * from "../../registry/components/plugins/menus/server/schema.ts";
export * from "../../registry/components/plugins/reservations/server/schema.ts";
export { pluginLocks } from "../../registry/components/utils/database.ts";
import { createCustomersSchema } from "../../registry/components/plugins/customers/server/schema.ts";
import { createProjectsSchema } from "../../registry/components/plugins/projects/server/schema.ts";
import { user } from "./auth.schema.fixture.ts";

export const customers = createCustomersSchema(user);
export const projects = createProjectsSchema(customers);

import { createBexioContactLinksSchema } from "../../registry/components/connectors/customers-bexio/server/schema.ts";
export const bexioLinks = createBexioContactLinksSchema(customers);

export * from "../../registry/components/connectors/supports-github/server/schema.ts";

export * from "../../registry/components/plugins/interventions/server/schema.ts";
export * from "../../registry/components/connectors/drive-transcription/server/schema.ts";
