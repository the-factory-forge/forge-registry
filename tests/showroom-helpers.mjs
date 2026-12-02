export async function openPreviewControls(page) {
  const toggle = page.locator(
    'button[aria-controls="factory-showroom-controls"][aria-expanded="false"]',
  );
  if (await toggle.count()) await toggle.click();
}

export async function switchPreviewLanguage(page, language) {
  await openPreviewControls(page);
  const controls = page.getByRole("complementary", { name: "Preview controls" });
  await controls.getByRole("link", { name: `switch language to ${language}` }).click();
}

export function directoryState(page, name) {
  return page
    .getByRole("group", { name: "Directory state", exact: true })
    .getByRole("button", { name, exact: true });
}

export async function openShowroomPlugin(page, name) {
  await page.getByRole("button", { name: "Search registry", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search registry examples" }).fill(name);
  await page
    .getByRole("dialog", { name: "Search registry" })
    .getByRole("link", {
      name: new RegExp(`^${name} Plugin `),
    })
    .click();
}
