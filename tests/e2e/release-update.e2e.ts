import { expect, test } from "@playwright/test";
import { launchSeededApp, relaunchSeededApp } from "./support/electron-app";

test("skips only the selected app release across restarts", async () => {
  let launched = await launchSeededApp("empty");
  const showRelease = async (version: string) => {
    await launched.app.evaluate(({ ipcMain }, latestVersion) => {
      ipcMain.removeHandler("app:getReleaseUpdateInfo");
      ipcMain.handle("app:getReleaseUpdateInfo", () => ({
        currentVersion: "0.5.4",
        latestVersion,
        releasesUrl: "https://github.com/davidgoddard/tanda-forge/releases/",
      }));
    }, version);
    await launched.page.reload();
  };
  const prompt = () => launched.page.locator(".confirm-modal:not(.hidden)")
    .filter({ hasText: "New version available" });

  try {
    await showRelease("0.5.10");
    await prompt().getByRole("button", { name: "Later" }).click();
    await showRelease("0.5.10");
    await prompt().getByRole("button", { name: "Skip this version" }).click();
    await expect.poll(() => launched.page.evaluate(() => localStorage.getItem("tanda-skipped-release-version")))
      .toBe("0.5.10");

    const root = launched.tempRoot;
    await launched.close({ cleanup: false });
    launched = await relaunchSeededApp(root);
    await showRelease("0.5.10");
    // The startup prompt is scheduled after a short delay.
    await expect(prompt().waitFor({ state: "visible", timeout: 1500 })).rejects.toThrow();
    await showRelease("0.5.11");
    await expect(prompt()).toContainText("0.5.11");
    await prompt().getByRole("button", { name: "Later" }).click();
  } finally {
    await launched.close();
  }
});
