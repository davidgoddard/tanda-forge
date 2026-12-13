import type { AppApi } from "../../shared/types.js";
import type { RendererStartupDependencies } from "./startup-dependencies.js";

export const loadStartupWorkspace = async (deps: Pick<RendererStartupDependencies,
  | "setStatus"
  | "t"
  | "ensureAudioOutputs"
  | "loadTandaDrafts"
  | "loadPlayCounts"
  | "loadClipboardCollections"
  | "invalidateSmartCollectionsCache"
  | "refreshNewCollectionTracks"
  | "renderClipboardCollections"
  | "renderClipboard"
> & { orchestraRegistry: Pick<RendererStartupDependencies["orchestraRegistry"], "load"> },
api: Pick<AppApi, "ping">) => {
  const message = await api.ping();
  deps.setStatus(deps.t("statusMainProcess", { message }));
  await deps.ensureAudioOutputs();
  await deps.loadTandaDrafts();
  deps.loadPlayCounts();
  deps.orchestraRegistry.load();
  await deps.loadClipboardCollections();
  deps.invalidateSmartCollectionsCache();
  await deps.refreshNewCollectionTracks();
  deps.renderClipboardCollections();
  await deps.renderClipboard();
};

export const restoreStartupViews = async (deps: Pick<RendererStartupDependencies,
  | "applyTranslations"
  | "orchestraRegistry"
  | "ensureCortinaDurationDefault"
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
  deps.orchestraRegistry.render();
  deps.ensureCortinaDurationDefault();
  deps.updateSearchTabVisibility();
  await deps.renderRoots();
  await deps.renderDeletedTracks();
  await deps.renderDataLocation();
  await deps.updateLegacyImport();
  await deps.ensureDefaultStyles("init");
  await deps.loadStyles();
  await deps.loadCortinaSets();
  await deps.refreshSearch();
  await deps.loadPlaylistFromStorage();
  deps.renderAllLists();
  performance.mark("tanda:workspace-ready");
  window.setTimeout(async () => {
    const analysisRefreshVersion = await api.getAnalysisRefreshVersion?.().catch((error) => {
      console.warn("Could not check the library analysis version", error);
      return null;
    });
    document.documentElement.dataset.analysisRefreshCheckStarted = "1";
    await deps.maybeShowAnalysisRefreshPopup(analysisRefreshVersion ?? null);
    await deps.maybeShowReleaseUpdatePopup();
  }, 300);
};
