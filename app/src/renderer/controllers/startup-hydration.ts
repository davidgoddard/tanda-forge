import type { AppApi } from "../../shared/types.js";
import type { RendererStartupDependencies } from "./startup-dependencies.js";

export const loadStartupWorkspace = async (deps: Pick<RendererStartupDependencies,
  | "setStatus"
  | "t"
  | "ensureAudioOutputs"
  | "loadTandaDrafts"
  | "loadPlayCounts"
  | "loadOrchestraRegistry"
  | "loadClipboardCollections"
  | "invalidateSmartCollectionsCache"
  | "refreshNewCollectionTracks"
  | "renderClipboardCollections"
  | "renderClipboard"
>, api: Pick<AppApi, "ping">) => {
  const message = await api.ping();
  deps.setStatus(deps.t("statusMainProcess", { message }));
  await deps.ensureAudioOutputs();
  await deps.loadTandaDrafts();
  deps.loadPlayCounts();
  deps.loadOrchestraRegistry();
  deps.loadClipboardCollections();
  deps.invalidateSmartCollectionsCache();
  await deps.refreshNewCollectionTracks();
  deps.renderClipboardCollections();
  await deps.renderClipboard();
};

export const restoreStartupViews = async (deps: Pick<RendererStartupDependencies,
  | "applyTranslations"
  | "elements"
  | "orchestraFilterText"
  | "renderOrchestraRegistry"
  | "ensureCortinaDurationDefault"
  | "renderDiagnosticsPaths"
  | "renderFfmpegToolsDir"
  | "renderPlaybackDiagnosticsLog"
  | "renderDiagnosticsDataReadiness"
  | "updateSearchTabVisibility"
  | "renderRoots"
  | "renderDeletedTracks"
  | "renderDataLocation"
  | "updateLegacyImport"
  | "ensureDefaultStyles"
  | "loadStyles"
  | "loadCortinaSets"
  | "refreshSearch"
  | "loadPlaylistFromStorage"
  | "renderAllLists"
  | "maybeShowAnalysisRefreshPopup"
  | "maybeShowReleaseUpdatePopup"
>, api: Pick<AppApi, "getAnalysisRefreshVersion">) => {
  deps.applyTranslations();
  if (deps.elements.orchestraFilterInput) {
    deps.elements.orchestraFilterInput.value = deps.orchestraFilterText;
  }
  deps.renderOrchestraRegistry();
  deps.ensureCortinaDurationDefault();
  await deps.renderDiagnosticsPaths();
  await deps.renderFfmpegToolsDir();
  await deps.renderPlaybackDiagnosticsLog();
  await deps.renderDiagnosticsDataReadiness();
  deps.updateSearchTabVisibility();
  await deps.renderRoots();
  await deps.renderDeletedTracks();
  await deps.renderDataLocation();
  await deps.updateLegacyImport();
  await deps.ensureDefaultStyles("init");
  await deps.loadStyles();
  await deps.loadCortinaSets();
  const analysisRefreshVersion = await api.getAnalysisRefreshVersion?.().catch((error) => {
    console.warn("Could not check the library analysis version", error);
    return null;
  });
  await deps.refreshSearch();
  await deps.loadPlaylistFromStorage();
  deps.renderAllLists();
  window.setTimeout(() => {
    void deps.maybeShowAnalysisRefreshPopup(analysisRefreshVersion ?? null).then(deps.maybeShowReleaseUpdatePopup);
  }, 300);
};
