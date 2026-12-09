import { CLIPBOARD_STYLE_REVIEW_ID } from "../controllers/clipboard-collections-controller.js";
import { ORCHESTRA_SEED_DATA } from "../../shared/orchestra-seed.js";
import { convertSeedToRegistry,normalizeRegistryEntry } from "../../shared/orchestra-registry.js";
import { getCortinaRowIndices } from "../../shared/cortina-plan.js";
import { createSettingsCatalogController } from "../controllers/settings-catalog-controller.js";
import { createSettingsGeneralController } from "../controllers/settings-general-controller.js";
import { createSettingsPlaylistController } from "../controllers/settings-playlist-controller.js";
import { createSettingsSearchAudioController } from "../controllers/settings-search-audio-controller.js";
import { resetPlaylistLastTandaState,resetPlaylistToggleState } from "../modules/playlist-view.js";
import { resolveOutputModeValue } from "../modules/settings-view.js";
import type { RendererStartupDependencies } from "./startup-dependencies.js";

export const composeStartupSettings = (deps: Pick<RendererStartupDependencies,
  | "elements"
  | "PLAYLIST_LAST_TANDA_KEY"
  | "PLAYLIST_LAST_TANDA_COUNT_KEY"
  | "PLAYLIST_PERFORMANCE_STOP_KEY"
  | "CORTINA_SET_KEY"
  | "CORTINA_DURATION_KEY"
  | "DISPLAY_BACKGROUND_INTERVAL_KEY"
  | "DISPLAY_AV_LAG_KEY"
  | "DISPLAY_USE_IMAGES_KEY"
  | "DISPLAY_IMAGE_DIM_KEY"
  | "DISPLAY_FONT_SCALE_KEY"
  | "DISPLAY_AUTO_FIT_TEXT_KEY"
  | "DISPLAY_CORTINA_FONT_SCALE_KEY"
  | "DISPLAY_EDGE_PADDING_KEY"
  | "PLAYLIST_END_TIME_KEY"
  | "PLAYLIST_ARTIST_REPEAT_GAP_MIN_KEY"
  | "getPlaylistLastTandaCount"
  | "getCortinaSet"
  | "getCortinaDuration"
  | "getDisplayBackgroundIntervalSec"
  | "getDisplayLagSeconds"
  | "getDisplayUseBackgroundImages"
  | "getDisplayImageDimOpacity"
  | "getDisplayFontScale"
  | "getDisplayAutoFitText"
  | "getDisplayCortinaFontScale"
  | "getDisplayEdgePaddingVmin"
  | "getPlaylistStartTimeInput"
  | "getPlaylistEndTimeInput"
  | "getPlaylistArtistRepeatGapMinutes"
  | "syncMarkedLastTandaRemainingCount"
  | "renderPlaylist"
  | "updateExternalDisplay"
  | "displayLagScheduler"
  | "lastDisplayPayloadSignature"
  | "clearCalibrationFlashTimers"
  | "cortinaQueue"
  | "lastCortinaId"
  | "cortinaTracksBySet"
  | "prefetchedCortinaTrackIds"
  | "cortinaOverrideByIndex"
  | "resetCortinaPlans"
  | "resetCortinaQueue"
  | "ensureCortinaPlans"
  | "playlistItems"
  | "scheduleCompressionPrefetch"
  | "cortinaPickerController"
  | "CLIPBOARD_NEW_LIMIT_KEY"
  | "SEARCH_MIN_SCORE_KEY"
  | "TANDA_SEARCH_SIZE_KEY"
  | "SEARCH_BPM_RANGE_KEY"
  | "TRIM_PADDING_KEY"
  | "CORTINA_LEVEL_PERCENT_KEY"
  | "AUDIO_DYNAMICS_ENABLED_KEY"
  | "AUDIO_DYNAMICS_LIFT_THRESHOLD_KEY"
  | "AUDIO_DYNAMICS_MAX_LIFT_KEY"
  | "AUDIO_DYNAMICS_RATIO_KEY"
  | "AUDIO_DYNAMICS_ATTACK_KEY"
  | "AUDIO_DYNAMICS_RELEASE_KEY"
  | "AUDIO_DYNAMICS_GATE_THRESHOLD_KEY"
  | "AUDIO_DYNAMICS_LIMITER_CEILING_KEY"
  | "AUDIO_DYNAMICS_LIMITER_RELEASE_KEY"
  | "AUDIO_DYNAMICS_RAMP_KEY"
  | "getDefaultTandaSize"
  | "getNewCollectionLimit"
  | "getSearchMinScore"
  | "getSearchBpmRange"
  | "getTrimPaddingSeconds"
  | "getGapBetweenTracks"
  | "getGapBeforeTanda"
  | "getGapBeforeCortina"
  | "getStopFadeSeconds"
  | "getCortinaFadeSeconds"
  | "getCortinaLevelPercent"
  | "getAudioDynamicsConfig"
  | "refreshSearch"
  | "renderClipboard"
  | "refreshNewCollectionTracks"
  | "renderTandaSearchResults"
  | "updateNowPlayingDisplay"
  | "setMainCompressionDepthPercent"
  | "syncDynamicsRuntimeForActivePlayback"
  | "normalizeTandaSearchSizeInput"
  | "getLanguage"
  | "appMode"
  | "applyTranslations"
  | "refreshBpmLanguage"
  | "clipboardCollections"
  | "t"
  | "ensureDefaultCollection"
  | "ensureNewCollection"
  | "ensureTopCollection"
  | "ensureLeastCollection"
  | "ensureAvailableCollection"
  | "saveClipboardCollections"
  | "renderClipboardCollections"
  | "renderOrchestraRegistry"
  | "renderDiagnosticsPaths"
  | "ensureDefaultStyles"
  | "loadStyles"
  | "renderAllLists"
  | "setStatus"
  | "blockPlaybackForLibraryMaintenance"
  | "setAppModeState"
  | "updateBpmPermission"
  | "attachActivePlaylistTrackToRun"
  | "setTrackEditorOpen"
  | "clearOpenTrackDraft"
  | "setCortinaModalVisible"
  | "updateTrackEditorPresentation"
  | "renderTandaDesigner"
  | "updatePlaylistControls"
  | "verifyOutputSelection"
  | "ensureAudioOutputs"
  | "orchestraRegistry"
  | "showConfirmModal"
  | "saveOrchestraRegistry"
  | "orchestraFilterText"
  | "styleFamilies"
  | "setStyleFamilies"
  | "recomputePlaylistMismatches"
>) => {
  const displayLagModalInput = deps.elements.displayLagModalInput;
  const settingsPlaylistController = createSettingsPlaylistController({
    storage: localStorage,
    elements: {
      playlistLastTandaToggle: deps.elements.playlistLastTandaToggle,
      playlistLastTandaCountInput: deps.elements.playlistLastTandaCountInput,
      playlistPerformanceStopToggle: deps.elements.playlistPerformanceStopToggle,
      playlistCortinaSetSelect: deps.elements.playlistCortinaSetSelect,
      playlistCortinaDurationInput: deps.elements.playlistCortinaDurationInput,
      displayBackgroundIntervalInput: deps.elements.displayBackgroundIntervalInput,
      displayLagInput: deps.elements.displayLagInput,
      displayLagValue: deps.elements.displayLagValue,
      displayUseImagesInput: deps.elements.displayUseImagesInput,
      displayImageDimInput: deps.elements.displayImageDimInput,
      displayBaseFontSizeInput: deps.elements.displayBaseFontSizeInput,
      displayAutoFitTextInput: deps.elements.displayAutoFitTextInput,
      displayCortinaFontSizeInput: deps.elements.displayCortinaFontSizeInput,
      displayEdgePaddingInput: deps.elements.displayEdgePaddingInput,
      playlistStartTimeInput: deps.elements.playlistStartTimeInput,
      playlistEndTimeInput: deps.elements.playlistEndTimeInput,
      playlistArtistRepeatGapInput: deps.elements.playlistArtistRepeatGapInput,
    },
    keys: {
      playlistLastTanda: deps.PLAYLIST_LAST_TANDA_KEY,
      playlistLastTandaCount: deps.PLAYLIST_LAST_TANDA_COUNT_KEY,
      playlistPerformanceStop: deps.PLAYLIST_PERFORMANCE_STOP_KEY,
      cortinaSet: deps.CORTINA_SET_KEY,
      cortinaDuration: deps.CORTINA_DURATION_KEY,
      displayBackgroundInterval: deps.DISPLAY_BACKGROUND_INTERVAL_KEY,
      displayLag: deps.DISPLAY_AV_LAG_KEY,
      displayUseImages: deps.DISPLAY_USE_IMAGES_KEY,
      displayImageDim: deps.DISPLAY_IMAGE_DIM_KEY,
      displayFontScale: deps.DISPLAY_FONT_SCALE_KEY,
      displayAutoFitText: deps.DISPLAY_AUTO_FIT_TEXT_KEY,
      displayCortinaFontScale: deps.DISPLAY_CORTINA_FONT_SCALE_KEY,
      displayEdgePadding: deps.DISPLAY_EDGE_PADDING_KEY,
      playlistStartTime: "tanda-playlist-start-time",
      playlistEndTime: deps.PLAYLIST_END_TIME_KEY,
      playlistArtistRepeatGapMinutes: deps.PLAYLIST_ARTIST_REPEAT_GAP_MIN_KEY,
    },
    readers: {
      getPlaylistLastTandaCount: deps.getPlaylistLastTandaCount,
      getCortinaSet: deps.getCortinaSet,
      getCortinaDuration: deps.getCortinaDuration,
      getDisplayBackgroundIntervalSec: deps.getDisplayBackgroundIntervalSec,
      getDisplayLagSeconds: deps.getDisplayLagSeconds,
      getDisplayUseBackgroundImages: deps.getDisplayUseBackgroundImages,
      getDisplayImageDimOpacity: deps.getDisplayImageDimOpacity,
      getDisplayFontScale: deps.getDisplayFontScale,
      getDisplayAutoFitText: deps.getDisplayAutoFitText,
      getDisplayCortinaFontScale: deps.getDisplayCortinaFontScale,
      getDisplayEdgePaddingVmin: deps.getDisplayEdgePaddingVmin,
      getPlaylistStartTimeInput: deps.getPlaylistStartTimeInput,
      getPlaylistEndTimeInput: deps.getPlaylistEndTimeInput,
      getPlaylistArtistRepeatGapMinutes: deps.getPlaylistArtistRepeatGapMinutes,
    },
    actions: {
      resetPlaylistLastTandaState: () =>
        resetPlaylistLastTandaState(localStorage, deps.PLAYLIST_LAST_TANDA_KEY),
      resetPlaylistPerformanceStopState: () =>
        resetPlaylistToggleState(localStorage, deps.PLAYLIST_PERFORMANCE_STOP_KEY),
      onPlaylistLastTandaChanged: () => {
        deps.syncMarkedLastTandaRemainingCount();
        deps.renderPlaylist();
      },
      updateExternalDisplay: deps.updateExternalDisplay,
      onDisplayLagChanged: (seconds) => {
        deps.displayLagScheduler.setDelaySeconds(seconds);
        deps.lastDisplayPayloadSignature = "";
        deps.clearCalibrationFlashTimers();
        if (displayLagModalInput) {
          displayLagModalInput.value = seconds.toFixed(3);
        }
        if (deps.elements.displayLagModalValue) {
          deps.elements.displayLagModalValue.value = seconds.toFixed(3);
          deps.elements.displayLagModalValue.textContent = seconds.toFixed(3);
        }
      },
      onCortinaSetChanged: async (next) => {
        deps.cortinaQueue = [];
        deps.lastCortinaId = null;
        deps.cortinaTracksBySet.clear();
        deps.prefetchedCortinaTrackIds.clear();
        deps.cortinaOverrideByIndex.clear();
        deps.resetCortinaPlans();
        await deps.resetCortinaQueue();
        await deps.ensureCortinaPlans(getCortinaRowIndices(deps.playlistItems));
        deps.renderPlaylist();
        deps.scheduleCompressionPrefetch();
        deps.cortinaPickerController.setSelectedSet(next);
        await deps.cortinaPickerController.renderResults();
      },
      onCortinaDurationChanged: () => {},
      onPlaylistStartTimeChanged: () => {
        deps.renderPlaylist();
      },
    },
  });
  const settingsSearchAudioController = createSettingsSearchAudioController({
    storage: localStorage,
    elements: {
      tandaSizeInput: deps.elements.tandaSizeInput,
      clipboardNewLimitInput: deps.elements.clipboardNewLimitInput,
      searchMinScoreInput: deps.elements.searchMinScoreInput,
      searchTandaSizeInput: deps.elements.searchTandaSizeInput,
      searchBpmRangeInput: deps.elements.searchBpmRangeInput,
      trimPaddingInput: deps.elements.trimPaddingInput,
      gapBetweenTracksInput: deps.elements.gapBetweenTracksInput,
      gapBeforeTandaInput: deps.elements.gapBeforeTandaInput,
      gapBeforeCortinaInput: deps.elements.gapBeforeCortinaInput,
      stopFadeInput: deps.elements.stopFadeInput,
      cortinaFadeInput: deps.elements.cortinaFadeInput,
      cortinaLevelPercentInput: deps.elements.cortinaLevelPercentInput,
      audioDynamicsEnabledInput: deps.elements.audioDynamicsEnabledInput,
      audioDynamicsLiftThresholdInput: deps.elements.audioDynamicsLiftThresholdInput,
      audioDynamicsMaxLiftInput: deps.elements.audioDynamicsMaxLiftInput,
      audioDynamicsRatioInput: deps.elements.audioDynamicsRatioInput,
      audioDynamicsAttackInput: deps.elements.audioDynamicsAttackInput,
      audioDynamicsReleaseInput: deps.elements.audioDynamicsReleaseInput,
      audioDynamicsGateThresholdInput: deps.elements.audioDynamicsGateThresholdInput,
      audioDynamicsLimiterCeilingInput: deps.elements.audioDynamicsLimiterCeilingInput,
      audioDynamicsLimiterReleaseInput: deps.elements.audioDynamicsLimiterReleaseInput,
      audioDynamicsRampInput: deps.elements.audioDynamicsRampInput,
    },
    keys: {
      tandaDefaultSize: "tanda-default-size",
      clipboardNewLimit: deps.CLIPBOARD_NEW_LIMIT_KEY,
      searchMinScore: deps.SEARCH_MIN_SCORE_KEY,
      tandaSearchSize: deps.TANDA_SEARCH_SIZE_KEY,
      searchBpmRange: deps.SEARCH_BPM_RANGE_KEY,
      trimPadding: deps.TRIM_PADDING_KEY,
      gapBetweenTracks: "tanda-gap-between-tracks",
      gapBeforeTanda: "tanda-gap-before-tanda",
      gapBeforeCortina: "tanda-gap-before-cortina",
      stopFade: "tanda-track-stop-fade",
      cortinaFade: "tanda-stop-fade",
      cortinaLevelPercent: deps.CORTINA_LEVEL_PERCENT_KEY,
      dynamicsEnabled: deps.AUDIO_DYNAMICS_ENABLED_KEY,
      dynamicsLiftThreshold: deps.AUDIO_DYNAMICS_LIFT_THRESHOLD_KEY,
      dynamicsMaxLift: deps.AUDIO_DYNAMICS_MAX_LIFT_KEY,
      dynamicsRatio: deps.AUDIO_DYNAMICS_RATIO_KEY,
      dynamicsAttack: deps.AUDIO_DYNAMICS_ATTACK_KEY,
      dynamicsRelease: deps.AUDIO_DYNAMICS_RELEASE_KEY,
      dynamicsGateThreshold: deps.AUDIO_DYNAMICS_GATE_THRESHOLD_KEY,
      dynamicsLimiterCeiling: deps.AUDIO_DYNAMICS_LIMITER_CEILING_KEY,
      dynamicsLimiterRelease: deps.AUDIO_DYNAMICS_LIMITER_RELEASE_KEY,
      dynamicsRamp: deps.AUDIO_DYNAMICS_RAMP_KEY,
    },
    readers: {
      getDefaultTandaSize: deps.getDefaultTandaSize,
      getNewCollectionLimit: deps.getNewCollectionLimit,
      getSearchMinScore: deps.getSearchMinScore,
      getSearchBpmRange: deps.getSearchBpmRange,
      getTrimPaddingSeconds: deps.getTrimPaddingSeconds,
      getGapBetweenTracks: deps.getGapBetweenTracks,
      getGapBeforeTanda: deps.getGapBeforeTanda,
      getGapBeforeCortina: deps.getGapBeforeCortina,
      getStopFadeSeconds: deps.getStopFadeSeconds,
      getCortinaFadeSeconds: deps.getCortinaFadeSeconds,
      getCortinaLevelPercent: deps.getCortinaLevelPercent,
      getAudioDynamicsConfig: deps.getAudioDynamicsConfig,
    },
    actions: {
      refreshSearch: () => {
        void deps.refreshSearch();
      },
      renderClipboard: () => deps.renderClipboard(),
      refreshNewCollectionTracks: () => deps.refreshNewCollectionTracks(),
      renderTandaSearchResults: deps.renderTandaSearchResults,
      renderPlaylist: deps.renderPlaylist,
      updateNowPlayingDisplay: deps.updateNowPlayingDisplay,
      setMainCompressionDepthPercent: deps.setMainCompressionDepthPercent,
      scheduleCompressionPrefetch: deps.scheduleCompressionPrefetch,
      syncDynamicsRuntimeForActivePlayback: deps.syncDynamicsRuntimeForActivePlayback,
      normalizeTandaSearchSizeInput: deps.normalizeTandaSearchSizeInput,
    },
  });
  const settingsGeneralController = createSettingsGeneralController({
    storage: localStorage,
    elements: {
      languageSelect: deps.elements.languageSelect,
      modeSelect: deps.elements.modeSelect,
      mainOutputSelect: deps.elements.mainOutputSelect,
      headphoneOutputSelect: deps.elements.headphoneOutputSelect,
    },
    keys: {
      language: "tanda-language",
      mode: "tanda-mode",
      headphoneOutput: "tanda-headphone-output",
      headphoneOutputLabel: "tanda-headphone-output-label",
      headphoneOutputGroup: "tanda-headphone-output-group",
    },
    readers: {
      getLanguage: deps.getLanguage,
      getAppMode: () => deps.appMode,
      getMainOutputValue: () => deps.elements.mainOutputSelect?.value ?? null,
    },
    actions: {
      applyLanguageChange: async (language) => {
        deps.applyTranslations();
        deps.refreshBpmLanguage();
        const review = deps.clipboardCollections.find(collection=>collection.id===CLIPBOARD_STYLE_REVIEW_ID);
        if(review) review.name=deps.t("styleEngineReview");
        deps.ensureDefaultCollection();
        deps.ensureNewCollection();
        deps.ensureTopCollection();
        deps.ensureLeastCollection();
        deps.ensureAvailableCollection();
        deps.saveClipboardCollections();
        deps.renderClipboardCollections();
        deps.renderOrchestraRegistry();
        await deps.renderDiagnosticsPaths();
        await deps.ensureDefaultStyles("language");
        await deps.loadStyles();
        deps.renderAllLists();
        deps.updateExternalDisplay();
        deps.setStatus(deps.t("statusLanguageSet", { language }));
      },
      applyModeChange: (nextMode, previousMode) => {
        const next = resolveOutputModeValue(nextMode);
        if (next === "live" && deps.blockPlaybackForLibraryMaintenance()) {
          if (deps.elements.modeSelect) deps.elements.modeSelect.value = previousMode;
          localStorage.setItem("tanda-mode", previousMode);
          return;
        }
        deps.setAppModeState(next);
        deps.updateBpmPermission();
        document.body.classList.toggle("mode-live", deps.appMode === "live");
        if (previousMode !== "live" && deps.appMode === "live") {
          deps.attachActivePlaylistTrackToRun();
        }
        if (deps.appMode === "edit") {
          deps.setTrackEditorOpen(false);
          deps.clearOpenTrackDraft();
          deps.setCortinaModalVisible(false);
        }
        deps.updateTrackEditorPresentation();
        deps.renderPlaylist();
        deps.renderTandaDesigner();
        deps.updatePlaylistControls();
      },
      verifyOutputSelection: deps.verifyOutputSelection,
      ensureAudioOutputs: deps.ensureAudioOutputs,
      renderAllLists: deps.renderAllLists,
    },
  });
  const settingsCatalogController = createSettingsCatalogController({
    elements: {
      orchestraAddBtn: deps.elements.orchestraAddBtn,
      orchestraResetBtn: deps.elements.orchestraResetBtn,
      orchestraSaveBtn: deps.elements.orchestraSaveBtn,
      orchestraFilterInput: deps.elements.orchestraFilterInput,
      styleFamilyAddBtn: deps.elements.styleFamilyAddBtn,
      styleFamilyCodeInput: deps.elements.styleFamilyCodeInput,
      styleFamilyBaseInput: deps.elements.styleFamilyBaseInput,
      styleFamilyVariantsInput: deps.elements.styleFamilyVariantsInput,
    },
    actions: {
      addOrchestraEntry: () => {
        deps.orchestraRegistry.push(
          normalizeRegistryEntry({
            canonical: "",
            aliases: [],
            related: [],
          }),
        );
        deps.renderOrchestraRegistry();
      },
      resetOrchestraRegistry: async () => {
        const confirmed = await deps.showConfirmModal(deps.t("confirmOrchestraRegistryReset"));
        if (!confirmed) {
          return;
        }
        deps.orchestraRegistry = convertSeedToRegistry(ORCHESTRA_SEED_DATA);
        deps.saveOrchestraRegistry();
        deps.renderOrchestraRegistry();
        deps.setStatus(deps.t("statusOrchestraRegistryReset"));
      },
      saveOrchestraRegistry: () => {
        const hasInvalid = deps.orchestraRegistry.some((entry) => !entry.canonical.trim());
        if (hasInvalid) {
          deps.setStatus(deps.t("statusOrchestraRegistryInvalid"));
          return;
        }
        deps.orchestraRegistry = deps.orchestraRegistry.map((entry) =>
          normalizeRegistryEntry(entry),
        );
        deps.saveOrchestraRegistry();
        deps.renderOrchestraRegistry();
        deps.setStatus(deps.t("statusOrchestraRegistrySaved"));
      },
      setOrchestraFilter: (value) => {
        deps.orchestraFilterText = value;
        deps.renderOrchestraRegistry();
      },
      addStyleFamily: async () => {
        const code = deps.elements.styleFamilyCodeInput?.value?.trim().toUpperCase() ?? "";
        const base = deps.elements.styleFamilyBaseInput?.value?.trim() ?? "";
        const variants = (deps.elements.styleFamilyVariantsInput?.value ?? "")
          .split(/[;,/]+/)
          .map((value) => value.trim())
          .filter(Boolean);
        if (!code || !base) {
          return false;
        }
        const next = deps.styleFamilies.filter((family) => family.code !== code);
        next.push({ code, base, variants });
        await deps.setStyleFamilies(next);
        if (deps.elements.styleFamilyCodeInput) {
          deps.elements.styleFamilyCodeInput.value = "";
        }
        if (deps.elements.styleFamilyBaseInput) {
          deps.elements.styleFamilyBaseInput.value = "";
        }
        if (deps.elements.styleFamilyVariantsInput) {
          deps.elements.styleFamilyVariantsInput.value = "";
        }
        deps.recomputePlaylistMismatches();
        deps.renderPlaylist();
        deps.updateExternalDisplay();
        deps.setStatus(deps.t("statusStyleAdded", { style: base }));
        return true;
      },
    },
  });
  return { settingsPlaylistController, settingsSearchAudioController, settingsGeneralController, settingsCatalogController };
};
