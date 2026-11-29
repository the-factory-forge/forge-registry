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
const { TablePagination } = await server.ssrLoadModule("/registry/components/table-pagination.tsx");
const render = (props = {}) =>
  renderToStaticMarkup(createElement(TablePagination, { onPrevious() {}, onNext() {}, ...props }));

void test("numbered footers retain translated names, totals and boundary states", () => {
  const html = render({
    summary: "0 articles",
    page: 1,
    pageCount: 1,
    label: "Pages des articles",
    previousLabel: "Page précédente",
    nextLabel: "Page suivante",
    previousDisabled: true,
    nextDisabled: true,
  });
  assert.match(html, /0 articles/);
  assert.match(html, /1\/1/);
  assert.match(html, /aria-label="Pages des articles"/);
  assert.match(html, /aria-label="Page précédente"/);
  assert.match(html, /aria-label="Page suivante"/);
  assert.equal((html.match(/disabled=""/g) ?? []).length, 2);
  assert.equal((html.match(/type="button"/g) ?? []).length, 2);
});

void test("cursor footers omit unknown totals and keep recovery independent of forward navigation", () => {
  const html = render({ previousLabel: "First page", nextDisabled: true });
  assert.doesNotMatch(html, /aria-live|<span/);
  assert.match(html, /aria-label="First page"/);
  assert.equal((html.match(/disabled=""/g) ?? []).length, 1);
  assert.equal((render({ disabled: true }).match(/disabled=""/g) ?? []).length, 2);
});

void test("cursor paging shows the current page without inventing a total", () => {
  const html = render({ page: 3 });
  assert.match(html, /aria-live="polite"[^>]*>3<\/span>/);
  assert.doesNotMatch(html, /3\//);
});
