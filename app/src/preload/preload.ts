import { contextBridge, ipcRenderer } from "electron";
import type { AppApi } from "../shared/types";

const api: AppApi = {
  analyseBpm: () => ipcRenderer.invoke("bpm:analyse"),
  getStyleStatus: () => ipcRenderer.invoke("style:status"),
  configureStyle: (config) => ipcRenderer.invoke("style:configure", config),
  testStyleEngine: () => ipcRenderer.invoke("style:engine-test"),
  getStyleEngineRelease: () => ipcRenderer.invoke("style:engine-release"),
  openStyleEngineGitHub: (page) => ipcRenderer.invoke("style:engine-open-github", page),
  browseStyleEngine: () => ipcRenderer.invoke("style:engine-browse"),
  getTrackStyle: (id) => ipcRenderer.invoke("style:track", id),
  analyseStyle: () => ipcRenderer.invoke("style:analyse"),
  retryStyle: () => ipcRenderer.invoke("style:retry"),
  getBpmStatus: () => ipcRenderer.invoke("bpm:status"),
  configureBpm: (config) => ipcRenderer.invoke("bpm:configure", config),
  getTrackBpm: (id) => ipcRenderer.invoke("bpm:track", id),
  retryBpm: () => ipcRenderer.invoke("bpm:retry"),
  permitBpm: (allowed) => ipcRenderer.invoke("bpm:permit", allowed),
  ping: async () => "pong",
  getAppVersion: async () => ipcRenderer.invoke("app:getVersion"),
  getReleaseUpdateInfo: async () => ipcRenderer.invoke("app:getReleaseUpdateInfo"),
  getAnalysisRefreshVersion: async () => ipcRenderer.invoke("library:getAnalysisRefreshVersion"),
  dismissAnalysisRefresh: async (version) => ipcRenderer.invoke("library:dismissAnalysisRefresh", version),
  openReleasePage: async (url) => ipcRenderer.invoke("app:openReleasePage", url),
  pickRoot: async (kind) => ipcRenderer.invoke("library:pickRoot", kind),
  pickDataLocation: async () => ipcRenderer.invoke("data:pickLocation"),
  getDataLocation: async () => ipcRenderer.invoke("data:getLocation"),
  setDataLocation: async (path) => ipcRenderer.invoke("data:setLocation", path),
  addRoot: async (kind, rootPath) =>
    ipcRenderer.invoke("library:addRoot", kind, rootPath),
  listRoots: async () => ipcRenderer.invoke("library:listRoots"),
  relocateMusicRoots: async (destination, mode, selectedKinds) =>
    ipcRenderer.invoke("library:relocateMusicRoots", destination, mode, selectedKinds),
  onRootRelocationProgress: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: Parameters<typeof handler>[0]) =>
      handler(progress);
    ipcRenderer.on("library:rootRelocationProgress", listener);
    return () => ipcRenderer.removeListener("library:rootRelocationProgress", listener);
  },
  getRootRemovalPreview: async (rootId) =>
    ipcRenderer.invoke("library:getRootRemovalPreview", rootId),
  removeRoot: async (rootId) => ipcRenderer.invoke("library:removeRoot", rootId),
  detectLegacy: async (path) => ipcRenderer.invoke("legacy:detect", path),
  importLegacy: async (rootPath) => ipcRenderer.invoke("legacy:import", rootPath),
  listLegacyStyles: async (rootPath) =>
    ipcRenderer.invoke("legacy:listStyles", rootPath),
  scanAll: async () => ipcRenderer.invoke("library:scanAll"),
  scanKind: async (kind) => ipcRenderer.invoke("library:scanKind", kind),
  refreshStoredMetadata: async () => ipcRenderer.invoke("library:refreshStoredMetadata"),
  runStartupFlow: async (params) => ipcRenderer.invoke("library:runStartupFlow", params),
  listTracks: async () => ipcRenderer.invoke("library:listTracks"),
  listUnstyledTrackIds: async () => ipcRenderer.invoke("library:listUnstyledTrackIds"),
  listStyleReviewTrackIds: () => ipcRenderer.invoke("library:listStyleReviewTrackIds"),
  getAudioSimilarityReport: async () => ipcRenderer.invoke("audio-similarity:report"),
  generateAudioSimilarityReport: async (options) =>
    ipcRenderer.invoke("audio-similarity:generate", options),
  cancelAudioSimilarityAnalysis: async () =>
    ipcRenderer.invoke("audio-similarity:cancel"),
  confirmAudioSimilarityGroup: async (
    candidateTrackIds, acceptedTrackIds, relationshipType, preferredTrackId = null,
  ) =>
    ipcRenderer.invoke(
      "audio-similarity:confirm", candidateTrackIds, acceptedTrackIds, relationshipType,
      preferredTrackId,
    ),
  rejectAudioSimilarityPair: async (leftTrackId, rightTrackId) =>
    ipcRenderer.invoke("audio-similarity:reject", leftTrackId, rightTrackId),
  reconsiderAudioSimilarityPair: async (leftTrackId, rightTrackId) =>
    ipcRenderer.invoke("audio-similarity:reconsider", leftTrackId, rightTrackId),
  withdrawConfirmedAudioSimilarityGroup: async (groupId) =>
    ipcRenderer.invoke("audio-similarity:withdraw", groupId),
  setTrackHidden: async (trackId, hidden) =>
    ipcRenderer.invoke("audio-similarity:set-hidden", trackId, hidden),
  replicateAudioSimilarityMetadata: async (sourceTrackId, targetTrackIds, field) =>
    ipcRenderer.invoke("audio-similarity:replicate-metadata", sourceTrackId, targetTrackIds, field),
  undoAudioSimilarityMetadata: async (changes) =>
    ipcRenderer.invoke("audio-similarity:undo-metadata", changes),
  replaceAudioSimilarityTandaTrack: async (tandaId, position, replacementTrackId) =>
    ipcRenderer.invoke("audio-similarity:replace-tanda-track", tandaId, position, replacementTrackId),
  replaceAudioSimilarityTandaReferences: async (references, replacementTrackId) =>
    ipcRenderer.invoke("audio-similarity:replace-tanda-references", references, replacementTrackId),
  onLibraryMaintenanceProgress: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: Parameters<typeof handler>[0]) => handler(progress);
    ipcRenderer.on("library:maintenanceProgress", listener);
    return () => { ipcRenderer.removeListener("library:maintenanceProgress", listener); };
  },
  onScanProgress: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: unknown) => {
      handler(progress as never);
    };
    ipcRenderer.on("library:scanProgress", listener);
    return () => {
      ipcRenderer.removeListener("library:scanProgress", listener);
    };
  },
  onStartupFlowProgress: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: unknown) => {
      handler(progress as never);
    };
    ipcRenderer.on("library:startupFlowProgress", listener);
    return () => {
      ipcRenderer.removeListener("library:startupFlowProgress", listener);
    };
  },
  resetDatabase: async () => ipcRenderer.invoke("app:resetDatabase"),
  clearCachedFiles: async () => ipcRenderer.invoke("app:clearCachedFiles"),
  exportSystemData: async () => ipcRenderer.invoke("app:exportSystemData"),
  getSystemBackupStatus: async () => ipcRenderer.invoke("app:getSystemBackupStatus"),
  onSystemBackupStatus: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, status: unknown) => {
      handler(status as never);
    };
    ipcRenderer.on("app:systemBackupStatus", listener);
    return () => {
      ipcRenderer.removeListener("app:systemBackupStatus", listener);
    };
  },
  importSystemData: async () => ipcRenderer.invoke("app:importSystemData"),
  exportTandasData: async () => ipcRenderer.invoke("app:exportTandasData"),
  exportPlaylistData: async (manifest) => ipcRenderer.invoke("app:exportPlaylistData", manifest),
  importPlaylistData: async () => ipcRenderer.invoke("app:importPlaylistData"),
  listTrackPage: async (params) => ipcRenderer.invoke("tracks:listPage", params),
  jumpToPrefix: async (params) =>
    ipcRenderer.invoke("tracks:jumpToPrefix", params),
  getJumpIndex: async (params) =>
    ipcRenderer.invoke("tracks:getJumpIndex", params),
  getRatingSnapshot: async () => ipcRenderer.invoke("ratings:snapshot"),
  searchTracks: async (params) => ipcRenderer.invoke("tracks:search", params),
  searchTrackCount: async (params) =>
    ipcRenderer.invoke("tracks:searchCount", params),
  getTracksByIds: async (ids) => ipcRenderer.invoke("tracks:getByIds", ids),
  listRecentTracks: async (limit) =>
    ipcRenderer.invoke("tracks:listRecent", limit),
  listRecentTandas: async (limit) =>
    ipcRenderer.invoke("tandas:listRecent", limit),
  searchJumpIndex: async (params) =>
    ipcRenderer.invoke("tracks:searchJumpIndex", params),
  searchJumpToPrefix: async (params) =>
    ipcRenderer.invoke("tracks:searchJumpToPrefix", params),
  getTrackStyles: async () => ipcRenderer.invoke("tracks:getStyles"),
  updateTrack: async (payload) => ipcRenderer.invoke("tracks:update", payload),
  deleteTrack: async (payload) => ipcRenderer.invoke("tracks:delete", payload),
  listDeletedTracks: async () => ipcRenderer.invoke("tracks:listDeleted"),
  restoreDeletedTracks: async (ids) => ipcRenderer.invoke("tracks:restoreDeleted", ids),
  getWaveform: async (trackId) => ipcRenderer.invoke("tracks:getWaveform", trackId),
  generateWaveform: async (trackId) =>
    ipcRenderer.invoke("tracks:generateWaveform", trackId),
  getCompressedTrackPath: async (params) =>
    ipcRenderer.invoke("audio:getCompressedTrackPath", params),
  renderCompressedTrack: async (params) =>
    ipcRenderer.invoke("audio:renderCompressedTrack", params),
  renderPlayableTrack: async (params) =>
    ipcRenderer.invoke("audio:renderPlayableTrack", params),
  precomputeCompressedTracks: async (params) =>
    ipcRenderer.invoke("audio:precomputeCompressedTracks", params),
  onPrecomputeCompressedProgress: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: unknown) => {
      handler(progress as never);
    };
    ipcRenderer.on("audio:precomputeProgress", listener);
    return () => {
      ipcRenderer.removeListener("audio:precomputeProgress", listener);
    };
  },
  getSearchDiversityStats: async () =>
    ipcRenderer.invoke("stats:getSearchDiversity"),
  getDiagnosticsPaths: async () =>
    ipcRenderer.invoke("diagnostics:getPaths"),
  pickFfmpegToolsDir: async () =>
    ipcRenderer.invoke("diagnostics:pickFfmpegToolsDir"),
  getFfmpegToolsDir: async () =>
    ipcRenderer.invoke("diagnostics:getFfmpegToolsDir"),
  setFfmpegToolsDir: async (dirPath) =>
    ipcRenderer.invoke("diagnostics:setFfmpegToolsDir", dirPath),
  verifyCachedFiles: async () =>
    ipcRenderer.invoke("diagnostics:verifyCaches"),
  getDiagnosticsLogs: async (params) =>
    ipcRenderer.invoke("diagnostics:getLogs", params),
  clearDiagnosticsLogs: async () =>
    ipcRenderer.invoke("diagnostics:clearLogs"),
  getDiagnosticsDataReadiness: async () =>
    ipcRenderer.invoke("diagnostics:getDataReadiness"),
  acknowledgeDiagnosticsTrack: async (payload) =>
    ipcRenderer.invoke("diagnostics:acknowledgeTrack", payload),
  saveDiagnosticsTrackTrim: async (payload) =>
    ipcRenderer.invoke("diagnostics:saveTrackTrim", payload),
  resetDiagnosticsTrackTrim: async (id) =>
    ipcRenderer.invoke("diagnostics:resetTrackTrim", id),
  logPlaybackDiagnostic: async (params) =>
    ipcRenderer.invoke("app:logPlaybackDiagnostic", params),
  listStyles: async () => ipcRenderer.invoke("styles:list"),
  listStyleDefinitions: async () => ipcRenderer.invoke("styles:listDefinitions"),
  listStyleFamilies: async () => ipcRenderer.invoke("styles:listFamilies"),
  replaceStyleFamilies: async (families) => ipcRenderer.invoke("styles:replaceFamilies", families),
  getLibrarySetting: async (key) => ipcRenderer.invoke("library-settings:get", key),
  setLibrarySetting: async (key, value) => ipcRenderer.invoke("library-settings:set", key, value),
  addStyle: async (name) => ipcRenderer.invoke("styles:add", name),
  renameStyleFamily: (from, to) => ipcRenderer.invoke("styles:renameFamily", from, to),
  removeStyle: async (name) => ipcRenderer.invoke("styles:remove", name),
  replaceDefaultStyles: async (payload) =>
    ipcRenderer.invoke("styles:replaceDefaults", payload),
  listTandas: async () => ipcRenderer.invoke("tandas:list"),
  getTandasByIds: async (ids) => ipcRenderer.invoke("tandas:getByIds", ids),
  getTrackTandaUsage: async (trackIds) =>
    ipcRenderer.invoke("tandas:getTrackUsage", trackIds),
  saveTanda: async (payload) => ipcRenderer.invoke("tandas:save", payload),
  deleteTanda: async (id) => ipcRenderer.invoke("tandas:delete", id),
  searchTandas: async (params) => ipcRenderer.invoke("tandas:search", params),
  searchTandaCount: async (params) => ipcRenderer.invoke("tandas:searchCount", params),
  listCortinaSets: async () => ipcRenderer.invoke("cortinas:listSets"),
  listCortinas: async (setName) =>
    ipcRenderer.invoke("cortinas:listTracks", setName),
  searchCortinas: async (params) =>
    ipcRenderer.invoke("cortinas:searchTracks", params),
  listBackgroundImages: async (group) => ipcRenderer.invoke("backgrounds:list", group),
  listDisplayBackgrounds: async (group) => ipcRenderer.invoke("display:backgrounds", group),
  selectDisplayBackground: async (id, upcoming) => ipcRenderer.invoke("display:background-selected", id, upcoming),
  openDisplay: async () => ipcRenderer.invoke("display:open"),
  getDisplayStatus: async () => ipcRenderer.invoke("display:status"),
  updateDisplay: async (payload) => ipcRenderer.invoke("display:update", payload),
  setRemoteDisplayEnabled: async (enabled) => ipcRenderer.invoke("display:remote-enabled", enabled),
  pairRemoteDisplay: async (action, code, remember) => ipcRenderer.invoke("display:remote-pair", action, code, remember),
  inviteBrowserDisplay: async () => ipcRenderer.invoke("display:remote-browser-link"),
  onDisplayUpdate: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: unknown) => {
      handler(payload as never);
    };
    ipcRenderer.on("display:update", listener);
    return () => {
      ipcRenderer.removeListener("display:update", listener);
    };
  },
  closeApp: async () => ipcRenderer.invoke("app:close"),
  respondToCloseRequest: async (allowed) =>
    ipcRenderer.invoke("app:close-response", allowed),
  onAppCloseRequest: (handler) => {
    const listener = () => {
      handler();
    };
    ipcRenderer.on("app:request-close", listener);
    return () => {
      ipcRenderer.removeListener("app:request-close", listener);
    };
  },
  logClientError: async (params) =>
    ipcRenderer.invoke("app:logClientError", params),
  toggleFullscreen: async () => ipcRenderer.invoke("app:toggleFullscreen"),
  seedE2eData: async (payload) => ipcRenderer.invoke("e2e:seedData", payload),
  setE2eDialogResponses: async (payload) =>
    ipcRenderer.invoke("e2e:setDialogResponses", payload),
  getE2eScanSummaries: async () => ipcRenderer.invoke("e2e:getScanSummaries"),
};

contextBridge.exposeInMainWorld("tanda", api);
