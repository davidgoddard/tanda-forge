import { expect, it, vi } from "vitest";
import { createOrchestraRegistryController } from "../app/src/renderer/controllers/orchestra-registry-controller";
import { createSearchRequestLifecycle } from "../app/src/renderer/controllers/search-request-lifecycle";

it("loads the orchestra index and keeps invalid drafts out of storage", () => {
  const read = JSON.stringify([{ canonical: "Miguel Caló", aliases: ["Caló"] }]);
  const setItem = vi.fn();
  const onSave = vi.fn();
  const registry = createOrchestraRegistryController({
    storage: { getItem: () => read, setItem } as unknown as Storage,
    storageKey: "registry",
    list: null,
    filterInput: null,
    t: (key) => key,
    onSave,
  });
  registry.load();
  expect(registry.resolveCanonical("Caló")).toBe("Miguel Caló");
  registry.add();
  expect(registry.saveDraft()).toBe(false);
  expect(setItem).not.toHaveBeenCalled();
  registry.reset();
  expect(setItem).toHaveBeenCalledOnce();
  expect(onSave).toHaveBeenCalledOnce();
  expect(registry.getCanonicalNames()).not.toContain("");
});

it("coalesces queued searches and invalidates both revisions for exact search", () => {
  let id = 0;
  const queued = new Map<number, () => void>();
  const lifecycle = createSearchRequestLifecycle({
    setTimeout: (run: () => void) => {
      queued.set(++id, run);
      return id;
    },
    clearTimeout: (key: number | undefined) => { queued.delete(key!); },
  });
  const run = vi.fn();
  lifecycle.scheduleQuery(run);
  lifecycle.scheduleQuery(run);
  expect(queued.size).toBe(1);
  const refresh = lifecycle.getRefreshRevision();
  const tanda = lifecycle.getTandaRevision();
  expect(lifecycle.beginExactSearch()).toBe(refresh + 1);
  expect(lifecycle.getTandaRevision()).toBe(tanda + 1);
  expect(queued.size).toBe(0);
  expect(run).not.toHaveBeenCalled();
});
