import type {
  AppApi,
  ScanProgress,
  ScanSummary,
  StartupFlowPhase,
  SystemBackupStatus,
  SystemBackupStepId,
} from "../../../shared/types.js";

type ScanIssue = { filePath: string; message: string };
type StartupProgressMode = "scan" | "compression" | null;

type PrecomputeProgress = Parameters<AppApi["onPrecomputeCompressedProgress"]>[0] extends (
  value: infer T,
) => void
  ? T
  : never;

type CompressionConfig = Parameters<AppApi["runStartupFlow"]>[0];
type StartupFlowResult = Awaited<ReturnType<AppApi["runStartupFlow"]>>;

type LibraryMaintenanceElements = {
  errorList?: HTMLElement | null;
  progressEl?: HTMLProgressElement | null;
  progressLabel?: HTMLElement | null;
  progressElSettings?: HTMLProgressElement | null;
  progressLabelSettings?: HTMLElement | null;
  precomputeProgressElSettings?: HTMLProgressElement | null;
  precomputeProgressLabelSettings?: HTMLElement | null;
  precomputeCompressedResult?: HTMLElement | null;
  refreshStoredMetadataResult?: HTMLElement | null;
  precomputeCompressedBtn?: HTMLButtonElement | null;
  precomputeCompressedShortcutBtn?: HTMLButtonElement | null;
  refreshStoredMetadataBtn?: HTMLButtonElement | null;
  startupFlowBtn?: HTMLButtonElement | null;
  startupFlowResult?: HTMLElement | null;
  startupFlowPhaseItems?: HTMLElement[] | null;
  startupFlowPhaseDetail?: HTMLElement | null;
  startupFlowProgressLabel?: HTMLElement | null;
  startupFlowEta?: HTMLElement | null;
  startupFlowProgressEl?: HTMLProgressElement | null;
  scanMusicBtn?: HTMLButtonElement | null;
  scanCortinasBtn?: HTMLButtonElement | null;
  exportSystemBtn?: HTMLButtonElement | null;
  importSystemBtn?: HTMLButtonElement | null;
  systemTransferResult?: HTMLElement | null;
  systemTransferProgress?: HTMLElement | null;
  cacheVerifyResult?: HTMLElement | null;
};

export type LibraryMaintenanceControllerDeps = {
  translate: (key: string, params?: Record<string, string | number>) => string;
  basenameForDisplay: (filePath: string | null | undefined) => string;
  api: Pick<
    AppApi,
    | "scanKind"
    | "runStartupFlow"
    | "precomputeCompressedTracks"
    | "refreshStoredMetadata"
    | "verifyCachedFiles"
    | "clearCachedFiles"
    | "exportSystemData"
    | "importSystemData"
  >;
  elements: LibraryMaintenanceElements;
  setStatus: (message: string) => void;
  clearAlert: () => void;
  getCompressionConfig: () => CompressionConfig;
  scheduleCompressionPrefetch: () => void;
  onScanCompleted: (kind: "music" | "cortina", summary: ScanSummary) => Promise<void>;
  onStoredMetadataRefreshed: () => Promise<void>;
  onCachedFilesCleared: () => Promise<void>;
  onStartupFlowCompleted: (result: Extract<StartupFlowResult, { ok: true }>) => Promise<void>;
  onSystemImported: () => Promise<void>;
};

const MAX_SCAN_ISSUES = 50;
const MAX_PRECOMPUTE_FAILURE_LINES = 20;
const STARTUP_PHASE_DETAIL_KEYS: Record<StartupFlowPhase, string> = {
  music: "startupFlowPhaseDetailMusic",
  cortina: "startupFlowPhaseDetailCortina",
  compression: "startupFlowPhaseDetailCompression",
  complete: "startupFlowPhaseDetailComplete",
  failed: "startupFlowPhaseDetailFailed",
};

const renderIssuesList = (
  errorList: HTMLElement | null | undefined,
  translate: LibraryMaintenanceControllerDeps["translate"],
  issues: ScanIssue[],
) => {
  if (!errorList) {
    return;
  }
  errorList.innerHTML = "";
  issues.slice(0, MAX_SCAN_ISSUES).forEach((error) => {
    const li = document.createElement("li");
    li.textContent = `${error.filePath}: ${error.message}`;
    errorList.appendChild(li);
  });
  if (issues.length > MAX_SCAN_ISSUES) {
    const li = document.createElement("li");
    li.textContent = translate("scanIssuesMore", {
      count: issues.length - MAX_SCAN_ISSUES,
    });
    errorList.appendChild(li);
  }
};

