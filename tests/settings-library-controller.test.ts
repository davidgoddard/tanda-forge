import { describe, expect, it, vi } from "vitest";
import { createSettingsLibraryController } from "../app/src/renderer/controllers/settings/settings-library-controller";

class FakeClassList {
  private readonly values = new Set<string>();

  add(value: string) {
    this.values.add(value);
  }

  remove(value: string) {
    this.values.delete(value);
  }

  toggle(value: string, force?: boolean) {
    if (force === undefined) {
      if (this.values.has(value)) {
        this.values.delete(value);
        return false;
      }
      this.values.add(value);
      return true;
    }
    if (force) {
      this.values.add(value);
      return true;
    }
    this.values.delete(value);
    return false;
  }

  contains(value: string) {
    return this.values.has(value);
  }
}

class FakeElement {
  addEventListener = vi.fn();
  textContent = "";
  innerHTML = "";
  dataset: Record<string, string> = {};
  classList = new FakeClassList();
  children: FakeElement[] = [];
  disabled = false;
  value = 0;
  max = 0;

  appendChild(child: FakeElement) {
    this.children.push(child);
    return child;
  }

  querySelectorAll(selector: string) {
    return selector === "li" ? this.children : [];
  }
}

const createElements = () => ({
  errorList: new FakeElement(),
  progressEl: new FakeElement(),
  progressLabel: new FakeElement(),
  progressElSettings: new FakeElement(),
  progressLabelSettings: new FakeElement(),
  precomputeProgressElSettings: new FakeElement(),
  precomputeProgressLabelSettings: new FakeElement(),
  startupFlowBtn: new FakeElement(),
  startupFlowResult: new FakeElement(),
  startupFlowPhaseDetail: new FakeElement(),
  startupFlowProgressLabel: new FakeElement(),
  startupFlowEta: new FakeElement(),
  startupFlowProgressEl: new FakeElement(),
  startupFlowPhaseItems: [
    Object.assign(new FakeElement(), { dataset: { phase: "music" } }),
    Object.assign(new FakeElement(), { dataset: { phase: "cortina" } }),
    Object.assign(new FakeElement(), { dataset: { phase: "compression" } }),
    Object.assign(new FakeElement(), { dataset: { phase: "complete" } }),
  ],
  precomputeCompressedResult: new FakeElement(),
  refreshStoredMetadataResult: new FakeElement(),
  precomputeCompressedBtn: new FakeElement(),
  precomputeCompressedShortcutBtn: new FakeElement(),
  refreshStoredMetadataBtn: new FakeElement(),
  scanMusicBtn: new FakeElement(),
  scanCortinasBtn: new FakeElement(),
  exportSystemBtn: new FakeElement(),
  importSystemBtn: new FakeElement(),
  systemTransferResult: new FakeElement(),
  systemTransferProgress: new FakeElement(),
  cacheVerifyResult: new FakeElement(),
});

it("routes the clear-cache button through the confirmation action", async () => {
  const controller = createController();
  const clearButton = new FakeElement();
  const confirmClearCache = vi.fn().mockResolvedValue(false);
  const hasApi = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);

  controller.initializeActions({
    verifyCachedFilesBtn: null,
    clearCachedFilesBtn: clearButton as unknown as HTMLButtonElement,
    revealCompressionSettings: vi.fn(),
    hasApi,
    confirmClearCache,
    confirmSystemImport: vi.fn(),
  });
  const onClick = clearButton.addEventListener.mock.calls[0][1];
  await onClick();
  expect(confirmClearCache).not.toHaveBeenCalled();
  await onClick();
  expect(confirmClearCache).toHaveBeenCalledOnce();
});

