import assert from "node:assert/strict";
import test from "node:test";

import { localeRedirect } from "../src/lib/locale-redirect.ts";
import { showroomHead, notFoundHead } from "../src/showroom/seo.ts";

await test("showroom route metadata keeps canonical and social URLs consistent and honors noindex", () => {
  const meta = (head, key) =>
    head.meta.find((tag) => tag.name === key || tag.property === key)?.content;
  const contact = showroomHead({
    title: "Contact page demo",
    description: "React contact page with sample contact details.",
    path: "/en/contact/?preview=map#details",
  });
  assert.match(meta(contact, "description"), /React contact page.*sample contact details/);
  assert.equal(meta(contact, "og:description"), meta(contact, "description"));
  assert.equal(meta(contact, "twitter:description"), meta(contact, "description"));
  assert.equal(contact.links[0].href, "https://registry.the-corner.swiss/en/contact");
  for (const locale of ["fr", "en"]) {
    assert.equal(
      showroomHead({
        title: "Authentication demo",
        description: "React authentication components.",
        path: `/${locale}/login`,
      }).links[0].href,
      `https://registry.the-corner.swiss/${locale}/login`,
    );
  }
  const head = showroomHead({
    title: "Sample record demo",
    description: "React demo with sample data.",
    path: "/en/projects/website/drive",
    noIndex: true,
  });
  assert.equal(meta(head, "robots"), "noindex, follow");
  assert.deepEqual(head.links, []);
  assert.equal(meta(notFoundHead(), "robots"), "noindex, follow");
  assert.match(notFoundHead().meta[0].title, /Page not found/);
});

await test("locale redirects retain queries, saved choices and language negotiation", () => {
  for (const { headers, locale } of [
    { headers: {}, locale: "fr" },
    { headers: { "accept-language": "es, de-CH;q=0.9, en;q=0.8" }, locale: "en" },
    { headers: { cookie: "FORGE_LOCALE=it", "accept-language": "de" }, locale: "fr" },
    { headers: { cookie: "FORGE_LOCALE=en", "accept-language": "fr" }, locale: "en" },
    { headers: { cookie: "NEXT_LOCALE=en" }, locale: "en" },
    { headers: { cookie: "FORGE_LOCALE=invalid", "accept-language": "en-US" }, locale: "en" },
  ]) {
    const response = localeRedirect(
      new Request("https://example.com/projects/new?customerId=acme", { headers }),
    );
    assert.equal(response.status, 307);
    assert.equal(
      response.headers.get("location"),
      `https://example.com/${locale}/projects/new?customerId=acme`,
    );
    assert.match(response.headers.get("set-cookie"), new RegExp(`FORGE_LOCALE=${locale};`));
  }
});

await test("locale middleware leaves static registry delivery and existing routes alone", () => {
  for (const path of [
    "/",
    "/newsletter",
    "/workflow-steps",
    "/cookie-banner",
    "/sitemap.xml",
    "/robots.txt",
    "/en/projects",
    "/fr/blogs",
    "/r/projects.json",
    "/assets/index.js",
    "/@vite/client",
    "/favicon.ico",
    "/unknown",
  ]) {
    assert.equal(localeRedirect(new Request(`https://example.com${path}`)), undefined);
  }
});
