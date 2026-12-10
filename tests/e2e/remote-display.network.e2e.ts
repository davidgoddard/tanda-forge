import fs from "fs";
import path from "path";
import { createDisplayPairingPeer } from "../remote-display-pairing-fixture";
import { test, expect, type Page } from "@playwright/test";
import { launchSeededApp } from "./support/electron-app";

// These tests bind a LAN server and may trigger operating-system firewall prompts.
process.env.TANDA_TEST_DISPLAY_EPHEMERAL = "1";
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

      const [first, second] = await board.evaluate(async () => window.tanda!.listDisplayBackgrounds("images"));
      await board.evaluate(({ firstId, secondId }) => window.tanda!.selectDisplayBackground(firstId, [secondId]), {
        firstId: first.id,
        secondId: second.id,
      });
      const { code } = await launched.page.evaluate(() => window.tanda!.inviteBrowserDisplay());
      const viewerWindow = launched.app.waitForEvent("window");
      await launched.app.evaluate(({ BrowserWindow }, address) => {
        const viewer = new BrowserWindow({ show: false, webPreferences: { sandbox: true, backgroundThrottling: false } });
        void viewer.loadURL(address);
      }, base.replace("/api/display/v1", "/display") + "#" + code);
      const viewer = await viewerWindow;
      await viewer.emulateMedia({ reducedMotion: "no-preference" });
      const layers = viewer.locator(".board-background:not([hidden])");
      await expect(layers).toHaveCount(1);
      const originalSrc = await layers.getAttribute("src");
      await board.evaluate(id => window.tanda!.selectDisplayBackground(id), second.id);
      await expect(layers).toHaveCount(2);
      await expect(layers).toHaveCount(1);
      await expect(layers).not.toHaveAttribute("src", originalSrc!);
      await viewer.close();
    } finally { await launched.close(); }
  });

  test("remote display settings start and stop the HTTP service", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('button[data-tab="display-board"]').click();
      const displaySettings = page.locator('.settings-tab[data-tab="display-board"]');
      await expect(displaySettings.locator(".settings-group")).toHaveCount(4);
      await expect(displaySettings.getByRole("region", { name: "Backgrounds" })
        .locator("#display-image-dim")).toBeVisible();
      await expect(displaySettings.getByRole("region", { name: "Text and spacing" })
        .locator("#display-edge-padding")).toBeVisible();
      const toggle = page.locator("#display-remote-enabled");
      await expect(toggle).not.toBeChecked();
      await toggle.check();
      const urls = page.locator("#display-remote-urls");
      await expect(urls).toContainText(/tanda-forge\.local:\d+/);
      await expect(urls).toBeHidden();
      const port = (await urls.textContent())?.match(/tanda-forge\.local:(\d+)/)?.[1];
      const base = `http://127.0.0.1:${port}/api/display/v1`;
      await expect(page.locator("#display-remote-token")).toBeHidden();
      await page.locator("#display-remote-manual summary").click();
      await expect(urls).toBeVisible();
      await expect(page.locator("#display-remote-token")).toBeVisible();
      await expect(page.locator("#display-remote-token")).toHaveValue(/^[\w-]{43}$/);
      const token = await page.locator("#display-remote-token").inputValue();
      const response = await fetch(base + "/state", { headers: { Authorization: `Bearer ${token}` } });
      expect(response.ok).toBe(true);
      expect(await response.json()).toMatchObject({ apiVersion: 1, display: { mode: "normal" } });

      await page.locator("#display-pair-start").click();
      const { hostId, invitation, commitment } = await (await fetch(base + "/info")).json();
      expect(invitation).toMatch(/^[a-f0-9]{48}$/);
      const peer = createDisplayPairingPeer();
      const exchange = await fetch(base + "/pair/exchange", { method: "POST", headers: {
        "X-Display-Invitation": invitation, "X-Display-Public-Key": peer.peerKey,
      } });
      const { publicKey } = await exchange.json();
      const paired = peer.derive(hostId, invitation, commitment, publicKey);
      await page.locator("#display-pair-code").fill(paired.code);
      await page.locator("#display-pair-submit").click();
      await expect(page.locator("#display-pair-status")).toContainText("Waiting for the display");
      const receipt = await fetch(base + "/pair", { method: "POST", headers: {
        "X-Display-Invitation": invitation, "X-Display-Proof": paired.proof,
      } });
      expect(receipt.ok).toBe(true);
      await expect(page.locator("#display-pair-status")).toHaveText("Display paired.");
      expect((await fetch(base + "/state", {
        headers: { Authorization: `Bearer ${paired.token}` },
      })).ok).toBe(true);

      await page.locator("#display-browser-invite").click();
      const browserLink = page.locator("#display-browser-address");
      await expect(browserLink).toBeVisible();
      const url = new URL(await browserLink.inputValue());
      expect(url.hash).toMatch(/^#\d{4}$/);
      const browserCode = page.locator("#display-browser-code");
      await expect(browserCode).toBeVisible();
      await expect(browserCode).toHaveText(url.hash.slice(1));
      const qr = page.locator("#display-browser-qr");
      const qrOption = page.getByRole("button", { name: "QR code", exact: true });
      await expect(qr).toBeHidden();
      await qrOption.click();
      await expect(qr).toBeVisible();
      await expect(qr).toHaveAttribute("src", /^data:image\/png;base64,/);
      await qrOption.click();
      await expect(qr).toBeHidden();
      const origin = `http://127.0.0.1:${port}`;
      await page.evaluate(() => window.tanda!.updateDisplay({ mode: "normal" }));
      const browserWindow = launched.app.waitForEvent("window");
      await launched.app.evaluate(({ BrowserWindow }, address) => {
        const viewer = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
        void viewer.loadURL(address);
      }, origin + url.pathname);
      const browserPage = await browserWindow;
      await expect(browserPage.locator("main#board")).toBeAttached();
      await browserPage.getByLabel("Four-digit browser display code").fill(url.hash.slice(1));
      await browserPage.getByRole("button", { name: "Connect", exact: true }).click();
      await expect(browserPage.locator("#status")).toHaveText("Connected. Waiting for playback…");
      await browserPage.evaluate(() => {
        // Simulate the browser's fullscreen events without switching the host display.
        let active = false;
        const root = document.documentElement;
        Object.defineProperty(document, "fullscreenElement", { get: () => active ? root : null });
        root.requestFullscreen = async () => {
          active = true;
          document.dispatchEvent(new Event("fullscreenchange"));
        };
        document.exitFullscreen = async () => {
          active = false;
          document.dispatchEvent(new Event("fullscreenchange"));
        };
      });
      const fullscreen = browserPage.getByRole("button", { name: "Full screen", exact: true });
      await fullscreen.click();
      await expect(fullscreen).toBeHidden();
      await browserPage.evaluate(() => document.exitFullscreen());
      await expect(fullscreen).toBeVisible();
      expect(new URL(browserPage.url()).hash).toBe("");
      expect((await fetch(base + "/browser/connect", {
        method: "POST", headers: { "X-Display-Code": url.hash.slice(1) },
      })).status).toBe(403);
      await page.evaluate(() => window.tanda!.updateDisplay({
        mode: "cortina", title: "Browser cortina", artist: "Next tanda: Vals",
      }));
      await expect(browserPage.locator("#title")).toHaveText("Browser cortina");
      await expect(browserPage.locator("#artist")).toHaveText("Next tanda: Vals");
      await expect(browserPage.locator("#board")).toHaveCSS("justify-content", "center");
      await expect(browserPage.locator("#tanda")).toBeHidden();
      await expect(browserPage.locator("#status")).toBeHidden();
      await browserPage.close();

      await toggle.uncheck();
      await expect(page.locator("#display-remote-connection")).toBeHidden();
      await expect(fetch(base + "/info")).rejects.toThrow();
    } finally {
      await launched.close();
    }
  });

});
