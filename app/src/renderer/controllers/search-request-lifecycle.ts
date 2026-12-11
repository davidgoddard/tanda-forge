export const createSearchRequestLifecycle = (
  timers: Pick<Window, "setTimeout" | "clearTimeout">,
) => {
  let refreshRevision = 0;
  let tandaRevision = 0;
  let queuedQuery: number | undefined;
  let queuedInput: number | undefined;

  const cancelQueuedQuery = () => {
    if (queuedQuery !== undefined) timers.clearTimeout(queuedQuery);
    queuedQuery = undefined;
  };

  return {
    getRefreshRevision: () => refreshRevision,
    nextRefreshRevision: () => ++refreshRevision,
    getTandaRevision: () => tandaRevision,
    nextTandaRevision: () => ++tandaRevision,
    scheduleQuery: (run: () => void) => {
      cancelQueuedQuery();
      queuedQuery = timers.setTimeout(() => {
        queuedQuery = undefined;
        run();
      }, 0);
    },
    scheduleInput: (run: () => void) => {
      if (queuedInput !== undefined) timers.clearTimeout(queuedInput);
      queuedInput = timers.setTimeout(() => {
        queuedInput = undefined;
        run();
      }, 200);
    },
    beginExactSearch: () => {
      cancelQueuedQuery();
      if (queuedInput !== undefined) timers.clearTimeout(queuedInput);
      queuedInput = undefined;
      ++tandaRevision;
      return ++refreshRevision;
    },
  };
};
