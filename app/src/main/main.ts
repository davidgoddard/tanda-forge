import { MaintenanceCoordinator } from "./library/maintenance-coordinator";
import { runLibraryMaintenance } from "./library/maintenance";
import type { LegacyImportResult } from "./legacy-import";
import { runStartupCompression } from "./library/startup-compression";
import type { RatingFilter } from "../shared/rating-filter";
import { getRatingSnapshot } from "./library/rating-filter";
import { app, BrowserWindow, dialog, ipcMain, nativeImage, session, shell } from "electron";
import { createDomainIpcRegistrar } from "./ipc/domain-registrar";

if (process.platform === "darwin" && process.arch === "x64") {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch("disable-gpu");
}
import fs from "fs";
import { createHash, randomBytes, randomUUID } from "crypto";
import { resizeDisplayImage } from "./remote-display-images";
import { RemoteDisplayService } from "./remote-display";
import { toDataURL } from "qrcode";
import path from "path";
import { initDb, getDb, resetDb, reopenDb, closeDb } from "./db";
import { renameStyleFamily } from "./style/rename-family";
import { attachStyleToExistingFamily,listStyleFamilies,replaceStyleFamilies } from "./style/families-store";
import { getLibrarySetting,setLibrarySetting } from "./library/settings-store";
import { getDataPaths, getDataRoot, getDefaultDataPath, restoreDataRoot, setDataRoot,
  getTangoAudioEnginePath, setTangoAudioEnginePath } from "./data-location";
import { DataRootInUseError, DataRootLock } from "./data-root-lock";
import {
  appendLogEntry,
  clearDiagnosticsLogs,
  getDiagnosticsDataReadiness,
  getDiagnosticsPaths,
  PLAYBACK_DIAGNOSTIC_LOG,
  readLogTail,
  RENDERER_ERROR_LOG,
  verifyCachedFiles,
} from "./diagnostics";
import { BpmService } from "./bpm/service";
import { EngineValidationError, isEngineVersionSupported, validateEngine } from "./style/engine";
import { getStyleConfig, getTrackStyle, setStyleConfig, saveTrackStyle } from "./style/store";
import { setBpmConfig, getTrackBpm, saveTrackBpm } from "./bpm/store";
import { getResolvedFfmpegPath as bpmFfmpegPath } from "./library/analysis";
import type { BpmConfig } from "../shared/bpm";
import { scanLibraryRoots } from "./library/scan";
import type { LibraryRoot } from "./library/scan";
import {
  ANALYSIS_PIPELINE_VERSION,
  hasUsableCompressedRender,
  getCustomFfmpegToolsDir,
  getResolvedFfmpegInfo,
  getResolvedFfmpegPath,
  getResolvedFfprobeInfo,
  getResolvedFfprobePath,
  readAudioCodec,
  renderCompressedAudio,
  renderPlayableAudio,
  setCustomFfmpegToolsDir,
} from "./library/analysis";
import { createWaveformCache } from "./library/waveform-cache";
import { buildCompressedCacheKey, buildCompressedCachePath } from "./library/compression-cache";
import { buildPlayableCacheKey, buildPlayableCachePath } from "./library/playable-cache";
import {
  auditCompressionReadiness,
  listCompressionEligibleTracks,
} from "./library/compression-readiness";
import {
  refreshStoredTrackMetadata,
  storedTrackMetadataNeedsRefresh,
} from "./library/stored-metadata-refresh";
import {
  buildJumpIndex,
  getSortKeySql,
  getSortSql,
  normalizeSortColumn,
  normalizeSortDirection,
} from "./library/query";
import type { SortColumn } from "./library/query";
import {
  buildStyleWhere,
  getPrefixForTrack,
  getSortKeyForTrack,
  matchesPrefix,
  normalizeSearchConfig,
  type SearchSortColumn,
} from "./search-config";
import {
  invalidateTrackSearchCache,
  buildEnergySearchWhere,
  countFuzzyTracks,
  fuzzySearchTracks,
  getScoredSearchTracks,
} from "./library/search";
import type { CortinaTrackRow, DisplayUpdatePayload, E2ESeedPayload } from "../shared/types";
import {
  DEFAULT_CORTINA_SET_ID,
  getCortinaSetName,
} from "../shared/cortina-utils";
import { type CompressionRenderProfile } from "../shared/audio-compression";
import { normalizeStyleName, summarizeArtistName } from "../shared/tanda-utils";
import { mergeStyleAliases, parseStyleDefinition } from "../shared/style-definitions";
import {
  deleteTanda,
  getTandasByIds,
  getTrackTandaUsage,
  listRecentTandaIds,
  listTandas,
  saveTanda,
  searchTandas,
  searchTandaCount,
} from "./library/tandas";
import { getRootRemovalPreview, removeLibraryRoot } from "./library/root-removal";
import { relocateLibraryRoots, type RelocatableRootKind } from "./library/root-relocation";
import { listStyleReviewTrackIds, listUnstyledTrackIds } from "./library/unstyled-tracks";
import { listDeletedTracks, logicallyDeleteTrack, restoreDeletedTracks } from "./library/track-deletion";
import {
  cancelAudioSimilarityAnalysis,
  generateAudioSimilarityReport,
} from "./audio-similarity/service";
import {
  approveCandidateSubset,
  getAudioSimilarityReport,
  reconsiderAudioSimilarityPair,
  rejectAudioSimilarityPair,
  replicateAudioSimilarityMetadata,
  undoAudioSimilarityMetadata,
  replaceAudioSimilarityTandaTrack,
  replaceAudioSimilarityTandaReferences,
  removeAudioSimilarityTrackState,
  setTrackHidden,
  withdrawConfirmedAudioSimilarityGroup,
} from "./audio-similarity/store";
import type { AudioSimilarityRelationshipType } from "../shared/audio-similarity";
import type { ReplicableAudioSimilarityField } from "../shared/audio-similarity";
import {
  detectLegacyFromRoots,
  detectLegacyRoot,
  listLegacyStyles,
  type LegacyTrackOverride,
} from "./legacy-import";
import {
  deserializeLegacyOverrides,
  serializeLegacyOverrides,
} from "../shared/legacy-overrides";
import { computeSearchDiversityStats } from "./search-diversity";
import {
  buildSystemBackupFolderName,
  isPathWithin,
  listSystemBackupEntryNames,
  mapSystemBackupEntryNameToStepId,
  readSystemBackupManifest,
  restoreSystemBackup,
  validateSystemBackupExportRoot,
  SYSTEM_BACKUP_VERSION,
  writeSystemBackupAsync,
} from "./system-transfer";
import type {
  ReleaseUpdateInfo,
  StartupFlowPhase,
  SystemBackupStatus,
  SystemBackupStep,
  SystemBackupStepId,
} from "../shared/types";
import {
  requiresCodecAwarePlaybackTranscode,
  shouldWarmPlaybackTranscode,
} from "../shared/audio-playback-source";
import {
  buildPlaylistExportFileName,
  buildTandasExportFileName,
  buildTandasExportManifest,
  importPlaylistFile,
  serializePlaylistExportAsM3u,
  writePlaylistExport,
  writeTandasExport,
} from "./library-transfer";
import type { PlaylistExportManifest } from "../shared/library-transfer";
import {
  getReleaseUpdateInfo,
  isSupportedReleaseUrl,
  RELEASES_PAGE_URL,
  ENGINE_REPO_URL,
  ENGINE_RELEASES_URL,
  getEngineRelease,
} from "./release-check";
import { acquireSingleInstanceLock } from "./single-instance";

const forcedUserDataRoot = process.env.TANDA_USER_DATA_ROOT?.trim();
if (forcedUserDataRoot) {
  app.setPath("userData", path.resolve(forcedUserDataRoot));
}

let mainAppWindow: BrowserWindow | null = null;
const ownsSingleInstanceLock = acquireSingleInstanceLock(app, () => mainAppWindow);
if (!ownsSingleInstanceLock) {
  app.quit();
}
const dataRootLock = new DataRootLock();

let scanInProgress = false;
const maintenance = new MaintenanceCoordinator();
let readyEnginePath: string | null = null;
const bpmService = new BpmService(getDb, bpmFfmpegPath, () => scanInProgress || maintenance.busy,
  () => invalidateTrackSearchCache(getDb()), () => readyEnginePath);
let legacyOverridesByRootId = new Map<string, Map<string, LegacyTrackOverride>>();
const LEGACY_OVERRIDES_STATE_KEY = "legacy-overrides-v1";
const FFMPEG_TOOLS_DIR_STATE_KEY = "ffmpeg-tools-dir-v1";
const ANALYSIS_REFRESH_DISMISSED_VERSION_KEY = "analysis-refresh-dismissed-version";
const closeStateByWebContentsId = new Map<
  number,
  { allowClose: boolean; closeRequested: boolean }
>();
let displayWindow: BrowserWindow | null = null;
let lastDisplayPayload: DisplayUpdatePayload = {};
const DEFAULT_MAIN_WINDOW_ZOOM_FACTOR = 0.72;

const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"]);
const audioExtensions = new Set([
  ".mp3",
  ".m4a",
  ".flac",
  ".wav",
  ".aac",
  ".ogg",
  ".aif",
  ".aiff",
]);
const compressedRenderInFlight = new Map<string, Promise<string>>();
const waveformCache = createWaveformCache();
const playableRenderInFlight = new Map<string, Promise<string>>();
const MAX_CONCURRENT_COMPRESSED_RENDERS = 1;
let activeCompressedRenderCount = 0;
const compressedRenderWaiters: Array<() => void> = [];
let e2eDialogSaveFilePaths: string[] = [];
let e2eDialogOpenFilePaths: string[] = [];
let e2eScanSummaries: Array<{
  kind: "music" | "cortina" | "all";
  summary: Awaited<ReturnType<typeof scanLibraryRoots>>;
}> = [];
let systemBackupStatus: SystemBackupStatus = { state: "idle", path: "" };
let systemBackupPromise: Promise<void> | null = null;
let playableWarmupTimer: NodeJS.Timeout | null = null;
let playableWarmupInFlight = false;

const consumeE2ESaveDialogResult = () => {
  if (process.env.NODE_ENV !== "test") {
    return null;
  }
  const filePath = e2eDialogSaveFilePaths.shift();
  if (!filePath) {
    return null;
  }
  return { canceled: false, filePath };
};

const consumeE2EOpenDialogResult = () => {
  if (process.env.NODE_ENV !== "test") {
    return null;
  }
  const filePath = e2eDialogOpenFilePaths.shift();
  if (!filePath) {
    return null;
  }
  return { canceled: false, filePaths: [filePath] };
};

const acquireCompressedRenderSlot = async () => {
  if (activeCompressedRenderCount < MAX_CONCURRENT_COMPRESSED_RENDERS) {
    activeCompressedRenderCount += 1;
    return;
  }
  await new Promise<void>((resolve) => {
    compressedRenderWaiters.push(resolve);
  });
  activeCompressedRenderCount += 1;
};

const releaseCompressedRenderSlot = () => {
  activeCompressedRenderCount = Math.max(0, activeCompressedRenderCount - 1);
  const next = compressedRenderWaiters.shift();
  if (next) {
    next();
  }
};

const runWithCompressedRenderSlot = async <T>(task: () => Promise<T>) => {
  await acquireCompressedRenderSlot();
  try {
    return await task();
  } finally {
    releaseCompressedRenderSlot();
  }
};

const toDataUrl = async (filePath: string) => {
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    ext === ".png"
      ? "image/png"
      : ext === ".webp"
        ? "image/webp"
        : ext === ".gif"
          ? "image/gif"
          : ext === ".bmp"
            ? "image/bmp"
            : "image/jpeg";
  return `data:${mime};base64,${await fs.promises.readFile(filePath, "base64")}`;
};

const walkImageFiles = async (rootPath: string): Promise<string[]> => {
  const entries = await fs.promises.readdir(rootPath, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }
    const fullPath = path.join(rootPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkImageFiles(fullPath)));
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    const ext = path.extname(entry.name).toLowerCase();
    if (imageExtensions.has(ext)) {
      files.push(fullPath);
    }
  }
  return files;
};

const getCompressedCacheDir = () => path.join(getDataRoot(), "compressed-audio-cache");
const getPlayableCacheDir = () => path.join(getDataRoot(), "playable-audio-cache");

const getCompressedCacheOutputPath = (
  filePath: string,
  stat: fs.Stats,
  params: {
    loudnessDb?: number | null;
    depthPercent: number;
    mode: "upward" | "track-leveler";
    liftThresholdDb: number;
    maxLiftDb: number;
    ratio: number;
    attackMs: number;
    releaseMs: number;
    gateThresholdDb: number;
    limiterCeilingDb: number;
    limiterReleaseMs: number;
  },
) => buildCompressedCachePath(getCompressedCacheDir(), filePath, stat, params);

const getPlayableCacheOutputPath = (filePath: string, stat: fs.Stats) =>
  buildPlayableCachePath(getPlayableCacheDir(), filePath, stat);

const playableTranscodeDecisionCache = new Map<string, boolean>();

const shouldRenderPlayableTrack = async (filePath: string, cacheKey: string) => {
  const cached = playableTranscodeDecisionCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }
  const codecName = path.extname(filePath).toLowerCase() === ".m4a"
    ? await readAudioCodec(filePath)
    : null;
  const shouldRender = requiresCodecAwarePlaybackTranscode(filePath, codecName);
  playableTranscodeDecisionCache.set(cacheKey, shouldRender);
  return shouldRender;
};

const broadcastSystemBackupStatus = () => {
  BrowserWindow.getAllWindows().forEach((window) => {
    if (!window.isDestroyed()) {
      window.webContents.send("app:systemBackupStatus", systemBackupStatus);
    }
  });
};

const setSystemBackupStatus = (next: SystemBackupStatus) => {
  systemBackupStatus = next;
  broadcastSystemBackupStatus();
};

const buildSystemBackupSteps = (sourceRoot: string): SystemBackupStep[] => [
  ...listSystemBackupEntryNames(sourceRoot)
    .map((entryName) => mapSystemBackupEntryNameToStepId(entryName))
    .filter((stepId): stepId is SystemBackupStepId => Boolean(stepId))
    .map((id) => ({ id, status: "pending" as const })),
  { id: "manifest", status: "pending" as const },
];

const updateSystemBackupStepStatus = (
  steps: SystemBackupStep[],
  stepId: SystemBackupStepId,
  status: SystemBackupStep["status"],
) => steps.map((step) => (step.id === stepId ? { ...step, status } : step));

const hasRunningSystemBackup = () => systemBackupStatus.state === "running";

