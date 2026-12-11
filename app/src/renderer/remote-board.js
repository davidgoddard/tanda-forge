const api = "/api/display/v1";
const storageKey = "tanda-browser-display";
const cortinaFadeMs = 1000;
const backgroundFallbackMs = 5000;
const nodes = Object.fromEntries(
  ["background", "background-next", "board", "title", "artist", "singer", "progress", "hint", "tanda", "status", "join", "code", "fullscreen"]
    .map((id) => [id, document.getElementById(id)]),
);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const validToken = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const cache = new Map();
const inFlight = new Set();
const failedAt = new Map();
let desired = new Set();
let token;
let latest;
let clockOffset = 0;
let shown;
let shownImage;
let shownGroup;
let outgoingImage;
let currentLayer = nodes.background;
let spareLayer = nodes["background-next"];
let fade;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let pendingMode;
let pendingSince = 0;
const scheduleDisplayTextFit = createDisplayTextFitter(nodes.board, () => ({
  isCortina: shown?.mode === "cortina",
  autoFitText: shown?.autoFitText ?? true,
}));
window.addEventListener("resize", scheduleDisplayTextFit);

const status = (text) => { nodes.status.textContent = text; };
const promptForCode = (message) => {
  status(message);
  nodes.join.hidden = false;
};
const authorization = () => ({ Authorization: `Bearer ${token}` });
const get = async (path, options = {}) => fetch(api + path, {
  cache: "no-store",
  redirect: "error",
  ...options,
  headers: authorization(),
});

const acceptLink = async (invitation) => {
  const isCode = /^\d{4}$/.test(invitation);
  if (!isCode && !validToken(invitation)) return sessionStorage.getItem(storageKey);
  const response = await fetch(api + "/browser/connect", {
    method: "POST",
    headers: isCode ? { "X-Display-Code": invitation } : { "X-Display-Invitation": invitation },
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) return null;
  const result = await response.json();
  if (!validToken(result.token)) return null;
  sessionStorage.setItem(storageKey, result.token);
  return result.token;
};

const setSnapshot = (snapshot) => {
  if (snapshot?.apiVersion !== 1 || typeof snapshot.serverTimeMs !== "number") return;
  if (latest?.instanceId !== snapshot.instanceId) clockOffset = snapshot.serverTimeMs - performance.now();
  latest = snapshot;
  const display = snapshot.display ?? {};
  const hasContent = display.title || display.artist || display.singer || display.progressText ||
    display.nextTandaHintText || display.nextTandaText || snapshot.background?.timeline?.assetIds?.length;
  status(hasContent ? "" : "Connected. Waiting for playback…");
};

const readState = async () => {
  const started = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await get("/state", { signal: controller.signal });
    if (response.status === 401) return false;
    if (!response.ok) throw new Error("Display unavailable");
    const snapshot = await response.json();
    setSnapshot(snapshot);
    clockOffset = snapshot.serverTimeMs - (started + performance.now()) / 2;
    return true;
  } finally {
    clearTimeout(timeout);
  }
};

const readEvents = async () => {
  const controller = new AbortController();
  let watchdog;
  const resync = setTimeout(() => controller.abort(), 60_000);
  const armWatchdog = () => {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => controller.abort(), 6500);
  };
  try {
    armWatchdog();
    const response = await get("/events", { signal: controller.signal });
    if (!response.ok || !response.body || !response.headers.get("content-type")?.startsWith("text/event-stream")) {
      throw new Error("Display stream unavailable");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      armWatchdog();
      buffer += decoder.decode(value, { stream: true });
      if (buffer.length > 4 * 1024 * 1024) throw new Error("Display event too large");
      let boundary;
      while ((boundary = buffer.indexOf("\n\n")) >= 0) {
        const event = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        if (!event.startsWith("event: display-state\n")) continue;
        const data = event.split("\n").find((line) => line.startsWith("data: "));
        if (data) setSnapshot(JSON.parse(data.slice(6)));
      }
    }
  } finally {
    controller.abort();
    clearTimeout(watchdog);
    clearTimeout(resync);
  }
};