const renderPrecomputeFailureResult = (
  target: HTMLElement | null | undefined,
  translate: LibraryMaintenanceControllerDeps["translate"],
  errors: ScanIssue[],
) => {
  if (!target) {
    return;
  }
  if (errors.length === 0) {
    target.textContent = "";
    return;
  }
  const lines = errors
    .slice(0, MAX_PRECOMPUTE_FAILURE_LINES)
    .map((error) => `${error.filePath}: ${error.message}`);
  if (errors.length > MAX_PRECOMPUTE_FAILURE_LINES) {
    lines.push(
      translate("scanIssuesMore", {
        count: errors.length - MAX_PRECOMPUTE_FAILURE_LINES,
      }),
    );
  }
  target.textContent = lines.join("\n");
};
const STARTUP_ETA_MIN_PROGRESS_COUNT = 25;
const STARTUP_ETA_MIN_PROGRESS_FRACTION = 0.02;
const STARTUP_ETA_MIN_ELAPSED_MS = 20000;
const SYSTEM_BACKUP_STEP_LABEL_KEYS: Record<SystemBackupStepId, string> = {
  database: "systemBackupStepDatabase",
  databaseWal: "systemBackupStepDatabaseWal",
  databaseShm: "systemBackupStepDatabaseShm",
  waveforms: "systemBackupStepWaveforms",
  compressedAudioCache: "systemBackupStepCompressedAudioCache",
  playableAudioCache: "systemBackupStepPlayableAudioCache",
  rendererErrorsLog: "systemBackupStepRendererErrorsLog",
  playbackDiagnosticsLog: "systemBackupStepPlaybackDiagnosticsLog",
  manifest: "systemBackupStepManifest",
};