const ensurePlayableTrackRendered = async (filePath: string) => {
  const stat = fs.statSync(filePath);
  const cacheKey = buildPlayableCacheKey(filePath, stat);
  if (!(await shouldRenderPlayableTrack(filePath, cacheKey))) {
    return filePath;
  }
  const cacheDir = getPlayableCacheDir();
  const outputPath = getPlayableCacheOutputPath(filePath, stat);
  fs.mkdirSync(cacheDir, { recursive: true });
  if (hasUsableCompressedRender(outputPath)) {
    return outputPath;
  }
  fs.rmSync(outputPath, { force: true });
  const existing = playableRenderInFlight.get(cacheKey);
  if (existing) {
    return await existing;
  }
  const renderPromise = (async () => {
    await runWithCompressedRenderSlot(async () => {
      await renderPlayableAudio(filePath, outputPath);
    });
    return outputPath;
  })();
  playableRenderInFlight.set(cacheKey, renderPromise);
  try {
    return await renderPromise;
  } finally {
    playableRenderInFlight.delete(cacheKey);
  }
};

const getPlayableWarmupCandidates = () => {
  const db = getDb();
  const rows = db
    .prepare("select full_path from tracks")
    .all() as Array<{ full_path: string }>;
  return rows
    .map((row) => row.full_path)
    .filter((filePath) => {
      if (!filePath || !shouldWarmPlaybackTranscode(filePath) || !fs.existsSync(filePath)) {
        return false;
      }
      try {
        const stat = fs.statSync(filePath);
        return !hasUsableCompressedRender(getPlayableCacheOutputPath(filePath, stat));
      } catch {
        return false;
      }
    });
};

const runPlayableWarmupPass = async () => {
  if (playableWarmupInFlight || maintenance.busy) {
    return;
  }
  playableWarmupInFlight = true;
  try {
    const candidates = getPlayableWarmupCandidates();
    for (const filePath of candidates) {
      try {
        await ensurePlayableTrackRendered(filePath);
      } catch {
        // Keep warmup best-effort; on-demand playback remains the fallback.
      }
    }
  } finally {
    playableWarmupInFlight = false;
  }
};

const schedulePlayableWarmup = (delayMs = 15000) => {
  if (playableWarmupTimer) {
    clearTimeout(playableWarmupTimer);
  }
  playableWarmupTimer = setTimeout(() => {
    playableWarmupTimer = null;
    void runPlayableWarmupPass();
  }, delayMs);
};

const startSystemBackupExport = async (exportRoot: string) => {
  if (hasRunningSystemBackup()) {
    return { ok: false as const, error: "System backup already running" };
  }
  const createdAt = new Date().toISOString();
  const steps = buildSystemBackupSteps(getDataRoot());
  setSystemBackupStatus({
    state: "running",
    path: exportRoot,
    startedAt: createdAt,
    steps,
  });
  systemBackupPromise = (async () => {
    try {
      await writeSystemBackupAsync(getDataRoot(), exportRoot, {
        format: "tanda-forge-system-backup",
        version: SYSTEM_BACKUP_VERSION,
        createdAt,
        appVersion: app.getVersion(),
      }, (progress) => {
        const stepId =
          progress.entryName === "tanda-forge-system-backup.json"
            ? "manifest"
            : mapSystemBackupEntryNameToStepId(progress.entryName);
        if (!stepId) {
          return;
        }
        const stepStatus =
          progress.stage === "copy-start" || progress.stage === "manifest-start"
            ? "running"
            : "complete";
        setSystemBackupStatus({
          ...systemBackupStatus,
          state: "running",
          path: exportRoot,
          startedAt: createdAt,
          activeStepId: stepStatus === "running" ? stepId : undefined,
          steps: updateSystemBackupStepStatus(
            systemBackupStatus.steps ?? steps,
            stepId,
            stepStatus,
          ),
        });
      });
      setSystemBackupStatus({
        state: "succeeded",
        path: exportRoot,
        startedAt: createdAt,
        completedAt: new Date().toISOString(),
        steps: (systemBackupStatus.steps ?? steps).map((step) => ({
          ...step,
          status: step.status === "failed" ? "failed" : "complete",
        })),
      });
    } catch (error) {
      const activeStepId =
        systemBackupStatus.activeStepId ??
        (systemBackupStatus.steps ?? steps).find((step) => step.status === "running")?.id;
      setSystemBackupStatus({
        state: "failed",
        path: exportRoot,
        startedAt: createdAt,
        completedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : "System backup failed",
        activeStepId,
        steps: activeStepId
          ? updateSystemBackupStepStatus(
              systemBackupStatus.steps ?? steps,
              activeStepId,
              "failed",
            )
          : systemBackupStatus.steps ?? steps,
      });
    } finally {
      systemBackupPromise = null;
    }
  })();
  return { ok: true as const };
};

const detectCortinaSetsFromRoot = async (rootPath: string) => {
  const sets = new Set<string>();
  if (!rootPath) {
    return sets;
  }
  let rootHasAudio = false;
  let entries: fs.Dirent[] = [];
  try {
    entries = await fs.promises.readdir(rootPath, { withFileTypes: true });
  } catch {
    return sets;
  }
  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }
    const fullPath = path.join(rootPath, entry.name);
    if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (audioExtensions.has(ext)) {
        rootHasAudio = true;
      }
      continue;
    }
    if (!entry.isDirectory()) {
      continue;
    }
    let hasAudioInDir = false;
    try {
      const nested = await fs.promises.readdir(fullPath, { withFileTypes: true });
      hasAudioInDir = nested.some((nestedEntry) => {
        if (!nestedEntry.isFile()) {
          return false;
        }
        const ext = path.extname(nestedEntry.name).toLowerCase();
        return audioExtensions.has(ext);
      });
    } catch {
      hasAudioInDir = false;
    }
    if (hasAudioInDir) {
      sets.add(entry.name);
    }
  }
  if (rootHasAudio) {
    sets.add(DEFAULT_CORTINA_SET_ID);
  }
  return sets;
};

const clearCachedArtifacts = () => {
  const { waveformsDir, compressedCacheDir, playableCacheDir } = getDataPaths();
  try {
    if (fs.existsSync(waveformsDir)) {
      fs.rmSync(waveformsDir, { recursive: true, force: true });
    }
  } catch {
    // Best-effort cleanup; cache clear should not fail if waveform deletion fails.
  }
  try {
    if (fs.existsSync(compressedCacheDir)) {
      fs.rmSync(compressedCacheDir, { recursive: true, force: true });
    }
  } catch {
    // Best-effort cleanup; cache clear should not fail if compressed cache deletion fails.
  }
  try {
    if (fs.existsSync(playableCacheDir)) {
      fs.rmSync(playableCacheDir, { recursive: true, force: true });
    }
  } catch {
    // Best-effort cleanup; cache clear should not fail if playable cache deletion fails.
  }
};

const clearDiagnosticsArtifacts = () => {
  const { logDir } = getDataPaths();
  [RENDERER_ERROR_LOG, PLAYBACK_DIAGNOSTIC_LOG].forEach((logFile) => {
    try {
      const logPath = path.join(logDir, logFile);
      if (fs.existsSync(logPath)) {
        fs.unlinkSync(logPath);
      }
    } catch {
      // Best-effort cleanup; reset should not fail if log deletion fails.
    }
  });
};

type CompressionRenderConfig = CompressionRenderProfile;

const precomputeCompressedTracksWithProgress = async (
  sender: Electron.WebContents,
  params: CompressionRenderConfig,
) => {
  const db = getDb();
  const rows = listCompressionEligibleTracks(db);
  const cacheDir = getCompressedCacheDir();
  fs.mkdirSync(cacheDir, { recursive: true });
  let rendered = 0;
  let cached = 0;
  let failed = 0;
  const errors: { filePath: string; message: string }[] = [];
  const total = rows.length;
  const pushProgress = (
    done: boolean,
    currentFile?: string | null,
    latestError?: { filePath: string; message: string } | null,
  ) => {
    sender.send("audio:precomputeProgress", {
      current: rendered + cached + failed,
      total,
      rendered,
      cached,
      failed,
      currentFile: currentFile ?? null,
      latestError: latestError ?? null,
      done,
    });
  };
  pushProgress(false);
  for (const row of rows) {
    const relativeFile = row.relativePath;
    try {
      if (!row.fullPath || !fs.existsSync(row.fullPath)) {
        failed += 1;
        const latestError = {
          filePath: row.fullPath || row.id,
          message: "Compression: Track file not found",
        };
        errors.push(latestError);
        pushProgress(false, relativeFile, latestError);
        continue;
      }
      const stat = fs.statSync(row.fullPath);
      const renderParams = {
        loudnessDb: row.loudnessDb,
        depthPercent: 100,
        ...params,
      } as const;
      const outputPath = getCompressedCacheOutputPath(row.fullPath, stat, renderParams);
      if (hasUsableCompressedRender(outputPath)) {
        cached += 1;
        pushProgress(false, relativeFile);
        continue;
      }
      fs.rmSync(outputPath, { force: true });
      await runWithCompressedRenderSlot(async () => {
        await renderCompressedAudio(row.fullPath, outputPath, renderParams);
      });
      rendered += 1;
      pushProgress(false, relativeFile);
    } catch (error) {
      failed += 1;
      const latestError = {
        filePath: row.fullPath,
        message: `Compression: ${
          error instanceof Error ? error.message : "Compression render failed"
        }`,
      };
      errors.push(latestError);
      pushProgress(false, relativeFile, latestError);
    }
  }
  pushProgress(true);
  const readiness = auditCompressionReadiness(cacheDir, rows, params);
  return {
    rendered,
    cached,
    failed,
    eligible: readiness.eligible,
    ready: readiness.ready,
    missing: readiness.missing,
    invalidSource: readiness.invalidSource,
    missingTracks: readiness.tracks.filter((track) => track.status !== "ready"),
    errors,
  };
};

const saveLegacyOverrides = () => {
  const db = getDb();
  const now = new Date().toISOString();
  if (legacyOverridesByRootId.size === 0) {
    db.prepare("delete from app_state where key = ?").run(LEGACY_OVERRIDES_STATE_KEY);
    return;
  }
  db.prepare(
    `insert into app_state (key, value, updated_at)
     values (?, ?, ?)
     on conflict(key) do update set value = excluded.value, updated_at = excluded.updated_at`,
  ).run(
    LEGACY_OVERRIDES_STATE_KEY,
    serializeLegacyOverrides(legacyOverridesByRootId),
    now,
  );
};

const listDisplayImageFiles = async (group: unknown, allowLinkedGroup = false): Promise<string[]> => {
  if (group !== "images" && group !== "cortina_images") return [];
  const roots = getDb()
    .prepare("select path from library_roots where kind = 'background'")
    .all() as { path: string }[];
  const files = new Set<string>();
  for (const root of roots) {
    if (!root.path) continue;
    try {
      const groupPath = path.join(root.path, group);
      if (!allowLinkedGroup && !(await fs.promises.lstat(groupPath)).isDirectory()) continue;
      for (const file of await walkImageFiles(groupPath)) files.add(file);
    } catch {
      // A background root may be disconnected.
    }
  }
  return [...files];
};

const displayBackgroundFiles = new Map<string, { path: string; group: "images" | "cortina_images" }>();

const remoteDisplay = new RemoteDisplayService((group) =>
  maintenance.request("remote-display:catalog", () => listDisplayImageFiles(group)),
  process.env.NODE_ENV === "test" && forcedUserDataRoot && process.env.TANDA_TEST_DISPLAY_EPHEMERAL === "1"
    ? 0 : undefined,
  undefined, undefined, resizeDisplayImage);

const getAppStateValue = (key: string) => {
  const db = getDb();
  const row = db
    .prepare("select value from app_state where key = ?")
    .get(key) as { value?: string } | undefined;
  return typeof row?.value === "string" ? row.value : null;
};