const loadImage = async (id) => {
  if (inFlight.has(id) || cache.has(id) || performance.now() < (failedAt.get(id) ?? 0)) return;
  inFlight.add(id);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await get(`/assets/${id}?width=1280&height=720`, { signal: controller.signal });
    if (!response.ok || response.headers.get("content-type") !== "image/jpeg") throw new Error("Image unavailable");
    const image = new Image();
    image.src = URL.createObjectURL(await response.blob());
    try {
      await image.decode();
      if (desired.has(id)) {
        cache.set(id, image.src);
        return;
      }
    } finally {
      if (!cache.has(id)) URL.revokeObjectURL(image.src);
    }
  } catch {
    if (desired.has(id)) failedAt.set(id, performance.now() + 3000);
  } finally {
    clearTimeout(timeout);
    inFlight.delete(id);
  }
};

const updateAssets = (ids) => {
  desired = new Set(ids.filter(validToken));
  for (const [key, url] of cache) {
    if (!desired.has(key) && key !== shownImage && key !== outgoingImage) {
      URL.revokeObjectURL(url);
      cache.delete(key);
    }
  }
  for (const key of failedAt.keys()) if (!desired.has(key)) failedAt.delete(key);
  // Start the current image before warming the next slot and opposite mode.
  const next = [...desired].find((id) => !cache.has(id) && performance.now() >= (failedAt.get(id) ?? 0));
  if (next && inFlight.size === 0) void loadImage(next);
};

const finishFade = () => {
  if (fade) fade.cancel();
  fade = undefined;
  outgoingImage = undefined;
  spareLayer.hidden = true;
  spareLayer.removeAttribute("src");
};

const setImage = (id, fadeMs = 0, group, dimOpacity = 0) => {
  const filter = `brightness(${1 - dimOpacity})`;
  if (shownImage === id) {
    currentLayer.style.filter = filter;
    return;
  }
  finishFade();
  const url = cache.get(id);
  if (fadeMs > 0 && group !== shownGroup && (group === "cortina_images" || shownGroup === "cortina_images")) {
    fadeMs = cortinaFadeMs;
  }
  const fadeOut = !url || (shownGroup === "cortina_images" && group !== shownGroup);
  const shouldFade = (url || shownImage) && fadeMs > 0 && !reducedMotion.matches && spareLayer.animate;
  outgoingImage = shouldFade ? shownImage : undefined;
  shownImage = id;
  shownGroup = group;
  if (shouldFade) {
    [currentLayer, spareLayer] = [spareLayer, currentLayer];
  }
  currentLayer.classList.toggle("is-top", !shouldFade || !fadeOut);
  spareLayer.classList.toggle("is-top", Boolean(shouldFade && fadeOut));
  currentLayer.style.filter = filter;
  currentLayer.hidden = !url;
  if (url) {
    currentLayer.src = url;
  } else {
    currentLayer.removeAttribute("src");
  }
  if (shouldFade) {
    const layer = fadeOut ? spareLayer : currentLayer;
    fade = layer.animate(fadeOut ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }],
      { duration: fadeMs, easing: "ease-in-out" });
    fade.onfinish = finishFade;
  }
};

