import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { constants, type Stats } from "node:fs";
import { open, realpath, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { hostname, networkInterfaces } from "node:os";
import { extname } from "node:path";
import { pipeline } from "node:stream/promises";
import { Bonjour } from "bonjour-service";
import type { DisplayUpdatePayload, RemoteDisplayStatus } from "../shared/types";

const BASE = "/api/display/v1";
const HOST = "tanda-forge.local";
const PORT = 45821;
const REFRESH_MS = 15_000;
const FADE_MS = 2500;
const MODE_TRANSITION_LEAD_MS = 500;
const GROUPS = ["images", "cortina_images"] as const;
type Group = (typeof GROUPS)[number];
type Asset = { id: string; url: string; mimeType: string; size: number };
type Image = { asset: Asset; path: string; version: string };
type Catalog = Record<Group, Image[]>;
const emptyCatalog = (): Catalog => ({ images: [], cortina_images: [] });
const mimeTypes: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".webp": "image/webp", ".gif": "image/gif", ".bmp": "image/bmp",
};
const fileVersion = (s: Stats) => [s.dev, s.ino, s.size, s.mtimeMs, s.ctimeMs].join(":");
const addressList = () => Object.values(networkInterfaces()).flat()
  .filter((entry) => entry?.family === "IPv4" && !entry.internal)
  .map((entry) => entry!.address).sort();

export function remoteBackgroundAt(assets: Asset[], epochMs: number, intervalMs: number, now: number) {
  if (!assets.length) return null;
  const step = Math.max(0, Math.floor((now - epochMs) / intervalMs));
  const current = assets[step % assets.length];
  const next = assets[(step + 1) % assets.length];
  return {
    assetIds: assets.map(({ id }) => id),
    epochMs,
    intervalMs,
    fadeMs: FADE_MS,
    currentAssetId: current.id,
    nextAssetId: next.id,
    nextTransitionAtMs: epochMs + (step + 1) * intervalMs,
  };
}

export class RemoteDisplayService {
  private server: Server | null = null;
  private discovery: Bonjour | null = null;
  private previousAddresses = "";
  private discoveryWarning = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private clients = new Set<ServerResponse>();
  private catalog = emptyCatalog();
  private images = new Map<string, Image>();
  private scanning = false;
  private token = "";
  private display: DisplayUpdatePayload = {};
  private revision = 0;
  private instanceId = randomUUID();
  private epochMs = Date.now();
  private effectiveAtMs = this.epochMs;

  constructor(
    private readonly listFiles: (group: Group) => Promise<string[]>,
    private readonly port = PORT,
    private readonly advertise = true,
    private readonly bindAddress = "0.0.0.0",
  ) {}

