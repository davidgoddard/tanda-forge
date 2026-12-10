import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { constants, type Stats } from "node:fs";
import { open, readFile, realpath, stat, type FileHandle } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { hostname, networkInterfaces } from "node:os";
import { extname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { Bonjour } from "bonjour-service";
import type { DisplayUpdatePayload, RemoteDisplayStatus } from "../shared/types";
import { RemoteDisplayPairing } from "./remote-display-pairing";
import { advertiseMacDisplayPairing } from "./remote-display-mac-discovery";

const BASE = "/api/display/v1";
const viewerFiles = {
  "/display": ["remote-board.html", "text/html; charset=utf-8"],
  "/display/view.js": ["remote-board.js", "text/javascript; charset=utf-8"],
  "/display/view.css": ["remote-board.css", "text/css; charset=utf-8"],
  "/display/text.css": ["display-text.css", "text/css; charset=utf-8"],
  "/display/text.js": ["display-text.js", "text/javascript; charset=utf-8"],
} as const;
const HOST = "tanda-forge.local";
const PORT = 45821;
const REFRESH_MS = 15_000;
const HEARTBEAT_MS = 2_000;
const FADE_MS = 2500;
const MODE_TRANSITION_LEAD_MS = 500;
const GROUPS = ["images", "cortina_images"] as const;
type Group = (typeof GROUPS)[number];
type BackgroundPath = { path: string; group: Group };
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
  readonly pairing = new RemoteDisplayPairing();
  private server: Server | null = null;
  private discovery: Bonjour | null = null;
  private stopMacPairingDiscovery?: () => void;
  private previousAddresses = "";
  private discoveryWarning = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private clients = new Map<ServerResponse, string | null>();
  private catalog = emptyCatalog();
  private images = new Map<string, Image>();
  private scanning = false;
  private resized = new Map<string, Buffer>();
  private resizing = new Map<string, Promise<Buffer>>();
  private token = "";
  private display: DisplayUpdatePayload = {};
  private revision = 0;
  private instanceId = randomUUID();
  private epochMs = Date.now();
  private effectiveAtMs = this.epochMs;
  private localBackground: { path: string; group: Group; epochMs: number } | null | undefined;
  private upcomingBackgrounds: BackgroundPath[] = [];
  private backgroundSelection = 0;

  constructor(
    private readonly listFiles: (group: Group) => Promise<string[]>,
    private readonly port = PORT,
    private readonly advertise = true,
    private readonly bindAddress = "0.0.0.0",
    private readonly resizeImage?: (file: FileHandle, width: number, height: number) => Promise<Buffer>,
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
    this.heartbeat = setInterval(() => this.sendToClients(": heartbeat\n\n"), HEARTBEAT_MS);
  }

  stop() {
    const server = this.server;
    this.server = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    for (const res of this.clients.keys()) res.destroy();
    this.clients.clear();
    server?.close();
    server?.closeAllConnections();
    this.stopDiscovery();
    this.previousAddresses = "";
    this.discoveryWarning = false;
    this.token = "";
    this.pairing.clearSession();
    this.catalog = emptyCatalog();
    this.images.clear();
    this.resized.clear();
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
    const modeChanged = display.mode !== this.display.mode;
    const resetEpoch = refresh || modeChanged ||
      display.backgroundIntervalSec !== this.display.backgroundIntervalSec;
    this.display = display;
    this.effectiveAtMs = Date.now();
    if (resetEpoch) this.epochMs = this.effectiveAtMs + (modeChanged ? 0 : MODE_TRANSITION_LEAD_MS);
    if (refresh && !display.useBackgroundImages) {
      this.catalog = emptyCatalog();
      this.images.clear();
    }
    this.broadcast();
    if (refresh && display.useBackgroundImages) void this.refreshImages();
  }

  async selectLocalBackground(path: string | null, group: Group = "images", upcoming: BackgroundPath[] = []) {
    const selection = ++this.backgroundSelection;
    const [canonical, previews] = await Promise.all([
      path === null ? null : realpath(path),
      Promise.all(upcoming.map(async (entry) => ({
        ...entry, path: await realpath(entry.path).catch(() => ""),
      }))),
    ]);
    if (selection !== this.backgroundSelection) return;
    this.upcomingBackgrounds = previews;
    if (canonical === null) this.localBackground = null;
    else if (this.localBackground?.path !== canonical || this.localBackground.group !== group) {
      this.localBackground = { path: canonical, group, epochMs: Date.now() };
    }
    this.broadcast();
  }

  releaseLocalBackground() {
    ++this.backgroundSelection;
    this.localBackground = undefined;
    this.upcomingBackgrounds = [];
    this.epochMs = Date.now();
    this.broadcast();
  }

  private stopDiscovery() {
    this.stopMacPairingDiscovery?.();
    this.stopMacPairingDiscovery = undefined;
    const discovery = this.discovery;
    this.discovery = null;
    discovery?.unpublishAll(() => discovery.destroy());
  }

  private tick() {
    const listening = this.server?.address();
    const port = listening && typeof listening !== "string" ? listening.port : this.port;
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
            port,
            disableIPv6: true,
            txt: { api: "1", path: BASE, auth: "bearer" },
          });
          if (this.pairing.hostId) {
            const name = `Tanda Forge ${this.pairing.hostId.slice(0, 12)}`;
            if (process.platform === "darwin") {
              this.stopMacPairingDiscovery = advertiseMacDisplayPairing(name, port, () => {
                this.discoveryWarning = true;
              });
            } else {
              discovery.publish({
                name,
                host: `tanda-forge-${this.pairing.hostId.slice(0, 16)}.local`,
                type: "tandaforge-pair",
                port,
                disableIPv6: true,
              });
            }
          }
        } catch {
          this.discoveryWarning = true;
        }
      }
    }
    void this.refreshImages();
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
    let group: Group = this.display.mode === "cortina" ? "cortina_images" : "images";
    let active = group === "cortina_images" ? cortinaAssets : normalAssets;
    let epoch = this.epochMs;
    if (this.localBackground !== undefined) {
      const selected = this.localBackground;
      group = selected?.group ?? group;
      active = selected ? this.catalog[group].filter((image) => image.path === selected.path).map(({ asset }) => asset) : [];
      epoch = selected?.epochMs ?? epoch;
    }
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
        group,
        upcomingAssetIds: Object.fromEntries(this.upcomingBackgrounds.flatMap((entry) => {
          const id = this.catalog[entry.group].find((image) => image.path === entry.path)?.asset.id;
          return id ? [[entry.group, id]] : [];
        })),
        dimOpacity: group === "cortina_images" ? 0 : Math.max(0, Math.min(0.9, this.display.imageDimOpacity ?? 0.68)),
        timeline: remoteBackgroundAt(
          active, epoch, Math.max(5, this.display.backgroundIntervalSec ?? 20) * 1000, serverTimeMs,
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

  private sendToClients(data: string) {
    for (const [res, token] of this.clients) {
      if (token !== null && !this.pairing.authenticate(token)) res.destroy();
      else this.sendEvent(res, data);
    }
  }

  revokePairedDisplays() {
    this.pairing.revokeAll();
    for (const [res, token] of this.clients) {
      if (token !== null) res.destroy();
    }
  }

  private broadcast() {
    this.revision++;
    if (!this.clients.size) return;
    this.sendToClients(this.event());
  }

  private async request(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    const end = (status: number) => { res.writeHead(status).end(); };
    const json = (value: unknown) => {
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(value));
    };
    if (req.method === "POST" && req.url === `${BASE}/browser/connect`) {
      const invitation = req.headers["x-display-invitation"];
      const code = req.headers["x-display-code"];
      const token = typeof invitation === "string" ? this.pairing.acceptBrowser(invitation)
        : typeof code === "string" ? this.pairing.acceptBrowserCode(code) : null;
      return token ? json({ token }) : end(403);
    }
    if (req.method === "POST" && req.url === `${BASE}/pair/exchange`) {
      const id = req.headers["x-display-invitation"];
      const key = req.headers["x-display-public-key"];
      const publicKey = typeof id === "string" && typeof key === "string"
        ? this.pairing.exchange(id, key) : null;
      return publicKey ? json({ publicKey }) : end(403);
    }
    if (req.method === "POST" && req.url === `${BASE}/pair`) {
      const id = req.headers["x-display-invitation"];
      const proof = req.headers["x-display-proof"];
      const result = typeof id === "string" && typeof proof === "string"
        ? this.pairing.complete(id, proof) : null;
      return result ? json(result) : end(403);
    }
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return end(405);
    }
    const viewerPath = req.url ?? "";
    if (Object.prototype.hasOwnProperty.call(viewerFiles, viewerPath)) {
      const viewerFile = viewerFiles[viewerPath as keyof typeof viewerFiles];
      const [name, contentType] = viewerFile;
      const data = await readFile(join(__dirname, "../renderer", name));
      res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src blob:; base-uri 'none'; frame-ancestors 'none'");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.writeHead(200, { "Content-Type": contentType }).end(data);
      return;
    }
    if (req.url === `${BASE}/info`) {
      return json({
        service: "tanda-forge-display", apiVersion: 1, instanceId: this.instanceId,
        hostId: this.pairing.hostId || undefined, invitation: this.pairing.invitation,
        commitment: this.pairing.commitment,
        capabilities: ["state", "events", "background-assets", ...(this.resizeImage ? ["resized-background-assets"] : [])], auth: "bearer",
      });
    }
    if (req.url === `${BASE}/pair/verify`) {
      const id = req.headers["x-display-credential"];
      const nonce = req.headers["x-display-nonce"];
      const proof = typeof id === "string" && typeof nonce === "string"
        ? this.pairing.proveHost(id, nonce) : null;
      return proof ? json({ proof }) : end(403);
    }
    const supplied = Buffer.from(req.headers.authorization ?? "");
    const expected = Buffer.from(`Bearer ${this.token}`);
    const legacy = this.token && supplied.length === expected.length && timingSafeEqual(supplied, expected);
    const authorization = req.headers.authorization ?? "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    const pairedStateRequest = (req.url === `${BASE}/state` || req.url === `${BASE}/events`
      || req.url?.startsWith(`${BASE}/assets/`)) && this.pairing.authenticate(token);
    if (!legacy && !pairedStateRequest) {
      res.setHeader("WWW-Authenticate", 'Bearer realm="Tanda Forge Display"');
      return end(401);
    }
    if (req.url === `${BASE}/state`) return json(this.snapshot());
    if (req.url === `${BASE}/events`) {
      if (this.clients.size >= 32) return end(503);
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      this.clients.set(res, legacy ? null : token);
      res.once("close", () => this.clients.delete(res));
      this.sendEvent(res, this.event());
      return;
    }
    const url = new URL(req.url ?? "/", "http://localhost");
    const id = url.pathname.match(/^\/api\/display\/v1\/assets\/([0-9a-f]{64})$/)?.[1];
    const sized = url.searchParams.has("width") || url.searchParams.has("height");
    const width = Number(url.searchParams.get("width"));
    const height = Number(url.searchParams.get("height"));
    if (sized && (!Number.isInteger(width) || !Number.isInteger(height) ||
        width < 1 || height < 1 || width > 3840 || height > 2160)) return end(400);
    if (sized && !this.resizeImage) return end(501);
    const image = id ? this.images.get(id) : undefined;
    if (!image) return end(404);
    const file = await open(image.path,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
    ).catch(() => null);
    if (!file) return end(404);
    try {
      const details = await file.stat();
      if (!details.isFile() || fileVersion(details) !== image.version) return end(404);
      if (sized) {
        if (details.size > 64 * 1024 * 1024) return end(413);
        const key = `${id}:${width}x${height}`;
        let bytes = this.resized.get(key);
        if (!bytes) {
          let pending = this.resizing.get(key);
          if (!pending) {
            // One conversion at a time protects live playback from CPU spikes.
            if (this.resizing.size) { res.setHeader("Retry-After", "3"); return end(503); }
            pending = this.resizeImage!(file, width, height);
            this.resizing.set(key, pending);
          }
          try {
            bytes = await pending;
            if (this.images.get(id!) === image) {
              this.resized.set(key, bytes);
              while (this.resized.size > 16 || [...this.resized.values()].reduce((sum, item) => sum + item.length, 0) > 32 * 1024 * 1024) {
                this.resized.delete(this.resized.keys().next().value!);
              }
            }
          } catch { return end(422); }
          finally { if (this.resizing.get(key) === pending) this.resizing.delete(key); }
        } else {
          this.resized.delete(key);
          this.resized.set(key, bytes);
        }
        res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": bytes.length });
        res.end(bytes);
        return;
      }
      res.writeHead(200, { "Content-Type": image.asset.mimeType, "Content-Length": image.asset.size });
      await pipeline(file.createReadStream({ autoClose: false }), res);
    } finally {
      await file.close();
    }
  }
}