const createController = (elements = createElements()) =>
  createSettingsLibraryController({
    translate: (key, params) => `${key}:${params ? JSON.stringify(params) : ""}`,
    basenameForDisplay: (filePath) => filePath ?? "",
    api: {
      scanKind: vi.fn(),
      runStartupFlow: vi.fn(),
      precomputeCompressedTracks: vi.fn(async () => ({
        ok: true,
        rendered: 0,
        cached: 0,
        failed: 0,
        eligible: 0,
        ready: 0,
        missing: 0,
        invalidSource: 0,
        missingTracks: [],
        errors: [],
      })),
      refreshStoredMetadata: vi.fn(async () => ({
        ok: true,
        total: 0,
        updated: 0,
        unchanged: 0,
      })),
      verifyCachedFiles: vi.fn(),
      clearCachedFiles: vi.fn(),
      exportSystemData: vi.fn(),
      importSystemData: vi.fn(),
    },
    elements,
    setStatus: vi.fn(),
    clearAlert: vi.fn(),
    getCompressionConfig: () => ({
      mode: "upward",
      liftThresholdDb: -24,
      maxLiftDb: 8,
      ratio: 4,
      attackMs: 5,
      releaseMs: 250,
      gateThresholdDb: -50,
      limiterCeilingDb: -1,
      limiterReleaseMs: 150,
    }),
    scheduleCompressionPrefetch: vi.fn(),
    onScanCompleted: vi.fn(async () => {}),
    onStoredMetadataRefreshed: vi.fn(async () => {}),
    onCachedFilesCleared: vi.fn(async () => {}),
    onStartupFlowCompleted: vi.fn(async () => {}),
    onSystemImported: vi.fn(async () => {}),
  });

