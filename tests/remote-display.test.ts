import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { RemoteDisplayService, remoteBackgroundAt } from "../app/src/main/remote-display";

it("uses the same schedule for clients joining at different times", () => {
  const assets = ["a", "b", "c"].map((id) => ({ id, url: id, size: 1, mimeType: "image/png" }));
  expect(remoteBackgroundAt(assets, 1000, 5000, 5999)).toMatchObject({
    currentAssetId: "a", nextAssetId: "b", nextTransitionAtMs: 6000,
  });
  expect(remoteBackgroundAt(assets, 1000, 5000, 9000)).toMatchObject({
    currentAssetId: "b", nextAssetId: "c", nextTransitionAtMs: 11000,
  });
  expect(remoteBackgroundAt(assets, 1000, 5000, 16000)?.currentAssetId).toBe("a");
});

it("serves authenticated snapshots, events and approved assets until disabled", async () => {
  const dir = await mkdtemp(join(tmpdir(), "tanda-remote-"));
  const image = join(dir, "background.png");
  const service = new RemoteDisplayService(
    async (group) => group === "images" ? [image] : [], 0, false, "127.0.0.1",
  );
  try {
    await writeFile(image, "test asset");
    service.update({ mode: "normal", title: "Now playing", useBackgroundImages: true, avLagMs: 750 });
    await service.start("test-token");
    const status = service.status();
    if (!status.running) throw new Error("Service failed to start");
    const base = status.url.replace("tanda-forge.local", "127.0.0.1") + "/api/display/v1";
    const opts = { headers: { Authorization: "Bearer test-token" } };
    expect((await fetch(base + "/state")).status).toBe(401);
    expect((await fetch(base + "/state", { ...opts, method: "POST" })).status).toBe(405);
    const getState = async () => (await fetch(base + "/state", opts)).json();
    await expect.poll(async () => (await getState()).background.normalAssets.length).toBe(1);
    const state = await getState();
    const asset = state.background.normalAssets[0];
    expect(state.background.timeline.currentAssetId).toBe(asset.id);
    expect(state.display).toMatchObject({ title: "Now playing", avLagMs: 750 });
    const download = await fetch(new URL(asset.url, base), opts);
    expect(download.headers.get("Content-Type")).toBe("image/png");
    expect(await download.text()).toBe("test asset");

    const stream = await fetch(base + "/events", opts);
    const reader = stream.body!.getReader();
    const decode = new TextDecoder();
    expect(decode.decode((await reader.read()).value)).toContain('"title":"Now playing"');
    service.update({ mode: "normal", title: "", useBackgroundImages: false });
    expect(decode.decode((await reader.read()).value)).toContain('"title":""');
    await reader.cancel();
    expect((await getState()).background.timeline).toBeNull();
    expect((await fetch(new URL(asset.url, base), opts)).status).toBe(404);
    service.stop();
    expect(service.status().running).toBe(false);
    await expect(fetch(base + "/info")).rejects.toThrow();
  } finally {
    service.stop();
    await rm(dir, { recursive: true, force: true });
  }
});

it("mirrors the desktop selection and dimming without mixing image groups", async () => {
  const dir = await mkdtemp(join(tmpdir(), "tanda-selection-"));
  const normal = join(dir, "normal.png"), cortina = join(dir, "cortina.png");
  const service = new RemoteDisplayService(async group => group === "images" ? [normal] : [cortina], 0, false, "127.0.0.1");
  try {
    await writeFile(normal, "normal"); await writeFile(cortina, "cortina");
    service.update({ mode: "normal", useBackgroundImages: true, imageDimOpacity: 0.25 });
    await service.start("token");
    const status = service.status(); if (!status.running) throw new Error("not running");
    const base = status.url.replace("tanda-forge.local", "127.0.0.1") + "/api/display/v1";
    const state = async () => (await fetch(base + "/state", { headers: { Authorization: "Bearer token" } })).json();
    await expect.poll(async () => (await state()).background.cortinaAssets.length).toBe(1);
    await service.selectLocalBackground(normal, "images");
    let snapshot = await state();
    expect(snapshot.background.timeline.assetIds).toEqual([snapshot.background.normalAssets[0].id]);
    expect(snapshot.background.dimOpacity).toBe(0.25);
    service.update({ mode: "cortina", useBackgroundImages: true, imageDimOpacity: 0.8 });
    await service.selectLocalBackground(cortina, "cortina_images");
    snapshot = await state();
    expect(snapshot.background.timeline.assetIds).toEqual([snapshot.background.cortinaAssets[0].id]);
    expect(snapshot.background.dimOpacity).toBe(0);
    await service.selectLocalBackground(null);
    expect((await state()).background.timeline).toBeNull();
    service.releaseLocalBackground();
    expect((await state()).background.timeline).not.toBeNull();
  } finally { service.stop(); await rm(dir, { recursive: true, force: true }); }
});

it("validates and caches device-sized images behind authentication", async () => {
  const dir = await mkdtemp(join(tmpdir(), "tanda-resize-"));
  const image = join(dir, "image.png");
  const requests: number[][] = [];
  const service = new RemoteDisplayService(async group => group === "images" ? [image] : [], 0, false, "127.0.0.1",
    async (_file, width, height) => { requests.push([width, height]); return Buffer.from("resized JPEG"); });
  try {
    await writeFile(image, "original");
    service.update({ useBackgroundImages: true }); await service.start("token");
    const status = service.status(); if (!status.running) throw new Error("not running");
    const base = status.url.replace("tanda-forge.local", "127.0.0.1") + "/api/display/v1";
    const opts = { headers: { Authorization: "Bearer token" } };
    const state = async () => (await fetch(base + "/state", opts)).json();
    await expect.poll(async () => (await state()).background.normalAssets.length).toBe(1);
    const asset = base + "/assets/" + (await state()).background.normalAssets[0].id;
    expect((await fetch(asset + "?width=1280&height=720")).status).toBe(401);
    for (const query of ["width=0&height=720", "width=9999&height=720", "width=10.5&height=20", "width=1280"]) {
      expect((await fetch(asset + "?" + query, opts)).status).toBe(400);
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await fetch(asset + "?width=1280&height=720", opts);
      expect(response.headers.get("content-type")).toBe("image/jpeg");
      expect(await response.text()).toBe("resized JPEG");
    }
    expect(requests).toEqual([[1280, 720]]);
    expect(await (await fetch(asset, opts)).text()).toBe("original");
    service.update({ useBackgroundImages: false });
    expect((await fetch(asset + "?width=1280&height=720", opts)).status).toBe(404);
  } finally { service.stop(); await rm(dir, { recursive: true, force: true }); }
});
