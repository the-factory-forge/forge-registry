import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { chromium } from "playwright";
import { createServer } from "vite-plus";

await test("PDF reader works without a native viewer under restrictive CSP", async () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const temporary = await mkdtemp(join(tmpdir(), "forge-pdf-preview-"));
  const profile = join(temporary, "profile");
  await mkdir(join(profile, "Default"), { recursive: true });
  await writeFile(
    join(profile, "Default/Preferences"),
    JSON.stringify({ plugins: { always_open_pdf_externally: true } }),
  );
  const server = await createServer({
    configFile: false,
    root,
    cacheDir: join(temporary, "vite"),
    plugins: [tailwindcss(), react()],
    optimizeDeps: { entries: ["tests/fixtures/pdf-preview.html"] },
    resolve: { alias: { "@/components": join(root, "registry/components") } },
    server: {
      host: "127.0.0.1",
      port: 0,
      headers: {
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; connect-src 'self' ws:; object-src 'none'; frame-src 'self'",
      },
    },
  });
  let context;
  try {
    await server.listen();
    const { port } = server.httpServer.address();
    context = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: true,
      viewport: { width: 1100, height: 900 },
    });
    const page = await context.newPage();
    const violations = [];
    await page.addInitScript(() =>
      document.addEventListener("securitypolicyviolation", (event) =>
        console.error(`CSP violation: ${event.violatedDirective}`),
      ),
    );
    page.on("console", (message) => {
      if (/CSP violation:/.test(message.text())) violations.push(message.text());
    });
    await page.goto(`http://127.0.0.1:${port}/tests/fixtures/pdf-preview.html`);
    assert.equal(await page.evaluate(() => navigator.pdfViewerEnabled), false);
    await page.locator('canvas[data-rendered-page="1"]').waitFor({ state: "visible" });
    assert.match(
      await page.getByRole("region", { name: "Document preview", exact: true }).textContent(),
      /Invoice preview/,
    );
    await page.getByRole("button", { name: "Next PDF page", exact: true }).click();
    await page.locator('canvas[data-rendered-page="2"]').waitFor({ state: "visible" });
    assert.match(
      await page.getByRole("region", { name: "Document preview", exact: true }).textContent(),
      /Report second page/,
    );
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    assert.equal(await page.getByLabel("PDF zoom", { exact: true }).textContent(), "125 %");
    for (const color of ["light", "dark"]) {
      await page
        .locator("html")
        .evaluate((element, color) => element.classList.toggle("dark", color === "dark"), color);
      await page.setViewportSize({ width: 390, height: 844 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.getByRole("button", { name: "Invalid document", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "Unable to display this PDF" }).waitFor();
    assert.deepEqual(violations, []);
  } finally {
    await context?.close();
    await server.close();
    await rm(temporary, { recursive: true, force: true });
  }
});
