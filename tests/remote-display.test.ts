import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, createHmac } from "node:crypto";
import { expect, it, vi } from "vitest";
import { RemoteDisplayService, remoteBackgroundAt } from "../app/src/main/remote-display";
import { RemoteDisplayPairing } from "../app/src/main/remote-display-pairing";
import { createDisplayPairingPeer } from "./remote-display-pairing-fixture";

it("accepts a single-use four-digit browser code and limits incorrect attempts", () => {
  const pairing = new RemoteDisplayPairing();
  pairing.load("legacy", null, vi.fn());
  const { code } = pairing.inviteBrowserWithCode();
  expect(code).toMatch(/^\d{4}$/);
  const token = pairing.acceptBrowserCode(code)!;
  expect(pairing.authenticate(token)).toBe(true);
  expect(pairing.acceptBrowserCode(code)).toBeNull();
  const next = pairing.inviteBrowserWithCode();
  const incorrect = next.code === "0000" ? "0001" : "0000";
  for (let attempt = 0; attempt < 5; attempt++) {
    expect(pairing.acceptBrowserCode(incorrect)).toBeNull();
  }
  expect(pairing.acceptBrowserCode(next.code)).toBeNull();
});
it("redeems browser invitations once, expires unused links, and revokes active sessions", () => {
  let now = 10_000;
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  try {
    const pairing = new RemoteDisplayPairing();
    pairing.load("legacy", null, vi.fn());
    const invitation = pairing.inviteBrowser();
    const token = pairing.acceptBrowser(invitation)!;
    expect(pairing.authenticate(token)).toBe(true);
    expect(pairing.acceptBrowser(invitation)).toBeNull();
    const unused = pairing.inviteBrowser();
    now += 5 * 60_000;
    expect(pairing.acceptBrowser(unused)).toBeNull();
    pairing.revokeAll();
    expect(pairing.authenticate(token)).toBe(false);
  } finally {
    clock.mockRestore();
  }
});

it("pairs each kiosk independently when several answer the same invitation", () => {
  const pairing = new RemoteDisplayPairing();
  pairing.load("legacy", null, vi.fn());
  const offer = () => {
    const kiosk = createDisplayPairingPeer();
    const id = pairing.invitation!;
    const hostKey = pairing.exchange(id, kiosk.peerKey)!;
    return { id, ...kiosk.derive(pairing.hostId, id, pairing.commitment!, hostKey) };
  };
  let first, second;
  do {
    pairing.start();
    first = offer();
    second = offer();
  } while (first.code === second.code);
  pairing.submit(second.code, true);
  expect(pairing.complete(first.id, first.proof)).toBeNull();
  expect(pairing.complete(second.id, second.proof)).not.toBeNull();
  expect(pairing.authenticate(first.token)).toBe(false);
  expect(pairing.authenticate(second.token)).toBe(true);
  pairing.start();
  first = offer();
  pairing.submit(first.code, true);
  expect(pairing.complete(first.id, first.proof)).not.toBeNull();
  expect(pairing.authenticate(first.token)).toBe(true);
  expect(pairing.authenticate(second.token)).toBe(true);
});

it("closes the invitation after three incorrect four-digit codes", () => {
  const pairing = new RemoteDisplayPairing();
  pairing.load("legacy", null, vi.fn());
  pairing.start();
  const id = pairing.invitation!;
  const kiosk = createDisplayPairingPeer();
  const hostKey = pairing.exchange(id, kiosk.peerKey)!;
  const { code, proof, token } = kiosk.derive(pairing.hostId, id, pairing.commitment!, hostKey);
  const incorrect = code === "1234" ? "0000" : "1234";
  for (let attempt = 0; attempt < 3; attempt++) {
    expect(() => pairing.submit(incorrect, true)).toThrow("Invalid display pairing code");
  }
  expect(pairing.status()).toBe("idle");
  expect(pairing.complete(id, proof)).toBeNull();
  expect(pairing.authenticate(token)).toBe(false);
});

