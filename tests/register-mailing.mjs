import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";

import { transformWithOxc } from "vite";

const template = new URL(
  "../registry/components/plugins/mailing/transactional-email.tsx",
  import.meta.url,
);
const { code } = await transformWithOxc(await readFile(template, "utf8"), template.pathname, {
  jsx: { runtime: "automatic" },
});
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/components/plugins/mailing")
      return {
        url: new URL("../registry/components/plugins/mailing/index.ts", import.meta.url).href,
        shortCircuit: true,
      };
    if (
      specifier === "./transactional-email" &&
      context.parentURL?.endsWith("/plugins/mailing/index.ts")
    )
      return { url: template.href, shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === template.href) return { format: "module", source: code, shortCircuit: true };
    return nextLoad(url, context);
  },
});