  async start(token: string) {
    if (this.server) return;
    if (!token) throw new Error("Remote display access token is missing");
    this.token = token;
    const server = createServer({ requestTimeout: 10_000, headersTimeout: 5_000 },
      (req, res) => void this.request(req, res).catch(() => res.destroy()));
    this.server = server;
    server.maxConnections = 96;
    server.setTimeout(30_000, (socket) => socket.destroy());
    try {
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(this.port, this.bindAddress, () => {
          server.off("error", reject);
          resolve();
        });
      });
    } catch (error) {
      if (this.server === server) this.stop();
      throw error;
    }
    if (this.server !== server) return;
    server.on("error", () => { if (this.server === server) this.stop(); });
    this.tick();
    this.timer = setInterval(() => this.tick(), REFRESH_MS);
  }

  stop() {
    const server = this.server;
    this.server = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const res of this.clients) res.destroy();
    this.clients.clear();
    server?.close();
    server?.closeAllConnections();
    this.stopDiscovery();
    this.previousAddresses = "";
    this.discoveryWarning = false;
    this.token = "";
    this.catalog = emptyCatalog();
    this.images.clear();
  }

  status(): RemoteDisplayStatus {
    const address = this.server?.address();
    if (!address || typeof address === "string") return { running: false };
    return {
      running: true,
      url: `http://${HOST}:${address.port}`,
      addresses: addressList().map((ip) => `http://${ip}:${address.port}`),
      token: this.token,
      discoveryWarning: this.discoveryWarning,
    };
  }

  update(display: DisplayUpdatePayload) {
    const refresh = display.useBackgroundImages !== this.display.useBackgroundImages;
    const resetEpoch = refresh || display.mode !== this.display.mode ||
      display.backgroundIntervalSec !== this.display.backgroundIntervalSec;
    this.display = display;
    this.effectiveAtMs = Date.now();
    if (resetEpoch) this.epochMs = this.effectiveAtMs + MODE_TRANSITION_LEAD_MS;
    if (refresh && !display.useBackgroundImages) {
      this.catalog = emptyCatalog();
      this.images.clear();
    }
    this.broadcast();
    if (refresh && display.useBackgroundImages) void this.refreshImages();
  }

  private stopDiscovery() {
    const discovery = this.discovery;
    this.discovery = null;
    discovery?.unpublishAll(() => discovery.destroy());
  }

  private tick() {
    const addresses = addressList().join(",");
    if (this.advertise && (addresses !== this.previousAddresses || this.discoveryWarning)) {
      this.previousAddresses = addresses;
      this.stopDiscovery();
      this.discoveryWarning = false;
      if (addresses) {
        try {
          const discovery = new Bonjour({}, () => { this.discoveryWarning = true; });
          this.discovery = discovery;
          discovery.publish({
            name: `Tanda Forge (${hostname().slice(0, 40)})`,
            host: HOST,
            type: "tandaforge",
            port: this.port,
            disableIPv6: true,
            txt: { api: "1", path: BASE, auth: "bearer" },
          });
        } catch {
          this.discoveryWarning = true;
        }
      }
    }
    void this.refreshImages();
    for (const res of this.clients) this.sendEvent(res, ": heartbeat\n\n");
  }

  private async refreshImages() {
    const server = this.server;
    if (!server || !this.display.useBackgroundImages || this.scanning) return;
    this.scanning = true;
    try {
      const catalog = emptyCatalog();
      for (const group of GROUPS) {
        const files = await this.listFiles(group);
        const seen = new Set<string>();
        for (const file of files.sort()) {
          try {
            const path = await realpath(file);
            const mimeType = mimeTypes[extname(path).toLowerCase()];
            if (!mimeType) continue;
            const details = await stat(path);
            if (!details.isFile()) continue;
            const version = fileVersion(details);
            const id = createHash("sha256").update(path).update("\0").update(version).digest("hex");
            if (seen.has(id)) continue;
            seen.add(id);
            catalog[group].push({
              path, version, asset: { id, url: `${BASE}/assets/${id}`, mimeType, size: details.size },
            });
          } catch {
            // A file may have been removed or the background root disconnected.
          }
        }
      }
      if (server !== this.server || !this.display.useBackgroundImages) return;
      const changed = GROUPS.some((group) =>
        catalog[group].map(({ asset }) => asset.id).join() !==
        this.catalog[group].map(({ asset }) => asset.id).join());
      if (!changed) return;
      this.catalog = catalog;
      this.images = new Map(GROUPS.flatMap((group) => catalog[group].map((image) => [image.asset.id, image])));
      // Allow clients to fetch the initial image before the first scheduled rotation.
      this.epochMs = Date.now() + 1500;
      this.broadcast();
    } catch (error) {
      console.warn("Could not refresh remote display backgrounds", error);
    } finally {
      this.scanning = false;
    }
  }

  private snapshot() {
    const serverTimeMs = Date.now();
    const normalAssets = this.catalog.images.map(({ asset }) => asset);
    const cortinaAssets = this.catalog.cortina_images.map(({ asset }) => asset);
    const active = this.display.mode === "cortina" ? cortinaAssets : normalAssets;
    return {
      apiVersion: 1,
      instanceId: this.instanceId,
      revision: this.revision,
      serverTimeMs,
      effectiveAtMs: this.effectiveAtMs,
      display: this.display,
      background: {
        normalAssets,
        cortinaAssets,
        timeline: remoteBackgroundAt(
          active, this.epochMs, Math.max(5, this.display.backgroundIntervalSec ?? 20) * 1000, serverTimeMs,
        ),
      },
    };
  }

  private event() {
    return `event: display-state\nid: ${this.revision}\ndata: ${JSON.stringify(this.snapshot())}\n\n`;
  }

  private sendEvent(res: ServerResponse, data: string) {
    if (res.writableNeedDrain) res.destroy();
    else res.write(data);
  }

  private broadcast() {
    this.revision++;
    if (!this.clients.size) return;
    const event = this.event();
    for (const res of this.clients) this.sendEvent(res, event);
  }

  private async request(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    const end = (status: number) => { res.writeHead(status).end(); };
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return end(405);
    }
    const json = (value: unknown) => {
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(value));
    };
    if (req.url === `${BASE}/info`) {
      return json({
        service: "tanda-forge-display", apiVersion: 1, instanceId: this.instanceId,
        capabilities: ["state", "events", "background-assets"], auth: "bearer",
      });
    }
    const supplied = Buffer.from(req.headers.authorization ?? "");
    const expected = Buffer.from(`Bearer ${this.token}`);
    if (!this.token || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      res.setHeader("WWW-Authenticate", 'Bearer realm="Tanda Forge Display"');
      return end(401);
    }
    if (req.url === `${BASE}/state`) return json(this.snapshot());
    if (req.url === `${BASE}/events`) {
      if (this.clients.size >= 32) return end(503);
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      this.clients.add(res);
      res.once("close", () => this.clients.delete(res));
      this.sendEvent(res, this.event());
      return;
    }
    const id = req.url?.match(/^\/api\/display\/v1\/assets\/([0-9a-f]{64})$/)?.[1];
    const image = id ? this.images.get(id) : undefined;
    if (!image) return end(404);
    const file = await open(image.path,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
    ).catch(() => null);
    if (!file) return end(404);
    try {
      const details = await file.stat();
      if (!details.isFile() || fileVersion(details) !== image.version) return end(404);
      res.writeHead(200, { "Content-Type": image.asset.mimeType, "Content-Length": image.asset.size });
      await pipeline(file.createReadStream({ autoClose: false }), res);
    } finally {
      await file.close();
    }
  }
}
