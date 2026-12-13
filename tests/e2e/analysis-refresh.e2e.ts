import { expect, test } from "@playwright/test";
import { launchSeededApp, relaunchSeededApp } from "./support/electron-app";

test("a current library has no analysis refresh reminder", async () => {
  const launched = await launchSeededApp("full");
  try {
    expect(await launched.page.evaluate(() => window.tanda!.getAnalysisRefreshVersion())).toBeNull();
  } finally {
    await launched.close();
  }
});

test("an older track triggers a startup reminder until this version is dismissed", async () => {
  const launched = await launchSeededApp("full", (payload) => {
    payload.tracks[0]!.analysisPipelineVersion = 0;
  }, { preserveAnalysisRefreshReminder: true });
  let relaunched: Awaited<ReturnType<typeof relaunchSeededApp>> | undefined;
  let firstClosed = false;
  try {
    const { page } = launched;
    const version = await page.evaluate(() => window.tanda!.getAnalysisRefreshVersion());
    expect(version).toBeGreaterThan(0);
    const reminder = page.locator(".confirm-modal:visible", { hasText: "Library analysis update" });
    await reminder.getByRole("button", { name: "Remind me next time" }).click();
    await expect(reminder).toHaveCount(0);
    await page.reload();
    await expect(reminder).toBeVisible();
    await reminder.getByRole("button", { name: "Open Library settings" }).click();
    await expect(reminder).toHaveCount(0);
    await expect(page.locator('.settings-tab.active[data-tab="library"]')).toBeVisible();
    expect(await page.evaluate(() => window.tanda!.getAnalysisRefreshVersion())).toBe(version);
    await page.reload();
    await reminder.getByRole("button", { name: "Dismiss for this version" }).click();
    await expect.poll(() => page.evaluate(() => window.tanda!.getAnalysisRefreshVersion())).toBeNull();
    await launched.close({ cleanup: false });
    firstClosed = true;
    relaunched = await relaunchSeededApp(launched.tempRoot);
    expect(await relaunched.page.evaluate(() => window.tanda!.getAnalysisRefreshVersion())).toBeNull();
  } finally {
    if (relaunched) await relaunched.close();
    else if (!firstClosed) await launched.close();
  }
});