export const createSettingsLibraryController = (deps: LibraryMaintenanceControllerDeps) => {
  let currentIssueErrors: ScanIssue[] = [];
  let currentPrecomputeIssueErrors: ScanIssue[] = [];
  let currentPrecomputeIssueKeys = new Set<string>();
  let scanRequestInFlight = false;
  let precomputeCompressionInProgress = false;
  let startupFlowInProgress = false;
  let startupCompressionRan = false;
  let currentStartupPhase: StartupFlowPhase | null = null;
  let lastStartupActivePhase: StartupFlowPhase | null = null;
  let startupPhaseStartedAt = 0;
  let startupProgressMode: StartupProgressMode = null;
  let latestStartupScanProgress: ScanProgress | null = null;
  let latestStartupPrecomputeProgress: PrecomputeProgress | null = null;

  const startupPhaseOrder: StartupFlowPhase[] = [
    "music",
    "cortina",
    "compression",
    "complete",
  ];

  const formatStartupEtaDuration = (ms: number) => {
    const totalSeconds = Math.max(1, Math.round(ms / 1000));
    if (totalSeconds < 60) {
      return deps.translate("startupFlowEtaSeconds", { seconds: totalSeconds });
    }
    if (totalSeconds < 3600) {
      return deps.translate("startupFlowEtaMinutesSeconds", {
        minutes: Math.floor(totalSeconds / 60),
        seconds: totalSeconds % 60,
      });
    }
    return deps.translate("startupFlowEtaHoursMinutes", {
      hours: Math.floor(totalSeconds / 3600),
      minutes: Math.floor((totalSeconds % 3600) / 60),
    });
  };

  const setStartupUnifiedProgress = (
    label: string,
    current: number,
    total: number,
    etaLabel?: string,
  ) => {
    if (deps.elements.startupFlowProgressLabel) {
      deps.elements.startupFlowProgressLabel.textContent = label;
    }
    if (deps.elements.startupFlowProgressEl) {
      deps.elements.startupFlowProgressEl.max = Math.max(1, total || 1);
      deps.elements.startupFlowProgressEl.value = Math.min(current, Math.max(1, total || 1));
    }
    if (deps.elements.startupFlowEta) {
      deps.elements.startupFlowEta.textContent =
        etaLabel ?? deps.translate("startupFlowEtaCalculating");
    }
  };

  const getStartupActiveStepProgress = () => {
    if (currentStartupPhase === "music" || currentStartupPhase === "cortina") {
      if (!latestStartupScanProgress || latestStartupScanProgress.total <= 0) {
        return null;
      }
      return {
        current: latestStartupScanProgress.current,
        total: latestStartupScanProgress.total,
      };
    }
    if (currentStartupPhase === "compression") {
      if (!latestStartupPrecomputeProgress || latestStartupPrecomputeProgress.total <= 0) {
        return null;
      }
      return {
        current: latestStartupPrecomputeProgress.current,
        total: latestStartupPrecomputeProgress.total,
      };
    }
    return null;
  };

  const updateStartupEta = () => {
    if (!startupFlowInProgress) {
      if (currentStartupPhase === "complete") {
        return deps.translate("startupFlowEtaDone");
      }
      if (currentStartupPhase === "failed") {
        return deps.translate("startupFlowEtaStopped");
      }
      return deps.translate("startupFlowEtaCalculating");
    }
    const activeProgress = getStartupActiveStepProgress();
    if (!activeProgress || startupPhaseStartedAt <= 0) {
      return deps.translate("startupFlowEtaCalculating");
    }
    const fraction = activeProgress.current / activeProgress.total;
    const elapsedMs = Date.now() - startupPhaseStartedAt;
    if (
      activeProgress.current < STARTUP_ETA_MIN_PROGRESS_COUNT ||
      fraction < STARTUP_ETA_MIN_PROGRESS_FRACTION ||
      elapsedMs < STARTUP_ETA_MIN_ELAPSED_MS
    ) {
      return deps.translate("startupFlowEtaCollecting");
    }
    const remainingMs = elapsedMs * ((1 / fraction) - 1);
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      return deps.translate("startupFlowEtaCalculating");
    }
    return deps.translate("startupFlowEtaStepRough", {
      time: formatStartupEtaDuration(remainingMs),
    });
  };

  const resetStartupFlowProgress = () => {
    startupProgressMode = null;
    latestStartupScanProgress = null;
    latestStartupPrecomputeProgress = null;
    setStartupUnifiedProgress(deps.translate("startupFlowProgressIdle"), 0, 1);
  };

  const setScanButtonsDisabled = (disabled: boolean) => {
    if (deps.elements.scanMusicBtn) {
      deps.elements.scanMusicBtn.disabled = disabled;
    }
    if (deps.elements.scanCortinasBtn) {
      deps.elements.scanCortinasBtn.disabled = disabled;
    }
  };

  const setPrecomputeButtonsDisabled = (disabled: boolean) => {
    if (deps.elements.precomputeCompressedBtn) {
      deps.elements.precomputeCompressedBtn.disabled = disabled;
    }
    if (deps.elements.precomputeCompressedShortcutBtn) {
      deps.elements.precomputeCompressedShortcutBtn.disabled = disabled;
    }
  };

  const setStoredMetadataRefreshButtonDisabled = (disabled: boolean) => {
    if (deps.elements.refreshStoredMetadataBtn) {
      deps.elements.refreshStoredMetadataBtn.disabled = disabled;
    }
  };

  const setStartupFlowButtonDisabled = (disabled: boolean) => {
    if (deps.elements.startupFlowBtn) {
      deps.elements.startupFlowBtn.disabled = disabled;
    }
  };

  const setSystemTransferButtonsDisabled = (disabled: boolean) => {
    if (deps.elements.exportSystemBtn) {
      deps.elements.exportSystemBtn.disabled = disabled;
    }
    if (deps.elements.importSystemBtn) {
      deps.elements.importSystemBtn.disabled = disabled;
    }
  };

  const updateScanIssues = (
    errors: ScanIssue[],
    mode: "replace" | "append" = "replace",
    updateProgressLabels = true,
  ) => {
    currentIssueErrors =
      mode === "append" ? [...currentIssueErrors, ...errors] : [...errors];
    if (updateProgressLabels && deps.elements.progressLabel) {
      deps.elements.progressLabel.textContent = deps.translate("statusScanIssues", {
        count: currentIssueErrors.length,
      });
    }
    if (updateProgressLabels && deps.elements.progressLabelSettings) {
      deps.elements.progressLabelSettings.textContent = deps.translate("statusScanIssues", {
        count: currentIssueErrors.length,
      });
    }
    renderIssuesList(deps.elements.errorList, deps.translate, currentIssueErrors);
  };

  const appendPrecomputeIssue = (error: ScanIssue) => {
    const key = `${error.filePath}|${error.message}`;
    if (currentPrecomputeIssueKeys.has(key)) {
      return;
    }
    currentPrecomputeIssueKeys.add(key);
    currentPrecomputeIssueErrors = [...currentPrecomputeIssueErrors, error];
    renderPrecomputeFailureResult(
      deps.elements.precomputeCompressedResult,
      deps.translate,
      currentPrecomputeIssueErrors,
    );
    updateScanIssues([error], "append", false);
  };

  const handleScanProgress = (progress: ScanProgress) => {
    const currentFile = deps.basenameForDisplay(progress.filePath);
    const progressText = currentFile
      ? deps.translate("statusScanProgressWithFile", {
          current: progress.current,
          total: progress.total,
          root: progress.rootLabel,
          file: currentFile,
        })
      : deps.translate("statusScanProgress", {
          current: progress.current,
          total: progress.total,
          root: progress.rootLabel,
        });
    if (deps.elements.progressEl) {
      deps.elements.progressEl.max = progress.total || 1;
      deps.elements.progressEl.value = progress.current;
    }
    if (deps.elements.progressLabel) {
      deps.elements.progressLabel.textContent = progressText;
    }
    if (deps.elements.progressElSettings) {
      deps.elements.progressElSettings.max = progress.total || 1;
      deps.elements.progressElSettings.value = progress.current;
    }
    if (deps.elements.progressLabelSettings) {
      deps.elements.progressLabelSettings.textContent = progressText;
    }
    if (
      startupFlowInProgress &&
      (currentStartupPhase === "music" || currentStartupPhase === "cortina")
    ) {
      startupProgressMode = "scan";
      latestStartupScanProgress = progress;
      setStartupUnifiedProgress(
        progressText,
        progress.current,
        progress.total || 1,
        updateStartupEta(),
      );
    }
  };

  const handlePrecomputeProgress = (progress: PrecomputeProgress) => {
    if (!precomputeCompressionInProgress && !startupFlowInProgress) {
      return;
    }
    if (progress.latestError) {
      appendPrecomputeIssue(progress.latestError);
    }
    if (deps.elements.precomputeProgressElSettings) {
      deps.elements.precomputeProgressElSettings.max = Math.max(1, progress.total || 1);
      deps.elements.precomputeProgressElSettings.value = Math.min(
        progress.current,
        progress.total || progress.current,
      );
    }
    if (deps.elements.precomputeProgressLabelSettings) {
      deps.elements.precomputeProgressLabelSettings.textContent = progress.currentFile
        ? deps.translate("statusPrecomputeCompressionProgressWithFile", {
            current: progress.current,
            total: progress.total,
            rendered: progress.rendered,
            cached: progress.cached,
            failed: progress.failed,
            file: progress.currentFile,
          })
        : deps.translate("statusPrecomputeCompressionProgress", {
            current: progress.current,
            total: progress.total,
            rendered: progress.rendered,
            cached: progress.cached,
            failed: progress.failed,
          });
    }
    if (startupFlowInProgress && currentStartupPhase === "compression") {
      startupProgressMode = "compression";
      latestStartupPrecomputeProgress = progress;
      const startupProgressText = progress.currentFile
        ? deps.translate("statusPrecomputeCompressionProgressWithFile", {
            current: progress.current,
            total: progress.total,
            rendered: progress.rendered,
            cached: progress.cached,
            failed: progress.failed,
            file: progress.currentFile,
          })
        : deps.translate("statusPrecomputeCompressionProgress", {
            current: progress.current,
            total: progress.total,
            rendered: progress.rendered,
            cached: progress.cached,
            failed: progress.failed,
          });
      setStartupUnifiedProgress(
        startupProgressText,
        progress.current,
        progress.total || 1,
        updateStartupEta(),
      );
    }
  };

  const runScan = async (kind: "music" | "cortina") => {
    if (scanRequestInFlight) {
      deps.setStatus(deps.translate("statusScanInProgress"));
      return;
    }
    scanRequestInFlight = true;
    setScanButtonsDisabled(true);
    deps.clearAlert();
    deps.setStatus(deps.translate("statusScanning"));
    if (deps.elements.progressLabel) {
      deps.elements.progressLabel.textContent = deps.translate("statusPreparingScan");
    }
    if (deps.elements.progressLabelSettings) {
      deps.elements.progressLabelSettings.textContent = deps.translate("statusPreparingScan");
    }
    if (deps.elements.progressEl) {
      deps.elements.progressEl.value = 0;
      deps.elements.progressEl.max = 1;
    }
    if (deps.elements.progressElSettings) {
      deps.elements.progressElSettings.value = 0;
      deps.elements.progressElSettings.max = 1;
    }
    try {
      const summary = await deps.api.scanKind(kind);
      if (!summary) {
        deps.setStatus(deps.translate("statusScanFailedNoResponse"));
        return;
      }
      if (summary.inProgress) {
        deps.setStatus(deps.translate("statusScanInProgress"));
        return;
      }
      const reused = Math.max(0, summary.scanned - summary.added - summary.updated);
      deps.setStatus(
        deps.translate("statusScanComplete", {
          checked: summary.scanned,
          reused,
          added: summary.added,
          updated: summary.updated,
          removed: summary.removed,
        }),
      );
      updateScanIssues(summary.errors);
      await deps.onScanCompleted(kind, summary);
    } catch (error) {
      if (error instanceof Error && error.message === "SCAN_IN_PROGRESS") {
        deps.setStatus(deps.translate("statusScanInProgress"));
        return;
      }
      deps.setStatus(
        error instanceof Error
          ? deps.translate("statusScanFailedDetail", { message: error.message })
          : deps.translate("statusScanFailed"),
      );
    } finally {
      scanRequestInFlight = false;
      setScanButtonsDisabled(false);
    }
  };

  const runPrecomputeCompressedTracks = async () => {
    currentPrecomputeIssueKeys = new Set<string>();
    currentPrecomputeIssueErrors = [];
    renderPrecomputeFailureResult(deps.elements.precomputeCompressedResult, deps.translate, []);
    deps.setStatus(deps.translate("statusPrecomputeCompressionRunning"));
    precomputeCompressionInProgress = true;
    if (deps.elements.precomputeProgressElSettings) {
      deps.elements.precomputeProgressElSettings.max = 1;
      deps.elements.precomputeProgressElSettings.value = 0;
    }
    if (deps.elements.precomputeProgressLabelSettings) {
      deps.elements.precomputeProgressLabelSettings.textContent = deps.translate(
        "statusPrecomputeCompressionRunning",
      );
    }
    setPrecomputeButtonsDisabled(true);
    try {
      const result = await deps.api.precomputeCompressedTracks(deps.getCompressionConfig());
      if (!result?.ok) {
        deps.setStatus(
          deps.translate("statusPrecomputeCompressionFailed", {
            message: result?.error ?? deps.translate("statusUnknownError"),
          }),
        );
        return;
      }
      deps.setStatus(
        deps.translate("statusPrecomputeCompressionDone", {
          rendered: result.rendered,
          cached: result.cached,
          failed: result.failed,
          eligible: result.eligible,
          ready: result.ready,
          missing: result.missing,
        }),
      );
      result.errors?.forEach((error) => appendPrecomputeIssue(error));
      deps.scheduleCompressionPrefetch();
    } catch (error) {
      deps.setStatus(
        deps.translate("statusPrecomputeCompressionFailed", {
          message: error instanceof Error ? error.message : deps.translate("statusUnknownError"),
        }),
      );
    } finally {
      precomputeCompressionInProgress = false;
      currentPrecomputeIssueKeys = new Set<string>();
      setPrecomputeButtonsDisabled(false);
    }
  };

  const runRefreshStoredMetadata = async () => {
    const resultEl = deps.elements.refreshStoredMetadataResult;
    setStoredMetadataRefreshButtonDisabled(true);
    deps.clearAlert();
    deps.setStatus(deps.translate("storedMetadataRefreshRunning"));
    if (resultEl) {
      resultEl.textContent = deps.translate("storedMetadataRefreshRunning");
    }
    try {
      const result = await deps.api.refreshStoredMetadata();
      if (!result?.ok) {
        const message = deps.translate("storedMetadataRefreshFailed", {
          message: deps.translate("statusUnknownError"),
        });
        deps.setStatus(message);
        if (resultEl) {
          resultEl.textContent = message;
        }
        return;
      }
      const message = deps.translate("storedMetadataRefreshDone", {
        total: result.total,
        updated: result.updated,
        unchanged: result.unchanged,
      });
      deps.setStatus(message);
      if (resultEl) {
        resultEl.textContent = message;
      }
      await deps.onStoredMetadataRefreshed();
    } catch (error) {
      const message = deps.translate("storedMetadataRefreshFailed", {
        message: error instanceof Error ? error.message : deps.translate("statusUnknownError"),
      });
      deps.setStatus(message);
      if (resultEl) {
        resultEl.textContent = message;
      }
    } finally {
      setStoredMetadataRefreshButtonDisabled(false);
    }
  };

  const renderStartupFlowResult = (result: string) => {
    if (deps.elements.startupFlowResult) {
      deps.elements.startupFlowResult.textContent = result;
    }
  };

  const setStartupPhase = (phase: StartupFlowPhase | null) => {
    if (phase === null || phase === "music") startupCompressionRan = false;
    if (phase === "compression") startupCompressionRan = true;
    currentStartupPhase = phase;
    if (phase && phase !== "failed" && phase !== "complete") {
      lastStartupActivePhase = phase;
    }
    if (deps.elements.startupFlowPhaseDetail) {
      deps.elements.startupFlowPhaseDetail.textContent =
        phase === null
          ? deps.translate("startupFlowPhaseDetailIdle")
          : deps.translate(STARTUP_PHASE_DETAIL_KEYS[phase]);
    }
    if (phase === null) {
      resetStartupFlowProgress();
    } else if (phase === "complete") {
      setStartupUnifiedProgress(
        deps.translate("startupFlowProgressComplete"),
        1,
        1,
        deps.translate("startupFlowEtaDone"),
      );
    } else if (phase === "failed") {
      if (deps.elements.startupFlowEta) {
        deps.elements.startupFlowEta.textContent = deps.translate("startupFlowEtaStopped");
      }
    } else if (phase === "music" || phase === "cortina" || phase === "compression") {
      startupPhaseStartedAt = Date.now();
      if (phase === "compression") {
        latestStartupPrecomputeProgress = null;
      } else {
        latestStartupScanProgress = null;
      }
      if (startupProgressMode === null) {
        setStartupUnifiedProgress(
          deps.translate("startupFlowProgressPreparing"),
          0,
          1,
          deps.translate("startupFlowEtaCalculating"),
        );
      } else if (deps.elements.startupFlowEta) {
        deps.elements.startupFlowEta.textContent = updateStartupEta();
      }
    }
    const items = deps.elements.startupFlowPhaseItems ?? [];
    if (items.length === 0) {
      return;
    }
    const currentIndex =
      phase && phase !== "failed" ? startupPhaseOrder.indexOf(phase) : -1;
    items.forEach((item) => {
      const itemPhase = item.dataset.phase as StartupFlowPhase | undefined;
      item.classList.remove("completed", "current", "skipped", "failed");
      if (!itemPhase) {
        return;
      }
      const itemIndex = startupPhaseOrder.indexOf(itemPhase);
      if (phase === "failed") {
        if (itemPhase === lastStartupActivePhase) {
          item.classList.add("failed");
        }
        return;
      }
      if (phase === null) {
        return;
      }
      if (phase === "complete") {
        item.classList.add(itemPhase === "compression" && !startupCompressionRan ? "skipped" : "completed");
        return;
      }
      if (currentIndex > itemIndex) {
        item.classList.add("completed");
        return;
      }
      if (currentIndex === itemIndex) {
        item.classList.add("current");
        return;
      }
      if (currentIndex > itemIndex + 1) {
        item.classList.add("skipped");
      }
    });
  };

  const runStartupFlow = async () => {
    if (startupFlowInProgress || scanRequestInFlight || precomputeCompressionInProgress) {
      deps.setStatus(deps.translate("statusScanInProgress"));
      return;
    }
    currentPrecomputeIssueKeys = new Set<string>();
    currentPrecomputeIssueErrors = [];
    renderPrecomputeFailureResult(deps.elements.precomputeCompressedResult, deps.translate, []);
    startupFlowInProgress = true;
    startupPhaseStartedAt = 0;
    lastStartupActivePhase = null;
    setStartupPhase(null);
    setStartupFlowButtonDisabled(true);
    setScanButtonsDisabled(true);
    setPrecomputeButtonsDisabled(true);
    deps.clearAlert();
    renderStartupFlowResult(deps.translate("startupFlowRunning"));
    deps.setStatus(deps.translate("startupFlowRunning"));
    setStartupUnifiedProgress(
      deps.translate("startupFlowProgressPreparing"),
      0,
      1,
      deps.translate("startupFlowEtaCalculating"),
    );
    if (deps.elements.precomputeProgressElSettings) {
      deps.elements.precomputeProgressElSettings.max = 1;
      deps.elements.precomputeProgressElSettings.value = 0;
    }
    if (deps.elements.precomputeProgressLabelSettings) {
      deps.elements.precomputeProgressLabelSettings.textContent = deps.translate(
        "startupFlowCompressionPending",
      );
    }
    try {
      const config = deps.getCompressionConfig();
      const result = await deps.api.runStartupFlow(config);
      if (!result.ok) {
        const message = deps.translate("startupFlowFailed", { message: result.error });
        renderStartupFlowResult(message);
        deps.setStatus(message);
        return;
      }
      updateScanIssues([...result.musicScan.errors, ...result.cortinaScan.errors, ...result.precompute.errors]);
      result.precompute.errors.forEach((error) => appendPrecomputeIssue(error));
      renderStartupFlowResult(
        deps.translate("startupFlowDone", {
          music: result.musicScan.scanned,
          cortinas: result.cortinaScan.scanned,
          rendered: result.precompute.rendered,
          cached: result.precompute.cached,
          failed: result.precompute.failed,
          eligible: result.precompute.eligible,
          ready: result.precompute.ready,
          missing: result.precompute.missing,
        }),
      );
      deps.setStatus(
        deps.translate("startupFlowStatusDone", {
          music: result.musicScan.scanned,
          cortinas: result.cortinaScan.scanned,
          rendered: result.precompute.rendered,
          cached: result.precompute.cached,
          failed: result.precompute.failed,
          eligible: result.precompute.eligible,
          ready: result.precompute.ready,
          missing: result.precompute.missing,
        }),
      );
      deps.scheduleCompressionPrefetch();
      await deps.onStartupFlowCompleted(result);
    } catch (error) {
      const message = deps.translate("startupFlowFailed", {
        message: error instanceof Error ? error.message : deps.translate("statusUnknownError"),
      });
      renderStartupFlowResult(message);
      deps.setStatus(message);
    } finally {
      startupFlowInProgress = false;
      startupProgressMode = null;
      startupPhaseStartedAt = 0;
      setStartupFlowButtonDisabled(false);
      setScanButtonsDisabled(false);
      setPrecomputeButtonsDisabled(false);
    }
  };

  const handleStartupFlowProgress = (progress: { phase: StartupFlowPhase }) => {
    setStartupPhase(progress.phase);
  };

  const runVerifyCachedFiles = async () => {
    if (!deps.elements.cacheVerifyResult) {
      return;
    }
    deps.elements.cacheVerifyResult.textContent = deps.translate("verifyCachedFilesRunning");
    try {
      const result = await deps.api.verifyCachedFiles();
      if (!result?.ok) {
        deps.elements.cacheVerifyResult.textContent = deps.translate("verifyCachedFilesFailed");
        return;
      }
      deps.elements.cacheVerifyResult.textContent = deps.translate("verifyCachedFilesSummary", {
        waveformFiles: result.waveformFiles,
        waveformRemoved: result.waveformRemoved,
        compressedFiles: result.compressedFiles,
        compressedRemoved: result.compressedRemoved,
        eligible: result.eligible,
        ready: result.ready,
        missing: result.missing,
        invalidSource: result.invalidSource,
      });
    } catch (error) {
      deps.elements.cacheVerifyResult.textContent = deps.translate(
        "verifyCachedFilesFailedDetail",
        {
          message: error instanceof Error ? error.message : deps.translate("statusUnknownError"),
        },
      );
    }
  };

  const runClearCachedFiles = async (confirm: () => Promise<boolean>) => {
    if (!(await confirm())) {
      return;
    }
    const result = await deps.api.clearCachedFiles();
    if (!result?.ok) {
      return;
    }
    if (deps.elements.cacheVerifyResult) {
      deps.elements.cacheVerifyResult.textContent = deps.translate("eraseCachedFilesDone");
    }
    deps.setStatus(deps.translate("eraseCachedFilesDone"));
    await deps.onCachedFilesCleared();
  };

  const runExportSystemData = async () => {
    const resultEl = deps.elements.systemTransferResult;
    if (!resultEl) {
      return;
    }
    setSystemTransferButtonsDisabled(true);
    resultEl.textContent = deps.translate("systemExportRunning");
    try {
      const result = await deps.api.exportSystemData();
      if (result.cancelled) {
        resultEl.textContent = deps.translate("systemTransferCancelled");
        return;
      }
      if (!result.ok) {
        resultEl.textContent = deps.translate("systemExportFailed", {
          message: result.error ?? deps.translate("statusUnknownError"),
        });
        setSystemTransferButtonsDisabled(false);
        return;
      }
      resultEl.textContent = deps.translate("systemExportStartedBackground", {
        path: result.path,
      });
    } catch (error) {
      resultEl.textContent = deps.translate("systemExportFailed", {
        message: error instanceof Error ? error.message : deps.translate("statusUnknownError"),
      });
      setSystemTransferButtonsDisabled(false);
    }
  };

  const renderSystemBackupProgress = (status: SystemBackupStatus) => {
    const progressEl = deps.elements.systemTransferProgress;
    if (!progressEl) {
      return;
    }
    if (!status.steps || status.steps.length === 0) {
      progressEl.classList.add("hidden");
      progressEl.innerHTML = "";
      return;
    }
    const items = status.steps
      .map((step) => {
        const label = deps.translate(SYSTEM_BACKUP_STEP_LABEL_KEYS[step.id]);
        const statusClass =
          step.status === "complete"
            ? "completed"
            : step.status === "running"
              ? "current"
              : step.status === "failed"
                ? "failed"
                : "pending";
        const stateText =
          step.status === "complete"
            ? deps.translate("systemBackupStepStateComplete")
            : step.status === "running"
              ? deps.translate("systemBackupStepStateRunning")
              : step.status === "failed"
                ? deps.translate("systemBackupStepStateFailed")
                : deps.translate("systemBackupStepStatePending");
        return `<li class="system-transfer-checklist-item ${statusClass}"><span class="system-transfer-checklist-marker" aria-hidden="true"></span><span class="system-transfer-checklist-label">${label}</span><span class="sr-only">${stateText}</span></li>`;
      })
      .join("");
    progressEl.innerHTML = `<div class="system-transfer-checklist-title">${deps.translate("systemExportProgressTitle")}</div><ol class="system-transfer-checklist">${items}</ol>`;
    progressEl.classList.remove("hidden");
  };

  const handleSystemBackupStatus = (status: SystemBackupStatus) => {
    const resultEl = deps.elements.systemTransferResult;
    if (!resultEl) {
      return;
    }
    renderSystemBackupProgress(status);
    if (status.state === "running") {
      resultEl.textContent = deps.translate("systemExportRunningBackground", {
        path: status.path || "",
      });
      setSystemTransferButtonsDisabled(true);
      return;
    }
    setSystemTransferButtonsDisabled(false);
    if (status.state === "succeeded" && status.path) {
      resultEl.textContent = deps.translate("systemExportDone", {
        path: status.path,
      });
      return;
    }
    if (status.state === "failed") {
      resultEl.textContent = deps.translate("systemExportFailed", {
        message: status.error ?? deps.translate("statusUnknownError"),
      });
      return;
    }
    if (status.state === "idle") {
      renderSystemBackupProgress(status);
    }
  };

  const runImportSystemData = async (confirm: () => Promise<boolean>) => {
    const resultEl = deps.elements.systemTransferResult;
    if (!resultEl) {
      return;
    }
    if (!(await confirm())) {
      return;
    }
    setSystemTransferButtonsDisabled(true);
    resultEl.textContent = deps.translate("systemImportRunning");
    try {
      const result = await deps.api.importSystemData();
      if (result.cancelled) {
        resultEl.textContent = deps.translate("systemTransferCancelled");
        return;
      }
      if (!result.ok) {
        resultEl.textContent = deps.translate("systemImportFailed", {
          message: result.error ?? deps.translate("statusUnknownError"),
        });
        return;
      }
      resultEl.textContent = deps.translate("systemImportDone", {
        path: result.path,
      });
      await deps.onSystemImported();
    } catch (error) {
      resultEl.textContent = deps.translate("systemImportFailed", {
        message: error instanceof Error ? error.message : deps.translate("statusUnknownError"),
      });
    } finally {
      setSystemTransferButtonsDisabled(false);
    }
  };

  const initializeActions = (actions: {
    verifyCachedFilesBtn: HTMLButtonElement | null;
    clearCachedFilesBtn: HTMLButtonElement | null;
    revealCompressionSettings: () => Promise<void>;
    hasApi: () => boolean;
    confirmClearCache: () => Promise<boolean>;
    confirmSystemImport: () => Promise<boolean>;
  }) => {
    deps.elements.scanMusicBtn?.addEventListener("click", () => {
      void runScan("music");
    });
    deps.elements.scanCortinasBtn?.addEventListener("click", () => {
      void runScan("cortina");
    });
    deps.elements.refreshStoredMetadataBtn?.addEventListener("click", () => {
      void runRefreshStoredMetadata();
    });
    deps.elements.startupFlowBtn?.addEventListener("click", async () => {
      await runStartupFlow();
    });

    deps.elements.precomputeCompressedBtn?.addEventListener("click", async () => {
      await runPrecomputeCompressedTracks();
    });

    deps.elements.precomputeCompressedShortcutBtn?.addEventListener("click", async () => {
      await actions.revealCompressionSettings();
      await runPrecomputeCompressedTracks();
    });

    actions.verifyCachedFilesBtn?.addEventListener("click", async () => {
      await runVerifyCachedFiles();
    });

    actions.clearCachedFilesBtn?.addEventListener("click", async () => {
      if (!actions.hasApi()) {
        return;
      }
      await runClearCachedFiles(actions.confirmClearCache);
    });

    deps.elements.exportSystemBtn?.addEventListener("click", async () => {
      await runExportSystemData();
    });

    deps.elements.importSystemBtn?.addEventListener("click", async () => {
      await runImportSystemData(actions.confirmSystemImport);
    });
  };

  return {
    initializeActions,
    handleScanProgress,
    handleStartupFlowProgress,
    handlePrecomputeProgress,
    updateScanIssues,
    runScan,
    runStartupFlow,
    runPrecomputeCompressedTracks,
    runRefreshStoredMetadata,
    runVerifyCachedFiles,
    runClearCachedFiles,
    runExportSystemData,
    runImportSystemData,
    handleSystemBackupStatus,
  };
};
