import { basenameForDisplay } from "../../shared/path-display.js";
import { createSettingsLibraryController } from "../controllers/settings-library-controller.js";
import type { RendererStartupDependencies } from "./startup-dependencies.js";
import type { AppApi } from "../../shared/types.js";

export const composeStartupLibrary = async (deps: Pick<RendererStartupDependencies,
  | "t"
  | "elements"
  | "startupFlowPhaseItems"
  | "setStatus"
  | "clearAlert"
  | "getAudioDynamicsConfig"
  | "scheduleCompressionPrefetch"
  | "libraryWorkflowAnalysisCompleted"
  | "libraryWorkflowReadiness"
  | "renderLibraryWorkflow"
  | "loadStyles"
  | "loadCortinaSets"
  | "refreshNewCollectionTracks"
  | "refreshSearch"
  | "renderDiagnosticsDataReadiness"
  | "renderAllLists"
  | "trackCache"
  | "updateNowPlayingDisplay"
  | "renderDiagnosticsPaths"
  | "loadTandaDrafts"
  | "updateLegacyImport"
  | "tandaCache"
  | "clipboardTracks"
  | "clipboardTandas"
  | "playlistItems"
  | "playlistPlayback"
  | "cortinaDisplayPhase"
  | "isMarkedLastFinalCortinaActive"
  | "isPerformanceStopFinalCortinaActive"
  | "isPausedForPerformanceStop"
  | "lastPausedPerformanceStopCortinaLabel"
  | "holdPerformanceStopDisplayBlankWhenIdle"
  | "clearPlaylistTarget"
  | "resetCortinaPlans"
  | "PLAYLIST_STORAGE_KEY"
  | "renderRoots"
  | "renderDataLocation"
  | "renderFfmpegToolsDir"
  | "renderClipboard"
  | "renderPlaylist"
  | "systemBackupStatus"
>, api: AppApi) => {
  const settingsLibraryController = createSettingsLibraryController({
    translate: deps.t,
    basenameForDisplay: (filePath) => basenameForDisplay(filePath ?? ""),
    api: {
      scanKind: (kind) => window.tanda!.scanKind(kind),
      runStartupFlow: (params) => window.tanda!.runStartupFlow(params),
      precomputeCompressedTracks: (params) => window.tanda!.precomputeCompressedTracks(params),
      refreshStoredMetadata: () => window.tanda!.refreshStoredMetadata(),
      verifyCachedFiles: () => window.tanda!.verifyCachedFiles(),
      clearCachedFiles: () => window.tanda!.clearCachedFiles(),
      exportSystemData: () => window.tanda!.exportSystemData(),
      importSystemData: () => window.tanda!.importSystemData(),
    },
    elements: {
      errorList: deps.elements.errorList,
      progressEl: deps.elements.progressEl,
      progressLabel: deps.elements.progressLabel,
      progressElSettings: deps.elements.progressElSettings,
      progressLabelSettings: deps.elements.progressLabelSettings,
      precomputeProgressElSettings: deps.elements.precomputeProgressElSettings,
      precomputeProgressLabelSettings: deps.elements.precomputeProgressLabelSettings,
      precomputeCompressedResult: deps.elements.precomputeCompressedResult,
      precomputeCompressedBtn: deps.elements.precomputeCompressedBtn,
      precomputeCompressedShortcutBtn: deps.elements.precomputeCompressedShortcutBtn,
      refreshStoredMetadataResult: deps.elements.refreshStoredMetadataResult,
      refreshStoredMetadataBtn: deps.elements.refreshStoredMetadataBtn,
      startupFlowBtn: deps.elements.startupFlowBtn,
      startupFlowResult: deps.elements.startupFlowResult,
      startupFlowPhaseItems: deps.startupFlowPhaseItems,
      startupFlowPhaseDetail: deps.elements.startupFlowPhaseDetail,
      startupFlowProgressLabel: deps.elements.startupFlowProgressLabel,
      startupFlowEta: deps.elements.startupFlowEta,
      startupFlowProgressEl: deps.elements.startupFlowProgressEl,
      scanMusicBtn: deps.elements.scanMusicBtn,
      scanCortinasBtn: deps.elements.scanCortinasBtn,
      exportSystemBtn: deps.elements.exportSystemBtn,
      importSystemBtn: deps.elements.importSystemBtn,
      systemTransferResult: deps.elements.systemTransferResult,
      systemTransferProgress: deps.elements.systemTransferProgress,
      cacheVerifyResult: deps.elements.cacheVerifyResult,
    },
    setStatus: deps.setStatus,
    clearAlert: deps.clearAlert,
    getCompressionConfig: deps.getAudioDynamicsConfig,
    scheduleCompressionPrefetch: deps.scheduleCompressionPrefetch,
    onScanCompleted: async (kind) => {
      if (kind === "music" || kind === "cortina") {
        deps.libraryWorkflowAnalysisCompleted = true;
        deps.libraryWorkflowReadiness = "idle";
        deps.renderLibraryWorkflow();
      }
      await deps.loadStyles();
      await deps.loadCortinaSets();
      if (kind === "music") {
        await deps.refreshNewCollectionTracks();
      }
      await deps.refreshSearch();
      await deps.renderDiagnosticsDataReadiness();
      deps.renderAllLists();
    },
    onStoredMetadataRefreshed: async () => {
      const cachedTrackIds = Array.from(deps.trackCache.keys());
      if (cachedTrackIds.length > 0) {
        const refreshedTracks = await window.tanda!.getTracksByIds(cachedTrackIds);
        refreshedTracks.forEach((track) => deps.trackCache.set(track.id, track));
      }
      await deps.refreshNewCollectionTracks();
      await deps.refreshSearch();
      deps.renderAllLists();
      deps.updateNowPlayingDisplay();
    },
    onCachedFilesCleared: async () => {
      await deps.renderDiagnosticsPaths();
      await deps.renderDiagnosticsDataReadiness();
      deps.updateNowPlayingDisplay();
    },
    onStartupFlowCompleted: async () => {
      deps.libraryWorkflowAnalysisCompleted = true;
      deps.libraryWorkflowReadiness = "idle";
      deps.renderLibraryWorkflow();
      await deps.loadTandaDrafts();
      await deps.loadStyles();
      await deps.loadCortinaSets();
      await deps.refreshNewCollectionTracks();
      await deps.refreshSearch();
      await deps.updateLegacyImport();
      await deps.renderDiagnosticsDataReadiness();
      deps.renderAllLists();
      deps.updateNowPlayingDisplay();
    },
    onSystemImported: async () => {
      deps.trackCache.clear();
      deps.tandaCache.clear();
      deps.clipboardTracks = [];
      deps.clipboardTandas = [];
      deps.playlistItems = [null];
      deps.playlistPlayback.status = "idle";
      deps.playlistPlayback.resume = null;
      deps.playlistPlayback.currentIndex = 0;
      deps.playlistPlayback.currentTrackIndex = 0;
      deps.playlistPlayback.playedThroughIndex = -1;
      deps.cortinaDisplayPhase = "none";
      deps.isMarkedLastFinalCortinaActive = false;
      deps.isPerformanceStopFinalCortinaActive = false;
      deps.isPausedForPerformanceStop = false;
      deps.lastPausedPerformanceStopCortinaLabel = null;
      deps.holdPerformanceStopDisplayBlankWhenIdle = false;
      deps.playlistPlayback.activeTrackId = null;
      deps.playlistPlayback.activeTandaId = null;
      deps.playlistPlayback.liveBaseStartMs = null;
      deps.clearPlaylistTarget();
      deps.resetCortinaPlans();
      localStorage.removeItem(deps.PLAYLIST_STORAGE_KEY);
      await deps.renderRoots();
      await deps.renderDataLocation();
      await deps.loadStyles();
      await deps.loadTandaDrafts();
      await deps.loadCortinaSets();
      await deps.updateLegacyImport();
      await deps.renderDiagnosticsPaths();
      await deps.renderFfmpegToolsDir();
      await deps.renderDiagnosticsDataReadiness();
      await deps.refreshSearch();
      deps.renderClipboard();
      deps.renderPlaylist();
      deps.renderAllLists();
      deps.updateNowPlayingDisplay();
    },
  });
  deps.systemBackupStatus = await api.getSystemBackupStatus();
  settingsLibraryController.handleSystemBackupStatus(deps.systemBackupStatus);
  api.onSystemBackupStatus((status) => {
    deps.systemBackupStatus = status;
    settingsLibraryController.handleSystemBackupStatus(status);
  });
  return settingsLibraryController;
};