it("keeps guest credentials in memory, expires them and rejects expired invitations", () => {
  let now = 10_000;
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  try {
    const pairing = new RemoteDisplayPairing();
    const save = vi.fn();
    pairing.load("legacy", null, save);
    const issue = () => {
      pairing.start();
      const id = pairing.invitation!;
      const peer = createDisplayPairingPeer();
      const key = pairing.exchange(id, peer.peerKey)!;
      const derived = peer.derive(pairing.hostId, id, pairing.commitment!, key);
      pairing.submit(derived.code, false);
      return { id, ...derived };
    };
    const guest = issue();
    expect(pairing.complete(guest.id, guest.proof)).toMatchObject({ remember: false });
    expect(pairing.authenticate(guest.token)).toBe(true);
    expect(save).not.toHaveBeenCalled();
    now += 12 * 60 * 60 * 1000;
    expect(pairing.authenticate(guest.token)).toBe(false);
    const stale = issue();
    now += 120_000;
    expect(pairing.complete(stale.id, stale.proof)).toBeNull();
    expect(pairing.authenticate(stale.token)).toBe(false);
  } finally {
    clock.mockRestore();
  }
});

it("pairs through the HTTP API, remembers a host across restart and revokes it", async () => {
  const service = new RemoteDisplayService(async () => [], 0, false, "127.0.0.1");
  let saved: string | null = null;
  const persist = (value: string) => { saved = value; };
  const legacy = "test-legacy-token";
  const mac = (key: string, value: string) => createHmac("sha256", key).update(value).digest("hex");
  const base = () => {
    const status = service.status();
    if (!status.running) throw Error("Display service did not start");
    return status.url.replace("tanda-forge.local", "127.0.0.1") + "/api/display/v1";
  };
  try {
    service.pairing.load(legacy, saved, persist);
    await service.start(legacy);
    service.pairing.start();
    const { hostId, invitation, commitment } = await (await fetch(base() + "/info")).json();
    const peer = createDisplayPairingPeer();
    const exchange = await fetch(base() + "/pair/exchange", { method: "POST", headers: {
      "X-Display-Invitation": invitation, "X-Display-Public-Key": peer.peerKey,
    } });
    const { publicKey } = await exchange.json();
    const { code, proof, token } = peer.derive(hostId, invitation, commitment, publicKey);
    const pair = (proof: string) => fetch(base() + "/pair", { method: "POST", headers: {
      "X-Display-Invitation": invitation, "X-Display-Proof": proof,
    } });
    expect((await pair(proof)).status).toBe(403);
    service.pairing.submit(code, true);
    expect((await pair("0".repeat(64))).status).toBe(403);
    const receipt = await (await pair(proof)).json();
    expect(receipt).toEqual({ remember: true, proof: mac(token, "accepted:1") });
    expect(await (await pair(proof)).json()).toEqual(receipt);
    expect(service.pairing.status()).toBe("paired");
    const state = () => fetch(base() + "/state", { headers: { Authorization: `Bearer ${token}` } });
    expect((await state()).status).toBe(200);
    service.stop();
    service.pairing.load(legacy, saved, persist);
    await service.start(legacy);
    expect((await (await fetch(base() + "/info")).json()).hostId).toBe(hostId);
    const nonce = "f".repeat(48);
    const verified = await fetch(base() + "/pair/verify", { headers: {
      "X-Display-Credential": createHash("sha256").update(token).digest("hex"), "X-Display-Nonce": nonce,
    } });
    expect(await verified.json()).toEqual({ proof: mac(token, `host:${hostId}:${nonce}`) });
    expect((await state()).status).toBe(200);
    const stream = await fetch(base() + "/events", { headers: { Authorization: `Bearer ${token}` } });
    expect(stream.status).toBe(200);
    const reader = stream.body!.getReader();
    const decoder = new TextDecoder();
    expect(decoder.decode((await reader.read()).value)).toContain("event: display-state");
    service.update({ mode: "cortina", title: "Cortina" });
    expect(decoder.decode((await reader.read()).value)).toContain('"mode":"cortina"');
    service.revokePairedDisplays();
    const closed = await reader.read().then(({ done }) => done, () => true);
    expect(closed).toBe(true);
    expect((await state()).status).toBe(401);
  } finally {
    service.stop();
  }
});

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
    await service.selectLocalBackground(normal, "images", [{ path: cortina, group: "cortina_images" }]);
    let snapshot = await state();
    expect(snapshot.background.timeline.assetIds).toEqual([snapshot.background.normalAssets[0].id]);
    expect(snapshot.background.upcomingAssetIds.cortina_images).toBe(snapshot.background.cortinaAssets[0].id);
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
