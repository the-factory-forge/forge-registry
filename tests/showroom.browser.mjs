import assert from "node:assert/strict";
import { after, before, test, suite } from "node:test";

import { chromium } from "./showroom-browser.mjs";
import { directoryState, openPreviewControls, switchPreviewLanguage } from "./showroom-helpers.mjs";

await suite("Showroom browser", async () => {
  const baseURL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";
  let browser;
  before(async () => {
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
  });

  await test("section copy feedback stays beside the title and resets its three-second timer", async (t) => {
    const context = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
      viewport: { width: 390, height: 720 },
    });
    t.after(() => context.close());
    const page = await context.newPage();
    await page.goto(baseURL + "/section-anchor");
    const heading = page.getByRole("heading", { name: "Overview", exact: true });
    const link = heading.getByRole("link");
    const position = () => heading.evaluate((el) => ({ top: el.offsetTop, left: el.offsetLeft }));
    const before = await heading.boundingBox();
    const originalPosition = await position();
    await page.clock.install();
    await link.press("Enter");
    await page.locator("h2[data-copied]").waitFor();
    assert.equal(await heading.getAttribute("data-copy-label"), "copied");
    const announcement = page.locator('#factory-showroom-preview > [role="status"]');
    assert.equal(await announcement.textContent(), "Section link copied.");
    assert.equal(
      await page.getByRole("dialog").filter({ hasText: "Section link copied." }).count(),
      0,
    );
    const shown = await heading.boundingBox();
    assert.equal(shown.width, before.width);
    assert.equal(shown.height, before.height);
    const id = await heading.getAttribute("data-showroom-heading");
    await page.clock.runFor(2500);
    await link.click();
    await page.clock.runFor(1000);
    assert.equal(await heading.getAttribute("data-copied"), "");
    await page.clock.runFor(2100);
    assert.equal(await heading.getAttribute("data-copied"), null);
    await page.waitForFunction(
      () =>
        getComputedStyle(document.querySelector("h2[data-copy-label]"), "::after").opacity === "0",
    );
    assert.equal(await heading.getAttribute("data-showroom-heading"), id);
    assert.deepEqual(await position(), originalPosition);
    const hidden = await heading.boundingBox();
    assert.equal(hidden.width, shown.width);
    assert.equal(hidden.height, shown.height);
    assert.equal(await announcement.textContent(), "");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await link.press("Enter");
    await page.locator("h2[data-copied]").waitFor();
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector("h2[data-copied]"), "::after").opacity === "1",
    );
    const feedback = await heading.evaluate((el) => {
      const style = getComputedStyle(el, "::after");
      return { opacity: style.opacity, transform: style.transform };
    });
    assert.deepEqual(feedback, { opacity: "1", transform: "none" });
    await page.goto(baseURL + "/buttons");
    assert.equal(await page.locator("h2[data-copied]").count(), 0);
    assert.equal(await announcement.textContent(), "");
  });

  await test("H2 links copy the section URL and restore asynchronously rendered headings", async (t) => {
    const context = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
      viewport: { width: 390, height: 480 },
    });
    t.after(() => context.close());
    const page = await context.newPage();
    const path = "/en/admin/reservations/settings?view=reservationsMonth";
    await page.goto(baseURL + path);
    const heading = page.getByRole("heading", { name: "Resources", exact: true });
    const link = heading.getByRole("link");
    await link.press("Enter");
    await page.getByText("Section link copied.", { exact: true }).waitFor();
    const sharedUrl = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(sharedUrl, baseURL + path + "#factory-reservations-resources");
    assert.equal(page.url(), sharedUrl);

    async function sectionVisible(tab) {
      await tab.waitForFunction(() => {
        const target = document.getElementById(location.hash.slice(1));
        if (!target || window.scrollY === 0) return false;
        const rect = target.getBoundingClientRect();
        return (
          rect.top >= document.querySelector("header").getBoundingClientRect().bottom &&
          rect.bottom <= innerHeight
        );
      });
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.reload();
    await sectionVisible(page);
    const shared = await context.newPage();
    await shared.goto(sharedUrl);
    await sectionVisible(shared);
    await shared.close();

    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
    await page.getByRole("heading", { name: "Services", exact: true }).click();
    await page
      .getByText("Couldn’t copy the link. Copy it from the address bar.", { exact: true })
      .waitFor();
    assert.equal(page.url(), baseURL + path + "#factory-reservations-services");
    await page.goBack();
    await sectionVisible(page);
    assert.equal(page.url(), sharedUrl);

    await page.getByRole("button", { name: "Archive Alex", exact: true }).click();
    const dialog = page
      .getByRole("dialog")
      .filter({ has: page.getByRole("heading", { name: "Archive" }) });
    await dialog.waitFor();
    assert.equal(await dialog.locator("h2 a").count(), 0);
    assert.equal(await page.locator("aside.showroom-controls h2 a").count(), 0);

    await page.goto(baseURL + "/fr/admin/reservations/settings#factory-reservations-resources");
    await sectionVisible(page);
    await page.getByRole("link", { name: "Ressources", exact: true }).click();
    await page.getByText("Lien de la section copié.", { exact: true }).waitFor();
  });

  await test("main-page links reopen the selected section below sticky headers", async (t) => {
    const context = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
      viewport: { width: 1920, height: 720 },
    });
    t.after(() => context.close());
    const page = await context.newPage();
    const landing = await context.newPage();
    const editor = "/en/admin/blogs/b1000000-0000-4000-8000-000000000001";
    for (const [path, tab, title] of [
      [editor + "?lang=fr", "Français", "Post settings"],
      ["/en/account?tab=security", "Security", "Sessions"],
      ["/en/accounting/invoices/delivery?section=payments", "Payments", "Payments"],
      ["/en/menus", null, "Starters"],
      ["/en/admin/menus/menu/50000000-0000-4000-8000-000000000002", null, "Seasonal menu"],
    ]) {
      await page.goto(baseURL + path);
      const heading = page.getByRole("heading", { name: title, exact: true });
      await heading.waitFor();
      const link = heading.getByRole("link");
      await link.waitFor({ timeout: 3000 });
      await link.press("Enter");
      await page.getByText("Section link copied.", { exact: true }).waitFor();
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      if (title === "Post settings")
        assert.equal(new URL(copied).hash, "#factory-blog-post-settings");
      assert.equal(copied, page.url());
      assert.equal(copied.split("#")[0], baseURL + path);
      await landing.goto(copied);
      if (tab) {
        assert.equal(
          await landing.getByRole("tab", { name: tab, exact: true }).getAttribute("aria-selected"),
          "true",
        );
      }
      const target = landing.getByRole("heading", { name: title, exact: true });
      await target.waitFor();
      await landing.waitForFunction(
        () => {
          const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
          if (!target) return false;
          const rect = target.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.left + 5, rect.top + rect.height / 2);
          return target.contains(hit);
        },
        null,
        { timeout: 4000 },
      );
    }
    await page.goto(baseURL + editor);
    await page.getByRole("textbox", { name: "Content", exact: true }).fill("## Unsaved title");
    const draftTitle = page.getByRole("heading", { name: "Unsaved title", exact: true });
    await draftTitle.waitFor();
    await page.getByRole("heading", { name: "Post settings" }).getByRole("link").click();
    assert.equal(await draftTitle.getByRole("link").count(), 0);
  });

  await test("mobile blog section links land after the preview controls collapse", async (t) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 720 } });
    t.after(() => page.close());
    const url =
      baseURL + "/en/admin/blogs/b1000000-0000-4000-8000-000000000001#factory-blog-post-settings";
    await page.goto(url);
    for (const reload of [false, true]) {
      if (reload) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.reload();
      }
      await page
        .locator('.showroom-frame[data-controls-open="false"][data-preview-ready="true"]')
        .waitFor();
      await page.waitForFunction(
        () => {
          const heading = document.getElementById("factory-blog-post-settings");
          const rect = heading?.getBoundingClientRect();
          return rect && rect.top >= 56 && rect.bottom <= innerHeight;
        },
        null,
        { timeout: 3000 },
      );
    }
  });

  await test("H2 links preserve authored fragments", async (t) => {
    const context = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
    });
    t.after(() => context.close());
    const page = await context.newPage();
    await page.goto(baseURL + "/buttons");
    await page.getByRole("heading", { name: "Custom controls", exact: true }).click();
    assert.equal(new URL(page.url()).hash, "#factory-button-custom-controls");
    await page.goto(baseURL + "/section-anchor");
    await page.getByRole("link", { name: "Preferences", exact: true }).click();
    await page.getByText("Section link copied.", { exact: true }).waitFor();
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      baseURL + "/section-anchor#factory-preferences",
    );
  });

  await test("homepage card titles open their pages without copying section links", async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async () => sessionStorage.setItem("section-copy-called", "true") },
      });
    });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 720 });
      for (const [category, title, destination] of [
        ["Plugin", "Projects", "/en/projects"],
        ["Page", "FAQ", "/en/faq"],
      ]) {
        const directory = `${baseURL}/?category=${category}`;
        await page.goto(directory);
        const heading = page.getByRole("heading", { name: title, exact: true });
        await heading.click();
        await page.waitForURL(baseURL + destination, { timeout: 3000 });
        await page.goBack();
        await page.waitForURL(directory);
        await heading.waitFor();
        assert.equal(await heading.getAttribute("data-showroom-heading"), null);
        assert.equal(await heading.getAttribute("tabindex"), null);
        assert.equal(await heading.getAttribute("aria-description"), null);
        assert.equal(await heading.locator("a").count(), 0);
        const card = page.getByRole("link").filter({ has: heading });
        await card.press("Enter");
        await page.waitForURL(baseURL + destination);
        assert.equal(
          await page.evaluate(() => sessionStorage.getItem("section-copy-called")),
          null,
        );
      }
    }
  });

  await test("standalone calendar restores the team schedule and date from history", async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    page.setDefaultTimeout(8000);
    await page.goto(baseURL);
    const link = page.locator('main a[href="/calendar"]');
    await link.waitFor();
    await page.getByRole("button", { name: "Plugin", exact: true }).click();
    await link.click();
    const tab = (name) => page.getByRole("tab", { name, exact: true });
    await page.getByText("Team meeting", { exact: true }).waitFor();
    assert.equal(await tab("Week").getAttribute("aria-selected"), "true");
    await page.goto(baseURL + "/calendar?view=month&date=2028-02-29&ref=team#factory-preview");
    const leap = page.locator('button[data-date="2028-02-29"][aria-pressed="true"]');
    await leap.waitFor();
    await tab("Day").click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get("date") === "2028-03-01");
    await page.reload();
    await page.getByRole("heading", { name: "March 1, 2028" }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("ref"), "team");
    assert.equal(new URL(page.url()).hash, "#factory-preview");
    await page.goBack();
    await page.getByRole("heading", { name: "February 29, 2028" }).waitFor();
    await page.goBack();
    await leap.waitFor();
    await page.goForward();
    await page.getByRole("heading", { name: "February 29, 2028" }).waitFor();
    await tab("List").click();
    await page.getByText("Design review", { exact: true }).waitFor();
    await page.goto(baseURL + "/calendar?view=bad&date=2028-02-31");
    await page.getByText("Team meeting", { exact: true }).waitFor();
    assert.equal(await tab("Week").getAttribute("aria-selected"), "true");
  });

  await test("intranet groups all plugins and preserves Drive badge navigation", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${baseURL}/en/intranet`);
      if (width < 768) await page.getByRole("button", { name: "Toggle side navigation" }).click();
      const navigation = page.getByRole("navigation", { name: "Side navigation", exact: true });
      const expectedGroups = {
        Workspace: [
          "Overview",
          "Documents",
          "Drive 3 unreviewed changes",
          "Calendar",
          "Time tracking",
        ],
        Business: ["Customers", "Projects", "Interventions", "Accounting", "Reservations"],
        Website: ["Blogs", "Menus", "Products"],
        Administration: ["Employees", "Auth", "Categories", "Mailing"],
      };
      for (const [name, labels] of Object.entries(expectedGroups)) {
        const group = navigation.getByRole("region", { name, exact: true });
        assert.equal(await group.getByRole("link").count(), labels.length);
        for (const label of labels) {
          assert.equal(await group.getByRole("link", { name: label, exact: true }).count(), 1);
        }
      }
      for (const [name, href] of Object.entries({
        Calendar: "/calendar",
        "Time tracking": "/en/time/tracking",
        Accounting: "/en/accounting/offers",
        Interventions: "/interventions",
        Categories: "/categories",
      })) {
        assert.equal(
          await navigation.getByRole("link", { name, exact: true }).getAttribute("href"),
          href,
        );
      }
      for (const [parent, children] of Object.entries({
        "Time tracking": {
          "Team overview": "time/dashboard",
          Vacations: "time/vacations",
          "Public holidays": "time/public-holidays",
        },
        Accounting: { Offers: "accounting/offers", Invoices: "accounting/invoices" },
        Reservations: { "Reservation settings": "admin/reservations/settings" },
        Menus: { "Allergens and preferences": "admin/menus/labels" },
      })) {
        await navigation.getByRole("button", { name: "Expand " + parent, exact: true }).click();
        for (const [name, path] of Object.entries(children)) {
          const link = navigation.getByRole("link", { name, exact: true });
          assert.equal(await link.getAttribute("href"), "/en/" + path);
        }
        await navigation.getByRole("button", { name: "Collapse " + parent, exact: true }).click();
      }
      const footer = page.getByRole("navigation", { name: "Agents and Support" });
      assert.equal(await footer.getByRole("link", { name: "Agents", exact: true }).count(), 1);
      assert.equal(await footer.getByRole("link", { name: "Support", exact: true }).count(), 1);
      const drive = navigation.getByRole("link", { name: "Drive 3 unreviewed changes" });
      await drive.waitFor({ state: "visible" });
      assert.equal(await navigation.getByText("My account", { exact: true }).count(), 0);
      assert.equal(await navigation.getByRole("link", { name: "Profile settings" }).count(), 0);
      assert.equal(await drive.getAttribute("href"), "#drive");
      await drive.press("Enter");
      await page.waitForURL("**/en/intranet#drive");
      await page.getByText("Current destination: #drive").waitFor();
      if (width < 768) await page.getByRole("button", { name: "Toggle side navigation" }).click();
      assert.equal(await drive.getAttribute("aria-current"), "page");
      assert.equal(await navigation.getByRole("link", { name: "Team", exact: true }).count(), 0);
    }
  });

  await test("mailing samples have direct links and restore their previews through navigation", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const samples = [
      ["verify-email", "Verify your email"],
      ["reset-password", "Reset your password"],
      ["invitation", "Accept your invitation"],
      ["email-change", "Confirm your new email address"],
      ["reservation-booked", "Your request is received"],
      ["reservation-confirmation", "Your reservation is confirmed"],
      ["reservation-rescheduled", "Your stay has been rescheduled"],
      ["reservation-rejected", "Your request was not approved"],
      ["reservation-cancelled", "Your stay has been cancelled"],
      ["reservation-link", "Your reservation management link"],
    ];
    const navigation = page.getByRole("navigation", { name: "Preview navigation" });
    const preview = page.frameLocator('iframe[title="Email preview"]');
    for (const [slug, heading] of [["", "Verify your email"], ...samples]) {
      const response = await page.goto(`${baseURL}/mailing${slug ? `/${slug}` : ""}`);
      assert.equal(response.status(), 200);
      await page.locator('[data-preview-ready="true"]').waitFor();
      await preview.getByRole("heading", { name: heading, exact: true }).waitFor();
      assert.equal(
        await navigation.getByRole("link", { includeHidden: true }).count(),
        samples.length,
      );
      assert.equal(
        await navigation
          .getByRole("button", {
            name: slug.startsWith("reservation-") ? "Reservations" : "Account",
            exact: true,
          })
          .getAttribute("aria-expanded"),
        "true",
      );
      assert.equal(await page.getByRole("combobox").count(), 0);
      assert.equal(
        await navigation.getByRole("link", { name: heading }).getAttribute("aria-current"),
        "page",
      );
      for (const [linkSlug, linkHeading] of samples) {
        assert.equal(
          await navigation
            .getByRole("link", { name: linkHeading, includeHidden: true })
            .getAttribute("href"),
          `/mailing/${linkSlug}`,
        );
      }
      await page.getByLabel("Plain-text version").check();
      assert.match(await page.locator("pre").textContent(), new RegExp(heading, "i"));
      await page.getByLabel("Plain-text version").uncheck();
      await page.reload();
      await preview.getByRole("heading", { name: heading, exact: true }).waitFor();
    }
    await navigation.getByRole("button", { name: "Account", exact: true }).click();
    await navigation.getByRole("link", { name: "Reset your password" }).press("Enter");
    await page.waitForURL(`${baseURL}/mailing/reset-password`);
    await preview.getByRole("heading", { name: "Reset your password", exact: true }).waitFor();
    await navigation.getByRole("link", { name: "Verify your email" }).click();
    await page.waitForURL(`${baseURL}/mailing/verify-email`);
    await preview.getByRole("heading", { name: "Verify your email", exact: true }).waitFor();
    await page.goBack();
    await page.waitForURL(`${baseURL}/mailing/reset-password`);
    await preview.getByRole("heading", { name: "Reset your password", exact: true }).waitFor();
    await page.goForward();
    await page.waitForURL(`${baseURL}/mailing/verify-email`);
    await preview.getByRole("heading", { name: "Verify your email", exact: true }).waitFor();
    for (const path of ["/mailing/missing", "/mailing/verify-email/extra"]) {
      assert.equal((await fetch(baseURL + path)).status, 404);
    }
    assert.deepEqual(errors, []);
  });

  await test("mailing format survives reload and navigation without brand presets", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    await page.goto(`${baseURL}/mailing/invitation?category=Plugin#factory-showroom-preview`);
    const preview = page.frameLocator('iframe[title="Email preview"]');
    await preview.getByText("The Corner Factory", { exact: true }).waitFor();
    const logo = preview.locator("img");
    assert.equal(await logo.getAttribute("src"), `${baseURL}/icon.png`);
    await logo.evaluate((image) => image.decode());
    assert.ok(await logo.evaluate((image) => image.naturalWidth > 0));
    assert.equal(await page.locator("iframe").getAttribute("sandbox"), "");
    await page.getByLabel("Plain-text version").check();
    await page.waitForURL((url) => url.searchParams.get("format") === "text");
    await page.reload();
    assert.equal(await page.getByLabel("Plain-text version").isChecked(), true);
    await page.getByRole("link", { name: "Confirm your new email address", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/mailing/email-change");
    assert.equal(new URL(page.url()).searchParams.get("format"), "text");
    assert.equal(new URL(page.url()).searchParams.get("category"), "Plugin");
    assert.equal(new URL(page.url()).hash, "#factory-showroom-preview");
    await page.locator("pre").filter({ hasText: "Confirm your new email address" }).waitFor();
    await page.goBack();
    await page.locator("pre").filter({ hasText: "Accept your invitation" }).waitFor();
    await page.goForward();
    await page.locator("pre").filter({ hasText: "Confirm your new email address" }).waitFor();
    await page.getByLabel("Plain-text version").uncheck();
    await page.waitForURL((url) => !url.searchParams.has("format"));
    await preview.getByRole("heading", { name: "Confirm your new email address" }).waitFor();
    await page.goBack();
    await page.locator("pre").filter({ hasText: "Confirm your new email address" }).waitFor();
    await page.goto(`${baseURL}/mailing?format=invalid&brand=lodge`);
    await preview.getByRole("heading", { name: "Verify your email" }).waitFor();
    assert.equal(await page.getByLabel("Plain-text version").isChecked(), false);
    assert.equal(await page.getByRole("combobox").count(), 0);
    await preview.getByText("The Corner Factory", { exact: true }).waitFor();
    const navigation = page.getByRole("navigation", { name: "Preview navigation" });
    const reservations = navigation.getByRole("button", { name: "Reservations", exact: true });
    await reservations.press("Enter");
    const cancelled = navigation.getByRole("link", { name: "Your stay has been cancelled" });
    await cancelled.press("Enter");
    await page.waitForURL((url) => url.pathname === "/mailing/reservation-cancelled");
    await preview.getByRole("heading", { name: "Your stay has been cancelled" }).waitFor();
    assert.equal(await cancelled.evaluate((link) => document.activeElement === link), true);
    await page.goBack();
    await preview.getByRole("heading", { name: "Verify your email" }).waitFor();
    assert.equal(
      await navigation
        .getByRole("button", { name: "Account", exact: true })
        .getAttribute("aria-expanded"),
      "true",
    );
    assert.equal(await reservations.getAttribute("aria-expanded"), "true");
    assert.equal(await cancelled.evaluate((link) => document.activeElement === link), true);
    await page.goForward();
    await preview.getByRole("heading", { name: "Your stay has been cancelled" }).waitFor();
    assert.equal(await reservations.getAttribute("aria-expanded"), "true");
    assert.equal(await cancelled.evaluate((link) => document.activeElement === link), true);
  });

  await test("mailing retains the Corner palette on narrow screens and without images", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    await context.route("**/icon.png", (route) => route.abort());
    const page = await context.newPage();
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${baseURL}/mailing/reservation-confirmation`);
      for (const dark of [false, true]) {
        const toggle = page.getByRole("button", { name: "Dark mode", exact: true });
        if ((await toggle.getAttribute("aria-pressed")) !== String(dark)) await toggle.click();
        const email = page.frameLocator('iframe[title="Email preview"]');
        await email.getByText("The Corner Factory", { exact: true }).waitFor();
        const colors = await email.locator("body").evaluate((body) => ({
          background: getComputedStyle(body).backgroundColor,
          foreground: getComputedStyle(body).color,
          overflow: body.scrollWidth > body.clientWidth,
        }));
        assert.deepEqual(colors, {
          background: "rgb(255, 255, 255)",
          foreground: "rgb(0, 0, 0)",
          overflow: false,
        });
        assert.equal(await page.getByRole("combobox").count(), 0);
      }
    }
  });

  await test("Start serves deep links, SSR documents, locale redirects, and registry endpoints", async () => {
    for (const [path, heading] of [
      ["/", "Showcase"],
      ["/en/projects/new?customerId=acme", "New project"],
      ["/en/projects/website/drive", "Studio website"],
      ["/en/customers/acme/projects", "Acme Studio"],
      ["/en/admin/blogs", "Blog posts"],
      ["/en/blogs/make-room-for-better-ideas", "Make room for better ideas"],
    ]) {
      const response = await fetch(baseURL + path);
      assert.equal(response.status, 200, path);
      const html = await response.text();
      assert.match(html, new RegExp(heading));
      assert.match(html, /Showroom navigation/);
      assert.doesNotMatch(html, /\/_next\//);
    }
    const redirect = await fetch(`${baseURL}/projects/new?customerId=acme`, {
      redirect: "manual",
      headers: { "accept-language": "en" },
    });
    assert.equal(redirect.status, 307);
    assert.equal(new URL(redirect.headers.get("location")).pathname, "/en/projects/new");
    const endpoint = await fetch(`${baseURL}/r/projects.json`);
    assert.match(endpoint.headers.get("content-type"), /application\/json/);
    assert.equal((await endpoint.json()).name, "projects");
    assert.equal((await fetch(`${baseURL}/de/login`)).status, 404);
    assert.equal((await fetch(`${baseURL}/it/admin/blogs`)).status, 404);
    assert.equal((await fetch(`${baseURL}/xx/customers`)).status, 404);
    assert.equal((await fetch(`${baseURL}/missing-page`)).status, 404);
  });

  await test("auth navigation points to localized login", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    for (const locale of ["fr", "en"]) {
      await page.goto(`${baseURL}/${locale}/login`);
      await page.locator('[data-preview-ready="true"]').waitFor();
      const signIn = page
        .getByRole("navigation", { name: "Authentication examples" })
        .getByRole("link", { name: "Sign in", exact: true });
      assert.equal(await signIn.getAttribute("href"), `/${locale}/login`);
      assert.equal(await signIn.getAttribute("aria-current"), "page");
      assert.equal(
        await page.locator('link[rel="canonical"]').getAttribute("href"),
        `https://registry.the-corner.swiss/${locale}/login`,
      );
    }
    assert.equal((await fetch(`${baseURL}/en/change-password`)).status, 404);
    assert.equal(await page.locator('a[href$="/change-password"]').count(), 0);
    for (const path of ["forgot-password", "reset-password", "access-denied", "account"]) {
      await page.goto(`${baseURL}/en/${path}`);
      await page.locator('[data-preview-ready="true"]').waitFor();
      const loginLink = page.locator('a[href="/en/login"]').first();
      await loginLink.click();
      await page.waitForURL(`${baseURL}/en/login`);
    }
  });

  await test("directory filters persist in the URL across reloads and browser navigation", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    await page.goto(baseURL);
    await page.locator('[data-preview-ready="true"]').waitFor();
    const search = page.getByRole("searchbox", { name: "Search examples" });
    const cards = page.getByRole("region", { name: "Examples", exact: true }).getByRole("link");
    const allCount = await cards.count();
    const historyLength = await page.evaluate(() => history.length);

    await page.getByRole("button", { name: "Page", exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get("category") === "Page");
    await search.pressSequentially("faq");
    await page.waitForURL((url) => url.searchParams.get("search") === "faq");
    assert.equal(new URL(page.url()).searchParams.get("category"), "Page");
    assert.equal(await page.evaluate(() => history.length), historyLength);
    assert.equal(await search.evaluate((input) => document.activeElement === input), true);
    assert.equal(await cards.count(), 1);
    const filteredURL = page.url();

    const html = await (await fetch(filteredURL)).text();
    const serverState = await page.evaluate((html) => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      return {
        category: doc.querySelector(
          '#factory-showroom-preview fieldset button[aria-pressed="true"]',
        )?.textContent,
        search: doc.querySelector('input[type="search"]')?.value,
        titles: [...doc.querySelectorAll('section[aria-label="Examples"] h2')].map(
          (heading) => heading.textContent,
        ),
      };
    }, html);
    assert.match(serverState.category, /^Page/);
    assert.equal(serverState.search, "faq");
    assert.deepEqual(serverState.titles, ["FAQ"]);

    await page.reload();
    await page.locator('[data-preview-ready="true"]').waitFor();
    assert.equal(await search.inputValue(), "faq");
    assert.equal(
      await page.getByRole("button", { name: "Page", exact: true }).getAttribute("aria-pressed"),
      "true",
    );
    await cards.first().click();
    await page.waitForURL(`${baseURL}/en/faq`);
    await page.goBack();
    await page.waitForURL(filteredURL);
    assert.equal(await search.inputValue(), "faq");
    assert.equal(await cards.count(), 1);
    await page.goForward();
    await page.waitForURL(`${baseURL}/en/faq`);
    await page.goBack();
    await page.waitForURL(filteredURL);

    await page.getByRole("button", { name: "All", exact: true }).click();
    await page.waitForURL((url) => !url.searchParams.has("category"));
    assert.equal(await search.inputValue(), "faq");
    await page.getByRole("button", { name: "Page", exact: true }).click();
    await page.getByRole("button", { name: "Clear search examples", exact: true }).click();
    await page.waitForURL((url) => !url.searchParams.has("search"));
    assert.equal(new URL(page.url()).searchParams.get("category"), "Page");

    const specialSearch = "  café & tea? #1  ";
    await search.fill(specialSearch);
    await page.waitForURL((url) => url.searchParams.get("search") === specialSearch);
    await page.reload();
    await page.locator('[data-preview-ready="true"]').waitFor();
    assert.equal(await search.inputValue(), specialSearch);
    assert.equal(await cards.count(), 0);
    assert.equal(await page.getByRole("button", { name: "Reset filters", exact: true }).count(), 0);
    await page.getByRole("button", { name: "Clear search examples", exact: true }).click();
    await page.getByRole("button", { name: "All", exact: true }).click();
    await page.waitForURL((url) => !url.search);
    assert.equal(await search.inputValue(), "");
    assert.equal(await cards.count(), allCount);
    assert.equal(
      await page
        .getByRole("button", { name: "All", exact: true })
        .evaluate((button) => document.activeElement === button),
      true,
    );

    await page.goto(`${baseURL}/?category=unknown&search=faq`);
    assert.equal(
      await page.getByRole("button", { name: "All", exact: true }).getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(await search.inputValue(), "faq");
    assert.equal(await page.getByRole("heading", { name: "FAQ", exact: true }).count(), 1);
  });

  await test("every directory entry navigates and returns through a stable shared header", async (t) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    t.after(() => context.close());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(baseURL);
    await page.getByRole("heading", { name: "Showcase" }).waitFor();
    await page.locator('[data-preview-ready="true"]').waitFor();
    await page.getByRole("button", { name: "Plugin", exact: true }).click();
    assert.equal(await page.locator('main a[href="/en/login"]').count(), 1);
    const pluginIcons = new Map(
      await page
        .locator("main a h2")
        .evaluateAll((headings) =>
          headings.map((heading) => [
            heading.textContent.trim(),
            heading.querySelector('svg[aria-hidden="true"]')?.innerHTML,
          ]),
        ),
    );
    assert.ok([...pluginIcons.values()].every(Boolean), "each plugin title has a decorative icon");
    assert.equal(new Set(pluginIcons.values()).size, pluginIcons.size, "plugin icons are distinct");
    await page.getByRole("button", { name: "All", exact: true }).click();
    const destinations = await page
      .locator("main a[href]")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    assert.equal(new Set(destinations).size, destinations.length);
    assert.ok(destinations.includes("/table-pagination"));
    assert.equal(destinations.includes("/table-search"), false);
    assert.equal(destinations.filter((href) => href === "/en/menus").length, 1);
    assert.equal(destinations.includes("/en/admin/menus"), false);
    assert.equal(destinations.filter((href) => href === "/en/login").length, 1);
    const header = page.shell.getByRole("navigation", { name: "Showroom navigation" });
    const original = await header.boundingBox();
    const titles = new Set();
    const descriptions = new Set();
    for (const href of destinations) {
      await page.locator(`main a[href="${href}"]`).click();
      await page.waitForURL(baseURL + (href === "/categories" ? "/categories/new" : href));
      await page
        .locator(`link[rel="canonical"][href="https://registry.the-corner.swiss${href}"]`)
        .waitFor({ state: "attached", timeout: 5000 });
      const title = await page.title();
      const description = await page.locator('meta[name="description"]').getAttribute("content");
      assert.match(title, /\S.* \| Forge Registry$/, href);
      assert.ok(description.trim().length > 0, href);
      assert.equal(await page.locator('meta[property="og:title"]').getAttribute("content"), title);
      assert.equal(
        await page.locator('meta[property="og:description"]').getAttribute("content"),
        description,
      );
      assert.equal(titles.has(title), false, href);
      assert.equal(descriptions.has(description), false, href);
      titles.add(title);
      descriptions.add(description);
      assert.equal(
        await page.locator('link[rel="canonical"]').getAttribute("href"),
        `https://registry.the-corner.swiss${href}`,
        href,
      );
      if (href === "/en/intranet-sidebar") {
        for (const name of ["Customers", "Projects", "Employees"]) {
          assert.equal(
            await page.getByRole("link", { name, exact: true }).locator("svg").innerHTML(),
            pluginIcons.get(name),
            `${name} uses the same icon in its title and sidenav`,
          );
        }
      }
      assert.deepEqual(await header.boundingBox(), original, href);
      await header.getByRole("link", { name: "All components" }).click();
      await page.getByRole("heading", { name: "Showcase" }).waitFor();
    }
    assert.deepEqual(errors, []);
  });

  await test("SEO metadata is server rendered for demos, aliases, locales, and missing pages", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    const samplePages = [
      "/en/projects/website/drive",
      "/en/customers/acme/projects",
      "/en/blogs/make-room-for-better-ideas",
      "/en/admin/reservations/settings",
    ];
    for (const path of [
      "/",
      "/table-search",
      "/cookie-banner",
      "/newsletter",
      "/en/legal/privacy",
      "/en/legal/mentions",
      "/en/forgot-password",
      "/en/reset-password",
      "/en/access-denied",
      "/categories",
      ...samplePages,
      ...["fr", "en"].flatMap((locale) => [
        `/${locale}/contact`,
        `/${locale}/login`,
        `/${locale}/projects/new`,
        `/${locale}/admin/menus`,
      ]),
      "/missing-page",
      "/en/legal/missing",
      "/xx/customers",
    ]) {
      const response = await fetch(baseURL + path);
      const html = await response.text();
      const head = await page.evaluate((html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        return {
          title: doc.title,
          description: doc.querySelector('meta[name="description"]')?.getAttribute("content"),
          ogDescription: doc
            .querySelector('meta[property="og:description"]')
            ?.getAttribute("content"),
          twitterDescription: doc
            .querySelector('meta[name="twitter:description"]')
            ?.getAttribute("content"),
          canonical: doc.querySelector('link[rel="canonical"]')?.getAttribute("href"),
          robots: doc.querySelector('meta[name="robots"]')?.getAttribute("content"),
          titles: doc.querySelectorAll("title").length,
          descriptions: doc.querySelectorAll('meta[name="description"]').length,
        };
      }, html);
      assert.equal(head.titles, 1, path);
      assert.equal(head.descriptions, 1, path);
      assert.match(head.title, /\| Forge Registry$/);
      assert.ok(head.description.includes("React"), path);
      assert.equal(head.ogDescription, head.description, path);
      assert.equal(head.twitterDescription, head.description, path);
      if (response.status === 404 || path.endsWith("/new") || samplePages.includes(path)) {
        assert.equal(head.robots, "noindex, follow", path);
        assert.equal(head.canonical, undefined, path);
      } else {
        assert.equal(response.status, 200, path);
        assert.equal(head.canonical, `https://registry.the-corner.swiss${path}`, path);
      }
    }
  });

  await test("keyboard entry skips the showroom controls without changing the preview hash", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    for (const path of ["/en/projects", "/en/login", "/en/intranet#drive"]) {
      await page.goto(baseURL + path);
      await page.locator('[data-preview-ready="true"]').waitFor();
      await page.keyboard.press("Tab");
      assert.equal(
        await page.shell.evaluate(() => document.activeElement.textContent.trim()),
        "Skip to preview",
      );
      await page.keyboard.press("Enter");
      assert.equal(
        await page.evaluate(() => document.activeElement.id),
        "factory-showroom-preview",
      );
      assert.equal(page.url(), baseURL + path);
      await page.keyboard.press("Tab");
      assert.equal(
        await page.evaluate(() =>
          Boolean(document.activeElement.closest("#factory-showroom-preview")),
        ),
        true,
      );
    }
  });

  await test("plugin sidebar language switching retains URL context and respects unsaved editor guards", async (t) => {
    const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
    t.after(() => context.close());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const destination = "/admin/menus/30000000-0000-4000-8000-000000000001?search=keep#details";
    await page.goto(`${baseURL}/en${destination}`);
    await page.locator('[data-preview-ready="true"]').waitFor();
    const name = page.getByRole("textbox", { name: "Name *", exact: true });
    await name.fill("Unsaved menu translation");
    const header = page.shell.getByRole("navigation", { name: "Showroom navigation" });
    await header.getByRole("button", { name: "Dark mode", exact: true }).click();
    const sidebar = page.getByRole("complementary", { name: "Preview controls" });
    const switcher = sidebar.getByRole("link", { name: /switch language to/ });
    const menu = sidebar.getByRole("button", { name: "Language", exact: true });
    assert.equal(await header.getByRole("link", { name: /switch language to/ }).count(), 0);
    assert.equal(await switcher.isVisible(), false);
    await openPreviewControls(page);
    assert.equal(await menu.count(), 0);
    for (const [locale, language] of [
      ["fr", "Français"],
      ["en", "English"],
    ]) {
      const target = sidebar.getByRole("link", { name: `switch language to ${language}` });
      assert.equal((await target.textContent()).trim(), locale.toUpperCase());
      await target.press("Enter");
      if (locale === "fr") {
        const confirmation = page.getByRole("dialog", { name: "Keep your changes?", exact: true });
        await confirmation
          .getByRole("button", { name: "Cancel", exact: true })
          .filter({ hasText: "Cancel" })
          .click();
        await confirmation.waitFor({ state: "hidden" });
        assert.equal(page.url(), `${baseURL}/en${destination}`);
        assert.equal(await name.inputValue(), "Unsaved menu translation");
        assert.equal(
          (await context.cookies()).some((cookie) => cookie.name === "FORGE_LOCALE"),
          false,
        );
        await target.click();
        await confirmation.getByRole("button", { name: "Save", exact: true }).click();
      }
      await page.waitForURL(`${baseURL}/${locale}${destination}`);
      assert.equal(await name.inputValue(), "Unsaved menu translation");
      assert.equal(
        (await context.cookies()).find((cookie) => cookie.name === "FORGE_LOCALE")?.value,
        locale,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      assert.equal((await header.locator("..").boundingBox()).height, 56);
    }
    await page.goBack();
    await page.waitForURL(`${baseURL}/fr${destination}`);
    assert.equal((await switcher.textContent()).trim(), "EN");
    await page.goForward();
    await page.waitForURL(`${baseURL}/en${destination}`);
    await page.reload();
    await openPreviewControls(page);
    assert.equal((await switcher.textContent()).trim(), "FR");

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${baseURL}/en/blogs/make-room-for-better-ideas#article`);
    await switchPreviewLanguage(page, "Français");
    await page.waitForURL(`${baseURL}/fr/blogs/faire-place-idees#article`);
    await page.getByRole("heading", { name: "Faire de la place aux idées" }).waitFor();
    assert.equal(await menu.count(), 0);
    await switchPreviewLanguage(page, "English");
    await page.waitForURL(`${baseURL}/en/blogs/make-room-for-better-ideas#article`);
    await page.goto(`${baseURL}/en/blogs/a-quieter-kind-of-productivity`);
    assert.equal(await switcher.count(), 0);
    assert.equal(await menu.count(), 0);
    const editor = "/admin/blogs/b1000000-0000-4000-8000-000000000001";
    await page.goto(`${baseURL}/en${editor}`);
    assert.equal(await menu.count(), 0);
    await switchPreviewLanguage(page, "Français");
    await page.waitForURL(`${baseURL}/fr${editor}`);
    await page.getByRole("textbox", { name: "Titre", exact: true }).waitFor();
    await switchPreviewLanguage(page, "English");
    await page.waitForURL(`${baseURL}/en${editor}`);
    await page.getByRole("textbox", { name: "Title", exact: true }).waitFor();

    for (const path of ["/", "/newsletter", "/en/projects", "/fr/login"]) {
      await page.goto(baseURL + path);
      assert.equal(
        await page.getByRole("link", { name: /switch language to/, includeHidden: true }).count(),
        0,
      );
    }
    assert.deepEqual(errors, []);
  });

  await test("settings match the viewport from the first paint through hydration", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const width of [320, 639, 640, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(baseURL + "/cookie-banner");
      const toggle = page.getByRole("button", { name: "Settings", exact: true });
      const panel = page.locator("#factory-showroom-controls");
      const heading = page.getByRole("heading", { name: "Cookie banner", level: 1 });
      const defaultOpen = width >= 640;
      assert.equal(await toggle.getAttribute("aria-expanded"), String(defaultOpen));
      await toggle.press("Enter");
      assert.equal(await panel.isVisible(), !defaultOpen);
      await page.setViewportSize({ width: defaultOpen ? 320 : 1440, height: 900 });
      assert.equal(await panel.isVisible(), !defaultOpen);
      await page.setViewportSize({ width, height: 900 });

      const scripts = Promise.withResolvers();
      const holdScripts = async (route) => {
        if (route.request().resourceType() === "script") await scripts.promise;
        await route.continue();
      };
      await page.route("**/*", holdScripts);
      const reload = page.reload({ waitUntil: "commit" });
      let initialHeading;
      try {
        await page.locator('.showroom-frame[data-preview-ready="false"]').waitFor();
        await page.waitForFunction(
          () =>
            getComputedStyle(document.querySelector(".showroom-content")).containerName ===
            "showroom",
        );
        assert.equal(await toggle.isVisible(), true);
        assert.equal(await panel.isVisible(), defaultOpen);
        initialHeading = await heading.boundingBox();
        assert.ok(initialHeading);
      } finally {
        scripts.resolve();
        await reload;
        await page.unrouteAll({ behavior: "wait" });
      }
      await page.locator('.showroom-frame[data-preview-ready="true"]').waitFor();
      assert.equal(await toggle.getAttribute("aria-expanded"), String(defaultOpen));
      assert.equal(await panel.isVisible(), defaultOpen);
      assert.deepEqual(await heading.boundingBox(), initialHeading);
    }
    assert.deepEqual(errors, []);
  });

  await test("settings toggle preserves controls and releases preview space", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const width of [1440, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ["light", "dark"]) {
        await page.goto(`${baseURL}/en/admin/blogs`);
        await page.locator('[data-preview-ready="true"]').waitFor();
        const themeButton = page.getByRole("button", {
          name: `${theme === "dark" ? "Dark" : "Light"} mode`,
          exact: true,
        });
        if (await themeButton.count()) await themeButton.click();
        const toggle = page.getByRole("button", { name: "Settings", exact: true });
        await openPreviewControls(page);
        const panel = page.locator("#factory-showroom-controls");
        const heading = page.getByRole("heading", { name: "Preview controls", exact: true });
        assert.equal(await toggle.textContent(), "");
        assert.equal(await page.locator(".showroom-settings").count(), 0);
        const buttonBox = await toggle.boundingBox();
        const headingBox = await heading.boundingBox();
        assert.ok(buttonBox.x > headingBox.x + headingBox.width);
        assert.equal(buttonBox.y + buttonBox.height / 2, headingBox.y + headingBox.height / 2);
        const tooltip = page.getByRole("tooltip", { name: "Settings", exact: true });
        await page.mouse.move(0, 0);
        await toggle.hover();
        await tooltip.waitFor();
        await toggle.press("Escape");
        await tooltip.waitFor({ state: "hidden" });
        await page.mouse.move(0, 0);
        await toggle.press("Tab");
        await page.keyboard.press("Shift+Tab");
        await tooltip.waitFor();
        await toggle.press("Escape");
        await tooltip.waitFor({ state: "hidden" });
        const readOnly = panel.getByLabel("Read-only", { exact: true });
        await readOnly.check();
        const preview = page.locator("#factory-showroom-preview");
        const expanded = await preview.boundingBox();
        const activeBackground = await toggle.evaluate(
          (el) => getComputedStyle(el).backgroundColor,
        );
        assert.equal(await toggle.getAttribute("aria-expanded"), "true");
        await toggle.press("Enter");
        assert.equal(await toggle.getAttribute("aria-expanded"), "false");
        assert.equal(await panel.isVisible(), false);
        assert.equal(await heading.isVisible(), false);
        assert.equal(await toggle.isVisible(), true);
        assert.equal(await page.getByRole("navigation", { name: "Preview navigation" }).count(), 0);
        assert.notEqual(
          await toggle.evaluate((el) => getComputedStyle(el).backgroundColor),
          activeBackground,
        );
        const collapsed = await preview.boundingBox();
        if (width >= 1024) assert.ok(collapsed.width > expanded.width);
        else assert.ok(collapsed.y < expanded.y);
        if (width >= 640) assert.deepEqual(await toggle.boundingBox(), buttonBox);
        else assert.equal((await toggle.boundingBox()).y, collapsed.y + 16);
        assert.equal(await toggle.evaluate((el) => document.activeElement === el), true);
        await toggle.press("Tab");
        assert.equal(await panel.evaluate((el) => el.contains(document.activeElement)), false);
        await toggle.press("Space");
        assert.equal(await panel.isVisible(), true);
        assert.equal(await readOnly.isChecked(), true);
        assert.equal(await toggle.getAttribute("aria-expanded"), "true");
        assert.deepEqual(await preview.boundingBox(), expanded);
        await toggle.click();
        assert.equal(await panel.isVisible(), false);
        await toggle.click();
        assert.equal(await panel.isVisible(), true);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
      }
    }
    await page.goto(baseURL);
    assert.equal(await page.getByRole("button", { name: "Settings", exact: true }).count(), 0);
    assert.deepEqual(errors, []);
  });

  await test("collapsed smartphone settings share the blog editor language row", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    for (const width of [320, 375]) {
      await page.setViewportSize({ width, height: 850 });
      await page.goto(`${baseURL}/en/admin/blogs`);
      await page.locator('[data-preview-ready="true"]').waitFor();
      await page.getByRole("link", { name: "Make room for better ideas", exact: true }).click();
      const toggle = page.getByRole("button", { name: "Settings", exact: true });
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      const back = page.getByRole("link", { name: "Posts", exact: true });
      const backBox = await back.boundingBox();
      const toggleBox = await toggle.boundingBox();
      const languages = page.getByRole("tab", { name: /^(English|Français)$/ });
      assert.equal(await languages.count(), 2);
      for (const tab of await languages.all()) {
        const box = await tab.boundingBox();
        assert.ok(box.y < toggleBox.y + toggleBox.height && toggleBox.y < box.y + box.height);
        assert.ok(box.x + box.width < toggleBox.x);
      }
      assert.ok(backBox.y >= toggleBox.y + toggleBox.height);
      assert.equal((await page.locator("#factory-showroom-preview").boundingBox()).y, 56);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await toggle.click();
      assert.equal(await page.locator("#factory-showroom-controls").isVisible(), true);
      await toggle.click();
      await back.click();
      await page.waitForURL(`${baseURL}/en/admin/blogs`);
    }
    await page.goto(`${baseURL}/en/login`);
    await page.locator('[data-preview-ready="true"]').waitFor();
    const toggle = page.getByRole("button", { name: "Settings", exact: true });
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    const preview = await page.locator("#factory-showroom-preview").boundingBox();
    const gear = await toggle.boundingBox();
    assert.ok(preview.y >= gear.y + gear.height);
    assert.equal((await page.locator(".showroom-fill").boundingBox()).width, preview.width);
  });

  await test("bounded previews center in the window without overlapping desktop settings", async (t) => {
    const context = await browser.newContext();
    t.after(() => context.close());
    const page = await context.newPage();
    for (const path of ["/en/reservations", "/newsletter"]) {
      for (const width of [2048, 1600, 1440, 1024]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(baseURL + path);
        const toggle = page.getByRole("button", { name: "Settings", exact: true });
        await openPreviewControls(page);
        for (const open of [true, false]) {
          assert.equal(await toggle.getAttribute("aria-expanded"), String(open));
          const preview = await page.locator("#factory-showroom-preview").boundingBox();
          const controls = page.getByRole("complementary", { name: "Preview controls" });
          assert.equal(await controls.evaluate((el) => getComputedStyle(el).position), "fixed");
          const rail = await controls.boundingBox();
          const expectedLeft = Math.max(
            0,
            Math.min((width - preview.width) / 2, rail.x - preview.width),
          );
          assert.ok(Math.abs(preview.x - expectedLeft) < 1, `${path}: ${width}, open=${open}`);
          assert.ok(preview.x + preview.width <= rail.x + 1);
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true,
          );
          if (open) await toggle.click();
        }
      }
    }
  });

  await test("expanded settings stay beside desktop previews and stack on mobile", async (t) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    t.after(() => context.close());
    const page = await context.newPage();
    for (const path of ["/en/intranet", "/en/login", "/en/projects/new", "/en/admin/blogs"]) {
      await page.goto(baseURL + path);
      await page.locator('[data-preview-ready="true"]').waitFor();
      const controls = page.getByRole("complementary", { name: "Preview controls" });
      assert.equal(await controls.locator("details, summary").count(), 0);
      const rail = await controls.boundingBox();
      const preview = await page.locator("#factory-showroom-preview").boundingBox();
      assert.equal(rail.y, 56, path);
      assert.equal(
        rail.x + rail.width,
        await page.locator(".showroom-frame").evaluate((el) => el.getBoundingClientRect().right),
        path,
      );
      assert.ok(preview.x + preview.width <= rail.x, path);
      if (path === "/en/intranet") {
        await page.getByLabel("Use a custom topbar").check();
        assert.equal((await page.locator('[data-slot="sidebar"]').boundingBox()).y, 56);
      }
      if (path === "/en/login") {
        assert.equal(
          await page
            .locator(".showroom-fill")
            .evaluate((el) => parseFloat(getComputedStyle(el).minHeight)),
          844,
        );
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      assert.ok(Math.abs((await controls.boundingBox()).y - 56) < 1, path);
    }
    // Settings remain reachable when the desktop viewport is short.
    await page.setViewportSize({ width: 1024, height: 400 });
    await page.goto(`${baseURL}/en/projects`);
    await page.locator('[data-preview-ready="true"]').waitFor();
    await directoryState(page, "Error").click();
    await page.getByRole("alert").waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/en/login", "/en/projects", "/en/blogs", "/en/intranet-sidebar"]) {
        await page.goto(baseURL + path);
        await page.locator('[data-preview-ready="true"]').waitFor();
        await openPreviewControls(page);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
          path,
        );
        const rail = await page
          .getByRole("complementary", { name: "Preview controls" })
          .boundingBox();
        const preview = await page.locator("#factory-showroom-preview").boundingBox();
        assert.ok(rail.y + rail.height <= preview.y, path);
        const header = await page.shell
          .getByRole("navigation", { name: "Showroom navigation" })
          .locator("..")
          .boundingBox();
        assert.equal(header.height, 56);
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(baseURL);
    assert.equal(await page.locator(".showroom-controls").count(), 0);
    assert.equal((await page.locator("#factory-showroom-preview").boundingBox()).width, 1280);
  });
});