const draw = () => {
  if (!latest) return;
  const { display = {}, background = {} } = latest;
  const mode = display.mode === "cortina" ? "cortina" : "normal";
  const group = mode === "cortina" ? "cortina_images" : "images";
  const alternate = mode === "cortina" ? "images" : "cortina_images";
  const timeline = background.timeline;
  const now = performance.now();
  const serverTime = now + clockOffset;
  const ids = timeline?.assetIds ?? [];
  const slot = ids.length ? Math.max(0, Math.floor((serverTime - timeline.epochMs) / timeline.intervalMs)) : 0;
  const target = ids.length ? ids[slot % ids.length] : null;
  const following = ids.length > 1 ? ids[(slot + 1) % ids.length] : background.upcomingAssetIds?.[group];
  const otherImage = background.upcomingAssetIds?.[alternate] ??
    (mode === "cortina" ? background.normalAssets : background.cortinaAssets)?.[0]?.id;
  updateAssets([target, following, otherImage]);

  const matchesMode = background.group === group;
  const ready = matchesMode && target && cache.has(target) && serverTime >= timeline.epochMs;
  if (pendingMode !== mode) {
    pendingMode = mode;
    pendingSince = now;
  }
  const changedMode = shown?.mode !== "cortina" ? mode === "cortina" : mode === "normal";
  const expected = mode === "cortina" ? background.cortinaAssets : background.normalAssets;
  if (changedMode && display.useBackgroundImages && expected?.length && !ready && now - pendingSince < 750) return;
  // Give delayed downloads time to crossfade, then fall back if the mode's image is still missing.
  const expiredModeImage = shownGroup !== group && now - pendingSince >= backgroundFallbackMs;
  if (ready) setImage(target, timeline.fadeMs, group, background.dimOpacity ?? (mode === "cortina" ? 0 : 0.68));
  else if (!display.useBackgroundImages) setImage(undefined);
  else if (!expected?.length || (matchesMode && !target) || expiredModeImage) setImage(undefined, 2500);
  if (shown === display) return;
  const layoutChanged = ["title", "artist", "singer", "progressText", "nextTandaHintText", "nextTandaText",
    "mode", "fontScale", "cortinaFontScale", "edgePaddingVmin", "autoFitText"]
    .some((field) => display[field] !== shown?.[field]);
  const firstDraw = !shown;
  shown = display;
  if (!layoutChanged && !firstDraw) return;
  nodes.board.classList.toggle("cortina-mode", mode === "cortina");
  nodes.board.style.setProperty("--display-font-scale", Math.min(2, Math.max(0.7, display.fontScale ?? 1)).toFixed(3));
  nodes.board.style.setProperty("--display-cortina-font-scale", Math.min(2.4, Math.max(0.7, display.cortinaFontScale ?? 1.07)).toFixed(3));
  nodes.board.style.setProperty("--display-edge-padding-vmin", Math.min(16, Math.max(1, display.edgePaddingVmin ?? 7)).toFixed(2));
  for (const [node, field] of Object.entries({
    title: "title", artist: "artist", singer: "singer", progress: "progressText",
    hint: "nextTandaHintText", tanda: "nextTandaText",
  })) nodes[node].textContent = display[field] ?? "";
  scheduleDisplayTextFit();
};

const syncFullscreenButton = () => {
  nodes.fullscreen.hidden = !document.fullscreenEnabled || Boolean(document.fullscreenElement);
};
syncFullscreenButton();
document.addEventListener("fullscreenchange", syncFullscreenButton);
nodes.fullscreen.addEventListener("click", () => {
  void document.documentElement.requestFullscreen().catch(() => {});
});

const run = async (invitation) => {
  nodes.join.hidden = true;
  status("Connecting to Tanda Forge…");
  try {
    token = await acceptLink(invitation);
  } catch {
    promptForCode("Could not connect. Check that Tanda Forge is running and try again.");
    return;
  }
  if (!validToken(token)) {
    promptForCode(invitation
      ? "This code could not be used. Generate a new browser display link in Tanda Forge."
      : "Generate a browser display link in Tanda Forge’s Display Board settings, then enter its code.");
    return;
  }
  const paint = setInterval(draw, 50);
  let retryStreamAt = 0;
  while (true) {
    try {
      if (!await readState()) {
        sessionStorage.removeItem(storageKey);
        clearInterval(paint);
        setImage(undefined);
        for (const name of ["title", "artist", "singer", "progress", "hint", "tanda"]) {
          nodes[name].textContent = "";
        }
        latest = shown = undefined;
        promptForCode("This display session ended. Generate a new browser display link in Tanda Forge.");
        return;
      }
      if (performance.now() >= retryStreamAt) {
        try { await readEvents(); } catch { /* Recover using polling. */ }
        retryStreamAt = performance.now() + 5000;
      }
      await wait(400);
    } catch {
      status("Display disconnected. Reconnecting…");
      await wait(1200);
    }
  }
};

nodes.join.addEventListener("submit", (event) => {
  event.preventDefault();
  const code = nodes.code.value;
  nodes.code.value = "";
  void run(code);
});

const invitation = location.hash.slice(1);
if (invitation) history.replaceState(null, "", location.pathname);
void run(invitation);
