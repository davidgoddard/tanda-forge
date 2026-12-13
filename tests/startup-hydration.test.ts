import { expect, it, vi } from "vitest";
import { loadStartupWorkspace } from "../app/src/renderer/controllers/startup-hydration";

it("loads audio and drafts before restoring and rendering clipboard collections", async () => {
  const order: string[] = [];
  const record = (step: string) => () => { order.push(step); };
  const recordAsync = (step: string) => async () => { order.push(step); };
  await loadStartupWorkspace({
    t: (key) => key,
    setStatus: vi.fn(),
    ensureAudioOutputs: recordAsync("audio"),
    loadTandaDrafts: recordAsync("drafts"),
    loadPlayCounts: record("play counts"),
    orchestraRegistry: { load: record("orchestras") },
    loadClipboardCollections: recordAsync("collections"),
    invalidateSmartCollectionsCache: record("invalidate"),
    refreshNewCollectionTracks: recordAsync("recent tracks"),
    renderClipboardCollections: record("collection tabs"),
    renderClipboard: recordAsync("clipboard"),
  }, { ping: vi.fn().mockResolvedValue("ready") });
  expect(order).toEqual([
    "audio", "drafts", "play counts", "orchestras", "collections",
    "invalidate", "recent tracks", "collection tabs", "clipboard",
  ]);
});