const setAppStateValue = (key: string, value: string | null) => {
  const db = getDb();
  if (!value?.trim()) {
    db.prepare("delete from app_state where key = ?").run(key);
    return;
  }
  const now = new Date().toISOString();
  db.prepare(
    `insert into app_state (key, value, updated_at)
     values (?, ?, ?)
     on conflict(key) do update set value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, value.trim(), now);
};

const loadLegacyOverrides = () => {
  legacyOverridesByRootId = deserializeLegacyOverrides(
    getAppStateValue(LEGACY_OVERRIDES_STATE_KEY),
  );
};

const loadFfmpegToolsDir = () => {
  setCustomFfmpegToolsDir(getAppStateValue(FFMPEG_TOOLS_DIR_STATE_KEY));
};

const persistFfmpegToolsDir = (dirPath: string | null) => {
  const trimmed = dirPath?.trim() ?? "";
  setAppStateValue(FFMPEG_TOOLS_DIR_STATE_KEY, trimmed || null);
  setCustomFfmpegToolsDir(trimmed || null);
  return { path: trimmed };
};

const setDockIcon = () => {
  if (process.platform !== "darwin") {
    return;
  }
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, "icons", "icon.png")
    : path.join(app.getAppPath(), "app", "resources", "icons", "icon.png");
  if (!fs.existsSync(iconPath)) {
    return;
  }
  app.dock?.setIcon(nativeImage.createFromPath(iconPath));
};

const createWindow = () => {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    show: false,
    fullscreen: false,
    fullscreenable: true,
    backgroundColor: "#111827",
    webPreferences: {
      preload: path.join(__dirname, "../preload/preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      zoomFactor: DEFAULT_MAIN_WINDOW_ZOOM_FACTOR,
      // Keep timers/audio smooth when app is not focused (avoid background jumps).
      backgroundThrottling: false,
    },
  });
  mainAppWindow = mainWindow;
  mainWindow.webContents.setZoomFactor(DEFAULT_MAIN_WINDOW_ZOOM_FACTOR);

  mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  mainWindow.webContents.on("did-finish-load", () => {
    mainWindow.webContents.setZoomFactor(DEFAULT_MAIN_WINDOW_ZOOM_FACTOR);
  });
  mainWindow.once("ready-to-show", () => {
    if (mainWindow.isDestroyed()) {
      return;
    }
    mainWindow.webContents.setZoomFactor(DEFAULT_MAIN_WINDOW_ZOOM_FACTOR);
    mainWindow.show();
    // Apply branding after the native window is shown: development Electron
    // launches can restore their bundle icon during initial window creation.
    setDockIcon();
  });

  const windowId = mainWindow.webContents.id;
  const closeState = { allowClose: false, closeRequested: false };
  closeStateByWebContentsId.set(windowId, closeState);

  mainWindow.on("close", (event) => {
    if (!app.isPackaged) {
      event.preventDefault();
      app.exit(0);
      return;
    }
    if (mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) {
      return;
    }
    if (closeState.allowClose) {
      return;
    }
    event.preventDefault();
    if (closeState.closeRequested) {
      return;
    }
    closeState.closeRequested = true;
    if (!mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send("app:request-close");
    }
  });

  mainWindow.on("closed", () => {
    closeState.allowClose = true;
    closeState.closeRequested = false;
    closeStateByWebContentsId.delete(windowId);
    if (mainAppWindow === mainWindow) {
      mainAppWindow = null;
    }
  });
};

const ensureDisplayWindow = () => {
  if (displayWindow && !displayWindow.isDestroyed()) {
    return displayWindow;
  }
  displayWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    show: false,
    frame: false,
    titleBarStyle: process.platform === "darwin" ? "hidden" : undefined,
    fullscreenable: true,
    autoHideMenuBar: true,
    backgroundColor: "#0b0d12",
    webPreferences: {
      preload: path.join(__dirname, "../preload/preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      // Prevent renderer throttling on external display window transitions.
      backgroundThrottling: false,
    },
  });
  displayWindow.loadFile(path.join(__dirname, "../renderer/display.html"));
  displayWindow.once("ready-to-show", () => {
    if (!displayWindow || displayWindow.isDestroyed()) {
      return;
    }
    displayWindow.show();
    if (Object.keys(lastDisplayPayload).length > 0) {
      displayWindow.webContents.send("display:update", lastDisplayPayload);
    }
  });
  displayWindow.on("closed", () => {
    remoteDisplay.releaseLocalBackground();
    displayBackgroundFiles.clear();
    displayWindow = null;
  });
  return displayWindow;
};

const registerIpc = () => {
  const ipc = createDomainIpcRegistrar({
    handle: (channel, handler) => ipcMain.handle(channel, (event, ...args) =>
      maintenance.request(channel, () => handler(event, ...args))),
  });
  const maintain = <T>(
    event: Electron.IpcMainInvokeEvent,
    request: Record<string, unknown> | (() => Record<string, unknown>),
  ): Promise<T> => {
    if (scanInProgress) return Promise.reject(new Error("SCAN_IN_PROGRESS"));
    if (getDb().prepare("select 1 from audio_similarity_runs where status in ('running', 'cancelling') limit 1").get()) {
      return Promise.reject(new Error("Audio similarity analysis is still running"));
    }
    return maintenance.exclusive(async () => {
      await bpmService.waitUntilIdle();
      // Backup copies must finish before a worker starts changing the database.
      await systemBackupPromise;
      if (scanInProgress) throw new Error("SCAN_IN_PROGRESS");
      if (getDb().prepare("select 1 from audio_similarity_runs where status in ('running', 'cancelling') limit 1").get()) {
        throw new Error("Audio similarity analysis is still running");
      }
      const db = getDb();
      // Resolve paths only after earlier relocation/data-location requests finish.
      const data = typeof request === "function" ? request() : request;
      // Readers (including background cache lookups) keep their old snapshot.
      db.pragma("journal_mode = WAL");
      const result = await runLibraryMaintenance<T>({ ...data, filename: db.name }, percent => {
        if (!event.sender.isDestroyed()) event.sender.send("library:maintenanceProgress", {
          operation: data.operation, rootId: data.rootId, percent,
        });
      });
      invalidateTrackSearchCache(db);
      return result;
    });
  };
  let engineProbe = 0;
  const checkEngine = async (filename: string|null) => {
    const probe = ++engineProbe;
    readyEnginePath = null;
    bpmService.cancelEngine();
    try {
      if (!filename) return { filename, version: null, error: null };
      const version = await validateEngine(filename, bpmFfmpegPath());
      if (probe === engineProbe) readyEnginePath = filename;
      return { filename, version, error: null };
    } catch (error) {
      return { filename, version: error instanceof EngineValidationError ? error.version : null,
        error: error instanceof Error ? error.message : String(error) };
    }
  };
  ipc.handle("style:engine-test", () => checkEngine(getTangoAudioEnginePath()));
  ipc.handle("style:engine-release", async () => {
    const release = await getEngineRelease(app.getVersion());
    return release && { ...release, compatible: isEngineVersionSupported(release.version) };
  });
  ipc.handle("style:engine-open-github", (_event, page: unknown) => {
    if (page === "repo") return shell.openExternal(ENGINE_REPO_URL);
    if (page === "releases") return shell.openExternal(ENGINE_RELEASES_URL);
    throw new Error("Unknown engine GitHub page");
  });
  ipc.handle("style:engine-browse", async () => {
    const selected = consumeE2EOpenDialogResult() ?? await dialog.showOpenDialog({ properties: ["openFile"] });
    if (selected.canceled || !selected.filePaths[0]) return null;
    const filename = selected.filePaths[0];
    setTangoAudioEnginePath(filename);
    return checkEngine(filename);
  });
  ipc.handle("style:status", () => bpmService.status("style"));
  ipc.handle("style:configure", (_event, config: BpmConfig) => {
    const db = getDb();
    const previous = getStyleConfig(db);
    setStyleConfig(db,config);
    if (!config.enabled || config.paused || previous.preference !== config.preference) bpmService.cancelEngine();
    invalidateTrackSearchCache(getDb());
    bpmService.revision++;
    return bpmService.status("style");
  });
  ipc.handle("style:track", (_event,id:string) => getTrackStyle(getDb(),id));
  ipc.handle("style:analyse", () => { bpmService.analyse("style"); return bpmService.status("style"); });
  ipc.handle("style:retry", () => { bpmService.retry("style"); return bpmService.status("style"); });
  ipc.handle("bpm:analyse", () => { bpmService.analyse(); return bpmService.status(); });
  ipc.handle("bpm:status", () => bpmService.status());
  ipc.handle("bpm:configure", (_event, config: BpmConfig) => {
    setBpmConfig(getDb(), config);
    invalidateTrackSearchCache(getDb());
    bpmService.revision++;
    return bpmService.status();
  });
  ipc.handle("bpm:track", (_event, id: string) => getTrackBpm(getDb(), id));
  ipc.handle("bpm:retry", () => { bpmService.retry(); return bpmService.status(); });
  ipc.handle("bpm:permit", (_event, allowed: boolean) => { bpmService.permit(allowed === true); });
  ipc.handle("app:close-response", async (event, allowed: boolean) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const closeState = closeStateByWebContentsId.get(event.sender.id);
    if (!window || window.isDestroyed() || !closeState) {
      return;
    }
    if (allowed) {
      closeState.allowClose = true;
      closeState.closeRequested = false;
      if (!window.isDestroyed()) {
        window.close();
      }
    } else {
      closeState.closeRequested = false;
    }
  });

  ipc.handle("app:close", async (event) => {
    if (!app.isPackaged) {
      app.exit(0);
      return;
    }
    const window = BrowserWindow.fromWebContents(event.sender);
    const closeState = closeStateByWebContentsId.get(event.sender.id);
    if (!window || window.isDestroyed() || !closeState) {
      const focused = BrowserWindow.getFocusedWindow();
      if (focused) {
        focused.close();
      } else {
        app.quit();
      }
      return;
    }
    closeState.allowClose = true;
    closeState.closeRequested = false;
    if (!window.isDestroyed()) {
      window.close();
    }
  });

  ipc.handle("app:getVersion", async () => app.getVersion());
  ipc.handle("library:getAnalysisRefreshVersion", () => {
    const version = ANALYSIS_PIPELINE_VERSION;
    if (getAppStateValue(ANALYSIS_REFRESH_DISMISSED_VERSION_KEY) === String(version)) {
      return null;
    }
    const stale = getDb().prepare(`
      select 1
      from tracks t
      join library_roots r on r.id = t.root_id
      where t.deleted_at is null and r.kind in ('music', 'cortina')
        and (case when json_valid(t.analysis_json)
          then case when json_type(t.analysis_json, '$.pipelineVersion') = 'integer'
            then json_extract(t.analysis_json, '$.pipelineVersion')
            else 0 end
          else 0 end) < ?
      limit 1
    `).get(version);
    return stale ? version : null;
  });
  ipc.handle("library:dismissAnalysisRefresh", (_event, version: number) => {
    if (version === ANALYSIS_PIPELINE_VERSION) {
      setAppStateValue(ANALYSIS_REFRESH_DISMISSED_VERSION_KEY, String(version));
    }
  });
  ipc.handle("app:getReleaseUpdateInfo", async (): Promise<ReleaseUpdateInfo | null> => {
    if (process.env.NODE_ENV === "test") {
      return null;
    }
    return getReleaseUpdateInfo(app.getVersion());
  });
  ipc.handle("app:openReleasePage", async (_event, url?: string | null) => {
    const target = url && isSupportedReleaseUrl(url) ? url : RELEASES_PAGE_URL;
    try {
      await shell.openExternal(target);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Failed to open release page",
      };
    }
  });

  ipc.handle("app:toggleFullscreen", async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? BrowserWindow.getFocusedWindow();
    if (!window || window.isDestroyed()) {
      return { fullscreen: false };
    }
    if (process.platform === "darwin") {
      if (window.isMaximized()) {
        window.unmaximize();
      } else {
        window.maximize();
      }
      return { fullscreen: window.isMaximized() };
    }
    const next = !window.isFullScreen();
    window.setFullScreen(next);
    return { fullscreen: window.isFullScreen() };
  });

  ipc.handle(
    "library:pickRoot",
    async (_event, kind: "music" | "cortina" | "background") => {
    const result = consumeE2EOpenDialogResult() ?? await dialog.showOpenDialog({
      properties: ["openDirectory"],
      title:
        kind === "music"
          ? "Select Music Folder"
          : kind === "cortina"
            ? "Select Cortina Folder"
            : "Select Background Folder",
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
    },
  );

  ipc.handle("data:pickLocation", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openDirectory"],
      title: "Select Data Location",
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipc.handle("data:getLocation", async () => ({
    path: getDataRoot(),
    defaultPath: getDefaultDataPath(),
  }));

  ipc.handle("data:setLocation", async (_event, selectedPath: string | null) => {
    const previous = getDataRoot();
    const next = setDataRoot(selectedPath);
    closeDb();
    try {
      dataRootLock.acquire(next);
    } catch (error) {
      restoreDataRoot(previous);
      reopenDb();
      throw error;
    }
    legacyOverridesByRootId = new Map();
    reopenDb();
    loadLegacyOverrides();
    loadFfmpegToolsDir();
    return { path: next };
  });

  ipc.handle("diagnostics:pickFfmpegToolsDir", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openDirectory"],
      title: "Select FFmpeg Tools Folder",
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipc.handle("diagnostics:getFfmpegToolsDir", async () => ({
    path: getCustomFfmpegToolsDir() ?? "",
  }));

  ipc.handle("diagnostics:setFfmpegToolsDir", async (_event, dirPath: string | null) =>
    persistFfmpegToolsDir(dirPath),
  );

  ipc.handle("app:exportSystemData", async () => {
    const result = consumeE2EOpenDialogResult() ?? await dialog.showOpenDialog({
      properties: ["openDirectory", "createDirectory"],
      title: "Choose Export Location",
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, cancelled: true, path: "" };
    }
    const createdAt = new Date().toISOString();
    const exportRoot = path.join(
      result.filePaths[0],
      buildSystemBackupFolderName(createdAt),
    );
    const exportValidationError = validateSystemBackupExportRoot(getDataRoot(), exportRoot);
    if (exportValidationError) {
      return {
        ok: false,
        cancelled: false,
        path: exportRoot,
        error: exportValidationError,
      };
    }
    const started = await startSystemBackupExport(exportRoot);
    if (!started.ok) {
      return { ok: false, cancelled: false, path: exportRoot, error: started.error };
    }
    return { ok: true, cancelled: false, path: exportRoot, started: true };
  });

  ipc.handle("app:getSystemBackupStatus", async () => systemBackupStatus);

  ipc.handle("app:importSystemData", async () => {
    if (hasRunningSystemBackup()) {
      return {
        ok: false,
        cancelled: false,
        path: systemBackupStatus.path,
        error: "System backup is still running",
      };
    }
    const result = consumeE2EOpenDialogResult() ?? await dialog.showOpenDialog({
      properties: ["openDirectory"],
      title: "Choose System Backup Folder",
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, cancelled: true, path: "" };
    }
    const backupRoot = path.resolve(result.filePaths[0]);
    const targetRoot = getDataRoot();
    if (backupRoot === targetRoot || isPathWithin(targetRoot, backupRoot)) {
      return {
        ok: false,
        cancelled: false,
        path: backupRoot,
        error: "Backup folder must be outside the active data directory",
      };
    }
    const manifest = readSystemBackupManifest(backupRoot);
    if (!manifest) {
      return {
        ok: false,
        cancelled: false,
        path: backupRoot,
        error: "Selected folder is not a valid Tanda Forge system backup",
      };
    }
    closeDb();
    restoreSystemBackup(backupRoot, targetRoot);
    reopenDb();
    loadLegacyOverrides();
    loadFfmpegToolsDir();
    schedulePlayableWarmup(5000);
    return { ok: true, cancelled: false, path: backupRoot };
  });

  ipc.handle("app:exportTandasData", async () => {
    const createdAt = new Date().toISOString();
    const result = consumeE2ESaveDialogResult() ?? await dialog.showSaveDialog({
      title: "Export Tandas",
      defaultPath: buildTandasExportFileName(createdAt),
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (result.canceled || !result.filePath) {
      return { ok: false, cancelled: true, path: "" };
    }
    const db = getDb();
    const manifest = buildTandasExportManifest(listTandas(db), createdAt, app.getVersion());
    writeTandasExport(result.filePath, manifest);
    return { ok: true, cancelled: false, path: result.filePath };
  });

  ipc.handle("app:exportPlaylistData", async (_event, manifest: PlaylistExportManifest) => {
    const createdAt = new Date().toISOString();
    const result = consumeE2ESaveDialogResult() ?? await dialog.showSaveDialog({
      title: "Save Playlist",
      defaultPath: buildPlaylistExportFileName(createdAt),
      filters: [
        { name: "JSON", extensions: ["json"] },
        { name: "M3U", extensions: ["m3u", "m3u8"] },
      ],
    });
    if (result.canceled || !result.filePath) {
      return { ok: false, cancelled: true, path: "" };
    }
    const exportManifest = {
      ...manifest,
      appVersion: app.getVersion(),
    };
    const ext = path.extname(result.filePath).toLowerCase();
    if (ext === ".m3u" || ext === ".m3u8") {
      fs.writeFileSync(
        result.filePath,
        serializePlaylistExportAsM3u(exportManifest, path.dirname(result.filePath)),
        "utf-8",
      );
    } else {
      writePlaylistExport(result.filePath, exportManifest);
    }
    return { ok: true, cancelled: false, path: result.filePath };
  });

  ipc.handle("app:importPlaylistData", async () => {
    const result = consumeE2EOpenDialogResult() ?? await dialog.showOpenDialog({
      title: "Import Playlist",
      properties: ["openFile"],
      filters: [
        { name: "Playlist files", extensions: ["json", "m3u", "m3u8"] },
        { name: "JSON", extensions: ["json"] },
        { name: "M3U", extensions: ["m3u", "m3u8"] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, cancelled: true, path: "" };
    }
    const filePath = result.filePaths[0];
    try {
      const db = getDb();
      const imported = importPlaylistFile(db, filePath);
      return {
        ok: true,
        cancelled: false,
        path: filePath,
        format: imported.format,
        state: imported.state,
        warnings: imported.warnings,
      };
    } catch (error) {
      return {
        ok: false,
        cancelled: false,
        path: filePath,
        error: error instanceof Error ? error.message : "Playlist import failed",
      };
    }
  });

  ipc.handle(
    "library:addRoot",
    async (_event, kind: "music" | "cortina" | "background", rootPath: string) => {
      const db = getDb();
      const now = new Date().toISOString();
      const id = randomUUID();
      const label = path.basename(rootPath);
      db.prepare(
        "insert or ignore into library_roots (id, kind, path, label, created_at) values (?, ?, ?, ?, ?)",
      ).run(id, kind, rootPath, label, now);
      return { id, kind, path: rootPath, label };
    },
  );

  ipc.handle("library:listRoots", async () => {
    const db = getDb();
    const roots = db
      .prepare("select id, kind, path, label from library_roots order by label")
      .all() as { id: string; kind: string; path: string; label: string }[];
    return Promise.all(roots.map(async (root) => ({
      ...root,
      available: await fs.promises.access(root.path).then(() => true, () => false),
    })));
  });

  ipc.handle("library:relocateMusicRoots", async (
    _event,
    destination: string,
    mode: "copy" | "move" = "move",
    selectedKinds: RelocatableRootKind[] = ["music"],
  ) => {
    if (!destination?.trim()) {
      return {
        ok: false,
        destination: "",
        rootsMoved: 0,
        tracksMoved: 0,
        warnings: [],
        error: "No destination selected.",
      };
    }
    const result = await relocateLibraryRoots(getDb(), destination, mode, selectedKinds, (progress) => {
      BrowserWindow.getAllWindows().forEach((window) => {
        window.webContents.send("library:rootRelocationProgress", progress);
      });
    });
    if (result.ok) schedulePlayableWarmup(5000);
    return result;
  });

  ipc.handle("library:getRootRemovalPreview", async (event, rootId: string) => {
    return maintain<ReturnType<typeof getRootRemovalPreview>>(event, { operation: "preview", rootId });
  });

  ipc.handle("library:removeRoot", async (event, rootId: string) => {
    const result = await maintain<ReturnType<typeof removeLibraryRoot>>(event, { operation: "remove", rootId });
    if (result?.kind === "music" || result?.kind === "cortina") {
      schedulePlayableWarmup(5000);
    }
    return result;
  });

  ipc.handle("legacy:detect", async (_event, candidatePath?: string | null) => {
    if (candidatePath) {
      const detected = detectLegacyRoot(candidatePath);
      return detected
        ? { available: true, rootPath: detected.rootPath }
        : { available: false, rootPath: "" };
    }
    const db = getDb();
    const roots = db
      .prepare("select id, kind, path, label, created_at as createdAt from library_roots")
      .all() as Array<LibraryRoot & { createdAt: string }>;
    const detected = detectLegacyFromRoots(roots);
    return detected
      ? { available: true, rootPath: detected.rootPath }
      : { available: false, rootPath: "" };
  });

  ipc.handle("legacy:import", async (event, rootPath: string) => {
    const result = await maintain<LegacyImportResult>(event, () => ({
      operation: "import", rootPath,
      roots: getDb().prepare("select id, kind, path, label from library_roots").all(),
      waveformsDir: getDataPaths().waveformsDir,
    }));
    legacyOverridesByRootId = result.overridesByRootId;
    saveLegacyOverrides();
    schedulePlayableWarmup(5000);
    return {
      tandasImported: result.tandasImported,
      tracksAdded: result.tracksAdded,
      tracksUpdated: result.tracksUpdated,
      missingTracks: result.missingTracks,
      missingFiles: result.missingFiles,
      rootPath: result.rootPath,
    };
  });

  ipc.handle("legacy:listStyles", async (_event, rootPath: string) => {
    const detected = detectLegacyRoot(rootPath);
    if (!detected) {
      return {
        ok: false,
        styles: [] as Array<{
          value: string;
          normalized: string;
          count: number;
          mappedTo: string;
        }>,
      };
    }
    const db = getDb();
    const styleRows = db
      .prepare("select name, normalized from styles")
      .all() as { name: string; normalized: string }[];
    const styleMap = new Map(
      styleRows.map((row) => [row.normalized.toLowerCase(), row.name]),
    );
    const aliasRows = db
      .prepare("select style_name, alias_normalized from style_aliases")
      .all() as { style_name: string; alias_normalized: string }[];
    const aliasMap = new Map(
      aliasRows.map((row) => [row.alias_normalized.toLowerCase(), row.style_name]),
    );
    const styles = listLegacyStyles(detected.libraryPath).map((entry) => {
      const key = entry.normalized.toLowerCase();
      const mappedTo = styleMap.get(key) ?? aliasMap.get(key) ?? "";
      return { ...entry, mappedTo };
    });
    return { ok: true, styles };
  });

  const runScan = async (roots: LibraryRoot[]) => {
    if (scanInProgress) {
      const error = new Error("SCAN_IN_PROGRESS");
      throw error;
    }
    scanInProgress = true;
    try {
      const { waveformsDir } = getDataPaths();
      return await scanLibraryRoots(
        roots,
        (progress) => {
          BrowserWindow.getAllWindows().forEach((window) => {
            window.webContents.send("library:scanProgress", progress);
          });
        },
        {
          waveformsDir,
          getLegacyMetadata: (root, relativePath) =>
            legacyOverridesByRootId.get(root.id)?.get(relativePath) ?? null,
        },
      );
    } finally {
      scanInProgress = false;
    }
  };

  ipc.handle("library:scanAll", async () => {
    const db = getDb();
    const roots = db
      .prepare("select id, kind, path, label from library_roots")
      .all() as LibraryRoot[];
    const scanRoots = roots.filter(
      (root) => root.kind === "music" || root.kind === "cortina",
    );
    const startedAt = new Date().toISOString();
    db.prepare(
      "update library_roots set last_scan_started_at = ?, last_scan_error = null where kind in ('music','cortina')",
    ).run(startedAt);

    try {
      const summary = await runScan(scanRoots);
      if (process.env.NODE_ENV === "test") {
        e2eScanSummaries.push({ kind: "all", summary });
      }
      schedulePlayableWarmup(5000);
      const completedAt = new Date().toISOString();
      db.prepare(
        "update library_roots set last_scan_completed_at = ? where kind in ('music','cortina')",
      ).run(completedAt);
      return summary;
    } catch (error) {
      if (error instanceof Error && error.message === "SCAN_IN_PROGRESS") {
        return {
          scanned: 0,
          added: 0,
          updated: 0,
          removed: 0,
          errors: [],
          inProgress: true,
        };
      }
      const message =
        error instanceof Error ? error.message : "Scan failed.";
      db.prepare(
        "update library_roots set last_scan_error = ? where kind in ('music','cortina')",
      ).run(message);
      throw error;
    }
  });

  ipc.handle("library:scanKind", async (_event, kind: "music" | "cortina") => {
    const db = getDb();
    const roots = db
      .prepare("select id, kind, path, label from library_roots where kind = ?")
      .all(kind) as LibraryRoot[];
    const startedAt = new Date().toISOString();
    db.prepare(
      "update library_roots set last_scan_started_at = ?, last_scan_error = null where kind = ?",
    ).run(startedAt, kind);
    try {
      const summary = await runScan(roots);
      if (process.env.NODE_ENV === "test") {
        e2eScanSummaries.push({ kind, summary });
      }
      schedulePlayableWarmup(5000);
      const completedAt = new Date().toISOString();
      db.prepare(
        "update library_roots set last_scan_completed_at = ? where kind = ?",
      ).run(completedAt, kind);
      return summary;
    } catch (error) {
      if (error instanceof Error && error.message === "SCAN_IN_PROGRESS") {
        return {
          scanned: 0,
          added: 0,
          updated: 0,
          removed: 0,
          errors: [],
          inProgress: true,
        };
      }
      const message =
        error instanceof Error ? error.message : "Scan failed.";
      db.prepare(
        "update library_roots set last_scan_error = ? where kind = ?",
      ).run(message, kind);
      throw error;
    }
  });

  ipc.handle("library:refreshStoredMetadata", async () => {
    const db = getDb();
    const rows = db
      .prepare("select id, title, artist, artist_summary, singer, tag_json from tracks")
      .all() as Array<{
      id: string;
      title: string | null;
      artist: string | null;
      artist_summary: string | null;
      singer: string | null;
      tag_json: string | null;
    }>;
    const updateTrack = db.prepare(`
      update tracks
      set title = ?, artist = ?, artist_summary = ?, singer = ?, updated_at = ?
      where id = ?
    `);
    const now = new Date().toISOString();
    let updated = 0;
    rows.forEach((row) => {
      const refreshed = refreshStoredTrackMetadata(row);
      if (!storedTrackMetadataNeedsRefresh(row, refreshed)) {
        return;
      }
      updateTrack.run(
        refreshed.title || null,
        refreshed.artist || null,
        refreshed.artistSummary || null,
        refreshed.singer || null,
        now,
        row.id,
      );
      updated += 1;
    });
    return {
      ok: true,
      total: rows.length,
      updated,
      unchanged: Math.max(0, rows.length - updated),
    };
  });

  ipc.handle(
    "library:runStartupFlow",
    async (_event, params: CompressionRenderConfig & { enabled?: boolean }) => {
      const pushStartupFlowPhase = (phase: StartupFlowPhase) => {
        _event.sender.send("library:startupFlowProgress", { phase });
      };
      try {
        const db = getDb();
        const roots = db
          .prepare("select id, kind, path, label from library_roots")
          .all() as LibraryRoot[];
        const musicRoots = roots.filter((root) => root.kind === "music");
        const cortinaRoots = roots.filter((root) => root.kind === "cortina");
        if (musicRoots.length === 0 && cortinaRoots.length === 0) {
          return {
            ok: false,
            error: "Configure music or cortina roots before running setup",
          };
        }
        pushStartupFlowPhase("music");
        const musicScan =
          musicRoots.length > 0
            ? await runScan(musicRoots)
            : { scanned: 0, added: 0, updated: 0, removed: 0, errors: [] };
        pushStartupFlowPhase("cortina");
        const cortinaScan =
          cortinaRoots.length > 0
            ? await runScan(cortinaRoots)
            : { scanned: 0, added: 0, updated: 0, removed: 0, errors: [] };
        const precompute = await runStartupCompression(params.enabled, async () => {
          pushStartupFlowPhase("compression");
          return precomputeCompressedTracksWithProgress(_event.sender, params);
        });
        schedulePlayableWarmup(5000);
        pushStartupFlowPhase("complete");
        return {
          ok: true,
          musicScan,
          cortinaScan,
          precompute,
        };
      } catch (error) {
        pushStartupFlowPhase("failed");
        throw error;
      }
    },
  );

  const normalizeTrackRow = (row: any) =>
    row
      ? {
          ...row,
          instrumental:
            row.instrumental === null ? null : Boolean(row.instrumental),
        }
      : row;
  const normalizeTrackRows = (rows: any[]) => rows.map(normalizeTrackRow);

  ipc.handle("library:listTracks", async () => {
    const db = getDb();
    const rows = db
      .prepare(
        `select t.id, t.full_path, t.relative_path, t.title, t.artist, t.artist_summary, t.singer, t.album,
          t.year, t.genre, t.bpm, t.notes, t.instrumental, t.duration_ms, t.start_offset_ms, t.end_trim_ms, t.analysis_json,
          t.loudness_db, t.gain_db, t.tag_error, t.analysis_error,
          (select score from energy_scores where track_id=t.id) as energy_score,
          (select kinetic_score from energy_scores where track_id=t.id) as kinetic_energy_score,
          (select expressive_score from energy_scores where track_id=t.id) as expressive_energy_score
         from tracks t
         join library_roots r on r.id = t.root_id
         where r.kind = 'music' and t.deleted_at is null
           and not exists (select 1 from hidden_tracks h where h.track_id = t.id)
         order by t.artist, t.title`,
      )
      .all();
    return normalizeTrackRows(rows);
  });

  ipc.handle("library:listUnstyledTrackIds", async () =>
    listUnstyledTrackIds(getDb()));
  ipc.handle("library:listStyleReviewTrackIds", () => listStyleReviewTrackIds(getDb()));

  ipc.handle("audio-similarity:report", async () =>
    getAudioSimilarityReport(getDb()));
  ipc.handle("audio-similarity:generate", async (_event, options?: { fullRebuild?: boolean }) =>
    generateAudioSimilarityReport(getDb(), { fullRebuild: Boolean(options?.fullRebuild) }));
  ipc.handle("audio-similarity:cancel", async () => {
    cancelAudioSimilarityAnalysis();
    return { ok: true };
  });
  ipc.handle(
    "audio-similarity:confirm",
    async (
      _event,
      candidateTrackIds: string[],
      acceptedTrackIds: string[],
      relationshipType: AudioSimilarityRelationshipType,
      preferredTrackId: string | null = null,
    ) => {
      if (!Array.isArray(candidateTrackIds) || !Array.isArray(acceptedTrackIds)) {
        throw new Error("Invalid audio similarity group selection.");
      }
      if (relationshipType !== "identical"
        && relationshipType !== "same-recording"
        && relationshipType !== "same-orchestra"
        && relationshipType !== "same-composition") {
        throw new Error("Invalid audio similarity relationship type.");
      }
      const groupId = approveCandidateSubset(
        getDb(), candidateTrackIds, acceptedTrackIds, relationshipType, preferredTrackId,
      );
      return { ok: true, groupId };
    },
  );
  ipc.handle("audio-similarity:reject", async (_event, left: string, right: string) => {
    rejectAudioSimilarityPair(getDb(), String(left ?? ""), String(right ?? ""));
    return { ok: true };
  });
  ipc.handle("audio-similarity:reconsider", async (_event, left: string, right: string) => {
    reconsiderAudioSimilarityPair(getDb(), String(left ?? ""), String(right ?? ""));
    return { ok: true };
  });
  ipc.handle("audio-similarity:withdraw", async (_event, groupId: string) => {
    if (!groupId) throw new Error("A confirmed group is required.");
    withdrawConfirmedAudioSimilarityGroup(getDb(), groupId);
    return { ok: true };
  });
  ipc.handle("audio-similarity:set-hidden", async (_event, trackId: string, hidden: boolean) => {
    setTrackHidden(getDb(), String(trackId ?? ""), Boolean(hidden));
    return { ok: true };
  });
  ipc.handle("audio-similarity:replicate-metadata", async (
    _event, sourceTrackId: string, targetTrackIds: string[], field: ReplicableAudioSimilarityField,
  ) => {
    if (!Array.isArray(targetTrackIds)) throw new Error("Invalid metadata destinations.");
    const result = replicateAudioSimilarityMetadata(
      getDb(), String(sourceTrackId ?? ""), targetTrackIds.map(String), field,
    );
    return { ok: true, ...result };
  });
  ipc.handle("audio-similarity:undo-metadata", async (
    _event, changes: import("../shared/audio-similarity").AudioSimilarityMetadataChange[],
  ) => {
    const result = undoAudioSimilarityMetadata(getDb(), changes);
    return { ok: true, ...result };
  });
  ipc.handle("audio-similarity:replace-tanda-track", async (
    _event, tandaId: string, position: number, replacementTrackId: string,
  ) => {
    replaceAudioSimilarityTandaTrack(
      getDb(), String(tandaId ?? ""), Number(position), String(replacementTrackId ?? ""),
    );
    return { ok: true };
  });
  ipc.handle("audio-similarity:replace-tanda-references", async (
    _event,
    references: import("../shared/audio-similarity").AudioSimilarityTandaReference[],
    replacementTrackId: string,
  ) => {
    const result = replaceAudioSimilarityTandaReferences(
      getDb(), references, String(replacementTrackId ?? ""),
    );
    return { ok: true, ...result };
  });

  ipc.handle(
    "tracks:listPage",
    async (
      _event,
      params: {
        offset?: number;
        limit?: number;
        sortBy?: string;
        sortDir?: string;
      },
    ) => {
      const db = getDb();
      const sortBy = normalizeSortColumn(params.sortBy);
      const sortDir = normalizeSortDirection(params.sortDir);
      const offset = Math.max(0, params.offset ?? 0);
      const limit = Math.min(500, Math.max(1, params.limit ?? 200));
      const sortSql = getSortSql(sortBy);
      const extraSort =
        sortBy === "artist" ? `, t.artist ${sortDir}` : "";
      const rows = db
        .prepare(
          `select t.id, t.full_path, t.relative_path, t.title, t.artist, t.artist_summary, t.singer, t.album,
            t.year, t.genre, t.bpm, t.notes, t.instrumental, t.duration_ms, t.start_offset_ms, t.end_trim_ms, t.analysis_json,
            t.loudness_db, t.gain_db, t.tag_error, t.analysis_error,
            (select score from energy_scores where track_id=t.id) as energy_score,
            (select kinetic_score from energy_scores where track_id=t.id) as kinetic_energy_score,
            (select expressive_score from energy_scores where track_id=t.id) as expressive_energy_score
           from tracks t
           join library_roots r on r.id = t.root_id
           where r.kind = 'music' and t.deleted_at is null
             and not exists (select 1 from hidden_tracks h where h.track_id = t.id)
           order by ${sortSql} ${sortDir}${extraSort}, t.id ${sortDir}
           limit ? offset ?`,
        )
        .all(limit, offset);
      return normalizeTrackRows(rows);
    },
  );

  ipc.handle(
    "tracks:search",
    async (
      _event,
      params: {
        rating?: RatingFilter;
        query: string;
        styles: string[];
        limit?: number;
        offset?: number;
        sortBy?: string;
        sortDir?: string;
        minScore?: number;
        bpmRange?: number;
        energyDimension?: "kinetic" | "expressive";
        energyMin?: number;
        energyMax?: number;
        energyOrder?: "asc" | "desc" | "distance";
        energyTarget?: number;
        kineticEnergyMin?: number;
        kineticEnergyMax?: number;
        expressiveEnergyMin?: number;
        expressiveEnergyMax?: number;
        kineticEnergyTarget?: number;
        expressiveEnergyTarget?: number;
      },
    ) => {
      const db = getDb();
      const query = params.query?.trim() ?? "";
      const limit = Math.min(500, Math.max(1, params.limit ?? 200));
      const offset = Math.max(0, params.offset ?? 0);
      const sortByRaw = params.sortBy?.toLowerCase() ?? "";
      const isScoreSort = sortByRaw === "score";
      const sortBy: SearchSortColumn = isScoreSort
        ? "score"
        : normalizeSortColumn(params.sortBy);
      const sortDir = normalizeSortDirection(params.sortDir);
      const styles = params.styles ?? [];
      const { minScore, bpmRange } = normalizeSearchConfig(params);
      const energy = buildEnergySearchWhere(params);
      if (!query) {
        const { whereSql, values } = buildStyleWhere(styles, params.rating);
        const hasCombinedEnergyTarget = typeof params.kineticEnergyTarget === "number"
          && Number.isFinite(params.kineticEnergyTarget)
          && typeof params.expressiveEnergyTarget === "number"
          && Number.isFinite(params.expressiveEnergyTarget);
        const sortSql = hasCombinedEnergyTarget
          ? `(
              ((select kinetic_score from energy_scores where track_id=t.id) - ?)
              * ((select kinetic_score from energy_scores where track_id=t.id) - ?)
              + ((select expressive_score from energy_scores where track_id=t.id) - ?)
              * ((select expressive_score from energy_scores where track_id=t.id) - ?)
            )`
          : getSortSql(normalizeSortColumn(sortBy));
        const effectiveSortDir = hasCombinedEnergyTarget ? "asc" : sortDir;
        const extraSort =
          !hasCombinedEnergyTarget && sortBy === "artist" ? `, t.artist ${sortDir}` : "";
        const tieBreak = hasCombinedEnergyTarget
          ? ", t.title asc, t.id asc"
          : `, t.id ${sortDir}`;
        const targetValues = hasCombinedEnergyTarget
          ? [params.kineticEnergyTarget, params.kineticEnergyTarget,
            params.expressiveEnergyTarget, params.expressiveEnergyTarget]
          : [];
        const rows = db
          .prepare(
            `select t.id, t.full_path, t.relative_path, t.title, t.artist, t.artist_summary, t.singer, t.album,
              t.year, t.genre, t.bpm, t.notes, t.instrumental, t.duration_ms, t.start_offset_ms, t.end_trim_ms, t.analysis_json,
              t.loudness_db, t.gain_db, t.tag_error, t.analysis_error,
              (select score from energy_scores where track_id=t.id) as energy_score,
              (select kinetic_score from energy_scores where track_id=t.id) as kinetic_energy_score,
              (select expressive_score from energy_scores where track_id=t.id) as expressive_energy_score
             from tracks t
             join library_roots r on r.id = t.root_id
             ${whereSql}${energy.sql}
             order by ${sortSql} ${effectiveSortDir}${extraSort}${tieBreak}
             limit ? offset ?`,
          )
          .all(...values, ...energy.values, ...targetValues, limit, offset);
        return normalizeTrackRows(rows);
      }
      const result = fuzzySearchTracks(
        db,
        { query, styles, minScore, bpmRange, rating: params.rating,
          energyDimension: params.energyDimension, energyMin: params.energyMin,
          energyMax: params.energyMax, energyOrder: params.energyOrder,
          energyTarget: params.energyTarget,
          kineticEnergyMin: params.kineticEnergyMin,
          kineticEnergyMax: params.kineticEnergyMax,
          expressiveEnergyMin: params.expressiveEnergyMin,
          expressiveEnergyMax: params.expressiveEnergyMax,
          kineticEnergyTarget: params.kineticEnergyTarget,
          expressiveEnergyTarget: params.expressiveEnergyTarget },
        limit,
        offset,
        sortBy,
        sortDir,
      );
      return normalizeTrackRows(result.page);
    },
  );

  ipc.handle(
    "tracks:searchCount",
    async (
      _event,
      params: { rating?: RatingFilter; query: string; styles: string[]; sortBy?: string; sortDir?: string; minScore?: number; bpmRange?: number; energyDimension?: "kinetic" | "expressive"; energyMin?: number; energyMax?: number; energyOrder?: "asc" | "desc" | "distance"; energyTarget?: number; kineticEnergyMin?: number; kineticEnergyMax?: number; expressiveEnergyMin?: number; expressiveEnergyMax?: number; kineticEnergyTarget?: number; expressiveEnergyTarget?: number },
    ) => {
      const db = getDb();
      const query = params.query?.trim() ?? "";
      const styles = params.styles ?? [];
      const energy = buildEnergySearchWhere(params);
      if (!query) {
        const { whereSql, values } = buildStyleWhere(styles, params.rating);
        const row = db
          .prepare(
            `select count(*) as count
             from tracks t
             join library_roots r on r.id = t.root_id
             ${whereSql}${energy.sql}`,
          )
          .get(...values, ...energy.values) as { count: number };
        return row.count;
      }
      const { minScore, bpmRange } = normalizeSearchConfig(params);
      const sortByRaw = params.sortBy?.toLowerCase() ?? "score";
      const sortBy: SearchSortColumn = sortByRaw === "score"
        ? "score"
        : normalizeSortColumn(params.sortBy);
      const sortDir = normalizeSortDirection(params.sortDir);
      return countFuzzyTracks(
        db,
        { query, styles, minScore, bpmRange, rating: params.rating,
          energyDimension: params.energyDimension, energyMin: params.energyMin,
          energyMax: params.energyMax, energyOrder: params.energyOrder,
          energyTarget: params.energyTarget,
          kineticEnergyMin: params.kineticEnergyMin,
          kineticEnergyMax: params.kineticEnergyMax,
          expressiveEnergyMin: params.expressiveEnergyMin,
          expressiveEnergyMax: params.expressiveEnergyMax,
          kineticEnergyTarget: params.kineticEnergyTarget,
          expressiveEnergyTarget: params.expressiveEnergyTarget },
        sortBy,
        sortDir,
      );
    },
  );

  ipc.handle(
    "tracks:searchJumpIndex",
    async (
      _event,
      params: {
        rating?: RatingFilter;
        query: string;
        styles: string[];
        sortBy?: string;
        sortDir?: string;
        minScore?: number;
        bpmRange?: number;
      },
    ) => {
      const db = getDb();
      const query = params.query?.trim() ?? "";
      const sortByRaw = params.sortBy?.toLowerCase() ?? "";
      const isScoreSort = sortByRaw === "score";
      const sortBy: SearchSortColumn = isScoreSort
        ? "score"
        : normalizeSortColumn(params.sortBy);
      const sortDir = normalizeSortDirection(params.sortDir);
      if (query) {
        const { minScore, bpmRange } = normalizeSearchConfig(params);
        const scored = getScoredSearchTracks(
          db,
          { query, styles: params.styles ?? [], minScore, bpmRange, rating: params.rating },
          sortBy,
          sortDir,
        );
        if (isScoreSort) {
          return buildJumpIndex([]);
        }
        const prefixes = scored.map((entry) =>
          getPrefixForTrack(isScoreSort ? "title" : sortBy, entry.track),
        );
        return buildJumpIndex(prefixes);
      }
      const keySql = getSortKeySql(normalizeSortColumn(sortBy));
      const { whereSql, values } = buildStyleWhere(params.styles ?? [], params.rating);
      const filterSql = `${whereSql} and ${keySql} != ''`;
      const prefixes = db
        .prepare(
          `select distinct substr(${keySql}, 1, 1) as prefix
           from tracks t
           join library_roots r on r.id = t.root_id
           ${filterSql}`,
        )
        .all(...values)
        .map((row) => (row as { prefix: string }).prefix);
      return buildJumpIndex(prefixes);
    },
  );

  ipc.handle(
    "tracks:searchJumpToPrefix",
    async (
      _event,
      params: {
        rating?: RatingFilter;
        query: string;
        styles: string[];
        prefix: string;
        sortBy?: string;
        sortDir?: string;
        minScore?: number;
        bpmRange?: number;
      },
    ) => {
      const db = getDb();
      const query = params.query?.trim() ?? "";
      const sortByRaw = params.sortBy?.toLowerCase() ?? "";
      const isScoreSort = sortByRaw === "score";
      const sortBy: SearchSortColumn = isScoreSort
        ? "score"
        : normalizeSortColumn(params.sortBy);
      const sortDir = normalizeSortDirection(params.sortDir);
      if (query) {
        const { minScore, bpmRange } = normalizeSearchConfig(params);
        const scored = getScoredSearchTracks(
          db,
          { query, styles: params.styles ?? [], minScore, bpmRange, rating: params.rating },
          sortBy,
          sortDir,
        );
        if (isScoreSort) {
          return { offset: 0 };
        }
        const prefix = params.prefix.toUpperCase();
        const index = scored.findIndex((entry) =>
          matchesPrefix(
            prefix,
            getSortKeyForTrack(isScoreSort ? "title" : sortBy, entry.track),
          ),
        );
        return { offset: Math.max(0, index) };
      }
      const keySql = getSortKeySql(normalizeSortColumn(sortBy));
      const prefix = params.prefix.toUpperCase();
      const { whereSql, values } = buildStyleWhere(params.styles ?? [], params.rating);
      let whereClause = "key like ?";
      let matchValue = `${prefix}%`;
      if (prefix === "0-9") {
        whereClause = "key glob '[0-9]*'";
      } else if (prefix === "#") {
        whereClause = "key glob '[^A-Z0-9]*'";
      }

      const row = db
        .prepare(
          `select offset from (
            select row_number() over (order by ${keySql} ${sortDir}, t.id ${sortDir}) - 1 as offset,
                   ${keySql} as key
            from tracks t
            join library_roots r on r.id = t.root_id
            ${whereSql}
          ) where ${whereClause}
          limit 1`,
        )
        .get(
          ...(prefix === "0-9" || prefix === "#"
            ? values
            : [...values, matchValue]),
        ) as { offset: number } | undefined;

      return { offset: row?.offset ?? 0 };
    },
  );

  ipc.handle("cortinas:listSets", async () => {
    const db = getDb();
    const rows = db
      .prepare(
        `select t.relative_path as relative_path, r.label as root_label, r.path as root_path
         from tracks t
         join library_roots r on r.id = t.root_id
         where r.kind = 'cortina'`,
      )
      .all() as { relative_path: string; root_label?: string | null; root_path?: string | null }[];
    const sets = new Set<string>();
    rows.forEach((row) => {
      if (!row.relative_path) {
        return;
      }
      sets.add(getCortinaSetName(row.relative_path, row.root_label, row.root_path));
    });
    if (sets.size === 0) {
      const roots = db
        .prepare("select path from library_roots where kind = 'cortina'")
        .all() as { path: string }[];
      for (const root of roots) {
        for (const setName of await detectCortinaSetsFromRoot(root.path)) sets.add(setName);
      }
    }
    if (rows.length > 0 && sets.size === 0) {
      sets.add(DEFAULT_CORTINA_SET_ID);
    }
    return Array.from(sets).sort();
  });

  ipc.handle(
    "cortinas:listTracks",
    async (_event, setName: string): Promise<CortinaTrackRow[]> => {
      const db = getDb();
      const rows = db
        .prepare(
          `select t.id, t.full_path, t.relative_path, t.title, t.artist, t.artist_summary, t.singer,
            t.album, t.year, t.genre, t.bpm, t.instrumental, t.duration_ms,
            t.start_offset_ms, t.end_trim_ms, t.analysis_json, t.loudness_db, t.gain_db,
            t.tag_error, t.analysis_error, r.label as root_label, r.path as root_path
           from tracks t
           join library_roots r on r.id = t.root_id
           where r.kind = 'cortina'`,
        )
        .all() as (CortinaTrackRow & { root_label?: string | null; root_path?: string | null })[];
      const normalized = normalizeTrackRows(rows) as (CortinaTrackRow & {
        root_label?: string | null;
        root_path?: string | null;
      })[];
      return normalized
        .map((row) => ({
          ...row,
          cortina_set: getCortinaSetName(
            row.relative_path ?? "",
            row.root_label,
            row.root_path,
          ),
        }))
        .filter((row) => row.cortina_set === setName);
    },
  );

  ipc.handle(
    "cortinas:searchTracks",
    async (
      _event,
      params: { query: string; setName?: string },
    ): Promise<CortinaTrackRow[]> => {
      const db = getDb();
      const query = params.query?.trim() ?? "";
      const rows = db
        .prepare(
          `select t.id, t.full_path, t.relative_path, t.title, t.artist, t.artist_summary, t.singer,
            t.album, t.year, t.genre, t.bpm, t.instrumental, t.duration_ms,
            t.start_offset_ms, t.end_trim_ms, t.analysis_json, t.loudness_db, t.gain_db,
            t.tag_error, t.analysis_error, r.label as root_label, r.path as root_path
           from tracks t
           join library_roots r on r.id = t.root_id
           where r.kind = 'cortina'`,
        )
        .all() as (CortinaTrackRow & { root_label?: string | null; root_path?: string | null })[];
      const normalized = normalizeTrackRows(rows) as (CortinaTrackRow & {
        root_label?: string | null;
        root_path?: string | null;
      })[];
      const filtered = normalized
        .map((row) => ({
          ...row,
          cortina_set: getCortinaSetName(
            row.relative_path ?? "",
            row.root_label,
            row.root_path,
          ),
        }))
        .filter((row) =>
          params.setName ? row.cortina_set === params.setName : true,
        );
      if (!query) {
        return filtered;
      }
      const q = query.toLowerCase();
      return filtered.filter((row) =>
        [
          row.title,
          row.artist,
          row.album,
          row.year,
          row.genre,
        ]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(q)),
      );
    },
  );

  ipc.handle("tracks:getStyles", async () => {
    const db = getDb();
    return db
      .prepare("select name from styles order by name")
      .all()
      .map((row) => (row as { name: string }).name);
  });

  ipc.handle("styles:list", async () => {
    const db = getDb();
    return db
      .prepare("select name from styles order by name")
      .all()
      .map((row) => (row as { name: string }).name);
  });

  ipc.handle("styles:listDefinitions", async () => {
    const db = getDb();
    const styles = db
      .prepare("select name from styles order by name")
      .all()
      .map((row) => (row as { name: string }).name);
    const aliasRows = db
      .prepare("select style_name, alias from style_aliases order by style_name, alias")
      .all() as { style_name: string; alias: string }[];
    const aliasMap = new Map<string, string[]>();
    aliasRows.forEach((row) => {
      const list = aliasMap.get(row.style_name) ?? [];
      list.push(row.alias);
      aliasMap.set(row.style_name, list);
    });
    return styles.map((name) => ({
      name,
      aliases: aliasMap.get(name) ?? [],
    }));
  });

  ipc.handle("styles:listFamilies", () => listStyleFamilies(getDb()));

  ipc.handle("styles:replaceFamilies", (_event, families) => ({
    ok: Array.isArray(families) && replaceStyleFamilies(getDb(), families),
  }));

  ipc.handle("library-settings:get", (_event, key: string) =>
    typeof key === "string" ? getLibrarySetting(getDb(), key) : null);
  ipc.handle("library-settings:set", (_event, key: string, value: unknown) => ({
    ok: typeof key === "string" && setLibrarySetting(getDb(), key, value),
  }));

  ipc.handle("styles:renameFamily", (_event, from: string, to: string) => {
    if (scanInProgress || maintenance.busy || typeof from !== "string" || typeof to !== "string") {
      return { ok: false };
    }
    const db = getDb();
    const ok = renameStyleFamily(db, normalizeStyleName(from), normalizeStyleName(to));
    if (ok) invalidateTrackSearchCache(db);
    return { ok };
  });

  ipc.handle("styles:add", async (_event, name: string) => {
    const db = getDb();
    const parsed = parseStyleDefinition(name);
    if (!parsed.canonical) {
      return { ok: false };
    }
    const transaction = db.transaction(() => {
      db.prepare("insert or ignore into styles (name, normalized) values (?, ?)").run(
        parsed.canonical,
        parsed.canonical.toLowerCase(),
      );
      attachStyleToExistingFamily(db, parsed.canonical);
      const existingAliases = db
        .prepare("select alias from style_aliases where style_name = ?")
        .all(parsed.canonical) as { alias: string }[];
      const aliases = mergeStyleAliases(
        existingAliases.map((row) => row.alias),
        parsed.aliases,
      );
      db.prepare("delete from style_aliases where style_name = ?").run(parsed.canonical);
      aliases.forEach((alias) => {
        db.prepare(
          `insert into style_aliases (style_name, alias, alias_normalized)
           values (?, ?, ?)
           on conflict(alias_normalized) do update set
             style_name = excluded.style_name,
             alias = excluded.alias`,
        ).run(parsed.canonical, alias, alias.toLowerCase());
      });
    });
    transaction();
    return { ok: true };
  });

  ipc.handle("styles:remove", async (_event, name: string) => {
    const db = getDb();
    const normalized = normalizeStyleName(name);
    if (!normalized) {
      return { ok: false };
    }
    db.prepare("delete from styles where normalized = ?").run(
      normalized.toLowerCase(),
    );
    db.prepare("delete from style_aliases where style_name = ?").run(normalized);
    db.prepare("delete from style_family_members where style_name = ?").run(normalized);
    for (const column of ["imported_style","user_style","derived_style"]) {
      db.prepare(`update tracks set ${column}=null where ${column}=?`).run(normalized);
    }
    db.prepare("delete from tanda_styles where style_name = ?").run(normalized);
    return { ok: true };
  });

  ipc.handle(
    "styles:replaceDefaults",
    async (
      _event,
      payload: { oldStyles: string[]; newStyles: string[] },
    ) => {
      const db = getDb();
      const oldStyles = payload.oldStyles ?? [];
      const newStyles = payload.newStyles ?? [];
      if (newStyles.length === 0) {
        return { ok: false };
      }
      const normalizedNew = newStyles
        .map((style) => normalizeStyleName(style))
        .filter(Boolean);
      if (normalizedNew.length === 0) {
        return { ok: false };
      }
      const normalizedOld = oldStyles
        .map((style) => normalizeStyleName(style))
        .filter(Boolean);
      const transactional = db.transaction(() => {
        normalizedOld.forEach((oldStyle, index) => {
          const newStyle = normalizedNew[index];
          if (!newStyle || oldStyle === newStyle) {
            return;
          }
          for (const column of ["imported_style","user_style","derived_style"]) {
            db.prepare(`update tracks set ${column}=? where ${column}=?`).run(newStyle,oldStyle);
          }
          db.prepare(
            "update tanda_styles set style_name = ? where style_name = ?",
          ).run(newStyle, oldStyle);
        });
        db.prepare("delete from styles").run();
        db.prepare("delete from style_aliases").run();
        db.prepare("delete from style_family_members").run();
        db.prepare("delete from style_families").run();
        normalizedNew.forEach((style) => {
          db.prepare(
            "insert or ignore into styles (name, normalized) values (?, ?)",
          ).run(style, style.toLowerCase());
        });
      });
      transactional();
      return { ok: true };
    },
  );

  ipc.handle(
    "tracks:jumpToPrefix",
    async (
      _event,
      params: { prefix: string; sortBy?: string; sortDir?: string },
    ) => {
      const db = getDb();
      const sortBy = normalizeSortColumn(params.sortBy);
      const sortDir = normalizeSortDirection(params.sortDir);
      const keySql = getSortKeySql(sortBy);
      const prefix = params.prefix.toUpperCase();
      let whereClause = "key like ?";
      let matchValue = `${prefix}%`;
      if (prefix === "0-9") {
        whereClause = "key glob '[0-9]*'";
      } else if (prefix === "#") {
        whereClause = "key glob '[^A-Z0-9]*'";
      }

      const row = db
        .prepare(
          `select offset from (
            select row_number() over (order by ${keySql} ${sortDir}, t.id ${sortDir}) - 1 as offset,
                   ${keySql} as key
            from tracks t
            join library_roots r on r.id = t.root_id
            where r.kind = 'music' and t.deleted_at is null
              and not exists (select 1 from hidden_tracks h where h.track_id = t.id)
          ) where ${whereClause}
          limit 1`,
        )
        .get(prefix === "0-9" || prefix === "#" ? [] : [matchValue]) as
        | { offset: number }
        | undefined;

      return { offset: row?.offset ?? 0 };
    },
  );

  ipc.handle("tracks:getJumpIndex", async (_event, params: { sortBy?: string }) => {
    const db = getDb();
    const sortBy = normalizeSortColumn(params.sortBy);
    const keySql = getSortKeySql(sortBy);
    const prefixes = db
      .prepare(
        `select distinct substr(${keySql}, 1, 1) as prefix
         from tracks t
         join library_roots r on r.id = t.root_id
         where r.kind = 'music' and t.deleted_at is null
           and not exists (select 1 from hidden_tracks h where h.track_id = t.id)
           and ${keySql} != ''`,
      )
      .all()
      .map((row) => (row as { prefix: string }).prefix);
    return buildJumpIndex(prefixes);
  });

  ipc.handle(
    "tracks:update",
    async (
      _event,
      payload: {
        id: string;
        title?: string | null;
        artist?: string | null;
        singer?: string | null;
        album?: string | null;
        year?: string | null;
        genre?: string | null;
        bpm?: number | null;
        derivedBpm?: number | null;
        notes?: string | null;
        instrumental?: boolean | null;
        kineticEnergy?: number | null;
        expressiveEnergy?: number | null;
      },
    ) => {
      const db = getDb();
      const title = payload.title?.trim() ?? "";
      const artist = payload.artist?.trim() ?? "";
      const singer = payload.singer?.trim() ?? "";
      const album = payload.album?.trim() ?? "";
      const year = payload.year?.trim() ?? "";
      const genreRaw = payload.genre?.trim() ?? "";
      const genreNormalized = genreRaw ? normalizeStyleName(genreRaw) : "";
      const styleRow = genreNormalized
        ? (db
            .prepare(
              `select s.name as name
               from styles s
               where s.normalized = ?
               union all
               select sa.style_name as name
               from style_aliases sa
               where sa.alias_normalized = ?
               limit 1`,
            )
            .get(
              genreNormalized.toLowerCase(),
              genreNormalized.toLowerCase(),
            ) as { name: string } | undefined)
        : undefined;
      if (genreRaw && !styleRow) throw new Error("Unknown style");
      const genre = styleRow?.name ?? "";
      const bpm =
        payload.bpm !== null && payload.bpm !== undefined && Number.isFinite(payload.bpm)
          ? Math.max(0, payload.bpm)
          : null;
      const notes = payload.notes?.trim() ?? "";
      const artistSummary = artist ? summarizeArtistName(artist) : "";
      const updatedAt = new Date().toISOString();
      const instrumental =
        payload.instrumental === null || payload.instrumental === undefined
          ? null
          : payload.instrumental
            ? 1
            : 0;
      db.transaction(() => {
        saveTrackBpm(db, payload.id, payload.bpm === undefined ? undefined : bpm && bpm > 0 ? bpm : null, payload.derivedBpm);
        saveTrackStyle(db, payload.id, genre || null);
        db.prepare(
          `update tracks
            set title = ?, artist = ?, artist_summary = ?, singer = ?, album = ?,
                year = ?, notes = ?, instrumental = ?, updated_at = ?
            where id = ?`,
        ).run(
          title || null,
          artist || null,
          artistSummary || null,
          singer || null,
          album || null,
          year || null,
          notes || null,
          instrumental,
          updatedAt,
          payload.id,
        );
        const kinetic = payload.kineticEnergy;
        const expressive = payload.expressiveEnergy;
        if (Number.isFinite(kinetic) && Number.isFinite(expressive)) {
          db.prepare(`
            insert into energy_scores(track_id,method,score,computed_at,kinetic_score,expressive_score)
            values(?,?,?,?,?,?)
            on conflict(track_id) do update set
              method=excluded.method,score=excluded.score,computed_at=excluded.computed_at,
              kinetic_score=excluded.kinetic_score,expressive_score=excluded.expressive_score
          `).run(payload.id, "user-dual-v1", kinetic, updatedAt, kinetic, expressive);
        }
      })();
      bpmService.revision++;
      const row = db
        .prepare(
          `select id, full_path, relative_path, title, artist, artist_summary, singer, album,
            year, genre, bpm, notes, instrumental, duration_ms, start_offset_ms, end_trim_ms, analysis_json,
            loudness_db, gain_db, tag_error, analysis_error,
            (select score from energy_scores where track_id=tracks.id) as energy_score,
            (select kinetic_score from energy_scores where track_id=tracks.id) as kinetic_energy_score,
            (select expressive_score from energy_scores where track_id=tracks.id) as expressive_energy_score
           from tracks where id = ?`,
        )
        .get(payload.id);
      return row ? normalizeTrackRow(row) : null;
    },
  );

  ipc.handle(
    "tracks:delete",
    async (_event, payload: { id: string; removeFile: boolean }) => {
      if (!payload?.id || typeof payload.id !== "string") {
        return { ok: false, fileRemoved: false };
      }
      const db = getDb();
      const result = await logicallyDeleteTrack(db, payload.id, payload.removeFile === true);
      if (result.ok) removeAudioSimilarityTrackState(db, [payload.id]);
      return result;
    },
  );
  ipc.handle("tracks:listDeleted", async () => listDeletedTracks(getDb()));
  ipc.handle("tracks:restoreDeleted", async (_event, ids: string[]) =>
    restoreDeletedTracks(getDb(), Array.isArray(ids) ? ids : []),
  );

  ipc.handle("tracks:getWaveform", async (_event, trackId: string) => {
    const db = getDb();
    const row = db
      .prepare("select full_path from tracks where id = ?")
      .get(trackId) as { full_path?: string } | undefined;
    if (!row?.full_path) {
      return null;
    }
    const { waveformsDir: waveDir } = getDataPaths();
    const wavePath = path.join(waveDir, `${trackId}.png`);
    try {
      return await waveformCache.read(row.full_path, wavePath);
    } catch {
      return null;
    }
  });

  ipc.handle("tracks:generateWaveform", async (_event, trackId: string) => {
    const db = getDb();
    const row = db
      .prepare("select full_path from tracks where id = ?")
      .get(trackId) as { full_path?: string } | undefined;
    if (!row?.full_path) {
      return { ok: false, error: "Track not found" };
    }
    const { waveformsDir: waveDir } = getDataPaths();
    const wavePath = path.join(waveDir, `${trackId}.png`);
    try {
      await waveformCache.generate(row.full_path, wavePath);
      return { ok: true, path: wavePath };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Waveform failed",
      };
    }
  });

  ipc.handle(
    "audio:getCompressedTrackPath",
    async (
      _event,
      params: {
        trackId: string;
        filePath: string;
        loudnessDb?: number | null;
        depthPercent: number;
        mode: "upward" | "track-leveler";
        liftThresholdDb: number;
        maxLiftDb: number;
        ratio: number;
        attackMs: number;
        releaseMs: number;
        gateThresholdDb: number;
        limiterCeilingDb: number;
        limiterReleaseMs: number;
      },
    ) => {
      try {
        if (!params?.filePath || !fs.existsSync(params.filePath)) {
          return { ok: false, error: "Track file not found" };
        }
        const stat = fs.statSync(params.filePath);
        const outputPath = getCompressedCacheOutputPath(params.filePath, stat, params);
        if (hasUsableCompressedRender(outputPath)) {
          return { ok: true, filePath: outputPath, cached: true };
        }
        return { ok: true, filePath: undefined, cached: false };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : "Compression cache lookup failed",
        };
      }
    },
  );

  ipc.handle(
    "audio:renderCompressedTrack",
    async (
      _event,
      params: {
        trackId: string;
        filePath: string;
        loudnessDb?: number | null;
        depthPercent: number;
        mode: "upward" | "track-leveler";
        liftThresholdDb: number;
        maxLiftDb: number;
        ratio: number;
        attackMs: number;
        releaseMs: number;
        gateThresholdDb: number;
        limiterCeilingDb: number;
        limiterReleaseMs: number;
      },
    ) => {
      try {
        if (!params?.filePath || !fs.existsSync(params.filePath)) {
          return { ok: false, error: "Track file not found" };
        }
        const stat = fs.statSync(params.filePath);
        const cacheKey = buildCompressedCacheKey(params.filePath, stat, params);
        const cacheDir = getCompressedCacheDir();
        const outputPath = getCompressedCacheOutputPath(params.filePath, stat, params);
        fs.mkdirSync(cacheDir, { recursive: true });
        if (hasUsableCompressedRender(outputPath)) {
          return { ok: true, filePath: outputPath, cached: true };
        }
        fs.rmSync(outputPath, { force: true });
        const existing = compressedRenderInFlight.get(cacheKey);
        if (existing) {
          const filePath = await existing;
          return { ok: true, filePath, cached: true };
        }
        const renderPromise = (async () => {
          await runWithCompressedRenderSlot(async () => {
            await renderCompressedAudio(params.filePath, outputPath, params);
          });
          return outputPath;
        })();
        compressedRenderInFlight.set(cacheKey, renderPromise);
        const filePath = await renderPromise;
        return { ok: true, filePath, cached: false };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : "Compression render failed",
        };
      } finally {
        if (params?.filePath && fs.existsSync(params.filePath)) {
          try {
            const stat = fs.statSync(params.filePath);
            const cacheKey = buildCompressedCacheKey(params.filePath, stat, params);
            compressedRenderInFlight.delete(cacheKey);
          } catch {
            // Ignore cleanup errors.
          }
        }
      }
    },
  );

  ipc.handle(
    "audio:renderPlayableTrack",
    async (
      _event,
      params: {
        trackId?: string;
        filePath: string;
      },
    ) => {
      try {
        if (!params?.filePath || !fs.existsSync(params.filePath)) {
          return { ok: false, error: "Track file not found" };
        }
        const stat = fs.statSync(params.filePath);
        const outputPath = getPlayableCacheOutputPath(params.filePath, stat);
        const cached = hasUsableCompressedRender(outputPath);
        const filePath = await ensurePlayableTrackRendered(params.filePath);
        return { ok: true, filePath, cached };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : "Playable render failed",
        };
      }
    },
  );

  ipc.handle(
    "audio:precomputeCompressedTracks",
    async (event, params: CompressionRenderConfig) => {
      try {
        const result = await precomputeCompressedTracksWithProgress(event.sender, params);
        return { ok: true, ...result };
      } catch (error) {
        event.sender.send("audio:precomputeProgress", {
          current: 0,
          total: 0,
          rendered: 0,
          cached: 0,
          failed: 0,
          currentFile: null,
          latestError: null,
          done: true,
        });
        return {
          ok: false,
          rendered: 0,
          cached: 0,
          failed: 0,
          eligible: 0,
          ready: 0,
          missing: 0,
          invalidSource: 0,
          missingTracks: [],
          errors: [],
          error: error instanceof Error ? error.message : "Precompute failed",
        };
      }
    },
  );

  ipc.handle("diagnostics:getPaths", () => {
    return getDiagnosticsPaths(
      getDataPaths,
      getResolvedFfmpegInfo(),
      getResolvedFfprobeInfo(),
      getCustomFfmpegToolsDir(),
    );
  });

  ipc.handle("diagnostics:verifyCaches", async () => {
    return verifyCachedFiles(getDb(), getDataPaths);
  });

  ipc.handle(
    "diagnostics:getLogs",
    async (
      _event,
      params: { kind: "playback" | "renderer"; limit?: number },
    ) => {
      const kind = params?.kind === "renderer" ? "renderer" : "playback";
      const logName =
        kind === "renderer" ? RENDERER_ERROR_LOG : PLAYBACK_DIAGNOSTIC_LOG;
      return readLogTail(getDataPaths, logName, params?.limit ?? 200);
    },
  );

  ipc.handle("diagnostics:clearLogs", async () => {
    clearDiagnosticsLogs(getDataPaths);
    return { ok: true };
  });

  ipc.handle("diagnostics:getDataReadiness", async () => {
    return getDiagnosticsDataReadiness(getDb(), getDataPaths);
  });

  ipc.handle(
    "diagnostics:acknowledgeTrack",
    async (_event, payload: { id?: string; issueSignature?: string }) => {
      if (!payload?.id || !payload.issueSignature) return { ok: false };
      getDb().prepare(`
        insert into diagnostic_track_acknowledgements (track_id, issue_signature, reviewed_at)
        values (?, ?, ?)
        on conflict(track_id) do update set
          issue_signature=excluded.issue_signature, reviewed_at=excluded.reviewed_at
      `).run(payload.id, payload.issueSignature, new Date().toISOString());
      return { ok: true };
    },
  );

  ipc.handle(
    "diagnostics:saveTrackTrim",
    async (_event, payload: { id?: string; startOffsetMs?: number; endTrimMs?: number }) => {
      const row = payload?.id
        ? getDb().prepare("select duration_ms from tracks where id = ? and deleted_at is null")
            .get(payload.id) as { duration_ms?: number } | undefined
        : undefined;
      const durationMs = row?.duration_ms ?? 0;
      const startOffsetMs = Math.round(payload?.startOffsetMs ?? -1);
      const endTrimMs = Math.round(payload?.endTrimMs ?? -1);
      if (!row || !Number.isFinite(durationMs) || durationMs <= 0
        || !Number.isFinite(startOffsetMs) || !Number.isFinite(endTrimMs)
        || startOffsetMs < 0 || endTrimMs < 0 || startOffsetMs + endTrimMs >= durationMs) {
        return { ok: false };
      }
      const database = getDb();
      database.transaction(() => {
        database.prepare(`
          insert into track_trim_overrides (track_id, start_offset_ms, end_trim_ms, updated_at)
          values (?, ?, ?, ?)
          on conflict(track_id) do update set start_offset_ms=excluded.start_offset_ms,
            end_trim_ms=excluded.end_trim_ms, updated_at=excluded.updated_at
        `).run(payload.id, startOffsetMs, endTrimMs, new Date().toISOString());
        database.prepare(`update tracks set start_offset_ms = ?, end_trim_ms = ?, updated_at = ? where id = ?`)
          .run(startOffsetMs, endTrimMs, new Date().toISOString(), payload.id);
        database.prepare(`
          update tandas set total_duration_ms = (
            select coalesce(sum(max(0, tr.duration_ms - coalesce(tr.start_offset_ms, 0) - coalesce(tr.end_trim_ms, 0))), 0)
            from tanda_tracks tt join tracks tr on tr.id = tt.track_id where tt.tanda_id = tandas.id
          ) where id in (select tanda_id from tanda_tracks where track_id = ?)
        `).run(payload.id);
        database.prepare("delete from diagnostic_track_acknowledgements where track_id = ?").run(payload.id);
      })();
      return { ok: true };
    },
  );

  ipc.handle("diagnostics:resetTrackTrim", async (_event, id: string) => {
    const row = getDb().prepare(`
      select analysis_json, start_offset_ms, end_trim_ms
      from tracks where id = ? and deleted_at is null
    `).get(id) as {
      analysis_json?: string;
      start_offset_ms?: number;
      end_trim_ms?: number;
    } | undefined;
    if (!row) return { ok: false };
    let measured = {
      startOffsetMs: Math.max(0, Math.round(row.start_offset_ms ?? 0)),
      endTrimMs: Math.max(0, Math.round(row.end_trim_ms ?? 0)),
    };
    try {
      const parsed = JSON.parse(row.analysis_json ?? "{}") as Partial<typeof measured>;
      measured = {
        startOffsetMs: Math.max(0, Math.round(parsed.startOffsetMs ?? measured.startOffsetMs)),
        endTrimMs: Math.max(0, Math.round(parsed.endTrimMs ?? measured.endTrimMs)),
      };
    } catch {}
    const database = getDb();
    database.transaction(() => {
      database.prepare("delete from track_trim_overrides where track_id = ?").run(id);
      database.prepare(`update tracks set start_offset_ms = ?, end_trim_ms = ?, updated_at = ? where id = ?`)
        .run(measured.startOffsetMs, measured.endTrimMs, new Date().toISOString(), id);
      database.prepare(`
        update tandas set total_duration_ms = (
          select coalesce(sum(max(0, tr.duration_ms - coalesce(tr.start_offset_ms, 0) - coalesce(tr.end_trim_ms, 0))), 0)
          from tanda_tracks tt join tracks tr on tr.id = tt.track_id where tt.tanda_id = tandas.id
        ) where id in (select tanda_id from tanda_tracks where track_id = ?)
      `).run(id);
      database.prepare("delete from diagnostic_track_acknowledgements where track_id = ?").run(id);
    })();
    return { ok: true, ...measured };
  });

  ipc.handle("backgrounds:list", async (_event, group = "images") => {
    const urls: string[] = [];
    for (const file of await listDisplayImageFiles(group, true)) urls.push(await toDataUrl(file));
    return urls;
  });

  ipc.handle("display:backgrounds", async (event, group: unknown) => {
    if (event.sender !== displayWindow?.webContents || event.senderFrame !== event.sender.mainFrame ||
        (group !== "images" && group !== "cortina_images")) throw new Error("Invalid display background request");
    const files = await listDisplayImageFiles(group, true);
    const backgrounds: Array<{ id: string; url: string }> = [];
    for (const file of files) {
      const id = createHash("sha256").update(group).update("\0").update(file).digest("hex");
      displayBackgroundFiles.set(id, { path: file, group });
      backgrounds.push({ id, url: await toDataUrl(file) });
    }
    return backgrounds;
  });

  ipc.handle("display:background-selected", async (event, id: unknown, upcoming: unknown) => {
    if (event.sender !== displayWindow?.webContents || event.senderFrame !== event.sender.mainFrame) {
      throw new Error("Invalid display background selection");
    }
    if (upcoming !== undefined && (!Array.isArray(upcoming) || upcoming.length > 2 ||
        upcoming.some((value) => typeof value !== "string" || !displayBackgroundFiles.has(value)))) {
      throw new Error("Invalid upcoming display backgrounds");
    }
    const previews = ((upcoming ?? []) as string[]).map((value) => displayBackgroundFiles.get(value)!);
    if (id === null) return remoteDisplay.selectLocalBackground(null, undefined, previews);
    const selected = typeof id === "string" ? displayBackgroundFiles.get(id) : undefined;
    if (!selected) throw new Error("Unknown display background");
    await remoteDisplay.selectLocalBackground(selected.path, selected.group, previews);
  });

  ipc.handle("display:remote-enabled", async (event, enabled: unknown) => {
    if (event.sender !== mainAppWindow?.webContents ||
        event.senderFrame !== event.sender.mainFrame || typeof enabled !== "boolean") {
      throw new Error("Invalid remote display settings request");
    }
    if (enabled) {
      const key = "remote-display-token-v1";
      let token = getAppStateValue(key);
      if (!token) {
        token = randomBytes(32).toString("base64url");
        setAppStateValue(key, token);
      }
      if (!remoteDisplay.status().running) {
        const pairingKey = "remote-display-pairings-v1";
        remoteDisplay.pairing.load(token, getAppStateValue(pairingKey),
          (value) => setAppStateValue(pairingKey, value));
      }
      await remoteDisplay.start(token);
    } else {
      remoteDisplay.stop();
    }
    return remoteDisplay.status();
  });

  ipc.handle("display:remote-pair", (event, action: unknown, code: unknown, remember: unknown) => {
    if (event.sender !== mainAppWindow?.webContents ||
        event.senderFrame !== event.sender.mainFrame || !remoteDisplay.status().running) {
      throw new Error("Invalid remote display pairing request");
    }
    const pairing = remoteDisplay.pairing;
    if (action === "start") pairing.start();
    else if (action === "submit" && typeof code === "string" && code.length <= 40 &&
             typeof remember === "boolean") pairing.submit(code, remember);
    else if (action === "revoke") remoteDisplay.revokePairedDisplays();
    else if (action !== "status") throw new Error("Invalid remote display pairing action");
    return pairing.status();
  });

  ipc.handle("display:remote-browser-link", async (event) => {
    const status = remoteDisplay.status();
    if (event.sender !== mainAppWindow?.webContents ||
        event.senderFrame !== event.sender.mainFrame || !status.running) {
      throw new Error("Invalid browser display invitation request");
    }
    const { code } = remoteDisplay.pairing.inviteBrowserWithCode();
    const addresses = await Promise.all([...status.addresses, status.url].map(async (url) => {
      const address = `${url}/display#${code}`;
      return { address, qr: await toDataURL(address, { width: 256, margin: 4 }) };
    }));
    return { code, addresses };
  });

  ipc.handle("display:open", async () => {
    const window = ensureDisplayWindow();
    if (!window.isVisible()) {
      window.show();
    }
    window.focus();
    return { ok: true };
  });

  ipc.handle("display:status", async () => ({
    open: Boolean(displayWindow && !displayWindow.isDestroyed() && displayWindow.isVisible()),
    lastPayload: lastDisplayPayload ?? null,
  }));

  ipc.handle("display:update", async (_event, payload: DisplayUpdatePayload) => {
    lastDisplayPayload = payload ?? {};
    remoteDisplay.update(lastDisplayPayload);
    if (!displayWindow || displayWindow.isDestroyed()) {
      return;
    }
    displayWindow.webContents.send("display:update", lastDisplayPayload);
  });

  ipc.handle("tracks:getByIds", async (_event, ids: string[]) => {
    if (!Array.isArray(ids) || ids.length === 0) {
      return [];
    }
    const db = getDb();
    const placeholders = ids.map(() => "?").join(", ");
    const rows = db
      .prepare(
        `select id, full_path, relative_path, title, artist, artist_summary, singer,
                album, year, genre, bpm, notes, instrumental, duration_ms,
                start_offset_ms, end_trim_ms, analysis_json, loudness_db,
                gain_db, tag_error, analysis_error,
                (select score from energy_scores where track_id=tracks.id) as energy_score,
                (select kinetic_score from energy_scores where track_id=tracks.id) as kinetic_energy_score,
                (select expressive_score from energy_scores where track_id=tracks.id) as expressive_energy_score
           from tracks where deleted_at is null and id in (${placeholders})`,
      )
      .all(...ids);
    return normalizeTrackRows(rows);
  });

  ipc.handle(
    "tracks:listRecent",
    async (_event, limit: number): Promise<string[]> => {
      const db = getDb();
      const safeLimit =
        Number.isFinite(limit) && limit > 0 ? Math.min(500, Math.floor(limit)) : 0;
      if (safeLimit <= 0) {
        return [];
      }
      const rows = db
        .prepare(
          `select t.id
           from tracks t
           join library_roots r on r.id = t.root_id
           where r.kind = 'music' and t.deleted_at is null
             and not exists (select 1 from hidden_tracks h where h.track_id = t.id)
           order by t.created_at desc
           limit ?`,
        )
        .all(safeLimit) as { id: string }[];
      return rows.map((row) => row.id);
    },
  );

  ipc.handle(
    "tandas:list",
    async () => {
      const db = getDb();
      return listTandas(db);
    },
  );

  ipc.handle(
    "tandas:listRecent",
    async (_event, limit: number): Promise<string[]> => {
      const db = getDb();
      const safeLimit =
        Number.isFinite(limit) && limit > 0 ? Math.min(200, Math.floor(limit)) : 0;
      if (safeLimit <= 0) {
        return [];
      }
      return listRecentTandaIds(db, safeLimit);
    },
  );

  ipc.handle("tandas:getByIds", async (_event, ids: string[]) => {
    if (!Array.isArray(ids) || ids.length === 0) {
      return [];
    }
    const db = getDb();
    return getTandasByIds(db, ids);
  });

  ipc.handle("tandas:getTrackUsage", async (_event, trackIds: string[]) =>
    getTrackTandaUsage(getDb(), Array.isArray(trackIds) ? trackIds : []));

  ipc.handle(
    "tandas:save",
    async (
      _event,
      payload: {
        id: string;
        name: string;
        styles: string[];
        rating: number;
        instrumental: boolean;
        total_duration_ms: number;
        track_slots: (string | null)[];
      },
    ) => {
      const db = getDb();
      return saveTanda(db, payload);
    },
  );

  ipc.handle("ratings:snapshot", () => getRatingSnapshot(getDb()));

  ipc.handle("tandas:delete", async (_event, id: string) => {
    const db = getDb();
    deleteTanda(db, id);
    return { ok: true };
  });

  ipc.handle(
    "tandas:search",
    async (
      _event,
      params: { query: string; styles: string[]; size?: number | null; rating?: RatingFilter; minScore?: number; bpmRange?: number; energyDimension?: "kinetic" | "expressive"; energyMin?: number; energyMax?: number; kineticEnergyMin?: number; kineticEnergyMax?: number; expressiveEnergyMin?: number; expressiveEnergyMax?: number },
    ) => {
      const db = getDb();
      return searchTandas(db, {
        rating: params.rating,
        query: params.query ?? "",
        styles: params.styles ?? [],
        minScore: params.minScore,
        bpmRange: params.bpmRange,
        energyDimension: params.energyDimension,
        energyMin: params.energyMin,
        energyMax: params.energyMax,
        kineticEnergyMin: params.kineticEnergyMin,
        kineticEnergyMax: params.kineticEnergyMax,
        expressiveEnergyMin: params.expressiveEnergyMin,
        expressiveEnergyMax: params.expressiveEnergyMax,
        size:
          typeof params.size === "number" && Number.isFinite(params.size) && params.size >= 1
            ? Math.min(10, Math.floor(params.size))
            : null,
      });
    },
  );

  ipc.handle(
    "tandas:searchCount",
    async (
      _event,
      params: { query: string; styles: string[]; size?: number | null; rating?: RatingFilter; minScore?: number; bpmRange?: number; energyDimension?: "kinetic" | "expressive"; energyMin?: number; energyMax?: number; kineticEnergyMin?: number; kineticEnergyMax?: number; expressiveEnergyMin?: number; expressiveEnergyMax?: number },
    ) => {
      const db = getDb();
      return searchTandaCount(db, {
        rating: params.rating,
        query: params.query ?? "",
        styles: params.styles ?? [],
        minScore: params.minScore,
        bpmRange: params.bpmRange,
        energyDimension: params.energyDimension,
        energyMin: params.energyMin,
        energyMax: params.energyMax,
        kineticEnergyMin: params.kineticEnergyMin,
        kineticEnergyMax: params.kineticEnergyMax,
        expressiveEnergyMin: params.expressiveEnergyMin,
        expressiveEnergyMax: params.expressiveEnergyMax,
        size:
          typeof params.size === "number" && Number.isFinite(params.size) && params.size >= 1
            ? Math.min(10, Math.floor(params.size))
            : null,
      });
    },
  );

  ipc.handle("stats:getSearchDiversity", async () => {
    const db = getDb();
    return computeSearchDiversityStats(db);
  });

  ipc.handle("app:resetDatabase", async () => {
    resetDb();
    legacyOverridesByRootId = new Map();
    clearDiagnosticsArtifacts();
    return { ok: true };
  });

  ipc.handle("app:clearCachedFiles", async () => {
    clearCachedArtifacts();
    return { ok: true };
  });

  ipc.handle("e2e:setDialogResponses", async (_event, payload: {
    saveFilePaths?: string[];
    openFilePaths?: string[];
  }) => {
    if (process.env.NODE_ENV !== "test") {
      throw new Error("e2e dialog overrides are only available in test mode");
    }
    e2eDialogSaveFilePaths = Array.isArray(payload?.saveFilePaths)
      ? payload.saveFilePaths.filter((value): value is string => typeof value === "string" && value.length > 0)
      : [];
    e2eDialogOpenFilePaths = Array.isArray(payload?.openFilePaths)
      ? payload.openFilePaths.filter((value): value is string => typeof value === "string" && value.length > 0)
      : [];
    e2eScanSummaries = [];
    return { ok: true };
  });

  ipc.handle("e2e:getScanSummaries", async () => {
    if (process.env.NODE_ENV !== "test") {
      throw new Error("e2e scan summaries are only available in test mode");
    }
    return e2eScanSummaries;
  });

  ipc.handle("e2e:seedData", async (_event, payload: E2ESeedPayload) => {
    if (process.env.NODE_ENV !== "test") {
      throw new Error("e2e seeding is only available in test mode");
    }
    const db = getDb();
    const now = new Date().toISOString();
    const runSeed = db.transaction((seed: E2ESeedPayload) => {
      db.exec(`
        delete from playlist_items;
        delete from playlists;
        delete from tanda_styles;
        delete from tanda_tracks;
        delete from tandas;
        delete from energy_scores;
        delete from tracks;
        delete from styles;
        delete from library_roots;
      `);

      const insertRoot = db.prepare(`
        insert into library_roots (id, kind, path, label, created_at)
        values (?, ?, ?, ?, ?)
      `);
      insertRoot.run("root-music", "music", seed.roots.musicRoot, "music", now);
      insertRoot.run("root-cortina", "cortina", seed.roots.cortinaRoot, "cortinas", now);
      insertRoot.run("root-background", "background", seed.roots.backgroundRoot, "backgrounds", now);

      const insertStyle = db.prepare("insert into styles (name, normalized) values (?, ?)");
      seed.styles.forEach((styleName) => {
        insertStyle.run(styleName, normalizeStyleName(styleName).toLowerCase());
      });

      const insertTrack = db.prepare(`
        insert into tracks (
          id, root_id, relative_path, full_path, file_hash, file_size, file_mtime_ms,
          title, artist, artist_summary, album, album_artist, singer, year, genre, bpm,
          notes, instrumental, duration_ms, start_offset_ms, end_trim_ms, loudness_db,
          gain_db, tag_error, analysis_error, tag_json, analysis_json, created_at, updated_at, last_scanned_at
        ) values (
          @id, @root_id, @relative_path, @full_path, @file_hash, @file_size, @file_mtime_ms,
          @title, @artist, @artist_summary, @album, @album_artist, @singer, @year, @genre, @bpm,
          @notes, @instrumental, @duration_ms, 0, 0, -14.5, -1.5, '', '', '{}', @analysis_json, @created_at, @updated_at, @last_scanned_at
        )
      `);
      seed.tracks.forEach((track) => {
        insertTrack.run({
          ...track,
          analysis_json: JSON.stringify({ pipelineVersion: track.analysisPipelineVersion ?? ANALYSIS_PIPELINE_VERSION }),
          created_at: now,
          updated_at: now,
          last_scanned_at: now,
        });
      });
      const insertEnergy = db.prepare(`
        insert into energy_scores (track_id, method, score, computed_at, kinetic_score, expressive_score)
        values (?, 'e2e-seed', ?, ?, ?, ?)
      `);
      seed.tracks.forEach((track) => {
        if (track.kinetic_energy_score === undefined || track.expressive_energy_score === undefined) return;
        insertEnergy.run(
          track.id,
          track.kinetic_energy_score,
          now,
          track.kinetic_energy_score,
          track.expressive_energy_score,
        );
      });

      const insertTanda = db.prepare(`
        insert into tandas (
          id, name, rating, instrumental, total_duration_ms, slot_count, invalid, updated_at
        ) values (?, ?, ?, ?, ?, ?, 0, ?)
      `);
      const insertTandaTrack = db.prepare(
        "insert into tanda_tracks (tanda_id, track_id, position) values (?, ?, ?)",
      );
      const insertTandaStyle = db.prepare(
        "insert into tanda_styles (tanda_id, style_name) values (?, ?)",
      );
      seed.tandas.forEach((tanda) => {
        insertTanda.run(
          tanda.id,
          tanda.name,
          tanda.rating,
          tanda.instrumental,
          tanda.tracks.length * 180000,
          tanda.tracks.length,
          now,
        );
        tanda.tracks.forEach((trackId, index) => {
          insertTandaTrack.run(tanda.id, trackId, index);
        });
        insertTandaStyle.run(tanda.id, tanda.style);
      });
    });
    runSeed(payload);
    return { ok: true };
  });

  ipc.handle(
    "app:logClientError",
    async (_event, params: { message: string; stack?: string }) => {
      appendLogEntry(getDataPaths, RENDERER_ERROR_LOG, [
        new Date().toISOString(),
        params.message,
        params.stack ?? "",
      ]);
    },
  );

  ipc.handle(
    "app:logPlaybackDiagnostic",
    async (
      _event,
      params: {
        channel: "main" | "headphone";
        mode: "prep" | "live" | "edit";
        trackId: string;
        title: string;
        artist: string;
        playlistStatus: "idle" | "playing" | "paused";
        playlistIndex: number;
        trackIndex: number;
        gainSource: "gain_db" | "loudness_db" | "none";
        gainDb: number | null;
        loudnessDb: number | null;
        linearGain: number;
        correctionDb?: number;
        driftDb?: number;
        targetLoudnessDb?: number;
        expectedOutputLoudnessDb?: number | null;
        requestedOutputDeviceId?: string | null;
        requestedOutputDeviceLabel?: string | null;
        requestedOutputDeviceGroup?: string | null;
        appliedOutputDeviceId?: string | null;
        appliedOutputDeviceLabel?: string | null;
        appliedOutputDeviceGroup?: string | null;
        selectedOutputDeviceId?: string | null;
        selectedOutputDeviceLabel?: string | null;
        selectedOutputDeviceGroup?: string | null;
        storedOutputDeviceId?: string | null;
        storedOutputDeviceLabel?: string | null;
        storedOutputDeviceGroup?: string | null;
        outputRouteMethod?: string;
        outputRouteError?: string | null;
        attemptedOutputDeviceIds?: string[];
        availableOutputDevices?: Array<{
          deviceId: string;
          label: string;
          groupId: string;
        }>;
      },
    ) => {
      const payload = {
        at: new Date().toISOString(),
        channel: params.channel,
        mode: params.mode,
        playlistStatus: params.playlistStatus,
        playlistIndex: params.playlistIndex,
        trackIndex: params.trackIndex,
        trackId: params.trackId,
        title: params.title,
        artist: params.artist,
        gainSource: params.gainSource,
        gainDb: params.gainDb,
        loudnessDb: params.loudnessDb,
        linearGain: params.linearGain,
        correctionDb: params.correctionDb ?? 0,
        driftDb: params.driftDb ?? 0,
        targetLoudnessDb: params.targetLoudnessDb ?? null,
        expectedOutputLoudnessDb: params.expectedOutputLoudnessDb ?? null,
        requestedOutputDeviceId: params.requestedOutputDeviceId ?? null,
        requestedOutputDeviceLabel: params.requestedOutputDeviceLabel ?? null,
        requestedOutputDeviceGroup: params.requestedOutputDeviceGroup ?? null,
        appliedOutputDeviceId: params.appliedOutputDeviceId ?? null,
        appliedOutputDeviceLabel: params.appliedOutputDeviceLabel ?? null,
        appliedOutputDeviceGroup: params.appliedOutputDeviceGroup ?? null,
        selectedOutputDeviceId: params.selectedOutputDeviceId ?? null,
        selectedOutputDeviceLabel: params.selectedOutputDeviceLabel ?? null,
        selectedOutputDeviceGroup: params.selectedOutputDeviceGroup ?? null,
        storedOutputDeviceId: params.storedOutputDeviceId ?? null,
        storedOutputDeviceLabel: params.storedOutputDeviceLabel ?? null,
        storedOutputDeviceGroup: params.storedOutputDeviceGroup ?? null,
        outputRouteMethod: params.outputRouteMethod ?? "none",
        outputRouteError: params.outputRouteError ?? null,
        attemptedOutputDeviceIds: params.attemptedOutputDeviceIds ?? [],
        availableOutputDevices: params.availableOutputDevices ?? [],
      };
      appendLogEntry(getDataPaths, PLAYBACK_DIAGNOSTIC_LOG, [JSON.stringify(payload)]);
    },
  );
};

