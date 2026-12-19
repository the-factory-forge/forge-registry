import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";

import { searchRegistries } from "shadcn/registry";

import { assertRegistryDistribution, componentDirectories } from "./registry-distribution.mjs";

const componentsUrl = new URL("../registry/components/", import.meta.url);
const manifestUrl = new URL("../registry/registry.json", import.meta.url);
const cookieBannerUrl = new URL("../registry/components/cookie-banner.tsx", import.meta.url);

await test("every registry item ships complete portable source and current generated output", async () => {
  const directories = (await readdir(componentsUrl, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  assert.deepEqual(directories, componentDirectories);

  await assertRegistryDistribution(new URL("../", import.meta.url));
});

await test("notification items install as core services", async () => {
  for (const name of ["notifications", "web-push", "supports-notifications"]) {
    const item = JSON.parse(
      await readFile(new URL(`../public/r/${name}.json`, import.meta.url), "utf8"),
    );
    assert.equal(item.meta.category, "core");
    assert.ok(item.files.every((file) => file.target.startsWith(`@components/core/${name}/`)));
  }
});

await test("shadcn finds registry items by customer task", async (t) => {
  const catalog = await readFile(new URL("../public/r/registry.json", import.meta.url), "utf8");
  t.mock.method(globalThis, "fetch", async () => new Response(catalog));

  const queries = {
    accordion: "expand related sections",
    accounting: "quotes",
    "accounting-mailing": "email invoices",
    "accounting-pdf": "print invoices",
    "accounting-products": "add catalog products",
    "accounting-storage": "invoice database",
    "accounting-swiss-qr": "Swiss QR-bill",
    agents: "AI assistant",
    "agents-blogs-server": "publish blog posts from chat",
    "agents-conversations-server": "continue a private chat",
    "agents-customers-server": "update customer profiles from chat",
    "agents-drive": "attach a file from Drive",
    "agents-drive-server": "organize files from chat",
    "agents-employees-server": "invite employees from chat",
    "agents-mcp-server": "external assistant",
    "agents-menus-server": "edit menu items from chat",
    "agents-projects-server": "change project status from chat",
    "agents-reservations-server": "reschedule appointments",
    "agents-server": "chat history and approvals",
    "agents-supports-server": "reply to support tickets from chat",
    "agents-webmcp": "browser assistant",
    "agents-webmcp-server": "review browser actions",
    auth: "forgot password",
    calendar: "event calendar",
    blogs: "company news",
    "blogs-drive": "blog image picker",
    "blogs-drive-server": "shared blog media library",
    "blogs-storage": "store blog posts",
    customers: "CRM",
    "customers-bexio": "sync Bexio contacts",
    "customers-bexio-server": "Bexio account provisioning",
    "customers-storage": "customer database",
    drive: "file manager",
    "drive-transcription": "transcribe audio",
    "drive-transcription-server": "store audio transcripts",
    "drive-storage": "private file storage",
    employees: "staff directory",
    "employees-server": "staff account provisioning",
    "image-with-fallback": "labeled placeholder",
    mailing: "send email",
    notifications: "device notifications",
    "web-push": "browser push notifications",
    "supports-notifications": "support replies",
    menus: "restaurant menu",
    "menus-storage": "save restaurant dishes",
    "page-contact": "dedicated contact page",
    "page-contact-info": "add contact details",
    products: "product catalog",
    "products-storage": "product database",
    projects: "project management",
    "projects-drive": "project files",
    "projects-storage": "project database",
    reservations: "booking",
    "reservations-storage": "appointment scheduling database",
    supports: "help desk",
    "supports-github": "send support tickets to GitHub",
    "supports-github-server": "GitHub issue sync",
    "supports-storage": "support ticket database",
    "time-entries": "weekly time log",
    "time-tracking": "clock in",
    "time-tracking-leave": "time off requests",
    "time-tracking-leave-storage": "store vacation balances",
    "time-tracking-storage": "store timesheets",
  };

  const searches = [
    ...Object.entries(queries),
    ["time-tracking-storage", "browser extension timer"],
  ];
  for (const [name, query] of searches) {
    const { items } = await searchRegistries(["https://forge.test/r/registry.json"], {
      query,
      limit: 3,
      useCache: false,
    });
    assert.ok(
      items.some((item) => item.name === name),
      `"${query}" should find @forge/${name}`,
    );
  }
});

await test("installable plugins and connectors publish host guidance and resolvable item references", async () => {
  const { items } = JSON.parse(
    await readFile(new URL("../public/r/registry.json", import.meta.url), "utf8"),
  );
  const names = new Set(items.map((item) => item.name));
  for (const item of items) {
    if (!item.files.some(({ path }) => /^registry\/components\/(plugins|connectors)\//.test(path)))
      continue;

    const published = JSON.parse(
      await readFile(new URL(`../public/r/${item.name}.json`, import.meta.url), "utf8"),
    );
    assert.equal(published.docs, item.docs, item.name);
    const guide = published.docs?.match(
      /https:\/\/github\.com\/the-factory-forge\/forge-registry\/blob\/[0-9a-f]{40}\/(docs\/[\w-]+\.md)/,
    );
    assert.ok(
      guide && published.docs.slice(0, guide.index).trim(),
      `${item.name}: missing setup guidance or pinned guide`,
    );
    await access(new URL("../" + guide[1], import.meta.url));
    const references = new Set(
      Array.from(published.docs.matchAll(/@forge\/([\w-]+)/g), (match) => match[1]),
    );
    for (const reference of references)
      assert.ok(names.has(reference), `${item.name}: unknown item @forge/${reference}`);
    for (const companion of [item.name + "-storage", item.name + "-server"])
      if (names.has(companion))
        assert.ok(references.has(companion), `${item.name}: missing @forge/${companion} in docs`);
  }
});

await test("cookie banner exposes optional choices only during custom selection", async () => {
  const source = await readFile(cookieBannerUrl, "utf8");

  assert.match(source, /\{customizing && \(/);
  assert.match(source, /customizing \? cancelLabel : acceptSelectionLabel/);
  assert.match(source, /customizing \? confirmLabel : acceptAllLabel/);
  assert.doesNotMatch(source, /rejectLabel/);
});

await test("registry and showroom DOM IDs use the factory namespace", async () => {
  const registry = JSON.parse(await readFile(manifestUrl, "utf8"));
  const paths = new Set(
    registry.items.flatMap((item) => item.files ?? []).map((file) => file.path),
  );
  for (const path of await readdir(new URL("../src/", import.meta.url), { recursive: true }))
    paths.add("src/" + path);
  for (const path of paths) {
    if (!path.endsWith(".tsx")) continue;
    const source = await readFile(new URL("../" + path, import.meta.url), "utf8");
    for (const [, id] of source.matchAll(/\bid="([^"]+)"/g)) {
      assert.ok(id.startsWith("factory-"), `${path}: ${id}`);
    }
    for (const line of source.split("\n")) {
      if (/\b(?:React\.)?useId\(\)/.test(line))
        assert.match(line, /`factory-[a-z-]+-\$\{(?:React\.)?useId\(\)\}`/, path);
    }
  }
});