describe("settings library controller", () => {
  it("renders scan issues into the diagnostics list", () => {
    (globalThis as { document?: { createElement: () => FakeElement } }).document = {
      createElement: () => new FakeElement(),
    };
    const elements = createElements();
    const controller = createController(elements);

    controller.updateScanIssues([{ filePath: "/music/song.mp3", message: "bad file" }]);

    expect(elements.errorList.querySelectorAll("li")).toHaveLength(1);
    expect(elements.errorList.children[0]?.textContent).toContain("/music/song.mp3: bad file");
  });

  it("deduplicates streamed precompute errors while updating the progress label", async () => {
    (globalThis as { document?: { createElement: () => FakeElement } }).document = {
      createElement: () => new FakeElement(),
    };
    const elements = createElements();
    let resolvePrecompute: (() => void) | null = null;
    const controller = createSettingsLibraryController({
      translate: (key, params) => `${key}:${params ? JSON.stringify(params) : ""}`,
      basenameForDisplay: (filePath) => filePath ?? "",
      api: {
        scanKind: vi.fn(),
        runStartupFlow: vi.fn(),
        precomputeCompressedTracks: vi.fn(
          () =>
            new Promise((resolve) => {
              resolvePrecompute = () =>
                resolve({
                  ok: true,
                  rendered: 0,
                  cached: 0,
                  failed: 0,
                  eligible: 0,
                  ready: 0,
                  missing: 0,
                  invalidSource: 0,
                  missingTracks: [],
                  errors: [],
                });
            }),
        ),
        refreshStoredMetadata: vi.fn(),
        verifyCachedFiles: vi.fn(),
        clearCachedFiles: vi.fn(),
        exportSystemData: vi.fn(),
        importSystemData: vi.fn(),
      },
      elements,
      setStatus: vi.fn(),
      clearAlert: vi.fn(),
      getCompressionConfig: () => ({
        mode: "upward",
        liftThresholdDb: -24,
        maxLiftDb: 8,
        ratio: 4,
        attackMs: 5,
        releaseMs: 250,
        gateThresholdDb: -50,
        limiterCeilingDb: -1,
        limiterReleaseMs: 150,
      }),
      scheduleCompressionPrefetch: vi.fn(),
      onScanCompleted: vi.fn(async () => {}),
      onStoredMetadataRefreshed: vi.fn(async () => {}),
      onCachedFilesCleared: vi.fn(async () => {}),
      onStartupFlowCompleted: vi.fn(async () => {}),
      onSystemImported: vi.fn(async () => {}),
    });

    const runPromise = controller.runPrecomputeCompressedTracks();
    controller.handlePrecomputeProgress({
      current: 2,
      total: 10,
      rendered: 0,
      cached: 1,
      failed: 1,
      eligible: 10,
      ready: 1,
      missing: 8,
      invalidSource: 0,
      currentFile: "music/Tango Dos.mp3",
      latestError: { filePath: "/music/Tango Dos.mp3", message: "ffmpeg failed" },
      done: false,
    });
    controller.handlePrecomputeProgress({
      current: 3,
      total: 10,
      rendered: 0,
      cached: 1,
      failed: 2,
      eligible: 10,
      ready: 1,
      missing: 7,
      invalidSource: 0,
      currentFile: "music/Tango Dos.mp3",
      latestError: { filePath: "/music/Tango Dos.mp3", message: "ffmpeg failed" },
      done: false,
    });
    resolvePrecompute?.();
    await runPromise;

    expect(elements.precomputeProgressLabelSettings.textContent).toContain(
      "statusPrecomputeCompressionProgressWithFile",
    );
    expect(elements.precomputeCompressedResult.textContent).toContain("ffmpeg failed");
    expect(elements.errorList.querySelectorAll("li")).toHaveLength(1);
  });

  it("reports checked and reused counts when a scan completes", async () => {
    (globalThis as { document?: { createElement: () => FakeElement } }).document = {
      createElement: () => new FakeElement(),
    };
    const elements = createElements();
    const setStatus = vi.fn();
    const onScanCompleted = vi.fn(async () => {});
    const controller = createSettingsLibraryController({
      translate: (key, params) => `${key}:${params ? JSON.stringify(params) : ""}`,
      basenameForDisplay: (filePath) => filePath ?? "",
      api: {
        scanKind: vi.fn(async () => ({
          scanned: 12,
          added: 2,
          updated: 1,
          removed: 3,
          errors: [],
        })),
        runStartupFlow: vi.fn(),
        precomputeCompressedTracks: vi.fn(async () => ({
          ok: true,
          rendered: 0,
          cached: 0,
          failed: 0,
          eligible: 0,
          ready: 0,
          missing: 0,
          invalidSource: 0,
          missingTracks: [],
          errors: [],
        })),
        refreshStoredMetadata: vi.fn(),
        verifyCachedFiles: vi.fn(),
        clearCachedFiles: vi.fn(),
        exportSystemData: vi.fn(),
        importSystemData: vi.fn(),
      },
      elements,
      setStatus,
      clearAlert: vi.fn(),
      getCompressionConfig: () => ({
        mode: "upward",
        liftThresholdDb: -24,
        maxLiftDb: 8,
        ratio: 4,
        attackMs: 5,
        releaseMs: 250,
        gateThresholdDb: -50,
        limiterCeilingDb: -1,
        limiterReleaseMs: 150,
      }),
      scheduleCompressionPrefetch: vi.fn(),
      onScanCompleted,
      onStoredMetadataRefreshed: vi.fn(async () => {}),
      onCachedFilesCleared: vi.fn(async () => {}),
      onStartupFlowCompleted: vi.fn(async () => {}),
      onSystemImported: vi.fn(async () => {}),
    });

    await controller.runScan("music");

    expect(setStatus).toHaveBeenCalledWith(
      'statusScanComplete:{"checked":12,"reused":9,"added":2,"updated":1,"removed":3}',
    );
    expect(onScanCompleted).toHaveBeenCalled();
  });

  it("reports every unchanged file as reused when scan returns no additions or updates", async () => {
    (globalThis as { document?: { createElement: () => FakeElement } }).document = {
      createElement: () => new FakeElement(),
    };
    const elements = createElements();
    const setStatus = vi.fn();
    const controller = createSettingsLibraryController({
      translate: (key, params) => `${key}:${params ? JSON.stringify(params) : ""}`,
      basenameForDisplay: (filePath) => filePath ?? "",
      api: {
        scanKind: vi.fn(async () => ({
          scanned: 10,
          added: 0,
          updated: 0,
          removed: 0,
          errors: [],
        })),
        runStartupFlow: vi.fn(),
        precomputeCompressedTracks: vi.fn(async () => ({
          ok: true,
          rendered: 0,
          cached: 0,
          failed: 0,
          eligible: 0,
          ready: 0,
          missing: 0,
          invalidSource: 0,
          missingTracks: [],
          errors: [],
        })),
        refreshStoredMetadata: vi.fn(),
        verifyCachedFiles: vi.fn(),
        clearCachedFiles: vi.fn(),
        exportSystemData: vi.fn(),
        importSystemData: vi.fn(),
      },
      elements,
      setStatus,
      clearAlert: vi.fn(),
      getCompressionConfig: () => ({
        mode: "upward",
        liftThresholdDb: -24,
        maxLiftDb: 8,
        ratio: 4,
        attackMs: 5,
        releaseMs: 250,
        gateThresholdDb: -50,
        limiterCeilingDb: -1,
        limiterReleaseMs: 150,
      }),
      scheduleCompressionPrefetch: vi.fn(),
      onScanCompleted: vi.fn(async () => {}),
      onStoredMetadataRefreshed: vi.fn(async () => {}),
      onCachedFilesCleared: vi.fn(async () => {}),
      onStartupFlowCompleted: vi.fn(async () => {}),
      onSystemImported: vi.fn(async () => {}),
    });

    await controller.runScan("music");

    expect(setStatus).toHaveBeenCalledWith(
      'statusScanComplete:{"checked":10,"reused":10,"added":0,"updated":0,"removed":0}',
    );
  });

  it("runs the guided startup flow and reports the combined result", async () => {
    (globalThis as { document?: { createElement: () => FakeElement } }).document = {
      createElement: () => new FakeElement(),
    };
    const elements = createElements();
    const setStatus = vi.fn();
    const onStartupFlowCompleted = vi.fn(async () => {});
    const controller = createSettingsLibraryController({
      translate: (key, params) => `${key}:${params ? JSON.stringify(params) : ""}`,
      basenameForDisplay: (filePath) => filePath ?? "",
      api: {
        scanKind: vi.fn(),
        runStartupFlow: vi.fn(async () => ({
          ok: true,
          musicScan: {
            scanned: 10,
            added: 2,
            updated: 3,
            removed: 0,
            errors: [],
          },
          cortinaScan: {
            scanned: 5,
            added: 1,
            updated: 0,
            removed: 0,
            errors: [],
          },
          precompute: {
            rendered: 7,
            cached: 8,
            failed: 0,
            eligible: 15,
            ready: 15,
            missing: 0,
            invalidSource: 0,
            missingTracks: [],
            errors: [],
          },
        })),
        precomputeCompressedTracks: vi.fn(async () => ({
          ok: true,
          rendered: 0,
          cached: 0,
          failed: 0,
          eligible: 0,
          ready: 0,
          missing: 0,
          invalidSource: 0,
          missingTracks: [],
          errors: [],
        })),
        refreshStoredMetadata: vi.fn(),
        verifyCachedFiles: vi.fn(),
        clearCachedFiles: vi.fn(),
        exportSystemData: vi.fn(),
        importSystemData: vi.fn(),
      },
      elements,
      setStatus,
      clearAlert: vi.fn(),
      getCompressionConfig: () => ({
        mode: "upward",
        liftThresholdDb: -24,
        maxLiftDb: 8,
        ratio: 4,
        attackMs: 5,
        releaseMs: 250,
        gateThresholdDb: -50,
        limiterCeilingDb: -1,
        limiterReleaseMs: 150,
      }),
      scheduleCompressionPrefetch: vi.fn(),
      onScanCompleted: vi.fn(async () => {}),
      onStoredMetadataRefreshed: vi.fn(async () => {}),
      onCachedFilesCleared: vi.fn(async () => {}),
      onStartupFlowCompleted,
      onSystemImported: vi.fn(async () => {}),
    });

    await controller.runStartupFlow();

    expect(elements.startupFlowResult.textContent).toContain("startupFlowDone");
    expect(elements.errorList.querySelectorAll("li")).toHaveLength(0);
    expect(setStatus).toHaveBeenCalledWith(
      'startupFlowStatusDone:{"music":10,"cortinas":5,"rendered":7,"cached":8,"failed":0,"eligible":15,"ready":15,"missing":0}',
    );
    expect(onStartupFlowCompleted).toHaveBeenCalled();
  });

  it("shows compressed-cache progress while the guided startup flow is running", async () => {
    (globalThis as { document?: { createElement: () => FakeElement } }).document = {
      createElement: () => new FakeElement(),
    };
    const elements = createElements();
    let resolveStartup: (() => void) | null = null;
    const controller = createSettingsLibraryController({
      translate: (key, params) => `${key}:${params ? JSON.stringify(params) : ""}`,
      basenameForDisplay: (filePath) => filePath ?? "",
      api: {
        scanKind: vi.fn(),
        runStartupFlow: vi.fn(
          () =>
            new Promise((resolve) => {
              resolveStartup = () =>
                resolve({
                  ok: true,
                  musicScan: {
                    scanned: 1,
                    added: 1,
                    updated: 0,
                    removed: 0,
                    errors: [],
                  },
                  cortinaScan: {
                    scanned: 0,
                    added: 0,
                    updated: 0,
                    removed: 0,
                    errors: [],
                  },
                  precompute: {
                    rendered: 1,
                    cached: 0,
                    failed: 0,
                    eligible: 1,
                    ready: 1,
                    missing: 0,
                    invalidSource: 0,
                    missingTracks: [],
                    errors: [],
                  },
                });
            }),
        ),
        precomputeCompressedTracks: vi.fn(async () => ({
          ok: true,
          rendered: 0,
          cached: 0,
          failed: 0,
          eligible: 0,
          ready: 0,
          missing: 0,
          invalidSource: 0,
          missingTracks: [],
          errors: [],
        })),
        refreshStoredMetadata: vi.fn(),
        verifyCachedFiles: vi.fn(),
        clearCachedFiles: vi.fn(),
        exportSystemData: vi.fn(),
        importSystemData: vi.fn(),
      },
      elements,
      setStatus: vi.fn(),
      clearAlert: vi.fn(),
      getCompressionConfig: () => ({
        mode: "upward",
        liftThresholdDb: -24,
        maxLiftDb: 8,
        ratio: 4,
        attackMs: 5,
        releaseMs: 250,
        gateThresholdDb: -50,
        limiterCeilingDb: -1,
        limiterReleaseMs: 150,
      }),
      scheduleCompressionPrefetch: vi.fn(),
      onScanCompleted: vi.fn(async () => {}),
      onStoredMetadataRefreshed: vi.fn(async () => {}),
      onCachedFilesCleared: vi.fn(async () => {}),
      onStartupFlowCompleted: vi.fn(async () => {}),
      onSystemImported: vi.fn(async () => {}),
    });

    const startupPromise = controller.runStartupFlow();
    controller.handleStartupFlowProgress({ phase: "compression" });
    controller.handlePrecomputeProgress({
      current: 1,
      total: 2,
      rendered: 1,
      cached: 0,
      failed: 0,
      eligible: 2,
      ready: 1,
      missing: 1,
      invalidSource: 0,
      currentFile: "music/Legacy Alpha.wav",
      latestError: null,
      done: false,
    });
    resolveStartup?.();
    await startupPromise;

    expect(elements.precomputeProgressLabelSettings.textContent).toContain(
      "statusPrecomputeCompressionProgressWithFile",
    );
    expect(elements.startupFlowProgressLabel.textContent).toContain(
      "statusPrecomputeCompressionProgressWithFile",
    );
  });

  it("marks compression skipped when startup completes without rendering", () => {
    const elements = createElements();
    const controller = createController(elements);
    controller.handleStartupFlowProgress({ phase: "music" });
    controller.handleStartupFlowProgress({ phase: "cortina" });
    controller.handleStartupFlowProgress({ phase: "complete" });
    expect(elements.startupFlowPhaseItems[2].classList.contains("skipped")).toBe(true);
    expect(elements.startupFlowPhaseItems[2].classList.contains("completed")).toBe(false);
  });

  it("marks startup phases as skipped, current, and completed", () => {
    const elements = createElements();
    const controller = createController(elements);

    controller.handleStartupFlowProgress({ phase: "music" });
    expect(elements.startupFlowPhaseItems[0].classList.contains("current")).toBe(true);
    expect(elements.startupFlowPhaseDetail.textContent).toBe("startupFlowPhaseDetailMusic:");

    controller.handleStartupFlowProgress({ phase: "compression" });
    expect(elements.startupFlowPhaseItems[0].classList.contains("completed")).toBe(true);
    expect(elements.startupFlowPhaseItems[1].classList.contains("completed")).toBe(true);
    expect(elements.startupFlowPhaseItems[2].classList.contains("current")).toBe(true);
    expect(elements.startupFlowPhaseDetail.textContent).toBe(
      "startupFlowPhaseDetailCompression:",
    );

    controller.handleStartupFlowProgress({ phase: "complete" });
    expect(elements.startupFlowPhaseItems[2].classList.contains("completed")).toBe(true);
    expect(elements.startupFlowPhaseItems[3].classList.contains("completed")).toBe(true);
    expect(elements.startupFlowPhaseItems[3].classList.contains("current")).toBe(false);
    expect(elements.startupFlowPhaseDetail.textContent).toBe(
      "startupFlowPhaseDetailComplete:",
    );
  });

  it("waits for enough startup progress before showing a step eta", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-23T12:00:00Z"));
    const elements = createElements();
    let resolveStartup: (() => void) | null = null;
    const controller = createSettingsLibraryController({
      translate: (key, params) => `${key}:${params ? JSON.stringify(params) : ""}`,
      basenameForDisplay: (filePath) => filePath ?? "",
      api: {
        scanKind: vi.fn(),
        runStartupFlow: vi.fn(
          () =>
            new Promise((resolve) => {
              resolveStartup = () =>
                resolve({
                  ok: true,
                  musicScan: { scanned: 4, added: 4, updated: 0, removed: 0, errors: [] },
                  cortinaScan: { scanned: 1, added: 1, updated: 0, removed: 0, errors: [] },
                  precompute: {
                    rendered: 5,
                    cached: 0,
                    failed: 0,
                    eligible: 5,
                    ready: 5,
                    missing: 0,
                    invalidSource: 0,
                    missingTracks: [],
                    errors: [],
                  },
                });
            }),
        ),
        precomputeCompressedTracks: vi.fn(),
        refreshStoredMetadata: vi.fn(),
        verifyCachedFiles: vi.fn(),
        clearCachedFiles: vi.fn(),
        exportSystemData: vi.fn(),
        importSystemData: vi.fn(),
      },
      elements,
      setStatus: vi.fn(),
      clearAlert: vi.fn(),
      getCompressionConfig: () => ({
        mode: "upward",
        liftThresholdDb: -24,
        maxLiftDb: 8,
        ratio: 4,
        attackMs: 5,
        releaseMs: 250,
        gateThresholdDb: -50,
        limiterCeilingDb: -1,
        limiterReleaseMs: 150,
      }),
      scheduleCompressionPrefetch: vi.fn(),
      onScanCompleted: vi.fn(async () => {}),
      onStoredMetadataRefreshed: vi.fn(async () => {}),
      onCachedFilesCleared: vi.fn(async () => {}),
      onStartupFlowCompleted: vi.fn(async () => {}),
      onSystemImported: vi.fn(async () => {}),
    });

    const startupPromise = controller.runStartupFlow();
    controller.handleStartupFlowProgress({ phase: "music" });
    vi.advanceTimersByTime(30000);
    controller.handleScanProgress({
      current: 26,
      total: 2256,
      filePath: "music/Di Sarli - Bahia Blanca.mp3",
      rootLabel: "Music",
      errors: 0,
    });

    expect(elements.startupFlowEta.textContent).toBe("startupFlowEtaCollecting:");

    vi.advanceTimersByTime(90000);
    controller.handleScanProgress({
      current: 120,
      total: 2256,
      filePath: "music/Di Sarli - Bahia Blanca.mp3",
      rootLabel: "Music",
      errors: 0,
    });
    resolveStartup?.();
    await startupPromise;

    expect(elements.startupFlowProgressLabel.textContent).toContain("statusScanProgressWithFile");
    expect(elements.startupFlowEta.textContent).toContain("startupFlowEtaStepRough:");
    vi.useRealTimers();
  });

  it("runs stored metadata refresh and reports counts", async () => {
    const elements = createElements();
    const setStatus = vi.fn();
    const onStoredMetadataRefreshed = vi.fn(async () => {});
    const controller = createSettingsLibraryController({
      translate: (key, params) => `${key}:${params ? JSON.stringify(params) : ""}`,
      basenameForDisplay: (filePath) => filePath ?? "",
      api: {
        scanKind: vi.fn(),
        runStartupFlow: vi.fn(),
        precomputeCompressedTracks: vi.fn(),
        refreshStoredMetadata: vi.fn(async () => ({
          ok: true,
          total: 12,
          updated: 5,
          unchanged: 7,
        })),
        verifyCachedFiles: vi.fn(),
        clearCachedFiles: vi.fn(),
        exportSystemData: vi.fn(),
        importSystemData: vi.fn(),
      },
      elements,
      setStatus,
      clearAlert: vi.fn(),
      getCompressionConfig: () => ({
        mode: "upward",
        liftThresholdDb: -24,
        maxLiftDb: 8,
        ratio: 4,
        attackMs: 5,
        releaseMs: 250,
        gateThresholdDb: -50,
        limiterCeilingDb: -1,
        limiterReleaseMs: 150,
      }),
      scheduleCompressionPrefetch: vi.fn(),
      onScanCompleted: vi.fn(async () => {}),
      onStoredMetadataRefreshed,
      onCachedFilesCleared: vi.fn(async () => {}),
      onStartupFlowCompleted: vi.fn(async () => {}),
      onSystemImported: vi.fn(async () => {}),
    });

    await controller.runRefreshStoredMetadata();

    expect(setStatus).toHaveBeenCalledWith(
      'storedMetadataRefreshDone:{"total":12,"updated":5,"unchanged":7}',
    );
    expect(elements.refreshStoredMetadataResult.textContent).toBe(
      'storedMetadataRefreshDone:{"total":12,"updated":5,"unchanged":7}',
    );
    expect(onStoredMetadataRefreshed).toHaveBeenCalled();
  });

  it("renders live system backup checklist progress and completion", () => {
    const elements = createElements();
    const controller = createController(elements);

    controller.handleSystemBackupStatus({
      state: "running",
      path: "/tmp/backup",
      steps: [
        { id: "database", status: "complete" },
        { id: "waveforms", status: "running" },
        { id: "manifest", status: "pending" },
      ],
    });

    expect(elements.systemTransferResult.textContent).toBe(
      'systemExportRunningBackground:{"path":"/tmp/backup"}',
    );
    expect(elements.systemTransferProgress.classList.contains("hidden")).toBe(false);
    expect(elements.systemTransferProgress.innerHTML).toContain("systemExportProgressTitle:");
    expect(elements.systemTransferProgress.innerHTML).toContain("systemBackupStepDatabase:");
    expect(elements.systemTransferProgress.innerHTML).toContain("completed");
    expect(elements.systemTransferProgress.innerHTML).toContain("systemBackupStepWaveforms:");
    expect(elements.systemTransferProgress.innerHTML).toContain("current");

    controller.handleSystemBackupStatus({
      state: "succeeded",
      path: "/tmp/backup",
      steps: [
        { id: "database", status: "complete" },
        { id: "waveforms", status: "complete" },
        { id: "manifest", status: "complete" },
      ],
    });

    expect(elements.systemTransferResult.textContent).toBe(
      'systemExportDone:{"path":"/tmp/backup"}',
    );
    expect(elements.systemTransferProgress.innerHTML).toContain("systemBackupStepManifest:");
    expect(elements.systemTransferProgress.innerHTML).toContain("completed");
  });
});
