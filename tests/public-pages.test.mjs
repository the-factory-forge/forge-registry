import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL("..", import.meta.url)),
  resolve: { tsconfigPaths: true },
  server: { middlewareMode: true, ws: false, watch: null },
  appType: "custom",
});
after(() => server.close());

void test("reveal content is visible before hydration", async () => {
  const { Reveal } = await server.ssrLoadModule("/registry/components/reveal.tsx");
  const html = renderToStaticMarkup(createElement(Reveal, { delay: 1 }, "First step"));
  assert.match(html, /First step/);
  assert.doesNotMatch(html, /opacity:0|visibility:hidden|\bhidden\b/);
});

void test("page headers pass responsive variants through and reserve high priority for opt-in images", async () => {
  const { PageHero } = await server.ssrLoadModule("/registry/components/pages/page-hero.tsx");
  const props = {
    title: "Contact",
    homeLabel: "Home",
    breadcrumbs: [],
    backgroundImage: "/hero.webp",
    backgroundSrcSet: "/hero-480.webp 480w, /hero.webp 1200w",
  };
  const html = renderToStaticMarkup(createElement(PageHero, props));
  assert.ok(html.includes(`srcSet="${props.backgroundSrcSet}"`));
  assert.match(html, /sizes="100vw"/);
  assert.match(html, /loading="lazy"/);
  assert.doesNotMatch(html, /fetchPriority="high"/i);
  const lcp = renderToStaticMarkup(createElement(PageHero, { ...props, backgroundPriority: true }));
  assert.match(lcp, /loading="eager"/);
  assert.match(lcp, /<img [^>]*fetchPriority="high"/i);
});
