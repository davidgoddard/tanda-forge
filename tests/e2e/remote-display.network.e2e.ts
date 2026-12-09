import fs from "fs";
import path from "path";
import { test, expect, type Page } from "@playwright/test";
import { launchSeededApp } from "./support/electron-app";

// These tests bind a LAN server and may trigger operating-system firewall prompts.
const openSettings = async (page: Page) => {
  const panel = page.locator("#settings-panel");
  if ((await panel.getAttribute("aria-hidden")) === "false") {
    return;
  }
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await page.locator("#open-settings").click();
    try {
      await expect(panel).toHaveAttribute("aria-hidden", "false", { timeout: 3000 });
      return;
    } catch (error) {
      if (attempt === 3) {
        throw error;
      }
      await page.waitForTimeout(150);
    }
  }
};

test.describe("Remote display network integration", () => {
  test("remote display mirrors the desktop image and serves a device-sized JPEG", async () => {
    const launched = await launchSeededApp("full");
    try {
      const root = path.join(launched.tempRoot, "backgrounds");
      fs.mkdirSync(path.join(root, "images"), { recursive: true });
      for (const name of ["first.png", "second.png"]) {
        fs.copyFileSync(path.join(process.cwd(), "app/resources/icons/icon.png"), path.join(root, "images", name));
      }
      await launched.page.evaluate(async rootPath => { await window.tanda!.addRoot("background", rootPath); }, root);
      const status = await launched.page.evaluate(() => window.tanda!.setRemoteDisplayEnabled(true));
      if (!status.running) throw new Error("Remote display did not start");
      const base = status.url.replace("tanda-forge.local", "127.0.0.1") + "/api/display/v1";
      const options = { headers: { Authorization: `Bearer ${status.token}` } };
      const boardPromise = launched.app.waitForEvent("window");
      await launched.page.evaluate(() => window.tanda!.openDisplay());
      const board = await boardPromise;
      await board.waitForLoadState("domcontentloaded");
      await launched.page.evaluate(() => window.tanda!.updateDisplay({
        mode: "normal", title: "Remote image test", useBackgroundImages: true, imageDimOpacity: 0.2,
      }));
      const snapshot = async () => (await fetch(base + "/state", options)).json();
      await expect.poll(async () => (await snapshot()).background.timeline?.assetIds.length).toBe(1);
      const state = await snapshot();
      expect(state.background.normalAssets).toHaveLength(2);
      expect(state.background.dimOpacity).toBe(0.2);
      const selected = state.background.timeline.currentAssetId;
      const response = await fetch(base + "/assets/" + selected + "?width=320&height=180", options);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/jpeg");
      const bytes = Array.from(new Uint8Array(await response.arrayBuffer()));
      const dimensions = await launched.app.evaluate(({ nativeImage }, data) =>
        nativeImage.createFromBuffer(Buffer.from(data)).getSize(), bytes);
      expect(dimensions).toEqual({ width: 320, height: 180 });
    } finally { await launched.close(); }
  });

  test("remote display settings start and stop the HTTP service", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    const base = "http://127.0.0.1:45821/api/display/v1";
    try {
      await openSettings(page);
      await page.locator('button[data-tab="display-board"]').click();
      const toggle = page.locator("#display-remote-enabled");
      await expect(toggle).not.toBeChecked();
      await toggle.check();
      await expect(page.locator("#display-remote-urls")).toContainText("tanda-forge.local:45821");
      await expect(page.locator("#display-remote-token")).toHaveValue(/^[\w-]{43}$/);
      const token = await page.locator("#display-remote-token").inputValue();
      const response = await fetch(base + "/state", { headers: { Authorization: `Bearer ${token}` } });
      expect(response.ok).toBe(true);
      expect(await response.json()).toMatchObject({ apiVersion: 1, display: { mode: "normal" } });

      await toggle.uncheck();
      await expect(page.locator("#display-remote-connection")).toBeHidden();
      await expect(fetch(base + "/info")).rejects.toThrow();
    } finally {
      await launched.close();
    }
  });

});
