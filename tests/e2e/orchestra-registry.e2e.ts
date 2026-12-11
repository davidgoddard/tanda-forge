import { expect, test, type Page } from "@playwright/test";
import { launchSeededApp } from "./support/electron-app";

const openOrchestras = async (page: Page) => {
  await page.locator("#open-settings").click();
  await page.locator('button[data-tab="orchestras"]').click();
};

test("orchestra settings save and reload a filtered registry entry", async () => {
  const { page, close } = await launchSeededApp("full");
  try {
    await openOrchestras(page);
    const rows = page.locator("#orchestra-list .orchestra-row");
    await page.locator("#orchestra-add").click();
    await rows.last().locator("input").first().fill("Registry Test Orchestra");
    await rows.last().locator("textarea").fill("Registry Test Alias");
    await page.locator("#orchestra-save").click();
    const filter = page.locator("#orchestra-filter");
    await filter.fill("Registry Test Alias");
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator("input").first()).toHaveValue("Registry Test Orchestra");
    await page.reload();
    await page.waitForFunction(() => performance.getEntriesByName("tanda:workspace-ready").length > 0);
    await openOrchestras(page);
    await filter.fill("Registry Test Alias");
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator("input").first()).toHaveValue("Registry Test Orchestra");
  } finally {
    await close();
  }
});