const configureSessionPermissions = () => {
  const defaultSession = session.defaultSession;
  if (!defaultSession) {
    return;
  }
  const allowPermission = (permission: string) =>
    permission === "speaker-selection" ||
    permission === "media" ||
    permission === "audioCapture";
  defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    if (allowPermission(permission)) {
      return true;
    }
    return true;
  });
  defaultSession.setPermissionRequestHandler(
    (_webContents, permission, callback) => {
      if (allowPermission(permission)) {
        callback(true);
        return;
      }
      callback(false);
    },
  );
};

if (ownsSingleInstanceLock) {
  app.whenReady().then(() => {
    try {
      dataRootLock.acquire(getDataRoot());
      initDb();
      loadLegacyOverrides();
      loadFfmpegToolsDir();
    } catch (error) {
      const dataRootInUse = error instanceof DataRootInUseError;
      dialog.showErrorBox(
        dataRootInUse ? "Data Location In Use" : "Database Error",
        dataRootInUse
          ? "Another computer or Tanda Forge process is already using this data location. Close it there before opening the location here."
          : error instanceof Error ? error.message : "Failed to initialize database.",
      );
      app.quit();
      return;
    }
    configureSessionPermissions();
    registerIpc();
    createWindow();
    schedulePlayableWarmup();
    bpmService.start();
  });

  app.on("before-quit", () => {
    remoteDisplay.stop();
    bpmService.stop();
  });

  app.on("will-quit", () => {
    closeDb();
    dataRootLock.release();
  });

  app.on("activate", () => {
    if (!mainAppWindow || mainAppWindow.isDestroyed()) {
      createWindow();
    }
  });

  app.on("window-all-closed", () => {
    app.quit();
  });
}
