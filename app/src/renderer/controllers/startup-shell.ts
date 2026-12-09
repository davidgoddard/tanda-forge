import { createAppRuntimeController } from "../controllers/app-runtime-controller.js";
import { createSettingsShellController } from "../controllers/settings-shell-controller.js";
import { activateSettingsTab } from "../modules/settings-view.js";
import type { RendererStartupDependencies } from "./startup-dependencies.js";

export const composeStartupShell = (deps: Pick<RendererStartupDependencies,
  | "elements"
  | "searchSortButtons"
  | "clipPanel"
  | "searchState"
  | "allowAppClose"
  | "playback"
  | "systemBackupStatus"
  | "getVolatileUnsavedTandaSummary"
  | "scheduleSearch"
  | "refreshSearch"
  | "patchSearchState"
  | "updateSortButtons"
  | "handleSearchScroll"
  | "handleDropToClipboard"
  | "ensureAudioOutputs"
  | "renderAllLists"
  | "markUserInteraction"
  | "tabButtons"
  | "tabPanels"
  | "setSettingsOpen"
  | "t"
  | "updateExternalDisplay"
  | "setStatus"
>) => {
  const appRuntimeController = createAppRuntimeController({
    elements: {
      searchInput: deps.elements.searchInput,
      searchButton: deps.elements.searchButton,
      searchSortButtons: deps.searchSortButtons,
      searchListBody: deps.elements.searchListBody,
      clipPanel: deps.clipPanel as HTMLElement | null,
      playlistListEl: deps.elements.playlistListEl,
      documentBody: document,
      windowObject: window,
      mediaDevices: navigator.mediaDevices,
    },
    readers: {
      getSearchState: () => deps.searchState,
      shouldBlockBeforeUnload: () => {
        if (deps.allowAppClose) {
          return false;
        }
        const isHeadphonePlaying =
          deps.playback.headphone.active && !deps.playback.headphone.active.paused;
        const isMainPlaying = deps.playback.main.active && !deps.playback.main.active.paused;
        return (
          !!isHeadphonePlaying ||
          !!isMainPlaying ||
          deps.systemBackupStatus.state === "running" ||
          deps.getVolatileUnsavedTandaSummary().total > 0
        );
      },
    },
    actions: {
      scheduleSearch: deps.scheduleSearch,
      refreshSearch: deps.refreshSearch,
      patchSearchState: (patch) => {
        deps.patchSearchState(patch);
      },
      updateSortButtons: deps.updateSortButtons,
      handleSearchScroll: deps.handleSearchScroll,
      handleDropToClipboard: deps.handleDropToClipboard,
      ensureAudioOutputs: deps.ensureAudioOutputs,
      renderAllLists: deps.renderAllLists,
      markUserInteraction: deps.markUserInteraction,
    },
  });
  const settingsShellController = createSettingsShellController({
    storage: localStorage,
    body: document.body,
    elements: {
      themeToggle: deps.elements.themeToggle,
      closeSettingsBtn: deps.elements.closeSettingsBtn,
      openSettingsBtn: deps.elements.openSettingsBtn,
      fullscreenToggle: deps.elements.fullscreenToggle,
      openDisplayBtn: deps.elements.openDisplayBtn,
      openDiagnosticsSettings: deps.elements.openDiagnosticsSettings,
      openDiagnosticsPrecompute: deps.elements.openDiagnosticsPrecompute,
      tabButtons: deps.tabButtons,
      tabPanels: deps.tabPanels,
    },
    actions: {
      setSettingsOpen: deps.setSettingsOpen,
      activateSettingsTab: (tab) => activateSettingsTab(deps.tabButtons, deps.tabPanels, tab),
      toggleFullscreen: async () => {
        if (!window.tanda?.toggleFullscreen) {
          throw new Error(deps.t("statusFullscreenUnavailable"));
        }
        await window.tanda.toggleFullscreen();
      },
      openDisplay: async () => {
        if (!window.tanda?.openDisplay) {
          throw new Error(deps.t("statusNoApi"));
        }
        await window.tanda.openDisplay();
      },
      updateExternalDisplay: deps.updateExternalDisplay,
      setStatus: deps.setStatus,
    },
    labels: {
      fullscreenUnavailable: deps.t("statusFullscreenUnavailable"),
      fullscreenFailed: deps.t("statusFullscreenFailed"),
      fullscreenFailedDetail: (message) =>
        deps.t("statusFullscreenFailedDetail", { message }),
      noApi: deps.t("statusNoApi"),
    },
  });
  return { appRuntimeController, settingsShellController };
};
