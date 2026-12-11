import { expect, it, vi } from "vitest";
import { createSearchRequestLifecycle } from "../app/src/renderer/controllers/search-request-lifecycle";

it("cancels both queued text searches when an exact lookup starts", () => {
  const callbacks = new Map<number, () => void>();
  let id = 0;
  const requests = createSearchRequestLifecycle({
    setTimeout: (run) => {
      callbacks.set(++id, run as () => void);
      return id;
    },
    clearTimeout: (timer) => { if (timer !== undefined) callbacks.delete(timer); },
  });
  const search = vi.fn();
  requests.scheduleQuery(search);
  requests.scheduleInput(search);

  expect(requests.beginExactSearch()).toBe(1);
  expect(requests.getTandaRevision()).toBe(1);
  callbacks.forEach((run) => run());
  expect(search).not.toHaveBeenCalled();
});
