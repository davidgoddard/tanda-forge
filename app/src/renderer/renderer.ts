import type { PlaylistPlaybackState,PlaybackState,OutputChannel,AudioDynamicsConfig,CortinaDisplayPhase } from "./playback-types.js";
import type { PlayOptions } from "./controllers/channel-playback-controller.js";
import { createTandaPresentation } from "./modules/tanda-presentation.js";
import { createPlaylistTandaEdits } from "./controllers/playlist-tanda-edits.js";
import { createPlaylistTrackEdits } from "./controllers/playlist-track-edits.js";
import { createAudioDeviceSettings } from "./controllers/audio-device-settings.js";
import { createPlaylistDuplicateNavigation } from "./controllers/playlist-duplicate-navigation.js";
import { createCortinaPlanController } from "./controllers/cortina-plan-controller.js";
import { createRendererRowMenus } from "./controllers/renderer-row-menus.js";
import { createPlaylistTimelineController } from "./controllers/playlist-timeline-controller.js";
import { createLibraryDropController } from "./controllers/library-drop-controller.js";
import { createPlaylistPersistenceController } from "./controllers/playlist-persistence-controller.js";
import { createAudioOutputRouting } from "./controllers/audio-output-routing.js";
import { createNowPlayingDisplayController } from "./controllers/now-playing-display-controller.js";
import { createRendererStartup } from "./controllers/renderer-startup.js";
import { createStylesCatalogController } from "./controllers/styles-catalog-controller.js";
import { createLibrarySetupController } from "./controllers/library-setup-controller.js";
import { createTandaEditActions } from "./controllers/tanda-edit-actions.js";
import { createChannelPlaybackController } from "./controllers/channel-playback-controller.js";
import { createPlaylistPlaybackSequence } from "./controllers/playlist-playback-sequence.js";
import { createClipboardContentController } from "./controllers/clipboard-content-controller.js";
import { createPlaylistViewController } from "./controllers/playlist-view-controller.js";
import { createTrackResultsView } from "./controllers/track-results-view.js";
import { createTandaResultsView } from "./controllers/tanda-results-view.js";
import { createTandaDesignerView } from "./controllers/tanda-designer-view.js";
import {
ensureAudioDspRuntime,
releaseAudioDspRuntime,
setAudioLevel,
getAudioLevel,sampleRuntimeRms,type AudioDspRuntime
} from "./modules/web-audio-runtime.js";
import { runDesignerGeneration } from "./controllers/tanda-designer-generation.js";
import { createTandaCandidateSelector } from "./controllers/tanda-candidate-selector.js";
import { resolveSearchResultTanda } from "../shared/tanda-search-resolution.js";
import { createStyleSettingsController } from "./controllers/style-settings-controller.js";
import { createStatisticsController } from "./controllers/statistics-controller.js";
import { createDiagnosticsTrackReview } from "./controllers/diagnostics-track-review-controller.js";
import { createAudioSimilarityController } from "./controllers/audio-similarity-controller.js";
import { createCortinaPickerController } from "./controllers/cortina-picker-controller.js";
import { createOrchestraRegistryController } from "./controllers/orchestra-registry-controller.js";
import {
CLIPBOARD_AVAILABLE_ID,
CLIPBOARD_LEAST_ID,
CLIPBOARD_NEW_ID,
CLIPBOARD_STYLE_REVIEW_ID,
CLIPBOARD_TOP_ID,
CLIPBOARD_UNSTYLED_ID,
READ_ONLY_CLIPBOARD_COLLECTION_IDS,
createClipboardCollectionsController,
ensureClipboardCollection,
isPinnedClipboardCollection,
isReadOnlyClipboardCollection,
} from "./controllers/clipboard-collections-controller.js";

import { queryRendererElements } from "./modules/renderer-elements.js";
import { resetModalCardPosition } from "./modules/modal-drag.js";
import { createConfirmationDialog } from "./modules/confirmation-dialog.js";
import { createChoiceDialogs } from "./modules/choice-dialogs.js";
import { createClearDialogs } from "./modules/clear-dialogs.js";
import { createBpmController } from "./controllers/bpm-controller.js";
import { initializeTrackEditorActions } from "./controllers/track-editor-actions.js";
import { buildEnergyColourNeighbourhood, energyColour } from "./modules/playlist-energy-bar.js";
import { normalizeRatingFilter,type RatingFilter } from "../shared/rating-filter.js";
import {
normalizeStyleName,
normalizeTrackTitleForMatching,
summarizeArtistName,
summarizeTrackArtist,
displayArtistName
} from "../shared/tanda-utils.js";
import { applySearchSortDefaults } from "../shared/search-sort.js";
import { createAutofillStylePoolResolver } from "../shared/playlist-auto-generation.js";

import type {
ClipboardCollection,
PlaylistItem,
TandaDraft,
} from "./domain.js";
import {
buildTrackSimilarityQuery,
buildTrackSearchQuery,
dedupeQueryTokens,
} from "../shared/search-query.js";
import {
buildTandaSearchQuery,
resolveTrackSearchStyles,
resolveTandaSearchStyles,
} from "../shared/tanda-search.js";
import {
formatSequenceInput,formatSequenceRule,
getSequenceRule,
ANY_STYLE_CODE,getSequenceAlternativeStyles,matchesSequenceStyle,parseSequence,validateTandaForRule,
type SequenceEntry,
type StyleMap
} from "../shared/playlist-sequence.js";
import { composeStyleLabel,parseStyleFamilies,splitStyleLabel,styleFamilyMapFromFamilies,type StyleFamily } from "../shared/style-families.js";
import { parseLegacyStyleMappingState,type LegacyStyleMappingState } from "../shared/legacy-style-mappings.js";
import {
getDefaultSlotSize,
getDefaultStylesForRule,
} from "../shared/playlist-defaults.js";
import type { DisplayUpdatePayload,LibraryRoot,SystemBackupStatus } from "../shared/types.js";
import { createDisplayLagScheduler } from "./modules/display-lag.js";
import {
isPlaylistIndexLockedDuringLive,
isPlaylistTandaSlotLockedDuringLive,
shouldShowDisplayNextTanda
} from "../shared/playlist-live.js";
import {
parseClockMinutes,
} from "../shared/playlist-window.js";
import { resolveCollectionForClipboardWrite } from "../shared/clipboard-target.js";
import { resolveWaveformSeekTargetSeconds } from "../shared/now-playing.js";
import {
isCompressionControlLockedForPrep,shouldUseCompressionSource
} from "../shared/audio-compression.js";
import { resolveCompressionSliderUiState } from "../shared/compression-ui.js";
import {
gainDbToLinear
} from "../shared/audio-normalization.js";
import { clampNumber,computeDynamicsFrame,computeParallelMixGains,resolveWetCompensation,computeTrackLevelerFrame,depthPercentToMix,dbToLinear,linearToDb,smoothToward } from "../shared/audio-dynamics.js";
import { requiresPlaybackTranscode } from "../shared/audio-playback-source.js";
import {
type AudioOutputDevice
} from "../shared/audio-outputs.js";
import {
clampLastTandaOffset,resolveClickStartTransitionFadeMs,resolveLastTandaRemainingCount,shouldRouteTToOpenPlaylistTanda,shouldPreservePausedPerformanceResumeOnStop,shouldSkipClickStartGap,shouldStartPlaylistFromClick,
shouldStopAfterMarkedLastTanda,
shouldTreatClickStartAsIdle
} from "../shared/playlist-flow.js";
import { computeAutoClearRemainingMs } from "../shared/playlist-filter.js";

import { cloneTanda,finalizeTandaOwnership,isTandaEmpty,resolveTandaEditorHost } from "./modules/tanda-draft-ownership.js";
import {
getUnassignedCortinaRowIndices
} from "../shared/cortina-plan.js";
import {
SUPPORTED_LANGUAGES,
translate,
translations,
type LanguageKey,
} from "./i18n.js";
import { resolveTrackEditorPathLines } from "./track-editor-path.js";
import { setSearchUiState as setSearchUiStateView } from "./modules/search-view.js";
import {
buildTrackLabel as buildTrackLabelView,
getDisplayBoardPlayingState as getDisplayBoardPlayingStateView,
getNowPlayingState as getNowPlayingStateView,
} from "./modules/playback-view.js";
import { createWaveformController } from "./modules/waveform-view.js";
import {
resolveCurrentProgressText,
resolveLastTandaCountdownText,
resolveNextTandaLabel,
resolveNextTandaStyle,
resolveTandaDisplayStyle,
} from "./modules/display-view.js";
import { createSearchController } from "./controllers/search-controller.js";
import { createSettingsDiagnosticsController,initializeDiagnosticsActions } from "./controllers/settings/settings-diagnostics-controller.js";
import { hydrateSettingsDiagnostics } from "./controllers/settings/diagnostics-hydration.js";
import { createSearchRequestLifecycle } from "./controllers/search-request-lifecycle.js";
import { showPanelTab } from "./controllers/panel-interactions-controller.js";
import { createPlaybackCompressionController } from "./controllers/playback-compression-controller.js";
import { createPlaylistRuntimeController } from "./controllers/playlist-runtime-controller.js";
import { createTrackEditorDraftController } from "./controllers/track-editor-draft-controller.js";
import {
buildClipboardTandaFilterText
} from "./modules/clipboard-view.js";
import {
resolvePlaylistWindowMs
} from "./modules/playlist-view.js";
import {
activateSettingsTab
} from "./modules/settings-view.js";
import {
type LibraryWorkflowReadiness,
type LibraryWorkflowStepKey
} from "./modules/library-workflow.js";

import {
createRendererUiStore,
type SearchState,
type OutputMode,
type RightPanelTab,
type SearchTab,
} from "./state/renderer-ui-store.js";

const startupFlowPhaseItems = Array.from(
  document.querySelectorAll<HTMLElement>("#startup-flow-phases .startup-flow-phase"),
);

const rendererElements = queryRendererElements();
const {
  statusEl,
  addMusicBtn,
  copyMusicRootsBtn,
  relocateMusicRootsBtn,
  rootRelocationProgress,
  rootRelocationProgressLabel,
  rootRelocationProgressBar,
  rootRelocationProgressPath,
  addCortinaBtn,
  addBackgroundsBtn,
  scanMusicBtn,
  scanCortinasBtn,
  refreshStoredMetadataBtn,
  refreshStoredMetadataResult,
  startupFlowBtn,
  startupFlowResult,
  startupFlowPhaseDetail,
  startupFlowProgressLabel,
  startupFlowEta,
  startupFlowProgressEl,
  precomputeCompressedBtn,
  verifyCachedFilesBtn,
  clearCachedFilesBtn,
  cacheVerifyResult,
  precomputeCompressedResult,
  precomputeProgressElSettings,
  precomputeProgressLabelSettings,
  openDiagnosticsPrecompute,
  precomputeCompressedShortcutBtn,
  derivedCachesSection,
  errorList,
  diagnosticsPathsEl,
  diagnosticsFfmpegToolsPickBtn,
  diagnosticsFfmpegToolsClearBtn,
  diagnosticsFfmpegToolsResult,
  diagnosticsWaveformBtn,
  diagnosticsWaveformResult,
  diagnosticsDataReadinessEl,
  diagnosticsTrackLengthIssuesEl,
  diagnosticsPlaybackLogBtn,
  diagnosticsClearLogsBtn,
  diagnosticsPlaybackLogResult,
  diagnosticsOutputProbeBtn,
  diagnosticsOutputProbeResult,
  orchestraFilterInput,
  orchestraAddBtn,
  orchestraResetBtn,
  orchestraSaveBtn,
  orchestraListEl,
  progressEl,
  progressLabel,
  progressElSettings,
  progressLabelSettings,
  settingsPanel,
  audioSimilarityPage,
  openAudioSimilarityBtn,
  closeAudioSimilarityBtn,
  generateAudioSimilarityBtn,
  cancelAudioSimilarityBtn,
  audioSimilaritySearch,
  audioSimilarityStatus,
  audioSimilaritySummary,
  audioSimilarityGroups,
  settingsContent,
  closeSettingsBtn,
  dataLocationPathInput,
  dataLocationChooseBtn,
  legacyImportSection,
  playlistTandaEditorEl,
  legacyImportDescription,
  legacyImportButton,
  legacyImportResult,
  legacyReadinessButton,
  legacyReadinessResult,
  libraryWorkflowGuidance,
  libraryWorkflowDetail,
  libraryWorkflowEmptyDetail,
  libraryWorkflowShell,
  libraryRootsSection,
  libraryRootsDoneButton,
  styleFamiliesSection,
  legacyStyleReviewSection,
  libraryLegacyImportSection,
  libraryStartupFlowSection,
  libraryVerifySection,
  libraryScanSection,
  legacyStylesButton,
  legacyStylesResult,
  legacyStyleReviewDoneButton,
  legacyStyleTools,
  legacyStyleMappingEl,
  legacyStyleMappingBody,
  exportSystemBtn,
  importSystemBtn,
  systemTransferResult,
  systemTransferProgress,
  exportTandasBtn,
  tandaExportResult,
  clipboardClearBtn,
  clipboardFilterInput,
  rootList,
  rootBanner,
  rootBannerText,
  openSettingsBtn,
  resetDbBtn,
  undeleteTracksList,
  undeleteTracksButton,
  undeleteTracksResult,
  searchInput,
  styleOptions,
  searchTracksEl,
  searchTandasEl,
  searchTrackHeader,
  searchTandaHeader,
  searchListBody,
  searchJumpIndex,
  clipTracksEl,
  clipTandasEl,
  playlistListEl,
  playlistDuplicateFocusStatus,
  playlistDuplicateFocusClear,
  tandaListEl,
  addTandaBtn,
  generateTandaBtn,
  playlistStartBtn,
  playlistStopBtn,
  playlistClearBtn,
  playlistFilterInput,
  clipboardCollectionsTabs,
  clipboardCollectionsInclude,
  clipboardCollectionNameInput,
  clipboardCollectionAddBtn,
  clearPlayCountsBtn,
  searchDiversityBtn,
  searchDiversityModal,
  searchDiversityCloseBtn,
  searchDiversityOrchestraEl,
  searchDiversityYearEl,
  searchDiversityTempoEl,
  searchDiversityStyleEl,
  searchDiversitySummaryEl,
  searchDiversityOpportunitiesEl,
  searchDiversityStyleGapsEl,
  playlistStatsBtn,
  playlistStatsModal,
  playlistStatsCloseBtn,
  playlistStatsOrchestraEl,
  playlistStatsPurityEl,
  playlistStatsTempoTimelineEl,
  playlistStatsYearEl,
  playlistStatsTempoEl,
  clipboardNewLimitInput,
  themeToggle,
  closeAppBtn,
  fullscreenToggle,
  openDisplayBtn,
  languageSelect,
  styleFamilyCodeInput,
  styleFamilyBaseInput,
  styleFamilyVariantsInput,
  styleFamilyAddBtn,
  styleFamilyList,
  modeSelect,
  mainOutputSelect,
  headphoneOutputSelect,
  cortinaLevelPercentInput,
  audioDynamicsEnabledInput,
  audioDynamicsLiftThresholdInput,
  audioDynamicsMaxLiftInput,
  audioDynamicsRatioInput,
  audioDynamicsAttackInput,
  audioDynamicsReleaseInput,
  audioDynamicsGateThresholdInput,
  audioDynamicsLimiterCeilingInput,
  audioDynamicsLimiterReleaseInput,
  audioDynamicsRampInput,
  tandaSizeInput,
  searchTandaSizeInput,
  searchMinScoreInput,
  searchBpmRangeInput,
  trimPaddingInput,
  gapBetweenTracksInput,
  gapBeforeTandaInput,
  gapBeforeCortinaInput,
  playlistStartTimeInput,
  playlistEndTimeInput,
  stopFadeInput,
  cortinaFadeInput,
  playlistSequenceInput,
  playlistArtistRepeatGapInput,
  playlistCortinaSetSelect,
  playlistCortinaDurationInput,
  displayBackgroundIntervalInput,
  displayLagInput,
  displayLagValue,
  displayLagCalibrateBtn,
  displayLagModal,
  displayLagModalClose,
  displayLagModalInput,
  displayLagModalValue,
  displayLagToggle,
  displayLagStatus,
  displayLagFlash,
  displayUseImagesInput,
  displayImageDimInput,
  displayBaseFontSizeInput,
  displayAutoFitTextInput,
  displayCortinaFontSizeInput,
  displayEdgePaddingInput,
  playlistLastTandaToggle,
  playlistLastTandaCountInput,
  playlistPerformanceStopToggle,
  searchButton,
  alertBanner,
  openLibrarySetupMain,
  openDiagnosticsSettings,
  nowPlayingTrack,
  nowPlayingTime,
  nowPlayingSource,
  nowPlayingSection,
  nowPlayingDynamicsControl,
  nowPlayingDynamicsMixInput,
  nowPlayingDynamicsMixValue,
  waveformContainer,
  waveformImage,
  waveformPlaceholder,
  waveformProgress,
  waveformPlayhead,
  trackEditorWaveformContainer,
  trackEditorWaveformImage,
  trackEditorWaveformPlaceholder,
  trackEditorWaveformProgress,
  trackEditorWaveformPlayhead,
  cortinaControls,
  cortinaStopBtn,
  cortinaPlayBtn,
  cortinaModal,
  cortinaModalClose,
  cortinaModalSet,
  cortinaSearchInput,
  cortinaResults,
  trackEditor,
  trackEditorTitleInput,
  trackEditorArtistInput,
  trackEditorSingerInput,
  trackEditorVocalInput,
  trackEditorAlbumInput,
  trackEditorYearInput,
  trackEditorGenreInput,
  trackEditorNotesInput,
  trackEditorBpmInput,
  trackEditorTapBtn,
  trackEditorDeleteBtn,
  trackEditorCloseBtn,
  trackEditorSaveBtn,
  trackEditorResetBtn,
  trackEditorPathHint,
  trackEditorCompressedPathHint,
} = rendererElements;

let allowAppClose = false;
let releaseUpdatePromptShown = false;
const libraryWorkflowSteps = Array.from(
  document.querySelectorAll<HTMLElement>("#library-workflow .library-workflow-step"),
);
const libraryWorkflowStepToggles = Array.from(
  document.querySelectorAll<HTMLButtonElement>(
    "#library-workflow .library-workflow-step-toggle",
  ),
);
const libraryWorkflowStepMarkers = Array.from(
  document.querySelectorAll<HTMLButtonElement>(
    "#library-workflow .library-workflow-step-marker[data-step-expand]",
  ),
);
const libraryWorkflowPanels = new Map<
  LibraryWorkflowStepKey,
  HTMLDivElement | null
>([
  [
    "roots",
    document.querySelector<HTMLDivElement>("#library-workflow-panel-roots"),
  ],
  [
    "styles",
    document.querySelector<HTMLDivElement>("#library-workflow-panel-styles"),
  ],
  [
    "legacy-styles",
    document.querySelector<HTMLDivElement>("#library-workflow-panel-legacy-styles"),
  ],
  [
    "legacy-import",
    document.querySelector<HTMLDivElement>("#library-workflow-panel-legacy-import"),
  ],
  [
    "analysis",
    document.querySelector<HTMLDivElement>("#library-workflow-panel-analysis"),
  ],
  [
    "verify",
    document.querySelector<HTMLDivElement>("#library-workflow-panel-verify"),
  ],
]);

const tabButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>(".settings-tabs button"),
);
const tabPanels = Array.from(
  document.querySelectorAll<HTMLElement>(".settings-tab"),
);

let ratingFilter: RatingFilter = { mode: "any", stars: 1 };
let clipboardRenderVersion = 0;
const searchRequests = createSearchRequestLifecycle(window);
const ratingModeKeys = {
  any: "ratingFilterAny", unrated: "ratingFilterUnrated", atLeast: "ratingFilterAtLeast",
  exactly: "ratingFilterExactly", atMost: "ratingFilterAtMost",
};
const renderRatingFilter = () => {
  const summary = document.querySelector<HTMLElement>("#rating-filter-summary");
  if (summary) {
    summary.textContent = ratingFilter.mode === "any" ? t("ratingFilterLabel") : t("ratingFilterActive", {
      comparison: t(ratingModeKeys[ratingFilter.mode]),
      stars: ratingFilter.mode === "unrated" ? "" : "★".repeat(ratingFilter.stars),
    });
  }
  const mode = document.querySelector<HTMLSelectElement>("#rating-filter-mode");
  if (mode) mode.value = ratingFilter.mode;
  document.querySelector("#rating-filter-clear")?.classList.toggle("hidden", ratingFilter.mode === "any");
  const stars = document.querySelector("#rating-filter-stars");
  if (stars) {
    stars.replaceChildren();
    for (let count = 1; count <= 5; count++) {
      const button = document.createElement("button");
      button.type = "button";
      const hasStars = ratingFilter.mode !== "any" && ratingFilter.mode !== "unrated";
      button.textContent = hasStars && count <= ratingFilter.stars ? "★" : "☆";
      button.setAttribute("aria-label", t("ratingFilterStarCount", { count }));
      button.setAttribute("aria-pressed", String(ratingFilter.mode !== "any" && ratingFilter.mode !== "unrated" && count === ratingFilter.stars));
      button.addEventListener("click", () => {
        setRatingFilter({ mode: ratingFilter.mode === "any" || ratingFilter.mode === "unrated" ? "atLeast" : ratingFilter.mode, stars: count });
        // Keep the popup open for keyboard users selecting another star.
        stars.querySelectorAll<HTMLButtonElement>("button")[count - 1]?.focus();
      });
      stars.appendChild(button);
    }
  }
};
const setRatingFilter = (next: RatingFilter) => {
  ratingFilter = normalizeRatingFilter(next);
  searchRequests.nextTandaRevision();
  renderRatingFilter();
  void Promise.all([refreshSearch(), renderClipboard()]).catch(() => {
    setStatus(t("ratingFilterFailed"));
  });
};

const searchSortButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>(".search-header button[data-sort]"),
);

const clipListBody = clipTracksEl?.closest(".list-body") ?? null;
const clipPanel = clipTracksEl?.closest(".panel") ?? null;
const playlistPanel = playlistListEl?.closest(".panel") ?? null;

const panelTabButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>(".panel .tab-bar button[data-tab]"),
);

const DEFAULT_OUTPUT_ID = "default";

let headphoneAvailable = false;
let audioOutputs: AudioOutputDevice[] = [];
let audioOutputRouteCandidates = new Map<string, string[]>();

type TrackRow = import("../shared/types").TrackRow;
type TrackTandaUsage = import("../shared/types").TrackTandaUsage;
type TandaDetail = import("../shared/types").TandaDetail;
type TandaSearchRow = import("../shared/types").TandaSearchRow;

const SEARCH_PAGE_SIZE = 120;
const JUMP_PREFIXES = [
  "0-9",
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J",
  "K",
  "L",
  "M",
  "N",
  "O",
  "P",
  "Q",
  "R",
  "S",
  "T",
  "U",
  "V",
  "W",
  "X",
  "Y",
  "Z",
  "#",
];

const DEFAULT_STYLE_LANG_KEY = "tanda-default-style-lang";
const DEFAULT_STYLE_NAMES_KEY = "tanda-default-style-names";
const SEARCH_MIN_SCORE_KEY = "tanda-search-min-score";
const SEARCH_BPM_RANGE_KEY = "tanda-search-bpm-range";
const TRIM_PADDING_KEY = "tanda-trim-padding";
const PLAYLIST_STORAGE_KEY = "tanda-playlist-items";
const PLAYLIST_AUTO_CENTER_IDLE_MS = 2 * 60 * 1000;
const DEFAULT_SEARCH_MIN_SCORE = 0.19;
const DEFAULT_SEARCH_BPM_RANGE = 5;
const CORTINA_SET_KEY = "tanda-cortina-set";
const PREFERRED_DEFAULT_CORTINA_SET = "Hi energy";
const ENERGY_FEATURE_SETTING_KEY = "track-energy-enabled";
let energyFeatureEnabled = false;
const isEnergyEnabled = () => energyFeatureEnabled;
const DEFAULT_CORTINA_SET_ID = "__default__";
const CORTINA_DURATION_KEY = "tanda-cortina-duration";
const DEFAULT_CORTINA_DURATION = 27;
const DISPLAY_BACKGROUND_INTERVAL_KEY = "tanda-display-background-interval";
const DISPLAY_AV_LAG_KEY = "tanda-display-av-lag";
const DEFAULT_DISPLAY_BACKGROUND_INTERVAL_SEC = 20;
const DISPLAY_USE_IMAGES_KEY = "tanda-display-use-images";
const DISPLAY_IMAGE_DIM_KEY = "tanda-display-image-dim";
const DEFAULT_DISPLAY_IMAGE_DIM = 0.68;
const DISPLAY_FONT_SCALE_KEY = "tanda-display-font-scale";
const DEFAULT_DISPLAY_FONT_SCALE = 1;
const DISPLAY_AUTO_FIT_TEXT_KEY = "tanda-display-auto-fit-text";
const DISPLAY_CORTINA_FONT_SCALE_KEY = "tanda-display-cortina-font-scale";
const DEFAULT_DISPLAY_CORTINA_FONT_SCALE = 1.07;
const DISPLAY_EDGE_PADDING_KEY = "tanda-display-edge-padding-vmin";
const DEFAULT_DISPLAY_EDGE_PADDING_VMIN = 7;
const CORTINA_LEVEL_PERCENT_KEY = "tanda-cortina-level-percent";
const AUDIO_DYNAMICS_ENABLED_KEY = "tanda-audio-dynamics-enabled";
const AUDIO_DYNAMICS_DEPTH_KEY = "tanda-audio-dynamics-depth";
const AUDIO_DYNAMICS_LIFT_THRESHOLD_KEY = "tanda-audio-dynamics-lift-threshold";
const AUDIO_DYNAMICS_MAX_LIFT_KEY = "tanda-audio-dynamics-max-lift";
const AUDIO_DYNAMICS_RATIO_KEY = "tanda-audio-dynamics-ratio";
const AUDIO_DYNAMICS_ATTACK_KEY = "tanda-audio-dynamics-attack";
const AUDIO_DYNAMICS_RELEASE_KEY = "tanda-audio-dynamics-release";
const AUDIO_DYNAMICS_GATE_THRESHOLD_KEY = "tanda-audio-dynamics-gate-threshold";
const AUDIO_DYNAMICS_LIMITER_CEILING_KEY = "tanda-audio-dynamics-limiter-ceiling";
const AUDIO_DYNAMICS_LIMITER_RELEASE_KEY = "tanda-audio-dynamics-limiter-release";
const AUDIO_DYNAMICS_RAMP_KEY = "tanda-audio-dynamics-ramp";
const DEFAULT_AUDIO_DYNAMICS_ENABLED = true;
const DEFAULT_AUDIO_DYNAMICS_DEPTH = 0;
const DEFAULT_AUDIO_DYNAMICS_LIFT_THRESHOLD = -60;
const DEFAULT_AUDIO_DYNAMICS_MAX_LIFT = 15;
const DEFAULT_AUDIO_DYNAMICS_RATIO = 5;
const DEFAULT_AUDIO_DYNAMICS_ATTACK = 35;
const DEFAULT_AUDIO_DYNAMICS_RELEASE = 3000;
const DEFAULT_AUDIO_DYNAMICS_GATE_THRESHOLD = -65;
const DEFAULT_AUDIO_DYNAMICS_LIMITER_CEILING = -1;
const DEFAULT_AUDIO_DYNAMICS_LIMITER_RELEASE = 260;
const DEFAULT_AUDIO_DYNAMICS_RAMP = 800;
const DEFAULT_CORTINA_LEVEL_PERCENT = 100;
const PLAYLIST_LAST_TANDA_KEY = "tanda-playlist-current-last";
const PLAYLIST_LAST_TANDA_COUNT_KEY = "tanda-playlist-current-last-count";
const PLAYLIST_PERFORMANCE_STOP_KEY = "tanda-playlist-performance-stop";
const PLAYLIST_END_TIME_KEY = "tanda-playlist-end-time";
const DEFAULT_PLAYLIST_LAST_TANDA_COUNT = 1;
const DEFAULT_PLAYLIST_END_TIME = "17:30";

const initialSearchState: SearchState<TrackRow> = {
  items: [],
  total: 0,
  offsetStart: 0,
  sortBy: "title",
  sortDir: "asc",
  isLoading: false,
  sortMode: "auto",
  lastQuery: "",
};
let searchController: ReturnType<typeof createSearchController<TrackRow>> | null = null;
let settingsDiagnosticsController:
  | ReturnType<typeof createSettingsDiagnosticsController>
  | null = null;
const applySearchUiState = (state: "idle" | "loading", token?: number, count?: number) =>
  setSearchUiStateView({
    searchListBody,
    searchTracksEl,
    state,
    token,
    count,
  });
applySearchUiState("idle", 0, 0);
let clipboardTracks: TrackRow[] = [];
let playlistItems: (PlaylistItem | null)[] = [null];
let playlistTargetIndex: number | null = null;
let playlistTargetTandaId: string | null = null;
let playlistTrackTargetIndex: number | null = null;
let playlistTrackTargetTrackId: string | null = null;
let playlistAutofillInProgress = false;
let lastUserInteractionAt = Date.now();
let cortinaSets: string[] = [];
const cortinaTracksBySet = new Map<string, TrackRow[]>();
let cortinaQueue: TrackRow[] = [];
let cortinaPreviewQueue: TrackRow[] = [];
let cortinaPreviewSet: string | null = null;
const cortinaPlannedByIndex = new Map<number, TrackRow>();
let lastCortinaId: string | null = null;
let cortinaPlaying = false;
let cortinaAllowFull = false;
let cortinaStopRequested = false;
const manualCortinaFadeEnds = new WeakMap<HTMLAudioElement, number>();
let cortinaStopPromise: Promise<void> | null = null;
let cortinaAutoStopRevision = 0;
let cortinaActiveIndex: number | null = null;
let cortinaOverrideTrack: TrackRow | null = null;
const cortinaOverrideByIndex = new Map<number, TrackRow[]>();
let cortinaActivePosition = 0;
let cortinaSetsLoaded = false;
let cortinaDisplayPhase: CortinaDisplayPhase = "none";
let isMarkedLastFinalCortinaActive = false;
let isPerformanceStopFinalCortinaActive = false;
let isPausedForPerformanceStop = false;
let lastPausedPerformanceStopCortinaLabel: string | null = null;
let holdCortinaDisplayWhenIdle = false;
let holdPerformanceStopDisplayBlankWhenIdle = false;
let markedLastTandaRemainingCount: number | null = null;
let lastDisplayPayloadSignature = "";
const waveformWidgets = [
  {
    container: waveformContainer,
    image: waveformImage,
    placeholder: waveformPlaceholder,
    progress: waveformProgress,
    playhead: waveformPlayhead,
  },
  {
    container: trackEditorWaveformContainer,
    image: trackEditorWaveformImage,
    placeholder: trackEditorWaveformPlaceholder,
    progress: trackEditorWaveformProgress,
    playhead: trackEditorWaveformPlayhead,
  },
];

const updateE2eRuntimeSnapshot = () => {
  const mainActive = playback.main.active;
  (
    window as Window & {
      __e2eRuntimeSnapshot?: {
        pausedForPerformanceStop: boolean;
        performanceStopCortinaLabel: string;
        playlistStatus: "idle" | "paused" | "playing";
        playlistStartDisabled: boolean;
        playlistStopDisabled: boolean;
        mainSourcePath: string;
        mainCurrentTime: number;
        mainPaused: boolean;
        mainEnded: boolean;
        mainIsCortinaPlayback: boolean;
        mainVolume: number;
        nowPlayingTrack: string;
        cortinaAllowFull: boolean;
        cortinaPlaying: boolean;
        configuredCortinaDuration: number;
        configuredStopFade: number;
        configuredCortinaFade: number;
      };
    }
  ).__e2eRuntimeSnapshot = {
    pausedForPerformanceStop: isPausedForPerformanceStop,
    performanceStopCortinaLabel: lastPausedPerformanceStopCortinaLabel ?? "",
    playlistStatus: playlistPlayback.status,
    playlistStartDisabled: Boolean(playlistStartBtn?.disabled),
    playlistStopDisabled: Boolean(playlistStopBtn?.disabled),
    mainSourcePath: playback.main.activeSourcePath ?? "",
    mainCurrentTime: mainActive?.currentTime ?? 0,
    mainPaused: mainActive?.paused ?? true,
    mainEnded: mainActive?.ended ?? false,
    mainIsCortinaPlayback: Boolean(playback.main.isCortinaPlayback),
    mainVolume: mainActive ? getAudioLevel(mainActive) : 0,
    nowPlayingTrack: nowPlayingTrack?.textContent?.trim().toLowerCase() ?? "",
    cortinaAllowFull,
    cortinaPlaying,
    configuredCortinaDuration: getCortinaDuration(),
    configuredStopFade: getStopFadeSeconds(),
    configuredCortinaFade: getCortinaFadeSeconds(),
  };
};
const pulsePlaylistIndices = new Set<number>();
const pulseCortinaIndices = new Set<number>();
const pulseClipboardTrackIds = new Set<string>();
const pulseClipboardTandaIds = new Set<string>();
let legacyImportRootPath: string | null = null;
let libraryWorkflowRoots: LibraryRoot[] = [];
let libraryWorkflowLegacyStylesReviewed = false;
let libraryWorkflowLegacyImported = false;
let libraryWorkflowAnalysisCompleted = false;
let libraryWorkflowReadiness: LibraryWorkflowReadiness = "idle";
let tandaEditorReturnTab: RightPanelTab | null = null;

let selectedClipboardTrackId: string | null = null;
let selectedClipboardTandaId: string | null = null;
let selectedStyles: string[] = [];
let availableStyles: string[] = [];
let styleDefinitions: Array<{ name: string; aliases: string[] }> = [];
let styleFamilies: StyleFamily[] = [];
let familyStyleIndex = new Map<string, string[]>();
let legacyStyleMappings: LegacyStyleMappingState = {};
let legacyStyleRows: Array<{
  value: string;
  normalized: string;
  count: number;
  mappedTo: string;
}> = [];
let styleVariantMenuEl: HTMLDivElement | null = null;
let collectionTargetMenuEl: HTMLDivElement | null = null;

const CLIPBOARD_COLLECTIONS_KEY = "tanda-clipboard-collections";
const CLIPBOARD_COLLECTIONS_DB_KEY = "clipboard.collections.v1";
const CLIPBOARD_ACTIVE_KEY = "tanda-clipboard-active";
const CLIPBOARD_INCLUDE_KEY = "tanda-clipboard-include";
const CLIPBOARD_NEW_LIMIT_KEY = "tanda-clipboard-new-limit";
const DEFAULT_NEW_LIMIT = 100;
const SMART_COLLECTION_LIMIT = 100;
const PLAY_COUNTS_KEY = "tanda-play-counts";
const PLAYLIST_ARTIST_REPEAT_GAP_MIN_KEY = "tanda-playlist-artist-repeat-gap-min";
const DEFAULT_PLAYLIST_ARTIST_REPEAT_GAP_MIN = 30;
const STYLE_FAMILIES_KEY = "tanda-style-families";
const LEGACY_STYLE_MAPPINGS_KEY = "tanda-legacy-style-mappings-v1";
const STYLE_VARIANT_LONG_PRESS_MS = 1000;
const ORCHESTRA_REGISTRY_KEY = "tanda-orchestra-registry-v1";
const CORTINA_ANY_ID = "__any__";
const TANDA_SEARCH_SIZE_KEY = "tanda-search-size";

legacyStyleMappings = parseLegacyStyleMappingState(
  localStorage.getItem(LEGACY_STYLE_MAPPINGS_KEY),
);

let clipboardCollections: ClipboardCollection[] = [];
let activeClipboardCollectionId: string | null = null;
let includedClipboardCollectionIds: string[] = [];
type PlayCounts = {
  tracks: Record<string, number>;
  tandas: Record<string, number>;
};
let playCounts: PlayCounts = { tracks: {}, tandas: {} };
let allTracksForSmartCollections: TrackRow[] | null = null;
let allTandasForSmartCollections: TandaDraft[] | null = null;
let unstyledTrackIds: string[] = [];
let styleReviewTrackIds: string[] = [];

let tandaDrafts: TandaDraft[] = [];
const tandaCache = new Map<string, TandaDraft>();
const persistedTandaIds = new Set<string>();
let selectedTandaId: string | null = null;
let clipboardTandas: TandaDraft[] = [];
let tandaSearchResults: TandaSearchRow[] = [];
searchInput?.addEventListener("input", () => {
  exactTrackTandaSearch = null;
  activeEnergySearch = null;
});
searchInput?.addEventListener("search", () => {
  if (!searchInput.value) activeEnergySearch = null;
});
let activeEnergySearch: {
  kineticEnergyMin: number;
  kineticEnergyMax: number;
  expressiveEnergyMin: number;
  expressiveEnergyMax: number;
  kineticEnergyTarget: number;
  expressiveEnergyTarget: number;
} | null = null;
let exactTrackTandaSearch: {
  query: string;
  tracks: TrackRow[];
  tandas: TandaSearchRow[];
} | null = null;

let playlistFilterOrchestra: string | null = null;
let playlistFilterTandaIds: Set<string> | null = null;
let playlistFilterClearTimer: number | undefined;
const PLAYLIST_FILTER_AUTO_CLEAR_MS = 30_000;
let lastRenderedPlaylistHasFilter = false;
let centerPlaylistTargetOnNextRender = false;
const rendererUiStore = createRendererUiStore({
  appMode: "prep",
  activeRightTab: "playlist-tab",
  activeSearchTab: "search-tracks",
  playlistFilterText: "",
  clipboardFilterText: "",
  search: initialSearchState,
});

const setAppModeState = (mode: OutputMode) => {
  rendererUiStore.dispatch({ type: "set_app_mode", appMode: mode });
};

const setActiveRightTabState = (tab: RightPanelTab) => {
  rendererUiStore.dispatch({ type: "set_right_tab", tab });
};

const setActiveSearchTabState = (tab: SearchTab) => {
  rendererUiStore.dispatch({ type: "set_search_tab", tab });
};

const setPlaylistFilterTextState = (value: string) => {
  rendererUiStore.dispatch({ type: "set_playlist_filter", value });
};

const setClipboardFilterTextState = (value: string) => {
  rendererUiStore.dispatch({ type: "set_clipboard_filter", value });
};

const setSearchState = (next: SearchState<TrackRow>) => {
  rendererUiStore.dispatch({ type: "set_search", search: next });
};

const patchSearchState = (patch: Partial<SearchState<TrackRow>>) => {
  rendererUiStore.dispatch({ type: "patch_search", patch });
};

const playback: Record<OutputChannel, PlaybackState> = {
  main: {},
  headphone: {},
};
const playRequestVersion: Record<OutputChannel, number> = {
  main: 0,
  headphone: 0,
};
const lastAppliedGainDbByChannel: Record<OutputChannel, number | null> = {
  main: null,
  headphone: null,
};
const compressedSourceCache = new Map<string, string>();
const compressedSourceRequests = new Map<string, Promise<string | null>>();
const compressedSourceErrorByTrackId = new Map<string, string>();
const playableSourceCache = new Map<string, string>();
const playableSourceRequests = new Map<string, Promise<string | null>>();
const trackedCompressedCompanions = new Set<HTMLAudioElement>();
let compressionPrefetchTimer: number | null = null;
let compressionPrefetchInFlight = false;
const prefetchedCortinaTrackIds = new Set<string>();
const MAX_GAIN_ONLY_STEP_DB = 4;
const MAX_GAIN_ONLY_STEP_DB_NON_LIVE = 24;

let waveformTrackId: string | null = null;
let openRowMenuId: string | null = null;
let playlistOpenTandaIndex: number | null = null;
let performanceMarkerIndex: number | null = null;
let confirmedLiveTandaEditIndex: number | null = null;
let liveTandaEdit: { original: TandaDraft; startedThrough: number } | null = null;
let tandaEditorHostTab: RightPanelTab = "tanda-designer-tab";
let preserveDesignerSourceStylesOnNextTabActivation = false;
let searchDiversityRenderInFlight = false;
let systemBackupStatus: SystemBackupStatus = { state: "idle", path: "" };


const updateTrackEditorPresentation = () => {
  if (!trackEditor) {
    return;
  }
  trackEditor.classList.add("non-modal");
  if (trackEditorCloseBtn) {
    trackEditorCloseBtn.hidden = false;
  }
};

const playlistPlayback: PlaylistPlaybackState = {
  status: "idle",
  runId: 0,
  currentIndex: 0,
  currentTrackIndex: 0,
  activeTandaId: null,
  activeTrackId: null,
  playedThroughIndex: -1,
  resume: null,
  liveBaseStartMs: null,
};

const trackCache = new Map<string, TrackRow>();
let lastPlayingIndicatorTrackId: string | null = null;

const DEFAULT_PLAYLIST_SEQUENCE = "3t 3t 3w 3t 3t 3m";
const DEFAULT_STYLE_FAMILIES =
  "T=Tango:Traditional, Contemporary, Alternative, Electro\nW=Waltz:Traditional, Contemporary, Alternative, Electro\nM=Milonga:Traditional, Contemporary, Alternative, Electro\nO=Other";
const DEFAULT_PLAYLIST_START_TIME = "14:00";
const SKIPPED_RELEASE_VERSION_KEY = "tanda-skipped-release-version";
const getLanguage = () =>
  (localStorage.getItem("tanda-language") as LanguageKey) || "en";
let appVersion = "—";

const t = (key: string, params?: Record<string, string | number>) => {
  return translate(getLanguage(), key, params);
};

const { showConfirmModal } = createConfirmationDialog(t);
const {
  showTandaSaveChoiceModal,
  showPlaylistTandaRemoveModal,
  showPlaylistTandaDeleteModal,
  showDeleteTrackModal,
  showRootRelocationOptionsModal,
} = createChoiceDialogs(t);
const { showClipboardClearModal, showPlaylistClearModal } = createClearDialogs(t);

const renderLanguageOptions = () => {
  if (!languageSelect) {
    return;
  }
  const current = getLanguage();
  languageSelect.innerHTML = "";
  SUPPORTED_LANGUAGES.forEach((code) => {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = t(`lang_${code}`);
    languageSelect.appendChild(option);
  });
  languageSelect.value = current;
};

const applyTranslations = () => {
  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((element) => {
    const key = element.dataset.i18n;
    if (!key) {
      return;
    }
    const attr = element.dataset.i18nAttr;
    if (attr) {
      attr
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((name) => {
          element.setAttribute(name, t(key));
        });
      return;
    }
    element.textContent =
      key === "appSubtitle" ? t(key, { version: appVersion }) : t(key);
  });
  document
    .querySelectorAll<HTMLButtonElement>(".track-editor-search-field")
    .forEach((button) => {
      const label = t("actionSearch");
      button.title = label;
      button.setAttribute("aria-label", label);
    });
  renderRatingFilter();
  renderLanguageOptions();
  updateSortButtons();
  updateNowPlayingDisplay();
  renderLibraryWorkflow();
  renderTandaDesigner();
};

const gainForTrack = (gainDb: number | null | undefined) => {
  // Keep cross-track normalization effective up to the configured gain-db cap.
  // +12 dB is ~3.98x linear, so allow 4x here instead of clipping at 2x.
  return gainDbToLinear(gainDb, 4);
};
const DSP_MAX_WET_MIX = 1;
const audioSampleBuffer = new Float32Array(2048);
let mainWetMixCurrent = 0;
let mainWetMixTarget = 0;
let mainWetMixRafId: number | null = null;

const runMainWetMixSmoother = () => {
  if (mainWetMixRafId !== null) {
    return;
  }
  const step = () => {
    const delta = mainWetMixTarget - mainWetMixCurrent;
    if (Math.abs(delta) < 0.002) {
      mainWetMixCurrent = mainWetMixTarget;
      mainWetMixRafId = null;
      applyDynamicLevelToChannel("main");
      return;
    }
    // ~220ms full-scale slew at 60fps.
    mainWetMixCurrent += delta * 0.075;
    applyDynamicLevelToChannel("main");
    mainWetMixRafId = window.requestAnimationFrame(step);
  };
  mainWetMixRafId = window.requestAnimationFrame(step);
};


const getAudioDynamicsConfig = (): AudioDynamicsConfig => ({
  enabled: localStorage.getItem(AUDIO_DYNAMICS_ENABLED_KEY) === "1",
  mode: "track-leveler",
  depth: parseSettingNumber(AUDIO_DYNAMICS_DEPTH_KEY, DEFAULT_AUDIO_DYNAMICS_DEPTH, 0, 100),
  // Compressor profile is now fixed at code level for a single predictable behavior.
  // Only enable toggle and now-playing mix depth remain user-adjustable.
  liftThresholdDb: DEFAULT_AUDIO_DYNAMICS_LIFT_THRESHOLD,
  maxLiftDb: DEFAULT_AUDIO_DYNAMICS_MAX_LIFT,
  ratio: DEFAULT_AUDIO_DYNAMICS_RATIO,
  attackMs: DEFAULT_AUDIO_DYNAMICS_ATTACK,
  releaseMs: DEFAULT_AUDIO_DYNAMICS_RELEASE,
  gateThresholdDb: DEFAULT_AUDIO_DYNAMICS_GATE_THRESHOLD,
  limiterCeilingDb: DEFAULT_AUDIO_DYNAMICS_LIMITER_CEILING,
  limiterReleaseMs: DEFAULT_AUDIO_DYNAMICS_LIMITER_RELEASE,
  rampMs: DEFAULT_AUDIO_DYNAMICS_RAMP,
});

const getAudioDynamicsDepthPercent = () =>
  parseSettingNumber(AUDIO_DYNAMICS_DEPTH_KEY, DEFAULT_AUDIO_DYNAMICS_DEPTH, 0, 100);

const setMainCompressionDepthPercent = (depthPercent: number) => {
  const clamped = Math.min(100, Math.max(0, Math.round(depthPercent)));
  localStorage.setItem(AUDIO_DYNAMICS_DEPTH_KEY, clamped.toString());
  if (nowPlayingDynamicsMixInput) {
    nowPlayingDynamicsMixInput.value = clamped.toString();
  }
  if (nowPlayingDynamicsMixValue) {
    nowPlayingDynamicsMixValue.textContent = `${clamped}%`;
  }
  renderNowPlayingDynamicsControl();
  if (clamped > 0) {
    scheduleCompressionPrefetch();
  }
  void syncDynamicsRuntimeForActivePlayback();
};

const isCompressionRequestedForChannel = (
  channel: OutputChannel,
  options?: PlayOptions,
) => {
  const config = getAudioDynamicsConfig();
  return shouldUseCompressionSource({
    channel,
    isCortinaPlayback: options?.isCortinaPlayback ?? false,
    enabled: config.enabled,
    depthPercent: config.depth,
  });
};

const buildCompressedSourceRequestKey = (
  track: TrackRow,
  config: AudioDynamicsConfig,
) =>
  [
    track.id,
    track.full_path,
    track.loudness_db ?? "null",
    config.mode,
    config.liftThresholdDb,
    config.maxLiftDb,
    config.ratio,
    config.attackMs,
    config.releaseMs,
    config.gateThresholdDb,
    config.limiterCeilingDb,
    config.limiterReleaseMs,
  ].join("|");

const resolveCompressedPathForTrack = (track: TrackRow): string | null => {
  if (playback.main.track?.id === track.id) {
    const activePath = playback.main.compressedSourcePath?.trim() ?? "";
    if (activePath) {
      return activePath;
    }
  }
  const requestKey = buildCompressedSourceRequestKey(track, getAudioDynamicsConfig());
  const cachedPath = compressedSourceCache.get(requestKey)?.trim() ?? "";
  return cachedPath || null;
};

const renderTrackEditorPathHints = (
  track: TrackRow,
  compressionEnabled: boolean,
  compressedPath: string | null,
) => {
  if (!trackEditorPathHint && !trackEditorCompressedPathHint) {
    return;
  }
  const pathLines = resolveTrackEditorPathLines({
    originalPath: track.full_path ?? "",
    compressionEnabled,
    compressedPath,
    compressedLabel: t("trackEditorCompressedPathLabel"),
    pendingLabel: t("audioDynamicsPathPending"),
  });
  if (trackEditorPathHint) {
    trackEditorPathHint.textContent = pathLines.originalLine;
    trackEditorPathHint.title = pathLines.originalLine;
  }
  if (trackEditorCompressedPathHint) {
    trackEditorCompressedPathHint.textContent = pathLines.compressedLine;
    trackEditorCompressedPathHint.title = pathLines.compressedLine;
  }
};

const refreshTrackEditorCompressedPath = async (track: TrackRow) => {
  const config = getAudioDynamicsConfig();
  const compressionEnabled = config.enabled;
  renderTrackEditorPathHints(track, compressionEnabled, resolveCompressedPathForTrack(track));
  if (!compressionEnabled || !window.tanda) {
    return;
  }
  const result = await window.tanda.getCompressedTrackPath({
    trackId: track.id,
    filePath: track.full_path,
    loudnessDb: track.loudness_db,
    depthPercent: 100,
    mode: config.mode,
    liftThresholdDb: config.liftThresholdDb,
    maxLiftDb: config.maxLiftDb,
    ratio: config.ratio,
    attackMs: config.attackMs,
    releaseMs: config.releaseMs,
    gateThresholdDb: config.gateThresholdDb,
    limiterCeilingDb: config.limiterCeilingDb,
    limiterReleaseMs: config.limiterReleaseMs,
  });
  if (trackEditorDraft.track?.id !== track.id) {
    return;
  }
  const compressedPath = result?.ok ? result.filePath?.trim() || null : null;
  renderTrackEditorPathHints(track, compressionEnabled, compressedPath);
};

const requestCompressedSource = async (
  track: TrackRow,
  config: AudioDynamicsConfig,
) => {
  if (!window.tanda) {
    return null;
  }
  const renderDepthPercent = 100;
  const requestKey = buildCompressedSourceRequestKey(track, config);
  const cached = compressedSourceCache.get(requestKey);
  if (cached) {
    return cached;
  }
  const pending = compressedSourceRequests.get(requestKey);
  if (pending) {
    return pending;
  }
  const request = (async () => {
    const result = await window.tanda!.renderCompressedTrack({
      trackId: track.id,
      filePath: track.full_path,
      loudnessDb: track.loudness_db,
      depthPercent: renderDepthPercent,
      mode: config.mode,
      liftThresholdDb: config.liftThresholdDb,
      maxLiftDb: config.maxLiftDb,
      ratio: config.ratio,
      attackMs: config.attackMs,
      releaseMs: config.releaseMs,
      gateThresholdDb: config.gateThresholdDb,
      limiterCeilingDb: config.limiterCeilingDb,
      limiterReleaseMs: config.limiterReleaseMs,
    });
    if (!result?.ok || !result.filePath) {
      const reason = result?.error?.trim() || "unknown render error";
      compressedSourceErrorByTrackId.set(track.id, reason);
      logPlaybackDiagnostic({
        channel: "main",
        mode: rendererUiStore.getState().appMode,
        trackId: track.id,
        title: track.title ?? "",
        artist: displayArtistName(track.artist),
        playlistStatus: playlistPlayback.status,
        playlistIndex: playlistPlayback.currentIndex,
        trackIndex: playlistPlayback.currentTrackIndex,
        gainSource: "none",
        gainDb: track.gain_db ?? null,
        loudnessDb: track.loudness_db ?? null,
        linearGain: 1,
        correctionDb: 0,
        driftDb: 0,
        targetLoudnessDb: -16,
        expectedOutputLoudnessDb: null,
        outputRouteMethod: "compression-render",
        outputRouteError: reason,
        attemptedOutputDeviceIds: [],
      });
      return null;
    }
    compressedSourceErrorByTrackId.delete(track.id);
    compressedSourceCache.set(requestKey, result.filePath);
    if (trackEditorDraft.track?.id === track.id) {
      renderTrackEditorPathHints(track, getAudioDynamicsConfig().enabled, result.filePath);
    }
    return result.filePath;
  })();
  compressedSourceRequests.set(requestKey, request);
  try {
    return await request;
  } finally {
    compressedSourceRequests.delete(requestKey);
  }
};

const buildPlayableSourceRequestKey = (
  track: TrackRow | null,
  originalPath: string,
) => `${track?.id ?? "path"}:${originalPath}`;

const requestPlayableSource = async (
  track: TrackRow | null,
  originalPath: string,
) => {
  if (!window.tanda) {
    return null;
  }
  const requestKey = buildPlayableSourceRequestKey(track, originalPath);
  const cached = playableSourceCache.get(requestKey);
  if (cached) {
    return cached;
  }
  const pending = playableSourceRequests.get(requestKey);
  if (pending) {
    return pending;
  }
  const request = (async () => {
    const result = await window.tanda!.renderPlayableTrack({
      trackId: track?.id,
      filePath: originalPath,
    });
    if (!result?.ok || !result.filePath) {
      const reason = result?.error?.trim() || "unknown playable render error";
      logPlaybackDiagnostic({
        channel: "main",
        mode: rendererUiStore.getState().appMode,
        trackId: track?.id ?? "",
        title: track?.title ?? "",
        artist: track?.artist ?? "",
        playlistStatus: playlistPlayback.status,
        playlistIndex: playlistPlayback.currentIndex,
        trackIndex: playlistPlayback.currentTrackIndex,
        gainSource: "none",
        gainDb: track?.gain_db ?? null,
        loudnessDb: track?.loudness_db ?? null,
        linearGain: 1,
        correctionDb: 0,
        driftDb: 0,
        targetLoudnessDb: -16,
        expectedOutputLoudnessDb: null,
        outputRouteMethod: "playable-render",
        outputRouteError: reason,
        attemptedOutputDeviceIds: [],
      });
      return null;
    }
    playableSourceCache.set(requestKey, result.filePath);
    return result.filePath;
  })();
  playableSourceRequests.set(requestKey, request);
  try {
    return await request;
  } finally {
    playableSourceRequests.delete(requestKey);
  }
};

const resolveDynamicRuntimeConfig = (config: AudioDynamicsConfig): AudioDynamicsConfig => {
  const depthMix = depthPercentToMix(config.depth);
  if (!config.enabled || depthMix <= 0) {
    return config;
  }
  const lerp = (from: number, to: number) => from + (to - from) * depthMix;
  return {
    ...config,
    // At higher depths, move toward stronger upward leveling behavior.
    liftThresholdDb: lerp(config.liftThresholdDb, -10),
    maxLiftDb: lerp(config.maxLiftDb, 54),
    ratio: lerp(config.ratio, 24),
    gateThresholdDb: lerp(config.gateThresholdDb, -70),
    attackMs: lerp(config.attackMs, 10),
    releaseMs: lerp(config.releaseMs, 450),
    limiterReleaseMs: lerp(config.limiterReleaseMs, 180),
  };
};

const renderNowPlayingDynamicsControl = () => {
  const enabled = localStorage.getItem(AUDIO_DYNAMICS_ENABLED_KEY) === "1";
  const depth = enabled ? getAudioDynamicsDepthPercent() : 0;
  nowPlayingDynamicsControl?.classList.toggle("hidden", !enabled);
  const mainActive = Boolean(playback.main.active && !playback.main.active.paused);
  const mainTrackLoaded = Boolean(playback.main.track);
  const compressedReady = Boolean(playback.main.compressedActive);
  const lockForPrepPlayback = isCompressionControlLockedForPrep({
    appMode: rendererUiStore.getState().appMode,
    isMainPlaying: mainActive,
    usingCompressedSource: Boolean(playback.main.usingCompressedSource),
  });
  const sliderState = resolveCompressionSliderUiState({
    enabled,
    storedDepthPercent: depth,
    isMainActive: mainActive,
    hasMainTrack: mainTrackLoaded,
    compressedReady,
    prepLock: lockForPrepPlayback,
  });
  if (nowPlayingDynamicsMixInput) {
    nowPlayingDynamicsMixInput.value = sliderState.displayedDepthPercent.toString();
    nowPlayingDynamicsMixInput.disabled = sliderState.disabled;
  }
  if (nowPlayingDynamicsMixValue) {
    nowPlayingDynamicsMixValue.textContent = `${sliderState.displayedDepthPercent}%`;
  }
};

const isDynamicsAvailableForChannel = (
  channel: OutputChannel,
  requestedOutputDeviceId: string | null,
) => {
  if (channel !== "main") {
    return false;
  }
  return !requestedOutputDeviceId || requestedOutputDeviceId === DEFAULT_OUTPUT_ID;
};

const shouldUseAudioDspForOutput = (
  channel: OutputChannel,
  requestedOutputDeviceId: string | null,
) => isDynamicsAvailableForChannel(channel, requestedOutputDeviceId);

const applyDynamicsWetDry = (
  runtime: AudioDspRuntime,
  config: AudioDynamicsConfig,
  immediate = false,
) => {
  const context = runtime.inputGain.context;
  const now = context.currentTime;
  const mixGains = computeParallelMixGains({
    enabled: config.enabled,
    depthPercent: config.depth,
  });
  const wetTarget = clampNumber(mixGains.wet, 0, DSP_MAX_WET_MIX);
  const dryTarget = clampNumber(mixGains.dry, 0, 1);
  const rampSeconds = immediate ? 0 : Math.max(0.02, config.rampMs / 1000);
  runtime.wetGain.gain.cancelScheduledValues(now);
  runtime.dryGain.gain.cancelScheduledValues(now);
  runtime.wetGain.gain.setValueAtTime(runtime.wetGain.gain.value, now);
  runtime.dryGain.gain.setValueAtTime(runtime.dryGain.gain.value, now);
  runtime.wetGain.gain.linearRampToValueAtTime(wetTarget, now + rampSeconds);
  runtime.dryGain.gain.linearRampToValueAtTime(dryTarget, now + rampSeconds);
};

const applyDynamicsToRuntime = (runtime: AudioDspRuntime, config: AudioDynamicsConfig) => {
  const runtimeConfig = resolveDynamicRuntimeConfig(config);
  runtime.limiter.threshold.value = runtimeConfig.limiterCeilingDb;
  runtime.limiter.knee.value = 0;
  runtime.limiter.ratio.value = 20;
  runtime.limiter.attack.value = 0.003;
  runtime.limiter.release.value = Math.max(0.01, runtimeConfig.limiterReleaseMs / 1000);
  applyDynamicsWetDry(runtime, config);
};

const updateRuntimeLift = (runtime: AudioDspRuntime) => {
  if (!runtime.isRunning) {
    return;
  }

  const context = runtime.inputGain.context;
  const config = resolveDynamicRuntimeConfig(getAudioDynamicsConfig());
  runtime.analyser.getFloatTimeDomainData(audioSampleBuffer);
  let sum = 0;
  for (let i = 0; i < audioSampleBuffer.length; i += 1) {
    const sample = audioSampleBuffer[i] ?? 0;
    sum += sample * sample;
  }
  const rms = Math.sqrt(sum / audioSampleBuffer.length);
  const inputDb = linearToDb(rms);
  const nowMs = performance.now();
  const frameMs = Math.max(1, nowMs - runtime.lastUpdateMs);
  runtime.lastUpdateMs = nowMs;
  if (config.mode === "track-leveler") {
    const nextState = computeTrackLevelerFrame(
      {
        detectorDb: runtime.detectorDb,
        peakDb: runtime.peakDb,
        meanDb: runtime.levelerMeanDb,
        liftDb: runtime.currentLiftDb,
      },
      inputDb,
      frameMs,
      {
        maxLiftDb: config.maxLiftDb,
        upwardRatio: config.ratio,
        gateThresholdDb: config.gateThresholdDb,
        limiterCeilingDb: config.limiterCeilingDb,
        attackMs: config.attackMs,
        releaseMs: config.releaseMs,
      },
    );
    runtime.detectorDb = nextState.detectorDb;
    runtime.peakDb = nextState.peakDb;
    runtime.levelerMeanDb = nextState.meanDb;
    runtime.currentLiftDb = nextState.liftDb;
  } else {
    const nextState = computeDynamicsFrame(
      {
        detectorDb: runtime.detectorDb,
        peakDb: runtime.peakDb,
        liftDb: runtime.currentLiftDb,
      },
      inputDb,
      frameMs,
      {
        liftThresholdDb: config.liftThresholdDb,
        maxLiftDb: config.maxLiftDb,
        upwardRatio: config.ratio,
        gateThresholdDb: config.gateThresholdDb,
        attackMs: config.attackMs,
        releaseMs: config.releaseMs,
      },
    );
    runtime.detectorDb = nextState.detectorDb;
    runtime.peakDb = nextState.peakDb;
    runtime.currentLiftDb = nextState.liftDb;
  }
  runtime.liftGain.gain.setValueAtTime(dbToLinear(runtime.currentLiftDb), context.currentTime);
  runtime.updateRafId = window.requestAnimationFrame(() => updateRuntimeLift(runtime));
};


const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "0:00";
  }
  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = totalSeconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
};

const setTrackEditorOpen = (open: boolean) => {
  if (!trackEditor) {
    return;
  }
  updateTrackEditorPresentation();
  if (open && !isTrackEditorOpen()) {
    resetModalCardPosition(trackEditor);
  }
  trackEditor.classList.toggle("open", open);
  trackEditor.setAttribute("aria-hidden", open ? "false" : "true");
};

const isTrackEditorOpen = () => Boolean(trackEditor?.classList.contains("open"));

const updateTrackEditorEnergySlider = (slider: HTMLInputElement) => {
  const value = Number(slider.value);
  const minimum = Number(slider.min || 0);
  const maximum = Number(slider.max || 100);
  const position = maximum > minimum
    ? ((Math.max(minimum, Math.min(maximum, value)) - minimum) / (maximum - minimum)) * 100
    : 50;
  slider.style.setProperty("--energy-colour", energyColour(value));
  slider.style.setProperty("--energy-position", `${position}%`);
};

const clearTrackEditorState = () => {
  if (trackEditorPathHint) {
    trackEditorPathHint.textContent = "";
    trackEditorPathHint.title = "";
  }
  if (trackEditorCompressedPathHint) {
    trackEditorCompressedPathHint.textContent = "";
    trackEditorCompressedPathHint.title = "";
  }
  trackEditorDraft.clear();
};

let bpmController: ReturnType<typeof createBpmController> | null = null;

const trackEditorDraft = createTrackEditorDraftController({
  tapButton: trackEditorTapBtn,
  resetButton: trackEditorResetBtn,
  fields: {
    trackEditorTitleInput,
    trackEditorArtistInput,
    trackEditorSingerInput,
    trackEditorVocalInput,
    trackEditorAlbumInput,
    trackEditorYearInput,
    trackEditorGenreInput,
    trackEditorNotesInput,
    trackEditorBpmInput,
    trackEditorEnergyKineticInput: trackEditor?.querySelector<HTMLInputElement>("#track-editor-energy-kinetic") ?? null,
    trackEditorEnergyExpressiveInput: trackEditor?.querySelector<HTMLInputElement>("#track-editor-energy-expressive") ?? null,
  },
  getStyleFamilies: () => styleFamilies,
  getAvailableStyles: () => availableStyles,
  getBpmController: () => bpmController,
  renderPathHints: (track) => renderTrackEditorPathHints(
    track, getAudioDynamicsConfig().enabled, resolveCompressedPathForTrack(track),
  ),
  confirmDiscard: (message) => showConfirmModal(message),
  translate: t,
});
const {
  getTrackEditorDraftPayload,
  confirmTrackEditorDiscardIfDirty,
  fillTrackEditorFields,
} = trackEditorDraft;

const resetTrackEditorEnergySliders = (track: TrackRow) => {
  trackEditor?.querySelectorAll<HTMLInputElement>("input.track-editor-energy-slider").forEach((slider) => {
    const score = slider.dataset.energyDimension === "kinetic"
      ? track.kinetic_energy_score ?? track.energy_score
      : track.expressive_energy_score;
    slider.disabled = typeof score !== "number" || !Number.isFinite(score);
    slider.value = typeof score === "number" ? `${Math.round(score)}` : "50";
    updateTrackEditorEnergySlider(slider);
    slider.oninput = () => updateTrackEditorEnergySlider(slider);
  });
  const energySearchButton = trackEditor?.querySelector<HTMLButtonElement>("#track-editor-energy-search");
  if (energySearchButton) {
    energySearchButton.disabled = Boolean(trackEditor?.querySelector("input.track-editor-energy-slider:disabled"));
  }
};

const openTrackEditor = async (trackId: string) => {
  const track = trackCache.get(trackId);
  if (!track) {
    return;
  }
  const currentTrackId = trackEditorDraft.track?.id ?? null;
  if (
    isTrackEditorOpen() &&
    currentTrackId &&
    currentTrackId !== trackId &&
    !(await confirmTrackEditorDiscardIfDirty())
  ) {
    return;
  }
  await bpmController?.load(track.id);
  trackEditorDraft.track = { ...track };
  resetTrackEditorEnergySliders(track);
  fillTrackEditorFields(track);
  setTrackEditorOpen(true);
  void refreshTrackEditorCompressedPath(track);
};

const updateTrackCaches = (track: TrackRow) => {
  trackCache.set(track.id, track);
  patchSearchState({
    items: rendererUiStore.getState().search.items.map((item) => (item.id === track.id ? track : item)),
  });
  clipboardTracks = clipboardTracks.map((item) =>
    item.id === track.id ? track : item,
  );
  playlistItems = playlistItems.map((item) => {
    if (item?.kind === "track" && item.track.id === track.id) {
      return { ...item, track };
    }
    return item;
  });
};


const parseSettingNumber = (
  key: string,
  fallback: number,
  min: number,
  max: number,
) => {
  const raw = localStorage.getItem(key);
  const value = raw ? Number.parseFloat(raw) : fallback;
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(Math.max(value, min), max);
};

const getPlaylistSequenceInput = () =>
  localStorage.getItem("tanda-playlist-sequence") ?? DEFAULT_PLAYLIST_SEQUENCE;

const getStyleFamiliesInput = () =>
  localStorage.getItem(STYLE_FAMILIES_KEY) ?? DEFAULT_STYLE_FAMILIES;

const getStyleFamilies = () => styleFamilies.length > 0
  ? styleFamilies
  : parseStyleFamilies(getStyleFamiliesInput());

const getPlaylistStyleMapFromFamilies = (): StyleMap => {
  const parsed = styleFamilies.length > 0 ? styleFamilies : getStyleFamilies();
  if (parsed.length === 0) {
    return styleFamilyMapFromFamilies(parseStyleFamilies(DEFAULT_STYLE_FAMILIES));
  }
  return styleFamilyMapFromFamilies(parsed);
};

const getPlaylistStartTimeInput = () =>
  localStorage.getItem("tanda-playlist-start-time") ?? DEFAULT_PLAYLIST_START_TIME;
const getPlaylistEndTimeInput = () =>
  localStorage.getItem(PLAYLIST_END_TIME_KEY) ?? DEFAULT_PLAYLIST_END_TIME;

const getPlaylistSequence = (): SequenceEntry[] =>
  parseSequence(getPlaylistSequenceInput());

const getPlaylistStyleMap = (): StyleMap => getPlaylistStyleMapFromFamilies();

const getRuleForSlot = (slotIndex: number) =>
  getSequenceRule(getPlaylistSequence(), slotIndex);

const getSequenceLabel = (rule: SequenceEntry) =>
  formatSequenceRule(rule);

const getTandaSequenceLabel = (tanda: TandaDraft) => {
  const count = tanda.trackSlots.filter(Boolean).length;
  const style = getTandaStyleBadge(tanda);
  if (!style || style === "?") {
    return `${count}?`;
  }
  return `${count}${style.toLowerCase()}`;
};

const formatClockTime = (totalMinutes: number) => {
  const minutes = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}:${mins.toString().padStart(2, "0")}`;
};

const getTrackCount = (tanda: TandaDraft) =>
  tanda.trackSlots.filter(Boolean).length;

const getTrimPaddingSeconds = () =>
  parseSettingNumber(TRIM_PADDING_KEY, 0, 0, 5);

const {
  getAdjustedTrimValues,
  getEffectiveTrackDurationMs,
  getPlaylistScheduledTimes,
  buildPlaylistTimeline,
  getTandaDurationMs,
  computeLiveBaseStartMs,
  getLiveBaseStartMs,
} = createPlaylistTimelineController({
  get getTrimPaddingSeconds() { return getTrimPaddingSeconds; },
  get getGapBetweenTracks() { return getGapBetweenTracks; },
  get trackCache() { return trackCache; },
  get getCortinaDuration() { return getCortinaDuration; },
  get hasCortinasAt() { return hasCortinasAt; },
  get getCortinaRowTracks() { return getCortinaRowTracks; },
  get playlistItems() { return playlistItems; },
  get resolvePlaylistTracks() { return resolvePlaylistTracks; },
  get getGapBeforeTanda() { return getGapBeforeTanda; },
  get getGapBeforeCortina() { return getGapBeforeCortina; },
  get appMode() { return rendererUiStore.getState().appMode; },
  get playlistPlayback() { return playlistPlayback; },
  get playback() { return playback; },
  get cortinaPlaying() { return cortinaPlaying; },
  get cortinaActiveIndex() { return cortinaActiveIndex; },
  get cortinaActivePosition() { return cortinaActivePosition; },
  get getPlaylistStartTimeMinutes() { return getPlaylistStartTimeMinutes; },
});

const validateTandaForSlot = (tanda: TandaDraft, slotIndex: number) => {
  const sequence = getPlaylistSequence();
  const rule = getSequenceRule(sequence, slotIndex);
  if (!rule) {
    return { ok: true, rule: null };
  }
  const trackCount = tanda.trackSlots.filter(Boolean).length;
  const styleMap = getPlaylistStyleMap();
  const trackStyles = rule.alternatives.some(({ subtype }) => subtype)
    ? getTandaTracks(tanda).map((track) => track.genre ?? "")
    : undefined;
  const validation = validateTandaForRule(trackCount, tanda.styles, rule, styleMap, trackStyles);
  return { ok: validation.ok, rule, reason: validation.reason, trackCount };
};

const getGapBetweenTracks = () =>
  parseSettingNumber("tanda-gap-between-tracks", 2.5, -30, 30);
const getGapBeforeTanda = () =>
  parseSettingNumber("tanda-gap-before-tanda", -2, -30, 30);
const getGapBeforeCortina = () =>
  parseSettingNumber("tanda-gap-before-cortina", 2, -30, 30);
const getStopFadeSeconds = () =>
  parseSettingNumber("tanda-track-stop-fade", 2, 0, 30);
const getCortinaFadeSeconds = () =>
  parseSettingNumber("tanda-stop-fade", 6, 0, 30);
const getCortinaLevelPercent = () =>
  parseSettingNumber(
    CORTINA_LEVEL_PERCENT_KEY,
    DEFAULT_CORTINA_LEVEL_PERCENT,
    0,
    100,
  );
const applyAudioDynamicsToGain = (linearGain: number) => linearGain;
const stopCompressedCompanion = async (state: PlaybackState) => {
  const wet = state.compressedActive;
  if (!wet) {
    return;
  }
  wet.pause();
  wet.currentTime = 0;
  await releaseAudioDspRuntime(wet);
  trackedCompressedCompanions.delete(wet);
  state.compressedActive = undefined;
  state.usingCompressedSource = false;
  state.activeSourcePath = undefined;
  state.compressedSourcePath = undefined;
  state.wetCompensationGain = 1;
  state.wetCompensationReferenceRatio = undefined;
  state.compressionTailAutoResetApplied = undefined;
};

const stopAllCompressedCompanions = async () => {
  const companions = Array.from(trackedCompressedCompanions);
  for (const wet of companions) {
    wet.pause();
    wet.currentTime = 0;
    await releaseAudioDspRuntime(wet);
    trackedCompressedCompanions.delete(wet);
  }
};

const syncCompressedCompanion = (state: PlaybackState) => {
  const dry = state.active;
  const wet = state.compressedActive;
  if (!dry || !wet) {
    return;
  }
  const drift = (dry.currentTime ?? 0) - (wet.currentTime ?? 0);
  const driftSeconds = Math.abs(drift);
  if (driftSeconds > 0.12) {
    wet.currentTime = dry.currentTime ?? 0;
    wet.playbackRate = 1;
  }
  if (dry.paused) {
    if (!wet.paused) {
      wet.pause();
    }
    wet.playbackRate = 1;
    return;
  }
  if (driftSeconds > 0.01) {
    const correction = clampNumber(drift * 0.6, -0.04, 0.04);
    wet.playbackRate = 1 + correction;
  } else if (Math.abs(wet.playbackRate - 1) > 0.001) {
    wet.playbackRate = 1;
  }
  if (wet.paused) {
    void wet.play().catch(() => undefined);
  }
  // Track relative wet vs dry level and gently compensate so 100% wet does not
  // drop perceived level compared with dry.
  const dryRms = sampleRuntimeRms(dry);
  const wetRms = sampleRuntimeRms(wet);
  if (dryRms > 0.0001 && wetRms > 0.0001) {
    const result = resolveWetCompensation({
      dryRms,
      wetRms,
      wetMix: clampNumber(mainWetMixCurrent, 0, 1),
      previousReferenceRatio: state.wetCompensationReferenceRatio,
      frameMs: 16,
    });
    state.wetCompensationReferenceRatio = result.referenceRatio;
    const desired = result.targetGain;
    const current = state.wetCompensationGain ?? 1;
    state.wetCompensationGain = smoothToward(current, desired, 220, 480, 16);
  } else if (typeof state.wetCompensationGain !== "number") {
    state.wetCompensationGain = 1;
  }
};

const applyDynamicLevelToChannel = (channel: OutputChannel) => {
  const state = playback[channel];
  if (!state.active || activeAudioFades.has(state.active)) {
    return;
  }
  const linearGain = gainForTrack(state.appliedGainDb);
  let targetVolume = applyAudioDynamicsToGain(linearGain);
  if (state.isCortinaPlayback && channel === "main") {
    targetVolume *= getCortinaLevelPercent() / 100;
  }
  const wet = state.compressedActive;
  if (channel === "main" && wet) {
    const mix = computeParallelMixGains({
      enabled: localStorage.getItem(AUDIO_DYNAMICS_ENABLED_KEY) === "1",
      depthPercent: getAudioDynamicsDepthPercent(),
    });
    if (Math.abs(mainWetMixTarget - mix.wet) > 0.001) {
      mainWetMixTarget = mix.wet;
      runMainWetMixSmoother();
    }
    const wetMix = clampNumber(mainWetMixCurrent, 0, 1);
    const dryMix = clampNumber(1 - wetMix, 0, 1);
    const wetCompGain = clampNumber(state.wetCompensationGain ?? 1, 0.7, 4);
    setAudioLevel(state.active, targetVolume * dryMix);
    setAudioLevel(wet, targetVolume * wetMix * wetCompGain);
    syncCompressedCompanion(state);
    return;
  }
  state.wetCompensationGain = 1;
  state.wetCompensationReferenceRatio = undefined;
  mainWetMixCurrent = 0;
  mainWetMixTarget = 0;
  setAudioLevel(state.active, targetVolume);
};
const syncDynamicsRuntimeForChannel = async (channel: OutputChannel) => {
  applyDynamicLevelToChannel(channel);
};

const syncDynamicsRuntimeForActivePlayback = async () => {
  await syncDynamicsRuntimeForChannel("main");
  const main = playback.main;
  if (main.active && main.track && !main.isCortinaPlayback && !main.compressedActive) {
    void ensureMainCompressedCompanion(main, main.track);
  }
};
const isCurrentTandaMarkedLast = () =>
  localStorage.getItem(PLAYLIST_LAST_TANDA_KEY) === "1";
const isCurrentTandaMarkedPerformanceStop = () =>
  localStorage.getItem(PLAYLIST_PERFORMANCE_STOP_KEY) === "1";
const getPlaylistLastTandaCount = () =>
  clampLastTandaOffset(
    Number.parseInt(
      localStorage.getItem(PLAYLIST_LAST_TANDA_COUNT_KEY) ??
        DEFAULT_PLAYLIST_LAST_TANDA_COUNT.toString(),
      10,
    ),
  );
const syncMarkedLastTandaRemainingCount = () => {
  markedLastTandaRemainingCount = isCurrentTandaMarkedLast()
    ? resolveLastTandaRemainingCount(getPlaylistLastTandaCount())
    : null;
};
const getMarkedLastTandaRemainingCount = () =>
  isCurrentTandaMarkedLast()
    ? (markedLastTandaRemainingCount ?? resolveLastTandaRemainingCount(getPlaylistLastTandaCount()))
    : null;
const isCurrentTandaFinalLastCountdown = () =>
  shouldStopAfterMarkedLastTanda("tanda", getMarkedLastTandaRemainingCount());

const isMainPlaybackActive = () => Boolean(playback.main.active && !playback.main.active.paused);

const resolveFirstPlayablePlaylistPosition = (startIndex: number) => {
  for (let itemIndex = Math.max(0, startIndex); itemIndex < playlistItems.length; itemIndex += 1) {
    const item = playlistItems[itemIndex];
    if (!item) {
      continue;
    }
    const tracks = resolvePlaylistTracks(item);
    if (tracks.length === 0) {
      continue;
    }
    return {
      itemIndex,
      trackIndex: 0,
      trackId: tracks[0].id,
    };
  }
  return null;
};
const resolveMarkedLastCortinaIndex = (nextIndex: number) =>
  resolveFirstPlayablePlaylistPosition(nextIndex) === null ? playlistItems.length : nextIndex;
const getPlaylistStartTimeMinutes = () => {
  return parseClockMinutes(
    getPlaylistStartTimeInput().trim() || DEFAULT_PLAYLIST_START_TIME,
    20 * 60,
  );
};

const getPlaylistEndTimeMinutes = () =>
  parseClockMinutes(getPlaylistEndTimeInput().trim() || DEFAULT_PLAYLIST_END_TIME, 3 * 60);

const getPlaylistTargetWindowMs = () =>
  resolvePlaylistWindowMs({
    startInput: getPlaylistStartTimeInput().trim() || DEFAULT_PLAYLIST_START_TIME,
    endInput: getPlaylistEndTimeInput().trim() || DEFAULT_PLAYLIST_END_TIME,
    defaultStartMinutes: 20 * 60,
    defaultEndMinutes: 3 * 60,
  });

const resolveNowPlayingTrackLabel = (track?: TrackRow) =>
  buildTrackLabelView(track, t("nowPlayingUnknown"));

const resolveNowPlayingState = () =>
  getNowPlayingStateView({
    headphone: playback.headphone,
    main: playback.main,
  });

const resolveDisplayBoardPlayingState = () =>
  getDisplayBoardPlayingStateView({
    headphone: playback.headphone,
    main: playback.main,
  });

const applyPulseToRow = <T,>(row: HTMLElement, set: Set<T>, key: T) => {
  if (!set.has(key)) {
    return;
  }
  set.delete(key);
  row.classList.remove("pulse-arrival");
  // Restart animation even if the class was already present.
  void row.offsetWidth;
  row.classList.add("pulse-arrival");
  row.addEventListener(
    "animationend",
    () => row.classList.remove("pulse-arrival"),
    { once: true },
  );
};

const markPlaylistPulse = (index: number) => {
  if (!Number.isFinite(index) || index < 0) {
    return;
  }
  pulsePlaylistIndices.add(index);
};

const markCortinaPulse = (index: number | null) => {
  if (index === null || !Number.isFinite(index) || index < 0) {
    return;
  }
  pulseCortinaIndices.add(index);
};

const markClipboardTrackPulse = (trackId: string) => {
  pulseClipboardTrackIds.add(trackId);
};

const markClipboardTandaPulse = (tandaId: string) => {
  pulseClipboardTandaIds.add(tandaId);
};

const getCortinaRowTracks = (index: number): TrackRow[] => {
  const override = cortinaOverrideByIndex.get(index);
  if (override) return override;
  const planned = cortinaPlannedByIndex.get(index);
  return planned ? [planned] : [];
};

const getCortinaRowTrack = (index: number) => {
  if (cortinaPlaying && cortinaActiveIndex === index) {
    return playback.main.track ?? getCortinaRowTracks(index)[cortinaActivePosition] ?? null;
  }
  return getCortinaRowTracks(index)[0] ?? null;
};

const getCortinaCount = (index: number) =>
  cortinaOverrideByIndex.get(index)?.length ?? 1;
const hasCortinasAt = (index: number) => isCortinaEnabled() && getCortinaCount(index) > 0;

const waveformController = createWaveformController({
  widgets: waveformWidgets,
  api: window.tanda,
  translate: (key) => t(key),
  setStatus: (message) => {
    if (statusEl) {
      statusEl.textContent = message;
    }
  },
});

const updateWaveformSource = async (trackId: string | null) => {
  if (!trackId) {
    waveformTrackId = null;
  } else {
    waveformTrackId = trackId;
  }
  await waveformController.updateSource(trackId);
};

const getDisplayPlaylistItems = () =>
  playlistItems.map((item) => {
    if (!item) {
      return null;
    }
    if (item.kind === "track") {
      return { kind: "track" as const };
    }
    return { kind: "tanda" as const, tandaId: item.tandaId };
  });

const getCurrentProgressText = () =>
  resolveCurrentProgressText({
    playbackStatus: playlistPlayback.status,
    currentIndex: playlistPlayback.currentIndex,
    currentTrackIndex: playlistPlayback.currentTrackIndex,
    playlistItems: getDisplayPlaylistItems(),
    resolveTandaTrackCount: (tandaId) => {
      const tanda = resolveTandaDraft(tandaId);
      if (!tanda) {
        return 0;
      }
      return tanda.trackSlots.filter(Boolean).length;
    },
    translatePlayingTrack: (index, count) => t("displayPlayingTrack", { index, count }),
  });

const getNextTandaStyle = () =>
  resolveNextTandaStyle({
    isMarkedLast: isCurrentTandaMarkedLast(),
    isFinalCortinaPhase:
      isMarkedLastFinalCortinaActive &&
      (cortinaDisplayPhase !== "none" || holdCortinaDisplayWhenIdle),
    useCurrentIndexAsNext: cortinaDisplayPhase !== "none",
    playbackStatus: playlistPlayback.status,
    resumeItemIndex: playlistPlayback.resume?.itemIndex ?? null,
    currentIndex: playlistPlayback.currentIndex,
    playlistItems: getDisplayPlaylistItems(),
    resolveTandaStyle: (tandaId) => {
      const tanda = resolveTandaDraft(tandaId);
      if (!tanda) {
        return null;
      }
      return resolveTandaDisplayStyle({
        trackStyles: tanda.trackSlots.map((trackId) =>
          trackId ? trackCache.get(trackId)?.genre : null,
        ),
        tandaStyles: tanda.styles,
        mixedStylesLabel: t("displayMixedStyles"),
      });
    },
    shouldShowDisplayNextTanda: (status) => shouldShowDisplayNextTanda(status),
  });

const getNextTandaArtistSummary = () => {
  if (!shouldShowDisplayNextTanda(playlistPlayback.status)) {
    return "";
  }
  let startIndex = 0;
  if (playlistPlayback.status === "playing") {
    startIndex = cortinaDisplayPhase !== "none"
      ? playlistPlayback.currentIndex
      : playlistPlayback.currentIndex + 1;
  } else if (playlistPlayback.status === "paused" && playlistPlayback.resume) {
    startIndex = playlistPlayback.resume.itemIndex;
  }
  for (let i = Math.max(0, startIndex); i < playlistItems.length; i += 1) {
    const item = playlistItems[i];
    if (!item || item.kind !== "tanda") {
      continue;
    }
    const tanda = resolveTandaDraft(item.tandaId);
    if (!tanda) {
      continue;
    }
    const normalizedArtists = Array.from(
      new Set(
        tanda.trackSlots
          .filter(Boolean)
          .map((trackId) => trackCache.get(trackId ?? "") ?? null)
          .filter((track): track is TrackRow => Boolean(track))
          .map((track) => summarizeTrackArtist(track))
          .filter((artist) => artist.length > 0),
      ),
    );
    if (normalizedArtists.length === 0) {
      return t("tandaUnknownArtist");
    }
    if (normalizedArtists.length === 1) {
      return normalizedArtists[0] ?? "";
    }
    return t("displayVariousArtists");
  }
  return "";
};

const getDisplayTrackArtist = (track: TrackRow) =>
  summarizeTrackArtist(track) || t("tandaUnknownArtist");

const getDisplayTrackSinger = (track: TrackRow) => {
  const singer = track.singer?.trim() ?? "";
  if (!singer) {
    return "";
  }
  return t("displaySinger", { singer });
};

const shouldSuppressPerformanceStopDisplayText = () => {
  if (!isCurrentTandaMarkedPerformanceStop()) {
    return false;
  }
  if (holdPerformanceStopDisplayBlankWhenIdle && holdCortinaDisplayWhenIdle && !isMainPlaybackActive()) {
    return true;
  }
  if (
    isPerformanceStopFinalCortinaActive &&
    (cortinaDisplayPhase !== "none" || holdCortinaDisplayWhenIdle)
  ) {
    return true;
  }
  if (playlistPlayback.status !== "playing") {
    return false;
  }
  const activeItem = playlistItems[playlistPlayback.currentIndex];
  return Boolean(activeItem && activeItem.kind === "tanda" && cortinaDisplayPhase === "none");
};

const isFinalCortinaForMarkedLast = (isMarkedLast: boolean, nextStyle: string) =>
  isMarkedLast &&
  isMarkedLastFinalCortinaActive &&
  (cortinaDisplayPhase !== "none" || holdCortinaDisplayWhenIdle) &&
  !nextStyle;

const getNextTandaLabel = () =>
  (() => {
    if (shouldSuppressPerformanceStopDisplayText()) {
      return "";
    }
    const nextStyle = getNextTandaStyle();
    const nextArtist = getNextTandaArtistSummary();
    const isMarkedLast = isCurrentTandaFinalLastCountdown();
    const activeItem = playlistItems[playlistPlayback.currentIndex];
    const activeTanda = activeItem?.kind === "tanda" ? resolveTandaDraft(activeItem.tandaId) : null;
    const showShortNext = playlistPlayback.status === "playing" &&
      (activeItem?.kind === "track" || (activeTanda !== null && getTrackCount(activeTanda) === 1));
    const forceLastLabel =
      isMarkedLast &&
      !isMarkedLastFinalCortinaActive &&
      playlistPlayback.status === "playing" &&
      !!activeItem &&
      activeItem.kind === "tanda";
    return resolveNextTandaLabel({
      isMarkedLast: isFinalCortinaForMarkedLast(isMarkedLast, nextStyle),
      nextStyle,
      nextArtist,
      forceLastLabel,
      translateLast: () => t("displayThisIsLastTanda"),
      useCurrentLabel: cortinaDisplayPhase !== "none" || holdCortinaDisplayWhenIdle,
      translateCurrent: (style) => t("displayNowTanda", { style, artist: nextArtist }),
      translateNext: (style, artist) =>
        t(showShortNext ? "displayNextTrack" : "displayNextTanda", { style, artist }),
    });
  })();

const getLastTandaCountdownLabel = () => {
  if (!isCurrentTandaMarkedLast() || playlistPlayback.status !== "playing") {
    return "";
  }
  const activeItem = playlistItems[playlistPlayback.currentIndex];
  if (!activeItem || activeItem.kind !== "tanda" || cortinaDisplayPhase !== "none") {
    return "";
  }
  return resolveLastTandaCountdownText({
    remainingTandas: getMarkedLastTandaRemainingCount(),
    translateCount: (count) => t(`displayLastTandas${count}`),
  });
};

const { previewNowPlayingTrack, updateNowPlayingDisplay, updateExternalDisplay } = createNowPlayingDisplayController({
  get getNextTandaStyle() { return getNextTandaStyle; },
  get getNextTandaArtistSummary() { return getNextTandaArtistSummary; },
  get isCurrentTandaMarkedLast() { return isCurrentTandaMarkedLast; },
  get isFinalCortinaForMarkedLast() { return isFinalCortinaForMarkedLast; },
  get shouldSuppressPerformanceStopDisplayText() { return shouldSuppressPerformanceStopDisplayText; },
  get isPerformanceStopFinalCortinaActive() { return isPerformanceStopFinalCortinaActive; },
  get holdPerformanceStopDisplayBlankWhenIdle() { return holdPerformanceStopDisplayBlankWhenIdle; },
  get isCurrentTandaMarkedPerformanceStop() { return isCurrentTandaMarkedPerformanceStop; },
  get t() { return t; },
  get isCurrentTandaFinalLastCountdown() { return isCurrentTandaFinalLastCountdown; },
  get isMarkedLastFinalCortinaActive() { return isMarkedLastFinalCortinaActive; },
  get resolveDisplayBoardPlayingState() { return resolveDisplayBoardPlayingState; },
  get cortinaDisplayPhase() { return cortinaDisplayPhase; },
  get holdCortinaDisplayWhenIdle() { return holdCortinaDisplayWhenIdle; },
  set holdCortinaDisplayWhenIdle(value) { holdCortinaDisplayWhenIdle = value; },
  get getDisplayBackgroundIntervalSec() { return getDisplayBackgroundIntervalSec; },
  get getDisplayUseBackgroundImages() { return getDisplayUseBackgroundImages; },
  get getDisplayImageDimOpacity() { return getDisplayImageDimOpacity; },
  get getDisplayFontScale() { return getDisplayFontScale; },
  get getDisplayCortinaFontScale() { return getDisplayCortinaFontScale; },
  get getDisplayEdgePaddingVmin() { return getDisplayEdgePaddingVmin; },
  get getDisplayAutoFitText() { return getDisplayAutoFitText; },
  get lastDisplayPayloadSignature() { return lastDisplayPayloadSignature; },
  set lastDisplayPayloadSignature(value) { lastDisplayPayloadSignature = value; },
  get displayLagScheduler() { return displayLagScheduler; },
  get getDisplayTrackArtist() { return getDisplayTrackArtist; },
  get getDisplayTrackSinger() { return getDisplayTrackSinger; },
  get getCurrentProgressText() { return getCurrentProgressText; },
  get getLastTandaCountdownLabel() { return getLastTandaCountdownLabel; },
  get getNextTandaLabel() { return getNextTandaLabel; },
  get bpmController() { return bpmController; },
  get nowPlayingTrack() { return nowPlayingTrack; },
  get nowPlayingTime() { return nowPlayingTime; },
  get nowPlayingSource() { return nowPlayingSource; },
  get resolveNowPlayingState() { return resolveNowPlayingState; },
  get formatTime() { return formatTime; },
  get updateWaveformSource() { return updateWaveformSource; },
  get waveformWidgets() { return waveformWidgets; },
  get updatePlayingIndicators() { return updatePlayingIndicators; },
  get updateHeadphoneButtonIndicators() { return updateHeadphoneButtonIndicators; },
  get updatePlaylistControls() { return updatePlaylistControls; },
  get renderNowPlayingDynamicsControl() { return renderNowPlayingDynamicsControl; },
  get getAdjustedTrimValues() { return getAdjustedTrimValues; },
  get cortinaPlaying() { return cortinaPlaying; },
  get cortinaAllowFull() { return cortinaAllowFull; },
  get getCortinaDuration() { return getCortinaDuration; },
  get resolveNowPlayingTrackLabel() { return resolveNowPlayingTrackLabel; },
});

const seekToWaveformPosition = (
  event: MouseEvent,
  container: HTMLDivElement | null = waveformContainer,
) => {
  const active = resolveNowPlayingState();
  if (!active || !active.state.active) {
    return;
  }
  if (rendererUiStore.getState().appMode !== "prep" && rendererUiStore.getState().appMode !== "edit") {
    return;
  }
  if (!container) {
    return;
  }
  const rect = container.getBoundingClientRect();
  if (rect.width <= 0) {
    return;
  }
  const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  const track = active.state.track;
  const baseDurationMs = track?.duration_ms ?? 0;
  const targetSeconds = resolveWaveformSeekTargetSeconds({
    ratio,
    baseDurationMs,
    activeAudioDurationSeconds: Number.isFinite(active.state.active.duration ?? NaN)
      ? active.state.active.duration ?? 0
      : 0,
  });
  if (targetSeconds === null) {
    return;
  }
  active.state.active.currentTime = targetSeconds;
  if (active.state.compressedActive) {
    active.state.compressedActive.currentTime = active.state.active.currentTime;
  }
  updateNowPlayingDisplay();
};

const { handleTandaAction } = createTandaEditActions({
  get closeDetailMenus() { return closeDetailMenus; },
  get resolveTandaDraft() { return resolveTandaDraft; },
  get ensureTandaDraft() { return ensureTandaDraft; },
  get liveTandaEdit() { return liveTandaEdit; },
  set liveTandaEdit(value) { liveTandaEdit = value; },
  get showConfirmModal() { return showConfirmModal; },
  get t() { return t; },
  get isTandaLocked() { return isTandaLocked; },
  get setStatus() { return setStatus; },
  get tandaEditorHostTab() { return tandaEditorHostTab; },
  get playlistOpenTandaIndex() { return playlistOpenTandaIndex; },
  get isPlaylistTandaSlotLocked() { return isPlaylistTandaSlotLocked; },
  get fillPlaylistTanda() { return fillPlaylistTanda; },
  get setActiveTanda() { return setActiveTanda; },
  get activateRightTab() { return activateRightTab; },
  get renderTandaDesigner() { return renderTandaDesigner; },
  get openTrackEditor() { return openTrackEditor; },
  get trackCache() { return trackCache; },
  get runSearchForTrack() { return runSearchForTrack; },
  get runFindTandasForTrack() { return runFindTandasForTrack; },
  get getDefaultTandaSize() { return getDefaultTandaSize; },
  get getEffectiveTrackDurationMs() { return getEffectiveTrackDurationMs; },
  get playlistItems() { return playlistItems; },
  replacePlaylistTandaReferences: (previousId, savedId, hostedIndex) => {
    playlistItems = playlistItems.map((item, index) =>
      item?.kind === "tanda" && (item.tandaId === previousId || index === hostedIndex)
        ? { ...item, tandaId: savedId }
        : item,
    );
  },
  removePlaylistTandaSlots: (indices) => {
    for (const index of indices) playlistItems[index] = null;
    normalizePlaylist();
    clearPlaylistTarget();
  },
  get showTandaSaveChoiceModal() { return showTandaSaveChoiceModal; },
  get invalidateTrackTandaUsage() { return invalidateTrackTandaUsage; },
  get upsertTandaCache() { return upsertTandaCache; },
  get tandaCache() { return tandaCache; },
  get tandaDrafts() { return tandaDrafts; },
  set tandaDrafts(value) { tandaDrafts = value; },
  get createEmptyTanda() { return createEmptyTanda; },
  get selectedTandaId() { return selectedTandaId; },
  set selectedTandaId(value) { selectedTandaId = value; },
  get renderPlaylist() { return renderPlaylist; },
  get refreshNewCollectionTracks() { return refreshNewCollectionTracks; },
  get renderClipboard() { return renderClipboard; },
  get refreshSearch() { return refreshSearch; },
  get finalizeTandaDraft() { return finalizeTandaDraft; },
  get tandaEditorReturnTab() { return tandaEditorReturnTab; },
  set tandaEditorReturnTab(value) { tandaEditorReturnTab = value; },
  get clearPlaylistOpenTanda() { return clearPlaylistOpenTanda; },
  get persistedTandaIds() { return persistedTandaIds; },
  get showPlaylistTandaDeleteModal() { return showPlaylistTandaDeleteModal; },
  get clipboardCollections() { return clipboardCollections; },
  get selectedClipboardTandaId() { return selectedClipboardTandaId; },
  set selectedClipboardTandaId(value) { selectedClipboardTandaId = value; },
  get saveClipboardCollections() { return saveClipboardCollections; },
  get renderClipboardCollections() { return renderClipboardCollections; },
  get addTandaToClipboard() { return addTandaToClipboard; },
  get cloneTandaWithNewId() { return cloneTandaWithNewId; },
  get addTandaToPlaylist() { return addTandaToPlaylist; },
  get addTrackToClipboard() { return addTrackToClipboard; },
  get availableStyles() { return availableStyles; },
  get selectedStyles() { return selectedStyles; },
  set selectedStyles(value) { selectedStyles = value; },
  get toBaseStyleFilters() { return toBaseStyleFilters; },
  get loadStyles() { return loadStyles; },
  get updateSearchTabVisibility() { return updateSearchTabVisibility; },
});

const loadTandaDrafts = async () => {
  const playlistDrafts = tandaDrafts.filter((item) => item.origin === "playlist");
  const draft = createEmptyTanda();
  tandaDrafts = [...playlistDrafts, draft];
  selectedTandaId = draft.id;
};

const updatePlayingIndicators = () => {
  const active = resolveNowPlayingState();
  const activeId = active?.state.currentTrackId ?? null;
  const activeChannel = active?.channel ?? null;
  const cssEscape =
    typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape
      : (value: string) => value.replace(/["\\]/g, "\\$&");
  const clearRows = (trackId: string | null) => {
    if (!trackId) {
      return;
    }
    document
      .querySelectorAll<HTMLElement>(
        `.list-row[data-track-id="${cssEscape(trackId)}"]`,
      )
      .forEach((row) => {
        if (row.classList.contains("cortina-row")) {
          return;
        }
        row.classList.remove("playing", "playing-headphone");
      });
  };
  if (!activeId) {
    clearRows(lastPlayingIndicatorTrackId);
    lastPlayingIndicatorTrackId = null;
    return;
  }
  if (lastPlayingIndicatorTrackId && lastPlayingIndicatorTrackId !== activeId) {
    clearRows(lastPlayingIndicatorTrackId);
  }
  document
    .querySelectorAll<HTMLElement>(
      `.list-row[data-track-id="${cssEscape(activeId)}"]`,
    )
    .forEach((row) => {
      if (row.classList.contains("cortina-row")) {
        row.classList.remove("playing", "playing-headphone");
        return;
      }
      row.classList.add("playing");
      row.classList.toggle("playing-headphone", activeChannel === "headphone");
    });
  lastPlayingIndicatorTrackId = activeId;
};

const activeAudioFades = new WeakMap<HTMLAudioElement, symbol>();

const fadeBetween = (
  from: HTMLAudioElement | undefined,
  to: HTMLAudioElement,
  targetVolume: number,
  durationMs = 600,
  fromCortina = false,
) => {
  setAudioLevel(to, targetVolume);
  if (!from) {
    return;
  }
  if (durationMs <= 0) {
    activeAudioFades.delete(from);
    setAudioLevel(from, 0);
    from.pause();
    from.currentTime = 0;
    void releaseAudioDspRuntime(from);
    return;
  }
  void fadeOutAudio(from, durationMs, undefined, fromCortina).then((completed) => {
    if (!completed) return;
    from.pause();
    from.currentTime = 0;
    void releaseAudioDspRuntime(from);
  });
};

const {
  logPlaybackDiagnostic,
  applyOutputDevice,
  resolveOutputDeviceIdForChannel,
  notifyLighting,
  notifyLightingPlayback,
  buildOutputDiagnostics,
  formatOutputRoutingFailure,
  persistOutputDeviceSelection,
  closeAvLagCalibration,
  clearCalibrationFlashTimers,
  verifyOutputSelection,
  openAvLagCalibration,
  avLagCalibrationLoop,
  stopAvLagCalibration,
  startAvLagCalibration,
} = createAudioOutputRouting({
  get setStatus() { return setStatus; },
  get t() { return t; },
  get audioOutputRouteCandidates() { return audioOutputRouteCandidates; },
  get mainOutputSelect() { return mainOutputSelect; },
  get headphoneOutputSelect() { return headphoneOutputSelect; },
  get audioOutputs() { return audioOutputs; },
  get displayLagFlash() { return displayLagFlash; },
  get displayLagStatus() { return displayLagStatus; },
  get getDisplayLagSeconds() { return getDisplayLagSeconds; },
  get displayLagToggle() { return displayLagToggle; },
  get displayLagModal() { return displayLagModal; },
  get displayLagModalInput() { return displayLagModalInput; },
  get displayLagModalValue() { return displayLagModalValue; },
  get DEFAULT_OUTPUT_ID() { return DEFAULT_OUTPUT_ID; },
  get diagnosticsPlaybackLogResult() { return diagnosticsPlaybackLogResult; },
  get renderPlaybackDiagnosticsLog() { return renderPlaybackDiagnosticsLog; },
});

const resolveNextLiveTrackForCompression = () => {
  if (playlistPlayback.status !== "playing") {
    return null;
  }
  for (let playlistIndex = playlistPlayback.currentIndex; playlistIndex < playlistItems.length; playlistIndex += 1) {
    const item = playlistItems[playlistIndex];
    if (!item) {
      continue;
    }
    if (item.kind === "track") {
      if (playlistIndex === playlistPlayback.currentIndex) {
        continue;
      }
      return item.track;
    }
    const tanda = resolveTandaDraft(item.tandaId);
    if (!tanda) {
      continue;
    }
    const startSlot =
      playlistIndex === playlistPlayback.currentIndex &&
      playlistPlayback.activeTandaId === item.tandaId
        ? playlistPlayback.currentTrackIndex + 1
        : 0;
    for (let slot = startSlot; slot < tanda.trackSlots.length; slot += 1) {
      const trackId = tanda.trackSlots[slot];
      if (!trackId) {
        continue;
      }
      const track = trackCache.get(trackId);
      if (track) {
        return track;
      }
    }
  }
  return null;
};

const resolveFirstPlaylistTrackForCompression = () => {
  for (const item of playlistItems) {
    if (!item) {
      continue;
    }
    if (item.kind === "track") {
      return item.track;
    }
    const tanda = resolveTandaDraft(item.tandaId);
    if (!tanda) {
      continue;
    }
    for (const trackId of tanda.trackSlots) {
      if (!trackId) {
        continue;
      }
      const track = trackCache.get(trackId);
      if (track) {
        return track;
      }
    }
  }
  return null;
};

const resolvePlaylistCompressionCandidates = () => {
  const candidates: TrackRow[] = [];
  const seen = new Set<string>();
  const pushUnique = (track: TrackRow | null) => {
    if (!track || seen.has(track.id)) {
      return;
    }
    seen.add(track.id);
    candidates.push(track);
  };
  pushUnique(resolveFirstPlaylistTrackForCompression());
  pushUnique(resolveNextLiveTrackForCompression());
  return candidates;
};

const prefetchNextPlaylistCompression = async () => {
  const config = getAudioDynamicsConfig();
  if (!config.enabled) {
    return;
  }
  if (compressionPrefetchInFlight) {
    return;
  }
  compressionPrefetchInFlight = true;
  try {
    const tracks = resolvePlaylistCompressionCandidates();
    for (const track of tracks) {
      await requestCompressedSource(track, config);
    }
    if (window.tanda) {
      if (cortinaSets.length === 0) {
        await loadCortinaSets();
      }
      for (const setName of cortinaSets) {
        const setTracks = await loadCortinaTracks(setName);
        for (const track of setTracks) {
          if (prefetchedCortinaTrackIds.has(track.id)) {
            continue;
          }
          prefetchedCortinaTrackIds.add(track.id);
          await requestCompressedSource(track, config);
        }
      }
    }
  } finally {
    compressionPrefetchInFlight = false;
  }
};

const scheduleCompressionPrefetch = () => {
  if (compressionPrefetchTimer !== null) {
    window.clearTimeout(compressionPrefetchTimer);
  }
  compressionPrefetchTimer = window.setTimeout(() => {
    compressionPrefetchTimer = null;
    void prefetchNextPlaylistCompression();
  }, 120);
};

const playbackCompressionController = createPlaybackCompressionController({
  getAudioDynamicsConfig,
  requestCompressedSource,
  requestPlayableSource,
  setStatus: (message) => {
    if (statusEl) {
      statusEl.textContent = message;
    }
  },
  translate: t,
  requiresPlaybackTranscode,
  isCompressionRequestedForChannel: (channel, options) =>
    isCompressionRequestedForChannel(channel, options as PlayOptions | undefined),
  stopCompressedCompanion,
  ensureAudioDspRuntime,
  releaseAudioDspRuntime,
  applyOutputDevice,
  applyDynamicLevelToMain: () => applyDynamicLevelToChannel("main"),
  updateNowPlayingDisplay,
  resolveOutputDeviceIdForMain: () => resolveOutputDeviceIdForChannel("main"),
  shouldUseAudioDspForMainOutput: (deviceId) =>
    shouldUseAudioDspForOutput("main", deviceId),
  appMode: () => rendererUiStore.getState().appMode,
  playlistState: () => ({
    status: playlistPlayback.status,
    index: playlistPlayback.currentIndex,
    trackIndex: playlistPlayback.currentTrackIndex,
  }),
  logPlaybackDiagnostic: (payload) =>
    logPlaybackDiagnostic(
      payload as Parameters<NonNullable<typeof window.tanda>["logPlaybackDiagnostic"]>[0],
    ),
});

const {
  ensureMainCompressedCompanion,
  fadeOutAudio,
  playTrackForMode,
  playOnChannel,
  stopChannelPlayback,
  hasMainPlaybackRequest,
} = createChannelPlaybackController({
  get playbackCompressionController() { return playbackCompressionController; },
  get blockPlaybackForLibraryMaintenance() { return blockPlaybackForLibraryMaintenance; },
  get playRequestVersion() { return playRequestVersion; },
  get playback() { return playback; },
  get setMainCompressionDepthPercent() { return setMainCompressionDepthPercent; },
  get setStatus() { return setStatus; },
  get t() { return t; },
  get notifyLighting() { return notifyLighting; },
  get notifyLightingPlayback() { return notifyLightingPlayback; },
  getTrackEnergyScores: (trackId) => {
    if (!energyFeatureEnabled) return null;
    const track = trackCache.get(trackId);
    if (!track) return null;
    return {
      kineticEnergy: track.kinetic_energy_score ?? track.energy_score,
      expressiveEnergy: track.expressive_energy_score,
    };
  },
  get updateNowPlayingDisplay() { return updateNowPlayingDisplay; },
  get previewNowPlayingTrack() { return previewNowPlayingTrack; },
  get stopCompressedCompanion() { return stopCompressedCompanion; },
  get lastAppliedGainDbByChannel() { return lastAppliedGainDbByChannel; },
  get isCompressionRequestedForChannel() { return isCompressionRequestedForChannel; },
  get requestCompressedSource() { return requestCompressedSource; },
  get getAudioDynamicsConfig() { return getAudioDynamicsConfig; },
  get resolveOutputDeviceIdForChannel() { return resolveOutputDeviceIdForChannel; },
  get shouldUseAudioDspForOutput() { return shouldUseAudioDspForOutput; },
  get appMode() { return rendererUiStore.getState().appMode; },
  get MAX_GAIN_ONLY_STEP_DB() { return MAX_GAIN_ONLY_STEP_DB; },
  get MAX_GAIN_ONLY_STEP_DB_NON_LIVE() { return MAX_GAIN_ONLY_STEP_DB_NON_LIVE; },
  get gainForTrack() { return gainForTrack; },
  get applyAudioDynamicsToGain() { return applyAudioDynamicsToGain; },
  get getCortinaLevelPercent() { return getCortinaLevelPercent; },
  get applyOutputDevice() { return applyOutputDevice; },
  get logPlaybackDiagnostic() { return logPlaybackDiagnostic; },
  get playlistPlayback() { return playlistPlayback; },
  get buildOutputDiagnostics() { return buildOutputDiagnostics; },
  get formatOutputRoutingFailure() { return formatOutputRoutingFailure; },
  get updateWaveformSource() { return updateWaveformSource; },
  get getAdjustedTrimValues() { return getAdjustedTrimValues; },
  get syncCompressedCompanion() { return syncCompressedCompanion; },
  get cortinaAllowFull() { return cortinaAllowFull; },
  get activeAudioFades() { return activeAudioFades; },
  get cortinaAutoStopRevision() { return cortinaAutoStopRevision; },
  get cortinaStopRequested() { return cortinaStopRequested; },
  get applyDynamicLevelToChannel() { return applyDynamicLevelToChannel; },
  get AUDIO_DYNAMICS_ENABLED_KEY() { return AUDIO_DYNAMICS_ENABLED_KEY; },
  get getAudioDynamicsDepthPercent() { return getAudioDynamicsDepthPercent; },
  get fadeBetween() { return fadeBetween; },
  get prefetchNextPlaylistCompression() { return prefetchNextPlaylistCompression; },
  get isMainPlaybackActive() { return isMainPlaybackActive; },
  get showConfirmModal() { return showConfirmModal; },
  get cortinaDisplayPhase() { return cortinaDisplayPhase; },
  set cortinaDisplayPhase(value) { cortinaDisplayPhase = value; },
  get holdCortinaDisplayWhenIdle() { return holdCortinaDisplayWhenIdle; },
  set holdCortinaDisplayWhenIdle(value) { holdCortinaDisplayWhenIdle = value; },
  get isPerformanceStopFinalCortinaActive() { return isPerformanceStopFinalCortinaActive; },
  set isPerformanceStopFinalCortinaActive(value) { isPerformanceStopFinalCortinaActive = value; },
  get holdPerformanceStopDisplayBlankWhenIdle() { return holdPerformanceStopDisplayBlankWhenIdle; },
  set holdPerformanceStopDisplayBlankWhenIdle(value) { holdPerformanceStopDisplayBlankWhenIdle = value; },
  get isTrackEditorOpen() { return isTrackEditorOpen; },
  get openTrackEditor() { return openTrackEditor; },
  get getStopFadeSeconds() { return getStopFadeSeconds; },
  get renderPlaylist() { return renderPlaylist; },
  get performanceMarkerIndex() { return performanceMarkerIndex; },
  set performanceMarkerIndex(value) { performanceMarkerIndex = value; },
});

const { ensureAudioOutputs } = createAudioDeviceSettings({
  get audioOutputs() { return audioOutputs; },
  set audioOutputs(value) { audioOutputs = value; },
  get audioOutputRouteCandidates() { return audioOutputRouteCandidates; },
  set audioOutputRouteCandidates(value) { audioOutputRouteCandidates = value; },
  get headphoneAvailable() { return headphoneAvailable; },
  set headphoneAvailable(value) { headphoneAvailable = value; },
  get DEFAULT_OUTPUT_ID() { return DEFAULT_OUTPUT_ID; },
  get persistOutputDeviceSelection() { return persistOutputDeviceSelection; },
  get mainOutputSelect() { return mainOutputSelect; },
  get t() { return t; },
  get headphoneOutputSelect() { return headphoneOutputSelect; },
});

const setStatus = (message: string) => {
  if (statusEl) {
    statusEl.textContent = message;
  }
};

const maybeShowAnalysisRefreshPopup = async (version: number | null) => {
  const api = window.tanda;
  if (!api || version === null) return;
  try {
    let dismiss = false;
    const openLibrary = await showConfirmModal(
      t("analysisRefreshMessage"),
      t("analysisRefreshOpenLibrary"),
      {
        title: t("analysisRefreshTitle"),
        cancelLabel: t("analysisRefreshLater"),
        alternate: { label: t("analysisRefreshDismiss"), select: () => { dismiss = true; } },
      },
    );
    if (dismiss) await api.dismissAnalysisRefresh(version);
    if (openLibrary) {
      await setSettingsOpen(true);
      activateSettingsTab(tabButtons, tabPanels, "library");
      document.getElementById("library-scan-section")?.scrollIntoView({ block: "start" });
    }
  } catch (error) {
    console.warn("Could not check the library analysis version", error);
  }
};

const maybeShowReleaseUpdatePopup = async () => {
  if (
    releaseUpdatePromptShown ||
    !window.tanda?.getReleaseUpdateInfo ||
    !window.tanda?.openReleasePage
  ) {
    return;
  }
  try {
    const update = await window.tanda.getReleaseUpdateInfo();
    if (!update || releaseUpdatePromptShown ||
      localStorage.getItem(SKIPPED_RELEASE_VERSION_KEY) === update.latestVersion) {
      return;
    }
    releaseUpdatePromptShown = true;
    let skipVersion = false;
    const openReleasePage = await showConfirmModal(
      t("releaseUpdateMessage", {
        version: update.latestVersion,
      }),
      t("releaseUpdateOpen"),
      {
        title: t("releaseUpdateTitle"),
        cancelLabel: t("releaseUpdateLater"),
        alternate: { label: t("releaseUpdateSkip"), select: () => { skipVersion = true; } },
      },
    );
    if (skipVersion) localStorage.setItem(SKIPPED_RELEASE_VERSION_KEY, update.latestVersion);
    if (!openReleasePage) {
      return;
    }
    const result = await window.tanda.openReleasePage(update.releasesUrl);
    if (!result.ok) {
      setStatus(
        t("releaseUpdateOpenFailed", {
          message: result.error ?? t("statusUnknownError"),
        }),
      );
    }
  } catch {}
};

const buildActionButton = (
  labelKey: string,
  shortKey: string,
  action: string,
) => {
  const button = document.createElement("button");
  button.className = "action-button";
  button.dataset.action = action;
  const label = t(labelKey);
  if (action === "tanda-up" || action === "tanda-down") {
    const path =
      action === "tanda-up"
        ? "M12 5l6 6-1.4 1.4L12 7.8 7.4 12.4 6 11z"
        : "M12 19l-6-6 1.4-1.4 4.6 4.6 4.6-4.6 1.4 1.4z";
    button.innerHTML = `<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${path}"/></svg>`;
  } else {
    button.textContent = t(shortKey);
  }
  button.setAttribute("aria-label", label);
  button.title = label;
  return button;
};

const buildDuplicateIcon = (status: "partial" | "full") => {
  const icon = document.createElement("span");
  icon.className = `duplicate-icon ${status}`;
  if (status === "full") {
    const dot = document.createElement("span");
    dot.className = "duplicate-dot";
    icon.appendChild(dot);
    return icon;
  }
  const left = document.createElement("span");
  left.className = "duplicate-dot duplicate-left";
  const right = document.createElement("span");
  right.className = "duplicate-dot duplicate-right";
  icon.append(left, right);
  return icon;
};

const buildMoreButton = (
  duplicateStatus?: "partial" | "full",
  duplicateReason?: string,
  options?: {
    duplicateTrackId?: string;
    duplicateTandaTrackIds?: string[];
    allowDuplicateJump?: boolean;
  },
) => {
  const button = document.createElement("button");
  button.className = "action-button";
  button.dataset.action = "row-menu";
  const label = t("actionMore");
  if (duplicateStatus) {
    const duplicateLabel =
      duplicateStatus === "full" ? t("duplicateFull") : t("duplicatePartial");
    button.classList.add("duplicate-menu", duplicateStatus);
    const icon = buildDuplicateIcon(duplicateStatus);
    const allowDuplicateJump = options?.allowDuplicateJump ?? true;
    if (allowDuplicateJump) {
      icon.classList.add("duplicate-jump");
      if (options?.duplicateTrackId) {
        icon.dataset.duplicateTrackId = options.duplicateTrackId;
      }
      if (options?.duplicateTandaTrackIds && options.duplicateTandaTrackIds.length > 0) {
        icon.dataset.duplicateTandaTrackIds = options.duplicateTandaTrackIds.join(",");
        icon.dataset.duplicateStatus = duplicateStatus;
      }
      icon.title = t("duplicateJumpHint");
    } else {
      icon.classList.add("duplicate-indicator");
    }
    button.appendChild(icon);
    const reason = duplicateReason?.trim();
    const composite = reason
      ? `${label} · ${duplicateLabel} · ${reason}`
      : `${label} · ${duplicateLabel}`;
    button.setAttribute("aria-label", composite);
    button.title = reason
      ? `${duplicateLabel}\n${reason}`
      : `${label} · ${duplicateLabel}`;
  } else {
    button.textContent = "\u22EF";
    button.setAttribute("aria-label", label);
    button.title = label;
  }
  return button;
};

const buildDetailMenuButton = () => {
  const button = document.createElement("button");
  button.className = "action-button";
  button.dataset.action = "detail-menu";
  const label = t("actionMore");
  button.textContent = "\u22EF";
  button.setAttribute("aria-label", label);
  button.title = label;
  return button;
};

const buildNormalizedTandaKey = (trackIds: string[]) =>
  Array.from(new Set(trackIds.filter(Boolean))).sort().join("|");

const canonicalDuplicateTrackId = (trackId: string) =>
  [...(audioSimilarityController.similarityEquivalentTrackIds.get(trackId) ?? new Set([trackId]))].sort()[0] ?? trackId;

const buildCanonicalTandaKey = (trackIds: string[]) =>
  buildNormalizedTandaKey(trackIds.map(canonicalDuplicateTrackId));

const handleTandaDetailTrackClick = async (
  context: "search" | "clipboard" | "playlist",
  trackId: string,
  playlistIndex?: number,
) => {
  const track = trackCache.get(trackId) ?? resolveTrackById(trackId);
  if (!track) {
    return;
  }
  if (context === "playlist") {
    if (rendererUiStore.getState().appMode === "edit") {
      await playTrackForMode(track, {
        filePath: track.full_path,
        trackId: track.id,
        gainDb: track.gain_db ?? null,
      });
      return;
    }
    if (!Number.isFinite(playlistIndex ?? NaN) || (playlistIndex ?? -1) < 0) {
      return;
    }
    const isMainPlaying = Boolean(playback.main.active && !playback.main.active.paused);
    if (!shouldStartPlaylistFromClick(rendererUiStore.getState().appMode, isMainPlaying)) {
      return;
    }
    startPlaylistFrom(playlistIndex ?? -1, trackId);
    return;
  }
  await playTrackForMode(track, {
    filePath: track.full_path,
    trackId: track.id,
    gainDb: track.gain_db ?? null,
  });
};

const duplicateNavigation = createPlaylistDuplicateNavigation({
  get audioSimilarityController() { return audioSimilarityController; },
  get playlistItems() { return playlistItems; },
  get resolveTandaDraft() { return resolveTandaDraft; },
  get canonicalDuplicateTrackId() { return canonicalDuplicateTrackId; },
  get buildCanonicalTandaKey() { return buildCanonicalTandaKey; },
  get playlistListEl() { return playlistListEl; },
  get activateRightTab() { return activateRightTab; },
  get toggleTandaRow() { return toggleTandaRow; },
  get closeDetailMenus() { return closeDetailMenus; },
  get closeRowMenus() { return closeRowMenus; },
  get openRowMenuId() { return openRowMenuId; },
  set openRowMenuId(value) { openRowMenuId = value; },
  get playlistDuplicateFocusStatus() { return playlistDuplicateFocusStatus; },
  get renderPlaylist() { return renderPlaylist; },
  get t() { return t; },
  get resolveNowPlayingTrackLabel() { return resolveNowPlayingTrackLabel; },
  get trackCache() { return trackCache; },
  get lastUserInteractionAt() { return lastUserInteractionAt; },
  set lastUserInteractionAt(value) { lastUserInteractionAt = value; },
  get PLAYLIST_AUTO_CENTER_IDLE_MS() { return PLAYLIST_AUTO_CENTER_IDLE_MS; },
  get playlistPlayback() { return playlistPlayback; },
  get activeRightTab() { return rendererUiStore.getState().activeRightTab; },
});
const {
  getDuplicateReasonForTrack,
  buildPlaylistDuplicateIndexFromState,
  getDuplicateReasonForTanda,
  buildTandaDuplicateKey,
  buildPlaylistDuplicateCountsFromState,
  scrollPlaylistToIndex,
  startPlaylistDuplicateFocus,
  cancelPlaylistDuplicateFocusTimer,
  clearPlaylistDuplicateFocus,
  handleDuplicateJump,
  markUserInteraction,
  maybeAutoCenterPlaylist,
  focusPlaylistIndex,
} = duplicateNavigation;

const {
  closeDetailMenus,
  closeRowMenus,
  openTandaStyleVariantMenu,
  closeStyleVariantMenu,
  openStyleVariantMenu,
  getClipboardMoveTargets,
  toggleRowMenu,
  moveTrackBetweenClipboardCollections,
  moveTandaBetweenClipboardCollections,
  openTrackMoveTargetMenu,
  openTandaMoveTargetMenu,
  closeCollectionTargetMenu,
} = createRendererRowMenus({
  get openRowMenuId() { return openRowMenuId; },
  set openRowMenuId(value) { openRowMenuId = value; },
  get styleVariantMenuEl() { return styleVariantMenuEl; },
  set styleVariantMenuEl(value) { styleVariantMenuEl = value; },
  get collectionTargetMenuEl() { return collectionTargetMenuEl; },
  set collectionTargetMenuEl(value) { collectionTargetMenuEl = value; },
  get selectedStyles() { return selectedStyles; },
  set selectedStyles(value) { selectedStyles = value; },
  get loadStyles() { return loadStyles; },
  get refreshSearch() { return refreshSearch; },
  get renderClipboard() { return renderClipboard; },
  get clipboardCollections() { return clipboardCollections; },
  commitClipboardCollections: (collections) => commitClipboardCollections(collections),
  get isPinnedCollectionId() { return isPinnedCollectionId; },
  get getActiveCollection() { return getActiveCollection; },
  get isReadOnlyCollectionId() { return isReadOnlyCollectionId; },
  get resolveTrackById() { return resolveTrackById; },
  get addTrackToCollection() { return addTrackToCollection; },
  get activeClipboardCollectionId() { return activeClipboardCollectionId; },
  set activeClipboardCollectionId(value) { activeClipboardCollectionId = value; },
  get includedClipboardCollectionIds() { return includedClipboardCollectionIds; },
  set includedClipboardCollectionIds(value) { includedClipboardCollectionIds = value; },
  get selectedClipboardTrackId() { return selectedClipboardTrackId; },
  set selectedClipboardTrackId(value) { selectedClipboardTrackId = value; },
  get selectedClipboardTandaId() { return selectedClipboardTandaId; },
  set selectedClipboardTandaId(value) { selectedClipboardTandaId = value; },
  get saveClipboardCollections() { return saveClipboardCollections; },
  get renderClipboardCollections() { return renderClipboardCollections; },
  get addTandaToCollection() { return addTandaToCollection; },
});

const openTandaInDesigner = (
  tandaId: string,
  source?: TandaDraft | null,
  returnTab?: RightPanelTab | null,
) => {
  tandaEditorReturnTab = returnTab ?? null;
  tandaEditorHostTab = resolveTandaEditorHost(returnTab, playlistOpenTandaIndex);
  const shouldHostInPlaylist = tandaEditorHostTab === "playlist-tab";
  const origin = shouldHostInPlaylist ? "playlist" : "designer";
  const incomingSource =
    source ??
    resolveTandaDraft(tandaId) ??
    tandaCache.get(tandaId) ??
    clipboardTandas.find((item) => item.id === tandaId) ??
    null;
  // If the designer has no non-empty drafts yet, replace any placeholder empties
  // with the explicitly opened non-empty tanda.
  if (!shouldHostInPlaylist && incomingSource && !isTandaEmpty(incomingSource)) {
    const designerDrafts = tandaDrafts.filter((item) => item.origin !== "playlist");
    const hasNonEmptyDesignerDraft = designerDrafts.some((item) => !isTandaEmpty(item));
    if (!hasNonEmptyDesignerDraft) {
      const emptyIds = new Set(
        designerDrafts.filter((item) => isTandaEmpty(item)).map((item) => item.id),
      );
      if (emptyIds.size > 0) {
        tandaDrafts = tandaDrafts.filter((item) => !emptyIds.has(item.id));
        if (selectedTandaId && emptyIds.has(selectedTandaId)) {
          selectedTandaId = null;
        }
      }
    }
  }
  if (incomingSource) {
    ensureTandaDraft(incomingSource, origin);
  } else {
    const cached = resolveTandaDraft(tandaId);
    if (cached) {
      ensureTandaDraft(cached, origin);
    }
  }
  setActiveTanda(tandaId);
  preserveDesignerSourceStylesOnNextTabActivation = true;
  activateRightTab(tandaEditorHostTab ?? "tanda-designer-tab");
  renderTandaDesigner();
};

const finalizeTandaDraft = (
  tanda: TandaDraft,
  returnTab?: RightPanelTab | null,
) => {
  ({ playlistItems, tandaDrafts, selectedTandaId } = finalizeTandaOwnership(tanda, returnTab, {
    playlistItems, tandaDrafts, tandaCache, persistedTandaIds, clipboardCollections, createEmptyTanda,
  }));
  renderTandaDesigner();
  if (returnTab) {
    activateRightTab(returnTab);
  }
  if (returnTab === "playlist-tab") {
    clearPlaylistOpenTanda();
  }
  const openIndex = getOpenPlaylistTandaIndex();
  if (openIndex !== null) {
    const item = playlistItems[openIndex];
    if (item?.kind === "tanda" && item.tandaId === tanda.id) {
      clearPlaylistOpenTanda();
    }
  }
  renderPlaylist();
};

const getHeadphoneActiveTrackId = () => {
  const state = playback.headphone;
  if (!state.active || state.active.paused || !state.currentTrackId) {
    return null;
  }
  return state.currentTrackId;
};

const updateHeadphoneButtonIndicators = () => {
  const activeTrackId = getHeadphoneActiveTrackId();
  document
    .querySelectorAll<HTMLButtonElement>(".headphone-button[data-track-id]")
    .forEach((button) => {
      const trackId = button.dataset.trackId ?? "";
      button.classList.toggle("active", Boolean(activeTrackId) && trackId === activeTrackId);
    });
};

const trackTandaUsageCache = new Map<string, TrackTandaUsage>();
const pendingTrackTandaUsageIds = new Set<string>();
let trackTandaUsageTimer: number | null = null;

const isTrackUsedInOtherTanda = (
  usage: TrackTandaUsage | undefined,
  editedTanda: TandaDraft,
) => {
  if (!usage) return false;
  const editedSavedIds = new Set(
    [editedTanda.id, editedTanda.masterTandaId].filter(Boolean) as string[],
  );
  return usage.tandaIds.some((id) => !editedSavedIds.has(id));
};

const applyTrackTandaUsageToRows = (usage: TrackTandaUsage) => {
  const escape = typeof CSS !== "undefined" && typeof CSS.escape === "function"
    ? CSS.escape
    : (value: string) => value.replace(/["\\]/g, "\\$&");
  const count = usage.tandaIds.length;
  document.querySelectorAll<HTMLElement>(
    `.track-row[data-track-id="${escape(usage.trackId)}"]`,
  ).forEach((row) => {
    const primary = row.querySelector<HTMLElement>(".track-primary");
    let badge = primary?.querySelector<HTMLElement>(".track-tanda-count") ?? null;
    if (count > 0 && primary && !badge) {
      badge = document.createElement("span");
      badge.className = "track-tanda-count";
      primary.appendChild(badge);
    }
    if (badge) {
      if (count === 0) badge.remove();
      else {
        badge.textContent = `${count}`;
        badge.title = t("trackTandaCount", { count });
        badge.setAttribute("aria-label", badge.title);
      }
    }
    const menu = row.querySelector<HTMLElement>(":scope > .row-actions > .row-menu");
    let action = menu?.querySelector<HTMLButtonElement>('[data-action="find-track-tandas"]') ?? null;
    if (count > 0 && menu && !action) {
      action = buildActionButton("actionFindTandas", "actionFindTandasShort", "find-track-tandas");
      const searchAction = menu.querySelector('[data-action="search-track"]');
      searchAction?.after(action);
    } else if (count === 0) action?.remove();
  });
  document.querySelectorAll<HTMLElement>(
    `.tanda-detail-line[data-track-id="${escape(usage.trackId)}"]`,
  ).forEach((line) => {
    const menu = line.querySelector<HTMLElement>(".tanda-detail-menu");
    let action = menu?.querySelector<HTMLButtonElement>('[data-action="find-track-tandas"]') ?? null;
    if (count > 0 && menu && !action) {
      action = buildActionButton("actionFindTandas", "actionFindTandasShort", "find-track-tandas");
      action.classList.add("detail-search");
      menu.querySelector('[data-action="search-track"]')?.after(action);
    } else if (count === 0) action?.remove();
  });
  document.querySelectorAll<HTMLElement>(
    `.tanda-track-row[data-track-id="${escape(usage.trackId)}"]`,
  ).forEach((row) => {
    const editedTanda = row.dataset.tandaId
      ? resolveTandaDraft(row.dataset.tandaId)
      : null;
    const hasOtherTanda = editedTanda
      ? isTrackUsedInOtherTanda(usage, editedTanda)
      : count > 0;
    const menu = row.querySelector<HTMLElement>(".tanda-track-menu");
    let action = menu?.querySelector<HTMLButtonElement>(
      '[data-action="tanda-find-track-tandas"]',
    ) ?? null;
    if (hasOtherTanda && menu && !action) {
      action = buildActionButton(
        "actionFindTandas",
        "actionFindTandasShort",
        "tanda-find-track-tandas",
      );
      const searchAction = menu.querySelector('[data-action="tanda-search-track"]');
      action.disabled = (searchAction as HTMLButtonElement | null)?.disabled ?? false;
      searchAction?.after(action);
    } else if (!hasOtherTanda) {
      action?.remove();
    }
  });
};

const queueTrackTandaUsage = (trackId: string) => {
  const cached = trackTandaUsageCache.get(trackId);
  if (cached) {
    window.setTimeout(() => applyTrackTandaUsageToRows(cached), 0);
    return;
  }
  pendingTrackTandaUsageIds.add(trackId);
  if (trackTandaUsageTimer !== null) return;
  trackTandaUsageTimer = window.setTimeout(async () => {
    trackTandaUsageTimer = null;
    const ids = [...pendingTrackTandaUsageIds];
    pendingTrackTandaUsageIds.clear();
    if (!window.tanda || ids.length === 0) return;
    const chunks = Array.from(
      { length: Math.ceil(ids.length / 250) },
      (_, index) => ids.slice(index * 250, (index + 1) * 250),
    );
    const rows = (await Promise.all(
      chunks.map((chunk) => window.tanda!.getTrackTandaUsage(chunk)),
    )).flat();
    rows.forEach((usage) => {
      trackTandaUsageCache.set(usage.trackId, usage);
      applyTrackTandaUsageToRows(usage);
    });
  }, 0);
};

const invalidateTrackTandaUsage = () => {
  trackTandaUsageCache.clear();
  document.querySelectorAll<HTMLElement>(".track-row[data-track-id], .tanda-detail-line[data-track-id]")
    .forEach((row) => {
      const trackId = row.dataset.trackId;
      if (trackId) queueTrackTandaUsage(trackId);
    });
};

const buildHeadphoneButton = (trackId?: string | null) => {
  const button = document.createElement("button");
  button.className = "headphone-button";
  button.dataset.action = "headphone";
  if (trackId) {
    button.dataset.trackId = trackId;
  }
  const label = t("headphonePreview");
  button.setAttribute("aria-label", label);
  button.title = label;
  if (trackId && getHeadphoneActiveTrackId() === trackId) {
    button.classList.add("active");
  }
  return button;
};

const { renderSearchResults, renderTrackRow } = createTrackResultsView({
  get getActiveCollection() { return getActiveCollection; },
  get isReadOnlyCollectionId() { return isReadOnlyCollectionId; },
  get resolveNowPlayingState() { return resolveNowPlayingState; },
  get queueTrackTandaUsage() { return queueTrackTandaUsage; },
  get trackTandaUsageCache() { return trackTandaUsageCache; },
  get headphoneAvailable() { return headphoneAvailable; },
  get buildHeadphoneButton() { return buildHeadphoneButton; },
  get buildActionButton() { return buildActionButton; },
  get getDuplicateReasonForTrack() { return getDuplicateReasonForTrack; },
  get buildMoreButton() { return buildMoreButton; },
  get t() { return t; },
  get searchTracksEl() { return searchTracksEl; },
  get buildPlaylistDuplicateIndexFromState() { return buildPlaylistDuplicateIndexFromState; },
  get searchState() { return rendererUiStore.getState().search; },
  get updateTabCount() { return updateTabCount; },
  isEnergyEnabled,
});

const updateTabCount = (
  panel: Element | null,
  tabId: string,
  count: number,
) => {
  if (!panel) {
    return;
  }
  const button = panel.querySelector<HTMLButtonElement>(
    `.tab-bar button[data-tab="${tabId}"]`,
  );
  if (!button) {
    return;
  }
  const labelKey = button.dataset.i18n;
  const baseLabel = labelKey ? t(labelKey) : button.textContent ?? "";
  button.textContent = `${baseLabel} (${count})`;
};

const getPlaylistCount = () =>
  playlistItems.filter((item) => item !== null).length;

const getTandaStyleBadge = (tanda: TandaDraft) => {
  if (tanda.styles.length === 0) {
    return "?";
  }
  const styleMap = getPlaylistStyleMap();
  const codes = Object.entries(styleMap)
    .filter(([, styles]) =>
      tanda.styles.some((style) => matchesSequenceStyle(style, styles)),
    )
    .map(([code]) => code);
  if (codes.length === 1) {
    return codes[0];
  }
  if (codes.length > 1) {
    return `${codes[0]}+`;
  }
  return "?";
};

const {
  getInstrumentalLabel,
  buildTandaSummaryText,
  getTandaSortKey,
  buildTandaExpandedSummaryText,
  buildTandaDetailLines,
} = createTandaPresentation({
  getTrack: (id) => trackCache.get(id),
  getEffectiveTrackDurationMs,
  formatTime,
  resolveNowPlayingTrackLabel,
  t,
});

const getSearchPanel = () => searchTracksEl?.closest(".panel") ?? null;

const getSearchController = () => {
  if (searchController) {
    return searchController;
  }
  searchController = createSearchController<TrackRow>({
    searchPageSize: SEARCH_PAGE_SIZE,
    restoreExactResults: () => {
      const exact = exactTrackTandaSearch;
      if (!exact) return false;
      if ((searchInput?.value.trim() ?? "") !== exact.query) {
        exactTrackTandaSearch = null;
        return false;
      }
      patchSearchState({ items: exact.tracks, total: exact.tracks.length,
        offsetStart: 0, isLoading: false, lastQuery: exact.query });
      tandaSearchResults = exact.tandas;
      renderSearchResults();
      renderTandaSearchResults(true);
      return true;
    },
    getWindowApi: () =>
      window.tanda
        ? {
            searchTracks: window.tanda.searchTracks,
            searchTrackCount: window.tanda.searchTrackCount,
            searchTandaCount: async (params) => {
              const tandaParams = {
                ...params,
                size: getTandaSearchSizeFilter(),
              };
              const api = window.tanda!;
              const count = typeof api.searchTandaCount === "function"
                ? await api.searchTandaCount(tandaParams)
                : 0;
              if (count > 0) {
                return count;
              }
              return (await api.searchTandas(tandaParams)).length;
            },
            searchJumpIndex: window.tanda.searchJumpIndex,
            searchJumpToPrefix: window.tanda.searchJumpToPrefix,
          }
        : null,
    getState: () => rendererUiStore.getState().search,
    setState: setSearchState,
    patchState: patchSearchState,
    getSearchParams,
    applySearchUiState,
    getRefreshVersion: searchRequests.getRefreshRevision,
    incrementRefreshVersion: searchRequests.nextRefreshRevision,
    setTrackInCache: (track) => trackCache.set(track.id, track),
    renderSearchResults,
    updateSearchSortDefaults,
    updateTabCount: (count) =>
      updateTabCount(searchTracksEl?.closest(".panel") ?? null, "search-tracks", count),
    updateTandaTabCount: (count) =>
      updateTabCount(searchTandasEl?.closest(".panel") ?? null, "search-tandas", count),
    updateJumpIndex: (params) => updateJumpIndex(params as ReturnType<typeof getSearchParams>),
    loadTandaSearchResults,
    getActiveSearchTab: () => rendererUiStore.getState().activeSearchTab,
    getSearchListBody: () => searchListBody,
    getSearchListMetrics: () =>
      searchListBody
        ? {
            scrollTop: searchListBody.scrollTop,
            clientHeight: searchListBody.clientHeight,
            scrollHeight: searchListBody.scrollHeight,
          }
        : null,
    setSearchListScrollTop: (top) => {
      if (searchListBody) {
        searchListBody.scrollTop = top;
      }
    },
  });
  return searchController;
};

const runSearchQuery = (
  query: string,
  allowEmpty = false,
  preferredTab?: SearchTab,
  preserveEnergySearch = false,
) => {
  if (!searchInput) {
    return;
  }
  exactTrackTandaSearch = null;
  if (!preserveEnergySearch) activeEnergySearch = null;
  const controller = getSearchController();
  controller.runSearchQuery(query, allowEmpty, {
    setInputValue: (value) => {
      searchInput.value = value;
    },
    schedule: searchRequests.scheduleQuery,
    setActiveSearchTab: (tab) => {
      setActiveSearchTabState(tab);
      updateSearchTabVisibility();
      activatePanelTab(getSearchPanel(), tab);
    },
  }, preferredTab);
};

const buildSearchQueryForTrack = (track: TrackRow) => {
  return dedupeQueryTokens(buildTrackSimilarityQuery(track));
};

const resolveSearchStylesForTrack = (track: TrackRow) => {
  return resolveTrackSearchStyles({
    trackStyle: track.genre,
    availableStyles,
  });
};

const runSearchForTrack = (track: TrackRow, preferredStyles?: string[]) => {
  const styles = preferredStyles ?? resolveSearchStylesForTrack(track);
  if (styles.length > 0 || selectedStyles.length > 0) {
    // Track similarity is an exact-style operation. Base styles still expand
    // through getExpandedStyleFilter(), but an explicit variant must remain
    // exact instead of admitting every variant in its family.
    selectedStyles = [...styles];
    loadStyles();
  }
  runSearchQuery(buildSearchQueryForTrack(track), true, "search-tracks");
};

const runFindTandasForTrack = async (track: TrackRow) => {
  if (!window.tanda || !searchInput) return;
  // Exact results must supersede queued and in-flight text searches.
  const version = searchRequests.beginExactSearch();
  try {
    const usage = (await window.tanda.getTrackTandaUsage([track.id]))[0];
    if (version !== searchRequests.getRefreshRevision()) return;
    if (!usage) return;
    const ids = [track.id, ...usage.recordingTrackIds.filter((id) => id !== track.id)];
    const tracks = await window.tanda.getTracksByIds(ids);
    const order = new Map(ids.map((id, index) => [id, index]));
    tracks.sort((left, right) => (order.get(left.id) ?? ids.length) - (order.get(right.id) ?? ids.length));
    const matchingTandas = await window.tanda.getTandasByIds(usage.tandaIds);
    if (version !== searchRequests.getRefreshRevision()) return;
    trackTandaUsageCache.set(track.id, usage);
    tracks.forEach((item) => trackCache.set(item.id, item));
    matchingTandas.forEach(upsertTandaCache);
    tandaSearchResults = matchingTandas.map((tanda) => ({
      id: tanda.id,
      name: tanda.name,
      styles: [...tanda.styles],
      rating: tanda.rating,
      instrumental: tanda.instrumental,
      total_duration_ms: tanda.total_duration_ms,
      slot_count: tanda.slot_count,
      track_count: tanda.track_slots.filter(Boolean).length,
    }));
    exactTrackTandaSearch = {
      query: track.title.trim(), tracks, tandas: tandaSearchResults,
    };
    searchInput.value = track.title;
    selectedStyles = [];
    loadStyles();
    setSearchState({
      ...rendererUiStore.getState().search,
      items: tracks,
      total: tracks.length,
      offsetStart: 0,
      isLoading: false,
      lastQuery: track.title,
    });
    renderSearchResults();
    renderTandaSearchResults(true);
    setActiveSearchTabState("search-tandas");
    updateSearchTabVisibility();
    // Show the tab without its click handler launching a general text search.
    const panel = getSearchPanel();
    const button = panel?.querySelector<HTMLElement>('button[data-tab="search-tandas"]');
    if (panel && button) showPanelTab(button, panel, "search-tandas");
  } catch (error) {
    console.warn("Could not find tandas for track", error);
  } finally {
    if (version === searchRequests.getRefreshRevision()) {
      patchSearchState({ isLoading: false });
      applySearchUiState("idle", version, rendererUiStore.getState().search.total);
    }
  }
};

const resolveSearchStylesForPlaylistIndex = (index: number) => {
  const item = playlistItems[index] ?? null;
  if (item?.kind === "tanda") {
    const tanda = resolveTandaDraft(item.tandaId);
    if (tanda) {
      const tracks = resolvePlaylistTracks(item);
      const tandaStyles = resolveSearchStylesForTanda(tanda, tracks);
      if (tandaStyles.length > 0) {
        return tandaStyles;
      }
    }
  }
  const rule = getRuleForSlot(index);
  if (!rule?.code) {
    return [] as string[];
  }
  return [...(getPlaylistStyleMap()[rule.code] ?? [])]
    .map((style) => splitStyleLabel(style).base || normalizeStyleName(style))
    .filter(Boolean);
};


const getClipboardTrackFilterText = (track: TrackRow) =>
  buildTrackSearchQuery(track).toLowerCase();

const getClipboardTandaFilterText = (tanda: TandaDraft) => {
  return buildClipboardTandaFilterText({
    tandaName: tanda.name ?? "",
    styles: tanda.styles,
    trackIds: tanda.trackSlots,
    resolveTrackText: (trackId) => {
      const track = trackCache.get(trackId);
      if (!track) {
        return null;
      }
      return buildTrackSearchQuery(track) || null;
    },
  });
};

const clearPlaylistFilterTimer = () => {
  if (playlistFilterClearTimer !== undefined) {
    window.clearTimeout(playlistFilterClearTimer);
    playlistFilterClearTimer = undefined;
  }
};

const clearPlaylistFilter = () => {
  clearPlaylistFilterTimer();
  playlistFilterOrchestra = null;
  playlistFilterTandaIds = null;
  if (rendererUiStore.getState().playlistFilterText && getPlaylistTargetIndex() !== null) {
    centerPlaylistTargetOnNextRender = true;
  }
  setPlaylistFilterTextState("");
  if (playlistFilterInput) {
    playlistFilterInput.value = "";
  }
  renderPlaylist();
};

const schedulePlaylistFilterAutoClear = () => {
  clearPlaylistFilterTimer();
  if (!rendererUiStore.getState().playlistFilterText) {
    return;
  }
  const runCheck = () => {
    if (!rendererUiStore.getState().playlistFilterText) {
      clearPlaylistFilterTimer();
      return;
    }
    const remainingMs = computeAutoClearRemainingMs({
      lastInteractionAt: lastUserInteractionAt,
      now: Date.now(),
      idleMs: PLAYLIST_FILTER_AUTO_CLEAR_MS,
    });
    if (remainingMs <= 0) {
      clearPlaylistFilter();
      return;
    }
    playlistFilterClearTimer = window.setTimeout(runCheck, Math.max(remainingMs, 250));
  };
  runCheck();
};

const getPlaylistTrackFilterText = (track: TrackRow) =>
  buildTrackSearchQuery(track).toLowerCase();

const getPlaylistTandaFilterText = (tanda: TandaDraft) =>
  getClipboardTandaFilterText(tanda);

const getPlaylistTrackCanonicalArtists = (track: TrackRow) => {
  const canonical =
    resolveCanonicalArtistName(track.artist_summary || track.artist || "") ||
    t("nowPlayingUnknown");
  return [canonical];
};

const getPlaylistTandaCanonicalArtists = (tanda: TandaDraft) =>
  tanda.trackSlots.reduce<string[]>((artists, trackId) => {
    if (!trackId) {
      return artists;
    }
    const track = trackCache.get(trackId);
    if (!track) {
      return artists;
    }
    const canonical =
      resolveCanonicalArtistName(track.artist_summary || track.artist || "") ||
      t("nowPlayingUnknown");
    if (!artists.includes(canonical)) {
      artists.push(canonical);
    }
    return artists;
  }, []);

const buildSearchQueryForTanda = (tanda: TandaDraft) => {
  const tracks = tanda.trackSlots
    .map((trackId) => (trackId ? trackCache.get(trackId) ?? null : null))
    .filter(Boolean) as TrackRow[];
  return dedupeQueryTokens(
    buildTandaSearchQuery({
      name: tanda.name,
      tracks,
    }),
  );
};

const resolveSearchStylesForTanda = (
  tanda: TandaDraft,
  tracks: TrackRow[],
) =>
  Array.from(
    new Set(
      resolveTandaSearchStyles({
    tandaStyles: tanda.styles,
    tracks,
    availableStyles,
      }).map((style) => splitStyleLabel(style).base || normalizeStyleName(style)),
    ),
  ).filter(Boolean);

const runSearchForTanda = (tanda: TandaDraft, preferredStyles?: string[]) => {
  const tracks = tanda.trackSlots
    .map((trackId) => (trackId ? trackCache.get(trackId) ?? null : null))
    .filter(Boolean) as TrackRow[];
  const styles = preferredStyles ?? resolveSearchStylesForTanda(tanda, tracks);
  if (styles.length > 0 || selectedStyles.length > 0) {
    selectedStyles = toBaseStyleFilters(styles);
    loadStyles();
  }
  runSearchQuery(buildSearchQueryForTanda(tanda), true, "search-tandas");
};

const resolveTandaForSearch = (tandaId: string) =>
  resolveSearchResultTanda({
    cached: tandaCache.get(tandaId) ?? null,
    clipboard: clipboardTandas.find((item) => item.id === tandaId) ?? null,
    draft: tandaDrafts.find((item) => item.id === tandaId) ?? null,
  });

const { toggleTandaRow, renderTandaSearchResults, loadTandaSearchResults, renderTandaRow } = createTandaResultsView({
  get getActiveCollection() { return getActiveCollection; },
  get isReadOnlyCollectionId() { return isReadOnlyCollectionId; },
  get buildActionButton() { return buildActionButton; },
  get playlistTargetIndex() { return playlistTargetIndex; },
  get getTandaStyleBadge() { return getTandaStyleBadge; },
  get isCortinaEnabled() { return isCortinaEnabled; },
  get buildTandaSummaryText() { return buildTandaSummaryText; },
  get buildTandaExpandedSummaryText() { return buildTandaExpandedSummaryText; },
  get buildTandaDetailLines() { return buildTandaDetailLines; },
  get queueTrackTandaUsage() { return queueTrackTandaUsage; },
  get handleTandaDetailTrackClick() { return handleTandaDetailTrackClick; },
  get buildDetailMenuButton() { return buildDetailMenuButton; },
  get closeDetailMenus() { return closeDetailMenus; },
  get headphoneAvailable() { return headphoneAvailable; },
  get buildHeadphoneButton() { return buildHeadphoneButton; },
  get trackTandaUsageCache() { return trackTandaUsageCache; },
  get trackCache() { return trackCache; },
  get addTrackToClipboard() { return addTrackToClipboard; },
  get closeRowMenus() { return closeRowMenus; },
  get isPlaylistTandaSlotLocked() { return isPlaylistTandaSlotLocked; },
  get getDuplicateReasonForTanda() { return getDuplicateReasonForTanda; },
  get buildTandaDuplicateKey() { return buildTandaDuplicateKey; },
  get buildMoreButton() { return buildMoreButton; },
  get isUnsavedTanda() { return isUnsavedTanda; },
  get t() { return t; },
  get resolveTandaDraft() { return resolveTandaDraft; },
  get searchTandasEl() { return searchTandasEl; },
  get buildPlaylistDuplicateIndexFromState() { return buildPlaylistDuplicateIndexFromState; },
  get getTandaSearchSizeFilter() { return getTandaSearchSizeFilter; },
  get tandaSearchResults() { return tandaSearchResults; },
  set tandaSearchResults(value) { tandaSearchResults = value; },
  get updateTabCount() { return updateTabCount; },
  get tandaCache() { return tandaCache; },
  get clipboardTandas() { return clipboardTandas; },
  get tandaDrafts() { return tandaDrafts; },
  getTandaSearchRevision: searchRequests.getTandaRevision,
  nextTandaSearchRevision: searchRequests.nextTandaRevision,
  get ratingFilter() { return ratingFilter; },
  get searchInput() { return searchInput; },
  get getExpandedStyleFilter() { return getExpandedStyleFilter; },
  get getSearchParams() { return getSearchParams; },
  get upsertTandaCache() { return upsertTandaCache; },
  isEnergyEnabled,
});

const resolveCanonicalArtistName = (rawArtist: string) =>
  orchestraRegistryController.resolveCanonical(rawArtist) ?? summarizeArtistName(rawArtist) ?? rawArtist;

const { renderClipboard } = createClipboardContentController({
  get resolveCanonicalArtistName() { return resolveCanonicalArtistName; },
  get playlistItems() { return playlistItems; },
  get resolveTandaDraft() { return resolveTandaDraft; },
  get resolvePlaylistTracks() { return resolvePlaylistTracks; },
  get ensureSmartCollectionCaches() { return ensureSmartCollectionCaches; },
  get allTracksForSmartCollections() { return allTracksForSmartCollections; },
  get allTandasForSmartCollections() { return allTandasForSmartCollections; },
  get playCounts() { return playCounts; },
  get resolveNowPlayingTrackLabel() { return resolveNowPlayingTrackLabel; },
  get SMART_COLLECTION_LIMIT() { return SMART_COLLECTION_LIMIT; },
  get getTandaSortKey() { return getTandaSortKey; },
  get getDefaultTandaSize() { return getDefaultTandaSize; },
  get normalizeTrackTitleForAutofill() { return normalizeTrackTitleForAutofill; },
  get getTandaTracks() { return getTandaTracks; },
  get collectionIsSmart() { return collectionIsSmart; },
  get clipboardCollections() { return clipboardCollections; },
  get unstyledTrackIds() { return unstyledTrackIds; },
  get styleReviewTrackIds() { return styleReviewTrackIds; },
  get clipTracksEl() { return clipTracksEl; },
  get clipboardRenderVersion() { return clipboardRenderVersion; },
  set clipboardRenderVersion(value) { clipboardRenderVersion = value; },
  get ratingFilter() { return ratingFilter; },
  get setStatus() { return setStatus; },
  get t() { return t; },
  get getVisibleCollectionIds() { return getVisibleCollectionIds; },
  get ensureClipboardTracksLoaded() { return ensureClipboardTracksLoaded; },
  get ensureClipboardTandasLoaded() { return ensureClipboardTandasLoaded; },
  get clipboardTracks() { return clipboardTracks; },
  set clipboardTracks(value) { clipboardTracks = value; },
  get trackCache() { return trackCache; },
  get clipboardTandas() { return clipboardTandas; },
  set clipboardTandas(value) { clipboardTandas = value; },
  get createPlaceholderTanda() { return createPlaceholderTanda; },
  get saveClipboardCollections() { return saveClipboardCollections; },
  get getActiveStyleFilter() { return getActiveStyleFilter; },
  get clipboardFilterText() { return rendererUiStore.getState().clipboardFilterText; },
  get activeClipboardCollectionId() { return activeClipboardCollectionId; },
  get includedClipboardCollectionIds() { return includedClipboardCollectionIds; },
  get buildPlaylistDuplicateIndexFromState() { return buildPlaylistDuplicateIndexFromState; },
  get selectedClipboardTrackId() { return selectedClipboardTrackId; },
  get styleMatchesFilter() { return styleMatchesFilter; },
  get getClipboardTrackFilterText() { return getClipboardTrackFilterText; },
  get renderTrackRow() { return renderTrackRow; },
  get applyPulseToRow() { return applyPulseToRow; },
  get pulseClipboardTrackIds() { return pulseClipboardTrackIds; },
  get updateTabCount() { return updateTabCount; },
  get clipTandasEl() { return clipTandasEl; },
  get getTandaSearchSizeFilter() { return getTandaSearchSizeFilter; },
  get getClipboardTandaFilterText() { return getClipboardTandaFilterText; },
  get renderTandaRow() { return renderTandaRow; },
  get selectedClipboardTandaId() { return selectedClipboardTandaId; },
  get pulseClipboardTandaIds() { return pulseClipboardTandaIds; },
});

const {
  normalizePlaylist,
  recomputePlaylistMismatches,
  savePlaylistToStorage,
  initializeTransferActions,
  loadPlaylistFromStorage,
} = createPlaylistPersistenceController({
  get playlistItems() { return playlistItems; },
  set playlistItems(value) { playlistItems = value; },
  get resolveTandaDraft() { return resolveTandaDraft; },
  get validateTandaForSlot() { return validateTandaForSlot; },
  get liveTandaEdit() { return liveTandaEdit; },
  get getCortinaRowTrack() { return getCortinaRowTrack; },
  get getCortinaSet() { return getCortinaSet; },
  get cortinaOverrideByIndex() { return cortinaOverrideByIndex; },
  get trackCache() { return trackCache; },
  get PLAYLIST_STORAGE_KEY() { return PLAYLIST_STORAGE_KEY; },
  get upsertTandaCache() { return upsertTandaCache; },
  get ensureTandaDraft() { return ensureTandaDraft; },
  get performanceMarkerIndex() { return performanceMarkerIndex; },
  set performanceMarkerIndex(value) { performanceMarkerIndex = value; },
  get resetCortinaPlans() { return resetCortinaPlans; },
  get cortinaPlannedByIndex() { return cortinaPlannedByIndex; },
  get clearPlaylistTarget() { return clearPlaylistTarget; },
  get playlistPlayback() { return playlistPlayback; },
  get cortinaDisplayPhase() { return cortinaDisplayPhase; },
  set cortinaDisplayPhase(value) { cortinaDisplayPhase = value; },
  get isMarkedLastFinalCortinaActive() { return isMarkedLastFinalCortinaActive; },
  set isMarkedLastFinalCortinaActive(value) { isMarkedLastFinalCortinaActive = value; },
  get isPerformanceStopFinalCortinaActive() { return isPerformanceStopFinalCortinaActive; },
  set isPerformanceStopFinalCortinaActive(value) { isPerformanceStopFinalCortinaActive = value; },
  get isPausedForPerformanceStop() { return isPausedForPerformanceStop; },
  set isPausedForPerformanceStop(value) { isPausedForPerformanceStop = value; },
  get lastPausedPerformanceStopCortinaLabel() { return lastPausedPerformanceStopCortinaLabel; },
  set lastPausedPerformanceStopCortinaLabel(value) { lastPausedPerformanceStopCortinaLabel = value; },
  get holdPerformanceStopDisplayBlankWhenIdle() { return holdPerformanceStopDisplayBlankWhenIdle; },
  set holdPerformanceStopDisplayBlankWhenIdle(value) { holdPerformanceStopDisplayBlankWhenIdle = value; },
});

const { updatePlaylistControls, renderPlaylist } = createPlaylistViewController({
  get getCortinaRowTracks() { return getCortinaRowTracks; },
  get cortinaPlaying() { return cortinaPlaying; },
  get cortinaActiveIndex() { return cortinaActiveIndex; },
  get cortinaActivePosition() { return cortinaActivePosition; },
  get formatClockTime() { return formatClockTime; },
  get resolveNowPlayingTrackLabel() { return resolveNowPlayingTrackLabel; },
  get t() { return t; },
  get trackCache() { return trackCache; },
  get headphoneAvailable() { return headphoneAvailable; },
  get buildHeadphoneButton() { return buildHeadphoneButton; },
  get applyPulseToRow() { return applyPulseToRow; },
  get pulseCortinaIndices() { return pulseCortinaIndices; },
  get cortinaModal() { return cortinaModal; },
  get updateCortinaPickerActions() { return updateCortinaPickerActions; },
  get playlistListEl() { return playlistListEl; },
  get normalizePlaylist() { return normalizePlaylist; },
  get getPlaylistTargetIndex() { return getPlaylistTargetIndex; },
  get getPlaylistTrackTargetIndex() { return getPlaylistTrackTargetIndex; },
  get recomputePlaylistMismatches() { return recomputePlaylistMismatches; },
  get savePlaylistToStorage() { return savePlaylistToStorage; },
  get buildPlaylistDuplicateCountsFromState() { return buildPlaylistDuplicateCountsFromState; },
  get getOpenPlaylistTandaIndex() { return getOpenPlaylistTandaIndex; },
  get isCortinaEnabled() { return isCortinaEnabled; },
  get cortinaPlannedByIndex() { return cortinaPlannedByIndex; },
  get cortinaOverrideByIndex() { return cortinaOverrideByIndex; },
  get playlistItems() { return playlistItems; },
  get getCortinaRowTrack() { return getCortinaRowTrack; },
  get ensureCortinaPlans() { return ensureCortinaPlans; },
  get getPlaylistScheduledTimes() { return getPlaylistScheduledTimes; },
  get buildPlaylistTimeline() { return buildPlaylistTimeline; },
  get playlistFilterText() { return rendererUiStore.getState().playlistFilterText; },
  get playlistFilterTandaIds() { return playlistFilterTandaIds; },
  get playlistDuplicateFocusTrackIds() { return duplicateNavigation.playlistDuplicateFocusTrackIds; },
  get playlistAutofillInProgress() { return playlistAutofillInProgress; },
  get performanceMarkerIndex() { return performanceMarkerIndex; },
  get resolveTandaDraft() { return resolveTandaDraft; },
  get audioSimilarityController() { return audioSimilarityController; },
  get playlistFilterOrchestra() { return playlistFilterOrchestra; },
  get getPlaylistTrackFilterText() { return getPlaylistTrackFilterText; },
  get getPlaylistTrackCanonicalArtists() { return getPlaylistTrackCanonicalArtists; },
  get createPlaceholderTanda() { return createPlaceholderTanda; },
  get getPlaylistTandaFilterText() { return getPlaylistTandaFilterText; },
  get getPlaylistTandaCanonicalArtists() { return getPlaylistTandaCanonicalArtists; },
  get isPlaylistIndexLocked() { return isPlaylistIndexLocked; },
  get appMode() { return rendererUiStore.getState().appMode; },
  get playlistPlayback() { return playlistPlayback; },
  get renderTrackRow() { return renderTrackRow; },
  get pulsePlaylistIndices() { return pulsePlaylistIndices; },
  get formatTime() { return formatTime; },
  get getTandaDurationMs() { return getTandaDurationMs; },
  get renderTandaRow() { return renderTandaRow; },
  get getRuleForSlot() { return getRuleForSlot; },
  get getSequenceLabel() { return getSequenceLabel; },
  get getTandaSequenceLabel() { return getTandaSequenceLabel; },
  get activeRightTab() { return rendererUiStore.getState().activeRightTab; },
  get centerPlaylistTargetOnNextRender() { return centerPlaylistTargetOnNextRender; },
  set centerPlaylistTargetOnNextRender(value) { centerPlaylistTargetOnNextRender = value; },
  get lastRenderedPlaylistHasFilter() { return lastRenderedPlaylistHasFilter; },
  set lastRenderedPlaylistHasFilter(value) { lastRenderedPlaylistHasFilter = value; },
  get scrollPlaylistToIndex() { return scrollPlaylistToIndex; },
  get updateTabCount() { return updateTabCount; },
  get playlistPanel() { return playlistPanel; },
  get getPlaylistCount() { return getPlaylistCount; },
  get renderSearchResults() { return renderSearchResults; },
  get renderTandaSearchResults() { return renderTandaSearchResults; },
  get renderClipboard() { return renderClipboard; },
  get scheduleCompressionPrefetch() { return scheduleCompressionPrefetch; },
  get updateExternalDisplay() { return updateExternalDisplay; },
  get playlistStartBtn() { return playlistStartBtn; },
  get isMainPlaybackActive() { return isMainPlaybackActive; },
  get playlistStopBtn() { return playlistStopBtn; },
  get playlistClearBtn() { return playlistClearBtn; },
  get updateE2eRuntimeSnapshot() { return updateE2eRuntimeSnapshot; },
});

const { runPlaylistPlayback, setCortinaControlsVisible, isPlaylistRunActive, requestImmediateCortinaStop } = createPlaylistPlaybackSequence({
  get playlistPlayback() { return playlistPlayback; },
  get getGapBeforeCortina() { return getGapBeforeCortina; },
  get getGapBeforeTanda() { return getGapBeforeTanda; },
  get cortinaControls() { return cortinaControls; },
  get cortinaPlayBtn() { return cortinaPlayBtn; },
  get cortinaAllowFull() { return cortinaAllowFull; },
  set cortinaAllowFull(value) { cortinaAllowFull = value; },
  get cortinaStopBtn() { return cortinaStopBtn; },
  get cortinaOverrideByIndex() { return cortinaOverrideByIndex; },
  get lastCortinaId() { return lastCortinaId; },
  set lastCortinaId(value) { lastCortinaId = value; },
  get cortinaPlannedByIndex() { return cortinaPlannedByIndex; },
  get cortinaOverrideTrack() { return cortinaOverrideTrack; },
  set cortinaOverrideTrack(value) { cortinaOverrideTrack = value; },
  get cortinaQueue() { return cortinaQueue; },
  get resetCortinaQueue() { return resetCortinaQueue; },
  get cortinaStopRequested() { return cortinaStopRequested; },
  set cortinaStopRequested(value) { cortinaStopRequested = value; },
  get cortinaStopPromise() { return cortinaStopPromise; },
  set cortinaStopPromise(value) { cortinaStopPromise = value; },
  get playback() { return playback; },
  get getCortinaFadeSeconds() { return getCortinaFadeSeconds; },
  get manualCortinaFadeEnds() { return manualCortinaFadeEnds; },
  get fadeOutAudio() { return fadeOutAudio; },
  get activeAudioFades() { return activeAudioFades; },
  get isCortinaEnabled() { return isCortinaEnabled; },
  get getCortinaSet() { return getCortinaSet; },
  get cortinaDisplayPhase() { return cortinaDisplayPhase; },
  set cortinaDisplayPhase(value) { cortinaDisplayPhase = value; },
  get cortinaPlaying() { return cortinaPlaying; },
  set cortinaPlaying(value) { cortinaPlaying = value; },
  get cortinaAutoStopRevision() { return cortinaAutoStopRevision; },
  set cortinaAutoStopRevision(value) { cortinaAutoStopRevision = value; },
  get cortinaActiveIndex() { return cortinaActiveIndex; },
  set cortinaActiveIndex(value) { cortinaActiveIndex = value; },
  get getCortinaDuration() { return getCortinaDuration; },
  get renderPlaylist() { return renderPlaylist; },
  get playOnChannel() { return playOnChannel; },
  get getAdjustedTrimValues() { return getAdjustedTrimValues; },
  get cortinaActivePosition() { return cortinaActivePosition; },
  set cortinaActivePosition(value) { cortinaActivePosition = value; },
  get getCortinaRowTracks() { return getCortinaRowTracks; },
  get holdCortinaDisplayWhenIdle() { return holdCortinaDisplayWhenIdle; },
  set holdCortinaDisplayWhenIdle(value) { holdCortinaDisplayWhenIdle = value; },
  get hasCortinasAt() { return hasCortinasAt; },
  get isPausedForPerformanceStop() { return isPausedForPerformanceStop; },
  set isPausedForPerformanceStop(value) { isPausedForPerformanceStop = value; },
  get holdPerformanceStopDisplayBlankWhenIdle() { return holdPerformanceStopDisplayBlankWhenIdle; },
  set holdPerformanceStopDisplayBlankWhenIdle(value) { holdPerformanceStopDisplayBlankWhenIdle = value; },
  get PLAYLIST_PERFORMANCE_STOP_KEY() { return PLAYLIST_PERFORMANCE_STOP_KEY; },
  get playlistPerformanceStopToggle() { return playlistPerformanceStopToggle; },
  get syncMarkedLastTandaRemainingCount() { return syncMarkedLastTandaRemainingCount; },
  get isCurrentTandaMarkedLast() { return isCurrentTandaMarkedLast; },
  get markedLastTandaRemainingCount() { return markedLastTandaRemainingCount; },
  set markedLastTandaRemainingCount(value) { markedLastTandaRemainingCount = value; },
  get isMarkedLastFinalCortinaActive() { return isMarkedLastFinalCortinaActive; },
  set isMarkedLastFinalCortinaActive(value) { isMarkedLastFinalCortinaActive = value; },
  get isPerformanceStopFinalCortinaActive() { return isPerformanceStopFinalCortinaActive; },
  set isPerformanceStopFinalCortinaActive(value) { isPerformanceStopFinalCortinaActive = value; },
  get lastPausedPerformanceStopCortinaLabel() { return lastPausedPerformanceStopCortinaLabel; },
  set lastPausedPerformanceStopCortinaLabel(value) { lastPausedPerformanceStopCortinaLabel = value; },
  get computeLiveBaseStartMs() { return computeLiveBaseStartMs; },
  get buildPlaylistTimeline() { return buildPlaylistTimeline; },
  get confirmedLiveTandaEditIndex() { return confirmedLiveTandaEditIndex; },
  set confirmedLiveTandaEditIndex(value) { confirmedLiveTandaEditIndex = value; },
  get playlistItems() { return playlistItems; },
  get resolvePlaylistTracks() { return resolvePlaylistTracks; },
  get getGapBetweenTracks() { return getGapBetweenTracks; },
  get liveTandaEdit() { return liveTandaEdit; },
  get getMarkedLastTandaRemainingCount() { return getMarkedLastTandaRemainingCount; },
  get resolveMarkedLastCortinaIndex() { return resolveMarkedLastCortinaIndex; },
  get isCurrentTandaMarkedPerformanceStop() { return isCurrentTandaMarkedPerformanceStop; },
  get appMode() { return rendererUiStore.getState().appMode; },
  get incrementTrackPlayCount() { return incrementTrackPlayCount; },
  get incrementTandaPlayCount() { return incrementTandaPlayCount; },
  get savePlayCounts() { return savePlayCounts; },
  get resolveFirstPlayablePlaylistPosition() { return resolveFirstPlayablePlaylistPosition; },
  get performanceMarkerIndex() { return performanceMarkerIndex; },
  set performanceMarkerIndex(value) { performanceMarkerIndex = value; },
  get resolveNowPlayingTrackLabel() { return resolveNowPlayingTrackLabel; },
});

const playlistRuntimeController = createPlaylistRuntimeController({
  getPlaylistPlayback: () => ({
    status: playlistPlayback.status,
    currentIndex: playlistPlayback.currentIndex,
    currentTrackIndex: playlistPlayback.currentTrackIndex,
    activeTrackId: playlistPlayback.activeTrackId,
    activeTandaId: playlistPlayback.activeTandaId,
    resume: playlistPlayback.resume,
    liveBaseStartMs: playlistPlayback.liveBaseStartMs,
  }),
  setPlaylistPlayback: (next) => {
    Object.assign(playlistPlayback, next);
  },
  runPlaylistPlayback,
  getMainPlayback: () => playback.main,
  setMainPlayback: (next) => {
    Object.assign(playback.main, next);
  },
  getStopFadeSeconds,
  fadeOutAudio,
  releaseAudioDspRuntime,
  stopCompressedCompanion: () => stopCompressedCompanion(playback.main),
  setCortinaDisplayPhase: (phase) => {
    cortinaDisplayPhase = phase;
  },
  renderPlaylist,
});

const startPlaylistPlayback = () => {
  if (blockPlaybackForLibraryMaintenance()) return;
  return playlistRuntimeController.startPlaylistPlayback();
};

const resumePlaylistPlayback = () => {
  if (blockPlaybackForLibraryMaintenance()) return;
  return playlistRuntimeController.resumePlaylistPlayback();
};

const stopPlaylistPlayback = async () => {
  await playlistRuntimeController.stopPlaylistPlayback();
  confirmedLiveTandaEditIndex = null;
};

const stopPlaybackFromPlaylistControls = async () => {
  const fadeMs = getStopFadeSeconds() * 1000;
  const preservePausedPerformanceResume = shouldPreservePausedPerformanceResumeOnStop(
    playlistPlayback.status,
    Boolean(playlistPlayback.resume),
    isPausedForPerformanceStop,
    isMainPlaybackActive(),
  );
  if (preservePausedPerformanceResume) {
    playlistPlayback.status = "paused";
    playlistPlayback.activeTrackId = null;
    playlistPlayback.activeTandaId = null;
    playlistPlayback.liveBaseStartMs = null;
  } else {
    playlistPlayback.status = "idle";
    playlistPlayback.resume = null;
    playlistPlayback.currentIndex = 0;
    playlistPlayback.currentTrackIndex = 0;
    playlistPlayback.playedThroughIndex = -1;
    playlistPlayback.activeTrackId = null;
    playlistPlayback.activeTandaId = null;
    playlistPlayback.liveBaseStartMs = null;
    isPausedForPerformanceStop = false;
    lastPausedPerformanceStopCortinaLabel = null;
    markedLastTandaRemainingCount = null;
  }
  cortinaDisplayPhase = "none";
  cortinaPlaying = false;
  cortinaStopRequested = false;
  cortinaActiveIndex = null;
  isMarkedLastFinalCortinaActive = false;
  isPerformanceStopFinalCortinaActive = false;
  holdCortinaDisplayWhenIdle = false;
  holdPerformanceStopDisplayBlankWhenIdle = preservePausedPerformanceResume;
  setCortinaControlsVisible(false);
  await Promise.all([
    stopChannelPlayback("main", fadeMs),
    stopChannelPlayback("headphone", fadeMs),
  ]);
  renderPlaylist();
};

const normalizeTrackTitleForAutofill = (track: TrackRow) =>
  normalizeTrackTitleForMatching(track.title);

const getTandaTracks = (tanda: TandaDraft) =>
  tanda.trackSlots
    .map((trackId) => (trackId ? trackCache.get(trackId) ?? null : null))
    .filter((track): track is TrackRow => Boolean(track));

const ensurePlaylistSlot = (index: number) => {
  while (index >= playlistItems.length) {
    playlistItems.push(null);
  }
};

const getPlaylistTotalDurationMs = () => buildPlaylistTimeline().totalMs;

const yearValue = (track: TrackRow) => {
  const yearText = typeof track.year === "string" ? track.year : "";
  const match = yearText.match(/\d{4}/);
  if (!match) {
    return null;
  }
  const value = Number.parseInt(match[0], 10);
  return Number.isFinite(value) ? value : null;
};

const artistKey = (track: TrackRow) =>
  resolveCanonicalArtistName(track.artist_summary || track.artist || "")
    .trim()
    .toLowerCase();

const collectUsedTrackTitles = (excludedIndex?: number) => {
  const used = new Set<string>();
  const addTrack = (track: TrackRow) => {
    used.add(normalizeTrackTitleForAutofill(track));
    const equivalents = audioSimilarityController.similarityEquivalentTrackIds.get(track.id) ?? new Set([track.id]);
    equivalents.forEach((trackId) => used.add(`@similarity:${trackId}`));
  };
  playlistItems.forEach((item, index) => {
    if (!item || index === excludedIndex) {
      return;
    }
    if (item.kind === "track") {
      addTrack(item.track);
      return;
    }
    const tanda = resolveTandaDraft(item.tandaId);
    if (!tanda) {
      return;
    }
    getTandaTracks(tanda).forEach(addTrack);
  });
  return used;
};

const isAutofillTrackUsed = (track: TrackRow, used: Set<string>) =>
  used.has(normalizeTrackTitleForAutofill(track))
  || [...(audioSimilarityController.similarityEquivalentTrackIds.get(track.id) ?? new Set([track.id]))]
    .some((trackId) => used.has(`@similarity:${trackId}`));

const collectSavedAutofillTandas = async () => {
  if (!window.tanda) {
    return { candidates: [] as TandaDraft[], persisted: [] as TandaDraft[] };
  }
  const saved = await window.tanda.listTandas();
  saved.forEach(upsertTandaCache);
  const persisted = saved
    .map((tanda) => tandaCache.get(tanda.id))
    .filter((tanda): tanda is TandaDraft => Boolean(tanda));
  const combined = new Map<string, TandaDraft>();
  for (const tanda of tandaCache.values()) {
    if (!isTandaEmpty(tanda)) {
      combined.set(tanda.id, tanda);
    }
  }
  tandaDrafts.forEach((draft) => {
    if (!isTandaEmpty(draft)) {
      combined.set(draft.id, draft);
    }
  });
  const candidates = Array.from(combined.values()).filter((tanda) =>
    !tanda.trackSlots.some((trackId) =>
      Boolean(trackId && audioSimilarityController.similarityHiddenTrackIds.has(trackId))));
  return { candidates, persisted };
};

const collectPlaylistArtistKeys = (excludedIndex?: number) => {
  const artists = new Set<string>();
  playlistItems.forEach((item, index) => {
    if (!item || index === excludedIndex) return;
    if (item.kind === "track") {
      const key = artistKey(item.track);
      if (key) artists.add(key);
      return;
    }
    const tanda = resolveTandaDraft(item.tandaId);
    if (!tanda) return;
    getTandaTracks(tanda).forEach((track) => {
      const key = artistKey(track);
      if (key) artists.add(key);
    });
  });
  return artists;
};

const getDesignerGenerationTarget = () => {
  const index = getPlaylistTargetIndex();
  return index === null
    ? { targetStyles: getExpandedStyleFilter(), targetCount: getDefaultTandaSize() }
    : { targetStyles: getDefaultPlaylistStyles(index), targetCount: getDefaultPlaylistTandaSize(index) };
};

const getPlaylistEditorFillTarget = (tanda: TandaDraft, index: number) => ({
  targetCount: Math.max(tanda.trackSlots.length, getDefaultPlaylistTandaSize(index)),
  targetStyles: tanda.styles.length ? [...tanda.styles] : getDefaultPlaylistStyles(index),
});

const fillPlaylistTanda = async (tanda: TandaDraft) => {
  const index = playlistOpenTandaIndex;
  if (index === null) return;
  const item = playlistItems[index];
  if (item?.kind !== "tanda" || item.tandaId !== tanda.id || !tanda.playlistUnsaved) return;
  const before = cloneTanda(tanda);
  const target = getPlaylistEditorFillTarget(tanda, index);
  if (before.trackSlots.filter(Boolean).length >= target.targetCount) return;
  const isCurrent = () =>
    rendererUiStore.getState().activeRightTab === "playlist-tab" &&
    tandaEditorHostTab === "playlist-tab" &&
    playlistOpenTandaIndex === index &&
    playlistItems[index]?.kind === "tanda" &&
    playlistItems[index]?.tandaId === tanda.id &&
    resolveTandaDraft(tanda.id) === tanda &&
    !isTandaLocked(tanda.id) &&
    JSON.stringify(before.trackSlots) === JSON.stringify(tanda.trackSlots) &&
    JSON.stringify(target) === JSON.stringify(getPlaylistEditorFillTarget(tanda, index));
  if (!isCurrent()) return;
  const api = window.tanda;
  try {
    await runDesignerGeneration({
      listTracks: api ? () => api.listTracks() : undefined,
      getTarget: () => target,
      getActiveTanda: () => tanda,
      playlistSlot: { isCurrent },
      cacheTrack: (track) => trackCache.set(track.id, track),
      getBpm: (id) => trackCache.get(id)?.bpm,
      collectPlaylistArtistKeys: () => collectPlaylistArtistKeys(index),
      generate: (tracks, options) => pickGeneratedTandaForSlot(
        null, tracks, [], collectUsedTrackTitles(index), new Map(), 0, 0, new Map(),
        {
          ...options, origin: "playlist", reconcileSavedMatch: false, registerDraft: false,
          preferAnchorOrchestra: options.anchorTrackIds.length > 0,
        },
      ),
      installDraft: (generated) => {
        tanda.trackSlots = generated.trackSlots;
        tanda.styles = generated.styles;
        tanda.autoGenerated = true;
        tanda.manualTrackIds = undefined;
        tanda.generatedTrackIds = undefined;
        tanda.triedGeneratedCombinations = undefined;
      },
      refresh: () => {
        tanda.totalDurationMs = undefined;
        clearAlert();
        renderPlaylist();
        renderTandaDesigner();
      },
      setStatus,
      showAlert,
      t,
    });
  } catch (error) {
    if (isCurrent()) setStatus(error instanceof Error ? error.message : String(error));
  }
};

const generateDesignerTanda = () => {
  const api = window.tanda;
  return runDesignerGeneration({
    listTracks: api ? () => api.listTracks() : undefined,
    getTarget: getDesignerGenerationTarget,
    getActiveTanda,
    cacheTrack: (track) => trackCache.set(track.id, track),
    getBpm: (id) => trackCache.get(id)?.bpm,
    collectPlaylistArtistKeys,
    generate: (tracks, options) => pickGeneratedTandaForSlot(
      null, tracks, [], collectUsedTrackTitles(), new Map(), 0, 0, new Map(),
      { ...options, origin: "designer", reconcileSavedMatch: false, registerDraft: false },
    ),
    installDraft: (generated) => {
      const selectedIndex = tandaDrafts.findIndex(
        (draft) => draft.id === selectedTandaId
          && draft.origin !== "playlist"
          && !persistedTandaIds.has(draft.id),
      );
      tandaDrafts = selectedIndex >= 0
        ? tandaDrafts.map((draft, index) => index === selectedIndex ? generated : draft)
        : [...tandaDrafts, generated];
      selectedTandaId = generated.id;
    },
    refresh: (styles, completed) => {
      selectedStyles = toBaseStyleFilters(styles);
      if (completed) clearAlert();
      loadStyles();
      updateSearchTabVisibility();
      renderTandaDesigner();
    },
    setStatus,
    showAlert,
    t,
  });
};

const registerAutofillUsage = (
  tanda: TandaDraft,
  usedTrackTitles: Set<string>,
  usedTandaIds: Set<string>,
  artistCounts: Map<string, number>,
  recentYears: number[],
  recentBpms: number[],
  artistLastPlayedAtMs: Map<string, number>,
  currentTotalMs: number,
) => {
  usedTandaIds.add(tanda.id);
  const tracks = getTandaTracks(tanda);
  tracks.forEach((track) => {
    usedTrackTitles.add(normalizeTrackTitleForAutofill(track));
    const equivalents = audioSimilarityController.similarityEquivalentTrackIds.get(track.id) ?? new Set([track.id]);
    equivalents.forEach((trackId) => usedTrackTitles.add(`@similarity:${trackId}`));
    const key = artistKey(track);
    if (key) {
      artistCounts.set(key, (artistCounts.get(key) ?? 0) + 1);
      artistLastPlayedAtMs.set(key, currentTotalMs);
    }
    const year = yearValue(track);
    if (year !== null) {
      recentYears.push(year);
      if (recentYears.length > 40) {
        recentYears.shift();
      }
    }
    if (track.bpm !== null && track.bpm !== undefined) {
      recentBpms.push(Math.round(track.bpm));
      if (recentBpms.length > 40) {
        recentBpms.shift();
      }
    }
  });
};

const createAutofillPlaceholderTandaForSlot = (slotIndex: number) => {
  const targetCount = Math.max(1, getDefaultPlaylistTandaSize(slotIndex));
  const tanda: TandaDraft = {
    id: crypto.randomUUID(),
    name: "",
    styles: Array.from(new Set(getDefaultPlaylistStyles(slotIndex))),
    rating: 0,
    trackSlots: Array.from({ length: targetCount }, () => null),
    totalDurationMs: 0,
    origin: "playlist",
  };
  ensureTandaDraft(tanda, "playlist");
  return tanda;
};

const resetPlaylistForLibraryChange = () => {
  playlistItems = [null];
  playlistPlayback.status = "idle";
  playlistPlayback.resume = null;
  playlistPlayback.currentIndex = 0;
  playlistPlayback.currentTrackIndex = 0;
  playlistPlayback.playedThroughIndex = -1;
  cortinaDisplayPhase = "none";
  isMarkedLastFinalCortinaActive = false;
  isPerformanceStopFinalCortinaActive = false;
  isPausedForPerformanceStop = false;
  lastPausedPerformanceStopCortinaLabel = null;
  holdPerformanceStopDisplayBlankWhenIdle = false;
  playlistPlayback.activeTrackId = null;
  playlistPlayback.activeTandaId = null;
  playlistPlayback.liveBaseStartMs = null;
  clearPlaylistTarget();
  resetCortinaPlans();
  localStorage.removeItem(PLAYLIST_STORAGE_KEY);
};

const clearPlaylistState = async () => {
  if (rendererUiStore.getState().appMode === "live") {
    return false;
  }
  if (playlistPlayback.status === "playing") {
    await stopPlaylistPlayback();
  }
  playlistPlayback.status = "idle";
  playlistPlayback.resume = null;
  playlistPlayback.currentIndex = 0;
  playlistPlayback.currentTrackIndex = 0;
  playlistPlayback.playedThroughIndex = -1;
  cortinaDisplayPhase = "none";
  isMarkedLastFinalCortinaActive = false;
  isPerformanceStopFinalCortinaActive = false;
  isPausedForPerformanceStop = false;
  lastPausedPerformanceStopCortinaLabel = null;
  holdPerformanceStopDisplayBlankWhenIdle = false;
  markedLastTandaRemainingCount = null;
  playlistPlayback.activeTrackId = null;
  playlistPlayback.activeTandaId = null;
  playlistPlayback.liveBaseStartMs = null;
  performanceMarkerIndex = null;
  playlistItems = [null];
  clearPlaylistTarget();
  resetCortinaPlans();
  return true;
};

const clearPlaylist = async () => {
  const cleared = await clearPlaylistState();
  if (!cleared) {
    return;
  }
  renderPlaylist();
  setStatus(t("statusPlaylistCleared"));
};

const clearTandaDesignerDrafts = async () => {
  const playlistDrafts = tandaDrafts.filter((item) => item.origin === "playlist");
  const draft = createEmptyTanda();
  tandaDrafts = [...playlistDrafts, draft];
  selectedTandaId = draft.id;
  selectedStyles = [];
  loadStyles();
  updateSearchTabVisibility();
  await refreshSearch();
  renderTandaDesigner();
};

const clearAndAutofillPlaylist = async (options?: { generateOnly?: boolean }) => {
  if (!window.tanda) {
    setStatus(t("statusNoApi"));
    return;
  }
  const cleared = await clearPlaylistState();
  if (!cleared) {
    return;
  }
  // Show the cleared playlist immediately before async autofill work starts.
  playlistAutofillInProgress = true;
  renderPlaylist();
  setStatus(t("statusPlaylistAutofillRunning"));
  try {
    const targetWindowMs = getPlaylistTargetWindowMs();
    const allTracks = await window.tanda.listTracks();
    allTracks.forEach((track) => trackCache.set(track.id, track));
    const resolveStylePool = createAutofillStylePoolResolver({
      items: allTracks,
      matchesTargets: (track, targets) => styleMatchesFilter(track.genre ?? "", targets),
    });
    const savedTandas = await collectSavedAutofillTandas();
    const candidateTandas = options?.generateOnly ? [] : savedTandas.candidates;
    const usedTrackTitles = collectUsedTrackTitles();
    const usedTandaIds = new Set<string>();
    const artistCounts = new Map<string, number>();
    const artistLastPlayedAtMs = new Map<string, number>();
    const recentYears: number[] = [];
    const recentBpms: number[] = [];
    const repeatGapMs = getPlaylistArtistRepeatGapMinutes() * 60 * 1000;
    const sequenceLength = Math.max(1, getPlaylistSequence().length);
    let slotIndex = 0;
    let added = 0;
    let blocked = false;
    let consecutiveUnfilledSlots = 0;

    while (true) {
      const currentTotalMs = getPlaylistTotalDurationMs();
      if (currentTotalMs >= targetWindowMs) {
        break;
      }
      ensurePlaylistSlot(slotIndex);
      const selected =
        pickAutofillTandaForSlot(
          slotIndex,
          candidateTandas,
          usedTrackTitles,
          usedTandaIds,
          artistCounts,
          recentYears,
          recentBpms,
          currentTotalMs,
          repeatGapMs,
          artistLastPlayedAtMs,
        ) ??
        pickGeneratedTandaForSlot(
          slotIndex,
          resolveStylePool(getDefaultPlaylistStyles(slotIndex)),
          savedTandas.persisted,
          usedTrackTitles,
          artistCounts,
          currentTotalMs,
          repeatGapMs,
          artistLastPlayedAtMs,
        );
      if (!selected) {
        const placeholder = createAutofillPlaceholderTandaForSlot(slotIndex);
        placeTandaInPlaylistSlot(placeholder.id, slotIndex, {
          allowCountMismatch: true,
          allowStyleMismatch: true,
          deferUi: true,
        });
        blocked = true;
        consecutiveUnfilledSlots += 1;
        slotIndex += 1;
        if (consecutiveUnfilledSlots >= sequenceLength) break;
        continue;
      }
      const candidateDurationMs = getTandaDurationMs(selected);
      if (candidateDurationMs <= 0) {
        const placeholder = createAutofillPlaceholderTandaForSlot(slotIndex);
        placeTandaInPlaylistSlot(placeholder.id, slotIndex, {
          allowCountMismatch: true,
          allowStyleMismatch: true,
          deferUi: true,
        });
        blocked = true;
        consecutiveUnfilledSlots += 1;
        slotIndex += 1;
        if (consecutiveUnfilledSlots >= sequenceLength) break;
        continue;
      }
      if (currentTotalMs + candidateDurationMs > targetWindowMs) {
        break;
      }
      ensureTandaDraft(selected, "playlist");
      const placed = placeTandaInPlaylistSlot(selected.id, slotIndex, {
        allowCountMismatch: false,
        allowStyleMismatch: false,
        deferUi: true,
      });
      if (!placed) {
        blocked = true;
        break;
      }
      const projectedTotalMs = getPlaylistTotalDurationMs();
      if (projectedTotalMs > targetWindowMs) {
        playlistItems[slotIndex] = null;
        normalizePlaylist();
        break;
      }
      registerAutofillUsage(
        selected,
        usedTrackTitles,
        usedTandaIds,
        artistCounts,
        recentYears,
        recentBpms,
        artistLastPlayedAtMs,
        currentTotalMs,
      );
      consecutiveUnfilledSlots = 0;
      added += 1;
      slotIndex += 1;
      if (slotIndex > 300) {
        break;
      }
    }

    normalizePlaylist();
    if (isCortinaEnabled()) {
      const assignedIndices = new Set<number>([
        ...cortinaPlannedByIndex.keys(),
        ...cortinaOverrideByIndex.keys(),
      ]);
      const missingIndices = getUnassignedCortinaRowIndices(
        playlistItems,
        assignedIndices,
      );
      if (missingIndices.length > 0) {
        await ensureCortinaPlans(missingIndices);
      }
    }
    renderPlaylist();
    const finalMinutes =
      getPlaylistStartTimeMinutes() +
      Math.round(getPlaylistTotalDurationMs() / 60000);
    if (blocked) {
      const message = t("statusPlaylistAutofillPartial", { count: added });
      setStatus(message);
      await showConfirmModal(message, t("confirmOk"), { dismissOnly: true });
      return;
    }
    setStatus(
      t("statusPlaylistAutofillDone", {
        count: added,
        time: formatClockTime(finalMinutes),
      }),
    );
  } finally {
    playlistAutofillInProgress = false;
    renderPlaylist();
  }
};

const findPlaylistTrackPosition = (
  item: PlaylistItem,
  trackId?: string | null,
) => {
  if (item.kind === "track") {
    return { trackIndex: 0, trackId: item.track.id };
  }
  const tanda = resolveTandaDraft(item.tandaId);
  if (!tanda) {
    return null;
  }
  const trackIds = tanda.trackSlots.filter(Boolean) as string[];
  if (trackIds.length === 0) {
    return null;
  }
  const resolvedTrackId = trackId && trackIds.includes(trackId)
    ? trackId
    : trackIds[0];
  const trackIndex = Math.max(0, trackIds.indexOf(resolvedTrackId));
  return { trackIndex, trackId: resolvedTrackId };
};

const startPlaylistFrom = (index: number, trackId?: string | null) => {
  if (blockPlaybackForLibraryMaintenance()) return;
  const item = playlistItems[index];
  if (!item) {
    return;
  }
  const isMainChannelActivelyPlaying = Boolean(
    playback.main.active && !playback.main.active.paused,
  );
  const wasIdle = shouldTreatClickStartAsIdle(
    playlistPlayback.status,
    isMainChannelActivelyPlaying,
  );
  const position = findPlaylistTrackPosition(item, trackId);
  if (!position) {
    return;
  }
  playlistPlayback.status = "paused";
  playlistPlayback.currentIndex = index;
  playlistPlayback.currentTrackIndex = position.trackIndex;
  playlistPlayback.playedThroughIndex = Math.max(-1, index - 1);
  playlistPlayback.resume = {
    itemIndex: index,
    trackIndex: position.trackIndex,
    trackId: position.trackId,
    resumeTime: 0,
  };
  syncMarkedLastTandaRemainingCount();
  const appMode = rendererUiStore.getState().appMode;
  const skipInitialCortinaGap = shouldSkipClickStartGap(appMode, wasIdle);
  void runPlaylistPlayback(true, {
    skipInitialCortinaGap,
    startFromIdle: wasIdle,
    suppressLeadInCortinaForSelectedStart: appMode !== "live",
    selectedStartTransitionFadeMs: resolveClickStartTransitionFadeMs(appMode),
  });
};

const resolvePlaylistPositionForTrackId = (
  trackId: string,
): { itemIndex: number; trackIndex: number } | null => {
  if (!trackId) {
    return null;
  }
  for (let itemIndex = 0; itemIndex < playlistItems.length; itemIndex += 1) {
    const item = playlistItems[itemIndex];
    if (!item) {
      continue;
    }
    if (item.kind === "track") {
      if (item.track.id === trackId) {
        return { itemIndex, trackIndex: 0 };
      }
      continue;
    }
    const tanda = resolveTandaDraft(item.tandaId);
    if (!tanda) {
      continue;
    }
    const trackIndex = tanda.trackSlots.indexOf(trackId);
    if (trackIndex >= 0) {
      return { itemIndex, trackIndex };
    }
  }
  return null;
};

const attachActivePlaylistTrackToRun = () => {
  if (playlistPlayback.status !== "idle") {
    return false;
  }
  const active = playback.main.active;
  const activeTrackId = playback.main.currentTrackId;
  if (!active || active.paused || !activeTrackId) {
    return false;
  }
  const position = resolvePlaylistPositionForTrackId(activeTrackId);
  if (!position) {
    return false;
  }
  playlistPlayback.status = "paused";
  playlistPlayback.currentIndex = position.itemIndex;
  playlistPlayback.currentTrackIndex = position.trackIndex;
  playlistPlayback.playedThroughIndex = Math.max(-1, position.itemIndex - 1);
  playlistPlayback.resume = {
    itemIndex: position.itemIndex,
    trackIndex: position.trackIndex,
    trackId: activeTrackId,
    resumeTime: active.currentTime ?? 0,
  };
  syncMarkedLastTandaRemainingCount();
  void runPlaylistPlayback(true, {
    skipInitialCortinaGap: false,
    startFromIdle: false,
    suppressLeadInCortinaForSelectedStart: true,
  });
  return true;
};

const renderAllLists = () => {
  renderSearchResults();
  renderTandaSearchResults();
  renderClipboard();
  renderPlaylist();
  renderTandaDesigner();
  updateHeadphoneButtonIndicators();
};

const { renderTandaDesigner } = createTandaDesignerView({
  get tandaListEl() { return tandaListEl; },
  get playlistTandaEditorEl() { return playlistTandaEditorEl; },
  get tandaDrafts() { return tandaDrafts; },
  get selectedTandaId() { return selectedTandaId; },
  set selectedTandaId(value) { selectedTandaId = value; },
  get createEmptyTanda() { return createEmptyTanda; },
  get ensureTandaDraft() { return ensureTandaDraft; },
  get activeRightTab() { return rendererUiStore.getState().activeRightTab; },
  get generateTandaBtn() { return generateTandaBtn; },
  get getDesignerGenerationTarget() { return getDesignerGenerationTarget; },
  get t() { return t; },
  get isTandaLocked() { return isTandaLocked; },
  get tandaEditorHostTab() { return tandaEditorHostTab; },
  get playlistOpenTandaIndex() { return playlistOpenTandaIndex; },
  get isPlaylistTandaSlotLocked() { return isPlaylistTandaSlotLocked; },
  get selectedStyles() { return selectedStyles; },
  set selectedStyles(value) { selectedStyles = value; },
  get toBaseStyleFilters() { return toBaseStyleFilters; },
  get setActiveTanda() { return setActiveTanda; },
  get getBaseStyles() { return getBaseStyles; },
  get styleFamilies() { return styleFamilies; },
  get openTandaStyleVariantMenu() { return openTandaStyleVariantMenu; },
  get STYLE_VARIANT_LONG_PRESS_MS() { return STYLE_VARIANT_LONG_PRESS_MS; },
  get trackCache() { return trackCache; },
  get isEnergyEnabled() { return isEnergyEnabled; },
  get getEffectiveTrackDurationMs() { return getEffectiveTrackDurationMs; },
  get getInstrumentalLabel() { return getInstrumentalLabel; },
  get formatTime() { return formatTime; },
  get getPlaylistEditorFillTarget() { return getPlaylistEditorFillTarget; },
  get queueTrackTandaUsage() { return queueTrackTandaUsage; },
  get resolveNowPlayingTrackLabel() { return resolveNowPlayingTrackLabel; },
  get headphoneAvailable() { return headphoneAvailable; },
  get buildHeadphoneButton() { return buildHeadphoneButton; },
  get playOnChannel() { return playOnChannel; },
  get updateHeadphoneButtonIndicators() { return updateHeadphoneButtonIndicators; },
  get buildActionButton() { return buildActionButton; },
  get isTrackUsedInOtherTanda() { return isTrackUsedInOtherTanda; },
  get trackTandaUsageCache() { return trackTandaUsageCache; },
  get buildDetailMenuButton() { return buildDetailMenuButton; },
  get liveTandaEdit() { return liveTandaEdit; },
  get playlistItems() { return playlistItems; },
  get clearPlaylistOpenTanda() { return clearPlaylistOpenTanda; },
  get getOpenPlaylistTandaIndex() { return getOpenPlaylistTandaIndex; },
  get resolveTandaDraft() { return resolveTandaDraft; },
});

const addTrackToClipboard = (track: TrackRow) => {
  const target = resolveCollectionForClipboardWrite(
    activeClipboardCollectionId,
    getGeneralCollection()?.id ?? null,
    CLIPBOARD_NEW_ID,
    [...READ_ONLY_CLIPBOARD_COLLECTION_IDS],
  );
  if (!target.targetCollectionId) {
    return;
  }
  if (target.switchedFromNew) {
    activeClipboardCollectionId = target.nextActiveCollectionId ?? "general";
    includedClipboardCollectionIds = includedClipboardCollectionIds.filter(
      (id) => id !== activeClipboardCollectionId,
    );
    saveClipboardCollections();
    renderClipboardCollections();
  }
  const collection = clipboardCollections.find(
    (item) => item.id === target.targetCollectionId,
  );
  if (!collection) {
    return;
  }
  if (collection.trackIds.includes(track.id)) {
    selectedClipboardTrackId = track.id;
    activatePanelTab(clipPanel, "clip-tracks");
    renderClipboard();
    return;
  }
  collection.trackIds.push(track.id);
  trackCache.set(track.id, track);
  selectedClipboardTrackId = track.id;
  markClipboardTrackPulse(track.id);
  saveClipboardCollections();
  activatePanelTab(clipPanel, "clip-tracks");
  renderClipboard();
};

const addTrackToCollection = (collectionId: string, track: TrackRow) => {
  const collection = clipboardCollections.find((item) => item.id === collectionId);
  if (!collection) {
    return;
  }
  if (isReadOnlyCollectionId(collection.id)) {
    setStatus(t("statusClipboardCollectionReadOnly"));
    return;
  }
  if (!collection.trackIds.includes(track.id)) {
    collection.trackIds.push(track.id);
  }
  trackCache.set(track.id, track);
  markClipboardTrackPulse(track.id);
  saveClipboardCollections();
};

const addTandaToCollection = (collectionId: string, tandaId: string) => {
  const collection = clipboardCollections.find((item) => item.id === collectionId);
  if (!collection) {
    return;
  }
  if (isReadOnlyCollectionId(collection.id)) {
    setStatus(t("statusClipboardCollectionReadOnly"));
    return;
  }
  if (!collection.tandaIds.includes(tandaId)) {
    collection.tandaIds.push(tandaId);
  }
  markClipboardTandaPulse(tandaId);
  saveClipboardCollections();
};

const refreshNewCollectionTracks = async () => {
  if (!window.tanda) {
    return;
  }
  const collection = clipboardCollections.find((item) => item.id === CLIPBOARD_NEW_ID);
  if (!collection) {
    return;
  }
  const limit = getNewCollectionLimit();
  const ids = await window.tanda.listRecentTracks(limit);
  const tandaIds = await window.tanda.listRecentTandas(limit);
  collection.trackIds = ids;
  collection.tandaIds = tandaIds;
  await refreshUnstyledCollection();
  invalidateSmartCollectionsCache();
  saveClipboardCollections();
};

const switchToGeneralClipboardView = () => {
  activeClipboardCollectionId = "general";
  includedClipboardCollectionIds = [];
  saveClipboardCollections();
  renderClipboardCollections();
};

const findFirstEmptyPlaylistSlot = () =>
  playlistItems.findIndex((item) => item === null);

const clearPlaylistTarget = () => {
  playlistTargetIndex = null;
  playlistTargetTandaId = null;
  playlistTrackTargetIndex = null;
  playlistTrackTargetTrackId = null;
};

const clearPlaylistOpenTanda = () => {
  if (liveTandaEdit) {
    const draft = resolveTandaDraft(liveTandaEdit.original.id);
    if (draft) Object.assign(draft, liveTandaEdit.original);
    liveTandaEdit = null;
  }
  playlistOpenTandaIndex = null;
  confirmedLiveTandaEditIndex = null;
};

const cloneTandaWithNewId = (
  tanda: TandaDraft,
  origin?: TandaDraft["origin"],
): TandaDraft => ({
  ...cloneTanda(tanda),
  id: crypto.randomUUID(),
  origin: origin ?? tanda.origin,
});

const ensurePlaylistEditableTanda = (tandaId: string, index: number) => {
  const original = resolveTandaDraft(tandaId);
  if (!original) {
    return null;
  }
  if (original.playlistUnsaved) {
    return original;
  }
  const draft = cloneTandaWithNewId(original, "playlist");
  draft.masterTandaId = original.masterTandaId ?? original.id;
  draft.playlistUnsaved = true;
  ensureTandaDraft(draft, "playlist");
  const existing = playlistItems[index];
  if (existing?.kind === "tanda") {
    playlistItems[index] = {
      kind: "tanda",
      tandaId: draft.id,
      mismatch: existing.mismatch,
    };
  }
  return draft;
};

const applyPlaylistTargetStyles = (index: number) => {
  const item = playlistItems[index] ?? null;
  const tanda = item?.kind === "tanda" ? resolveTandaDraft(item.tandaId) : null;
  const rule = getRuleForSlot(index);
  selectedStyles = rule ? getDefaultPlaylistStyles(index) : toBaseStyleFilters(tanda?.styles ?? []);
  const counts = new Set(rule?.alternatives.map(({ count }) => count));
  const tandaCount = tanda ? getTrackCount(tanda) : 0;
  const slotSize = rule?.count ?? (tandaCount || getDefaultTandaSize());
  const size = counts.size > 1 ? "" : normalizeTandaSearchSizeInput(String(slotSize));
  localStorage.setItem(TANDA_SEARCH_SIZE_KEY, size);
  if (searchTandaSizeInput) {
    searchTandaSizeInput.value = size;
  }
  loadStyles();
  updateSearchTabVisibility();
  refreshSearch();
  renderClipboard();
};

const retainPlaylistTargetAtIndex = (index: number) => {
  const item = playlistItems[index] ?? null;
  if (item?.kind !== "tanda") {
    clearPlaylistTarget();
    return null;
  }
  playlistTrackTargetIndex = null;
  playlistTrackTargetTrackId = null;
  playlistTargetIndex = index;
  playlistTargetTandaId = item.tandaId;
  return index;
};

const retainPlaylistTrackTargetAtIndex = (index: number) => {
  const item = playlistItems[index] ?? null;
  if (item && item.kind !== "track") {
    clearPlaylistTarget();
    return null;
  }
  playlistTargetIndex = null;
  playlistTargetTandaId = null;
  playlistTrackTargetIndex = index;
  playlistTrackTargetTrackId = item?.kind === "track" ? item.track.id : null;
  return index;
};

const getPlaylistTargetIndex = () => {
  if (playlistTargetTandaId) {
    const resolvedIndex = playlistItems.findIndex(
      (item) => item?.kind === "tanda" && item.tandaId === playlistTargetTandaId,
    );
    if (resolvedIndex >= 0) {
      playlistTargetIndex = resolvedIndex;
      return resolvedIndex;
    }
    if (playlistTargetIndex !== null) {
      return retainPlaylistTargetAtIndex(playlistTargetIndex);
    }
    clearPlaylistTarget();
    return null;
  }
  if (playlistTargetIndex === null) {
    return null;
  }
  return retainPlaylistTargetAtIndex(playlistTargetIndex);
};

const getPlaylistTrackTargetIndex = () => {
  if (playlistTrackTargetTrackId) {
    const resolvedIndex = playlistItems.findIndex(
      (item) => item?.kind === "track" && item.track.id === playlistTrackTargetTrackId,
    );
    if (resolvedIndex >= 0) {
      playlistTrackTargetIndex = resolvedIndex;
      return resolvedIndex;
    }
    if (playlistTrackTargetIndex !== null) {
      const item = playlistItems[playlistTrackTargetIndex] ?? null;
      if (!item || item.kind === "track") {
        return playlistTrackTargetIndex;
      }
      clearPlaylistTarget();
      return null;
    }
    clearPlaylistTarget();
    return null;
  }
  if (playlistTrackTargetIndex === null) {
    return null;
  }
  const item = playlistItems[playlistTrackTargetIndex] ?? null;
  if (!item || item.kind === "track") {
    return playlistTrackTargetIndex;
  }
  clearPlaylistTarget();
  return null;
};

const getOpenPlaylistTandaIndex = () => {
  if (playlistOpenTandaIndex === null) {
    return null;
  }
  if (
    playlistOpenTandaIndex < 0 ||
    playlistOpenTandaIndex >= playlistItems.length
  ) {
    clearPlaylistOpenTanda();
    return null;
  }
  const item = playlistItems[playlistOpenTandaIndex];
  if (!item || item.kind !== "tanda") {
    clearPlaylistOpenTanda();
    return null;
  }
  const tanda = resolveTandaDraft(item.tandaId);
  if (!tanda || (tandaEditorHostTab !== "playlist-tab" && !tanda.trackSlots.some((slot) => !slot))) {
    clearPlaylistOpenTanda();
    return null;
  }
  return playlistOpenTandaIndex;
};

const resolvePlaylistRowIndex = (row: HTMLElement) => {
  const rawIndex = row.dataset.index;
  if (rawIndex) {
    const parsed = Number.parseInt(rawIndex, 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  const tandaId = row.dataset.tandaId ?? null;
  if (!tandaId) {
    return -1;
  }
  return playlistItems.findIndex(
    (item) => item?.kind === "tanda" && item.tandaId === tandaId,
  );
};

const playlistEditSurface = {
  getItems: () => playlistItems,
  setSlot: (index: number, item: PlaylistItem | null) => {
    playlistItems[index] = item;
  },
  showPlaylistPanel: () => activatePanelTab(playlistPanel, "playlist-tab"),
  retainAndCenterTarget: (index: number) => {
    retainPlaylistTargetAtIndex(index);
    centerPlaylistTargetOnNextRender = true;
  },
};

const { appendTrackToPlaylist, sendTrackToPlaylistTanda } = createPlaylistTrackEdits({
  ...playlistEditSurface,
  get normalizePlaylist() { return normalizePlaylist; },
  get getPlaylistTargetIndex() { return getPlaylistTargetIndex; },
  get getPlaylistTrackTargetIndex() { return getPlaylistTrackTargetIndex; },
  get getOpenPlaylistTandaIndex() { return getOpenPlaylistTandaIndex; },
  get findFirstEmptyPlaylistSlot() { return findFirstEmptyPlaylistSlot; },
  get setStatus() { return setStatus; },
  get t() { return t; },
  get isPlaylistIndexLocked() { return isPlaylistIndexLocked; },
  get clearPlaylistTarget() { return clearPlaylistTarget; },
  get renderPlaylist() { return renderPlaylist; },
  get markPlaylistPulse() { return markPlaylistPulse; },
  get retainPlaylistTrackTargetAtIndex() { return retainPlaylistTrackTargetAtIndex; },
  get scrollPlaylistToIndex() { return scrollPlaylistToIndex; },
  get resolveTandaDraft() { return resolveTandaDraft; },
  get availableStyles() { return availableStyles; },
  get validateTandaForSlot() { return validateTandaForSlot; },
  get showAlertAction() { return showAlertAction; },
  get getSequenceLabel() { return getSequenceLabel; },
  get getTandaSequenceLabel() { return getTandaSequenceLabel; },
  get ensurePlaylistEditableTanda() { return ensurePlaylistEditableTanda; },
  get clearPlaylistOpenTanda() { return clearPlaylistOpenTanda; },
  get createPlaylistTandaForSlot() { return createPlaylistTandaForSlot; },
  get ensureTandaDraft() { return ensureTandaDraft; },
  get getRuleForSlot() { return getRuleForSlot; },
  get getStyleMismatchForTrack() { return getStyleMismatchForTrack; },
  get openTandaInDesigner() { return openTandaInDesigner; },
  get activateRightTab() { return activateRightTab; },
  cacheTrack: (track) => trackCache.set(track.id, track),
  getCachedTrack: (id) => trackCache.get(id) ?? null,
  setOpenTandaIndex: (index) => {
    playlistOpenTandaIndex = index;
  },
});

const getDefaultTandaSize = () => {
  const raw = localStorage.getItem("tanda-default-size");
  const value = raw ? Number.parseInt(raw, 10) : 3;
  if (Number.isNaN(value) || value < 1) {
    return 3;
  }
  return Math.min(value, 10);
};

const normalizeTandaSearchSizeInput = (raw: string) => {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "-") {
    return "";
  }
  const value = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(value) || value < 1) {
    return "";
  }
  return Math.min(value, 10).toString();
};

const getTandaSearchSizeFilter = () => {
  const raw = localStorage.getItem(TANDA_SEARCH_SIZE_KEY);
  if (raw === null) {
    return getDefaultTandaSize();
  }
  if (!raw || raw === "-") {
    return null;
  }
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) {
    return null;
  }
  return Math.min(value, 10);
};

const getDefaultPlaylistTandaSize = (slotIndex: number) =>
  getDefaultSlotSize(getRuleForSlot(slotIndex), getDefaultTandaSize());

const getDefaultPlaylistStyles = (slotIndex: number) => {
  const rule = getRuleForSlot(slotIndex);
  if (rule?.alternatives.some(({ code, subtype }) => code === ANY_STYLE_CODE && !subtype)) return [];
  const styles = getDefaultStylesForRule(rule, getPlaylistStyleMap());
  return rule?.alternatives.some(({ subtype }) => subtype) ? styles : toBaseStyleFilters(styles);
};

const getStyleMismatchForTrack = (slotIndex: number, track: TrackRow) => {
  const rule = getRuleForSlot(slotIndex);
  if (!rule) {
    return false;
  }
  const styleMap = getPlaylistStyleMap();
  const alternatives = rule.alternatives.length > 0 ? rule.alternatives : [{ count: rule.count, code: rule.code }];
  if (alternatives.some(({ code, subtype }) => code === ANY_STYLE_CODE && !subtype)) {
    return false;
  }
  const trackStyle = normalizeStyleName(track.genre ?? "");
  if (!trackStyle) {
    return true;
  }
  return !alternatives.some((alternative) => {
    const mapped = getSequenceAlternativeStyles(alternative, styleMap);
    if (mapped.length === 0) {
      return !alternative.subtype;
    }
    return matchesSequenceStyle(trackStyle, mapped);
  });
};

const createPlaylistTandaForSlot = (
  slotIndex: number,
  track?: TrackRow,
): TandaDraft => {
  const size = Math.max(1, getDefaultPlaylistTandaSize(slotIndex));
  const trackStyle = normalizeStyleName(track?.genre ?? "");
  const styles = trackStyle ? [trackStyle] : getDefaultPlaylistStyles(slotIndex);
  const trackSlots = Array.from({ length: size }, (_, index) =>
    index === 0 && track ? track.id : null,
  );
  return {
    id: crypto.randomUUID(),
    name: "",
    styles,
    rating: 0,
    trackSlots,
    origin: "playlist",
    masterTandaId: null,
    playlistUnsaved: true,
  };
};

const getSearchMinScore = () => {
  const raw = localStorage.getItem(SEARCH_MIN_SCORE_KEY);
  const value = raw ? Number.parseFloat(raw) : DEFAULT_SEARCH_MIN_SCORE;
  if (Number.isNaN(value) || value < 0) {
    return DEFAULT_SEARCH_MIN_SCORE;
  }
  return Math.min(value, 1);
};

const getSearchBpmRange = () => {
  const raw = localStorage.getItem(SEARCH_BPM_RANGE_KEY);
  const value = raw ? Number.parseFloat(raw) : DEFAULT_SEARCH_BPM_RANGE;
  if (Number.isNaN(value) || value < 0) {
    return DEFAULT_SEARCH_BPM_RANGE;
  }
  return Math.min(value, 20);
};

const getSearchConfig = () => ({
  minScore: getSearchMinScore(),
  bpmRange: getSearchBpmRange(),
});

const getCortinaSet = () => localStorage.getItem(CORTINA_SET_KEY)
  ?? (cortinaSets.includes(PREFERRED_DEFAULT_CORTINA_SET) ? PREFERRED_DEFAULT_CORTINA_SET : "");

const getCortinaDuration = () => {
  const raw = localStorage.getItem(CORTINA_DURATION_KEY);
  const value = raw ? Number.parseFloat(raw) : DEFAULT_CORTINA_DURATION;
  if (Number.isNaN(value) || value <= 0) {
    return DEFAULT_CORTINA_DURATION;
  }
  return Math.min(value, 180);
};

const getDisplayBackgroundIntervalSec = () => {
  const raw = localStorage.getItem(DISPLAY_BACKGROUND_INTERVAL_KEY);
  const value = raw
    ? Number.parseInt(raw, 10)
    : DEFAULT_DISPLAY_BACKGROUND_INTERVAL_SEC;
  if (!Number.isFinite(value) || value <= 0) {
    return DEFAULT_DISPLAY_BACKGROUND_INTERVAL_SEC;
  }
  return Math.min(600, Math.max(5, value));
};

const getDisplayLagSeconds = () => {
  const value = Number.parseFloat(localStorage.getItem(DISPLAY_AV_LAG_KEY) ?? "0");
  return Number.isFinite(value) ? Math.min(4, Math.max(0, value)) : 0;
};

const displayLagScheduler = createDisplayLagScheduler<DisplayUpdatePayload>(
  (payload) => void window.tanda?.updateDisplay({ ...payload, avLagMs: getDisplayLagSeconds() * 1000 }),
  getDisplayLagSeconds(),
);

const getDisplayUseBackgroundImages = () =>
  (localStorage.getItem(DISPLAY_USE_IMAGES_KEY) ?? "0") !== "0";

const getDisplayImageDimOpacity = () => {
  const raw = localStorage.getItem(DISPLAY_IMAGE_DIM_KEY);
  const value = raw ? Number.parseInt(raw, 10) : Math.round(DEFAULT_DISPLAY_IMAGE_DIM * 100);
  if (!Number.isFinite(value)) {
    return DEFAULT_DISPLAY_IMAGE_DIM;
  }
  return Math.min(0.9, Math.max(0, value / 100));
};

const getDisplayFontScale = () => {
  const raw = localStorage.getItem(DISPLAY_FONT_SCALE_KEY);
  const value = raw ? Number.parseInt(raw, 10) : Math.round(DEFAULT_DISPLAY_FONT_SCALE * 100);
  if (!Number.isFinite(value)) {
    return DEFAULT_DISPLAY_FONT_SCALE;
  }
  return Math.min(2, Math.max(0.7, value / 100));
};

const getDisplayAutoFitText = () => localStorage.getItem(DISPLAY_AUTO_FIT_TEXT_KEY) !== "0";

const getDisplayCortinaFontScale = () => {
  const raw = localStorage.getItem(DISPLAY_CORTINA_FONT_SCALE_KEY);
  const value = raw
    ? Number.parseInt(raw, 10)
    : Math.round(DEFAULT_DISPLAY_CORTINA_FONT_SCALE * 100);
  if (!Number.isFinite(value)) {
    return DEFAULT_DISPLAY_CORTINA_FONT_SCALE;
  }
  return Math.min(2.4, Math.max(0.7, value / 100));
};

const getDisplayEdgePaddingVmin = () => {
  const raw = localStorage.getItem(DISPLAY_EDGE_PADDING_KEY);
  const value = raw
    ? Number.parseFloat(raw)
    : DEFAULT_DISPLAY_EDGE_PADDING_VMIN;
  if (!Number.isFinite(value)) {
    return DEFAULT_DISPLAY_EDGE_PADDING_VMIN;
  }
  return Math.min(16, Math.max(1, value));
};

const ensureCortinaDurationDefault = () => {
  if (!localStorage.getItem(CORTINA_DURATION_KEY)) {
    localStorage.setItem(CORTINA_DURATION_KEY, DEFAULT_CORTINA_DURATION.toString());
  }
};

const isCortinaEnabled = () => getCortinaSet().trim().length > 0;

const shuffleTracks = (tracks: TrackRow[]) => {
  const items = [...tracks];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};

const {
  loadCortinaSets,
  loadCortinaTracks,
  resetCortinaPlans,
  ensureCortinaPlans,
  resetCortinaQueue,
  getEditableCortinaAutofillIndices,
} = createCortinaPlanController({
  get cortinaSets() { return cortinaSets; },
  set cortinaSets(value) { cortinaSets = value; },
  get cortinaTracksBySet() { return cortinaTracksBySet; },
  get getCortinaSet() { return getCortinaSet; },
  get playlistCortinaSetSelect() { return playlistCortinaSetSelect; },
  get t() { return t; },
  get DEFAULT_CORTINA_SET_ID() { return DEFAULT_CORTINA_SET_ID; },
  get cortinaModalSet() { return cortinaModalSet; },
  get CORTINA_ANY_ID() { return CORTINA_ANY_ID; },
  get trackCache() { return trackCache; },
  get cortinaQueue() { return cortinaQueue; },
  set cortinaQueue(value) { cortinaQueue = value; },
  get shuffleTracks() { return shuffleTracks; },
  get lastCortinaId() { return lastCortinaId; },
  get cortinaPreviewSet() { return cortinaPreviewSet; },
  set cortinaPreviewSet(value) { cortinaPreviewSet = value; },
  get cortinaPreviewQueue() { return cortinaPreviewQueue; },
  set cortinaPreviewQueue(value) { cortinaPreviewQueue = value; },
  get cortinaOverrideByIndex() { return cortinaOverrideByIndex; },
  get cortinaPlannedByIndex() { return cortinaPlannedByIndex; },
  get renderPlaylist() { return renderPlaylist; },
  get playlistItems() { return playlistItems; },
  get playlistPlayback() { return playlistPlayback; },
});

const cortinaPickerController = createCortinaPickerController({
  elements: {
    modal: cortinaModal,
    closeButton: cortinaModalClose,
    setSelect: cortinaModalSet,
    searchInput: cortinaSearchInput,
    results: cortinaResults,
    addButton: document.querySelector<HTMLButtonElement>("#cortina-modal-add"),
    replaceButton: document.querySelector<HTMLButtonElement>("#cortina-modal-replace"),
    removeButton: document.querySelector<HTMLButtonElement>("#cortina-modal-remove"),
    removeAllButton: document.querySelector<HTMLButtonElement>("#cortina-modal-remove-all"),
    autofillButton: document.querySelector<HTMLButtonElement>("#cortina-modal-autofill"),
  },
  anySetId: CORTINA_ANY_ID,
  readers: {
    getAppMode: () => rendererUiStore.getState().appMode,
    getConfiguredSet: getCortinaSet,
    getSets: () => cortinaSets,
    loadTracks: loadCortinaTracks,
    getRowTracks: getCortinaRowTracks,
    getEditableAutofillIndices: getEditableCortinaAutofillIndices,
    isPositionEditable: (index, position, add) =>
      isCortinaPositionEditable(index, position, add),
    isHeadphoneAvailable: () => headphoneAvailable,
  },
  actions: {
    resetModalPosition: resetModalCardPosition,
    buildHeadphoneButton,
    playHeadphone: async (track) => {
      await playOnChannel("headphone", track.full_path, track.id, track, track.gain_db ?? null);
    },
    updateHeadphoneIndicators: updateHeadphoneButtonIndicators,
    setOverrideTracks: (index, tracks) => cortinaOverrideByIndex.set(index, tracks),
    setStandaloneOverride: (track) => { cortinaOverrideTrack = track; },
    markPulse: markCortinaPulse,
    renderPlaylist,
    setStatus,
    translate: t,
    resolveTrackLabel: resolveNowPlayingTrackLabel,
    shuffleTracks,
    logError: (message, error) => console.error(message, error),
  },
});
const openCortinaModal = cortinaPickerController.open;
const setCortinaModalVisible = cortinaPickerController.setVisible;
const updateCortinaPickerActions = cortinaPickerController.updateActions;

const createEmptyTanda = (): TandaDraft => {
  const size = getDefaultTandaSize();
  return {
    id: crypto.randomUUID(),
    name: "",
    styles: [],
    rating: 0,
    trackSlots: Array.from({ length: size }, () => null),
    totalDurationMs: 0,
    origin: "designer",
  };
};


const isUnsavedTanda = (tanda: TandaDraft | null | undefined) =>
  Boolean(tanda && !isTandaEmpty(tanda) && (
    tanda.playlistUnsaved === true || !persistedTandaIds.has(tanda.id)
  ));

const getVolatileUnsavedTandaSummary = () => {
  const playlistIds = new Set(
    playlistItems
      .filter((item): item is Extract<PlaylistItem, { kind: "tanda" }> => item?.kind === "tanda")
      .map((item) => item.tandaId),
  );
  const clipboardIds = new Set(
    clipboardCollections.flatMap((collection) => collection.tandaIds),
  );
  const candidates = new Map<string, TandaDraft>();
  [...tandaDrafts, ...tandaCache.values()].forEach((tanda) => {
    if (isUnsavedTanda(tanda)) candidates.set(tanda.id, tanda);
  });
  let clipboardCount = 0;
  let designerCount = 0;
  candidates.forEach((tanda) => {
    // Playlist-local snapshots are serialized and restored on the next launch.
    if (playlistIds.has(tanda.id)) return;
    if (clipboardIds.has(tanda.id)) clipboardCount += 1;
    else designerCount += 1;
  });
  return {
    clipboardCount,
    designerCount,
    total: clipboardCount + designerCount,
  };
};

const createPlaceholderTanda = (tandaId: string): TandaDraft => ({
  id: tandaId,
  name: "",
  styles: [],
  rating: 0,
  trackSlots: Array.from({ length: getDefaultTandaSize() }, () => null),
  totalDurationMs: 0,
  origin: "playlist",
});

const upsertTandaCache = (tanda: TandaDetail) => {
  tanda.tracks.forEach((track) => trackCache.set(track.id, track));
  persistedTandaIds.add(tanda.id);
  tandaCache.set(tanda.id, {
    id: tanda.id,
    name: tanda.name,
    styles: [...tanda.styles],
    rating: tanda.rating,
    trackSlots: [...tanda.track_slots],
    totalDurationMs: tanda.total_duration_ms,
    origin: "designer",
    legacySourcePath: tanda.legacy_source_path,
  });
};

const resolveTandaDraft = (tandaId: string) =>
  tandaDrafts.find((tanda) => tanda.id === tandaId) ??
  tandaCache.get(tandaId) ??
  null;

const ensureTandaDraft = (tanda: TandaDraft, origin?: TandaDraft["origin"]) => {
  const existing = tandaDrafts.find((item) => item.id === tanda.id);
  if (existing) {
    if (origin) {
      // Promote playlist-origin drafts when explicitly opened in designer.
      if (!existing.origin || (origin === "designer" && existing.origin !== "designer")) {
        existing.origin = origin;
      }
    }
    return;
  }
  const draft = origin ? { ...tanda, origin } : tanda;
  tandaDrafts = [...tandaDrafts, draft];
};

const isPlaylistIndexLocked = (index: number) => {
  return isPlaylistIndexLockedDuringLive(
    {
      liveMode: rendererUiStore.getState().appMode === "live",
      playbackStatus: playlistPlayback.status,
      playedThroughIndex: playlistPlayback.playedThroughIndex,
      currentIndex: playlistPlayback.currentIndex,
    },
    index,
  );
};

const isPlaylistTandaSlotLocked = (playlistIndex: number, slotIndex: number) =>
  isPlaylistTandaSlotLockedDuringLive(
    {
      liveMode: rendererUiStore.getState().appMode === "live",
      playbackStatus: playlistPlayback.status,
      playedThroughIndex: playlistPlayback.playedThroughIndex,
      currentIndex: playlistPlayback.currentIndex,
      currentTrackIndex: playlistPlayback.currentTrackIndex,
    },
    playlistIndex,
    slotIndex,
  );

const isCortinaPositionEditable = (index: number | null, position: number, add = false) => {
  if (!isCortinaIndexEditable(index)) return false;
  if (cortinaPlaying && index === cortinaActiveIndex) {
    return add ? position >= cortinaActivePosition : position > cortinaActivePosition;
  }
  return true;
};

const isCortinaIndexEditable = (index: number | null) => {
  if (index === null) {
    return true;
  }
  if (rendererUiStore.getState().appMode !== "live") {
    return true;
  }
  if (playlistPlayback.status !== "playing") {
    return true;
  }
  return index > playlistPlayback.playedThroughIndex;
};

const isTandaLocked = (tandaId: string) => {
  if (rendererUiStore.getState().appMode !== "live") {
    return false;
  }
  return playlistItems.some(
    (item, index) =>
      item?.kind === "tanda" &&
      item.tandaId === tandaId &&
      isPlaylistIndexLocked(index) &&
      !(
        index === confirmedLiveTandaEditIndex &&
        index === playlistPlayback.currentIndex
      ),
  );
};

const resolvePlaylistTracks = (item: PlaylistItem | null): TrackRow[] => {
  if (!item) {
    return [];
  }
  if (item.kind === "track") {
    return [item.track];
  }
  const tanda = liveTandaEdit?.original.id === item.tandaId
    ? liveTandaEdit.original : resolveTandaDraft(item.tandaId);
  if (!tanda) {
    return [];
  }
  return tanda.trackSlots
    .map((trackId) => (trackId ? trackCache.get(trackId) ?? null : null))
    .filter(Boolean) as TrackRow[];
};

const getActiveTanda = () =>
  tandaDrafts.find((tanda) => tanda.id === selectedTandaId) ?? null;

const setActiveTanda = (tandaId: string | null) => {
  selectedTandaId = tandaId;
  const tanda = getActiveTanda();
  if (tanda) {
    selectedStyles = toBaseStyleFilters(tanda.styles);
  }
  loadStyles();
  updateSearchTabVisibility();
  refreshSearch();
  renderClipboard();
  renderTandaDesigner();
};

const activateRightTab = (tabId: RightPanelTab) => {
  const button = playlistPanel?.querySelector<HTMLButtonElement>(
    `.tab-bar button[data-tab="${tabId}"]`,
  );
  button?.click();
};

const activatePanelTab = (panel: Element | null, tabId: string) => {
  if (!panel) {
    return;
  }
  const button = panel.querySelector<HTMLButtonElement>(
    `.tab-bar button[data-tab="${tabId}"]`,
  );
  button?.click();
};

const addTrackToTanda = (
  tandaId: string | null,
  track: TrackRow,
  options?: { hostTab?: RightPanelTab },
) => {
  const tanda = tandaDrafts.find((item) => item.id === tandaId);
  if (!tanda) {
    return false;
  }
  if (isTandaLocked(tanda.id)) {
    setStatus(t("statusTandaLocked"));
    return false;
  }
  const isActive = selectedTandaId === tanda.id;
  trackCache.set(track.id, track);
  const slotIndex = tanda.trackSlots.findIndex((slot) => slot === null);
  if (slotIndex >= 0) {
    tanda.trackSlots[slotIndex] = track.id;
  } else {
    tanda.trackSlots.push(track.id);
  }
  tanda.manualTrackIds = Array.from(new Set([...(tanda.manualTrackIds ?? []), track.id]));
  tanda.triedGeneratedCombinations = [];
  tanda.styles = resolveTrackSearchStyles({
    trackStyle: track.genre,
    availableStyles,
  });
  if (isActive) {
    selectedStyles = toBaseStyleFilters(tanda.styles);
  }
  if (selectedTandaId !== tanda.id) {
    selectedTandaId = tanda.id;
    selectedStyles = toBaseStyleFilters(tanda.styles);
  }
  if (isActive || selectedTandaId === tanda.id) {
    loadStyles();
    updateSearchTabVisibility();
    refreshSearch();
  }
  renderTandaDesigner();
  renderClipboard();
  const hostTab = options?.hostTab ?? "tanda-designer-tab";
  if (hostTab === "tanda-designer-tab") {
    preserveDesignerSourceStylesOnNextTabActivation = true;
  }
  activateRightTab(hostTab);
  return true;
};

const getConfirmedSimilarCandidates = async (track: TrackRow) => {
  const equivalentIds = audioSimilarityController.similarityEquivalentTrackIds.get(track.id);
  if (!equivalentIds || equivalentIds.size < 2 || !window.tanda) return [];
  const allTracks = await window.tanda.listTracks();
  return allTracks
    .filter((candidate) =>
      equivalentIds.has(candidate.id) && !audioSimilarityController.similarityHiddenTrackIds.has(candidate.id))
    .sort((left, right) => left.id.localeCompare(right.id));
};

const appendSimilarityVersionNumber = (row: HTMLTableRowElement, index: number) => {
  const number = document.createElement("td");
  number.className = "audio-similarity-version-number";
  number.textContent = `#${index + 1}`;
  row.appendChild(number);
};

const previewSearchTrackOnHeadphones = async (track: TrackRow) => {
  const candidates = await getConfirmedSimilarCandidates(track);
  if (audioSimilarityController.similarityRelationshipByTrackId.get(track.id) !== "same-recording"
    || candidates.length < 2) {
    await playOnChannel("headphone", track.full_path, track.id, track, track.gain_db);
    updateHeadphoneButtonIndicators();
    return;
  }
  const body = openAudioSimilarityOverlay(t("audioSimilarityConfirmedGroup", {
    type: t("audioSimilaritySameRecording"),
    count: candidates.length,
  }));
  const table = document.createElement("table");
  table.className = "audio-similarity-version-table";
  candidates.forEach((candidate, index) => {
    const row = document.createElement("tr");
    appendSimilarityVersionNumber(row, index);
    const previewCell = document.createElement("td");
    previewCell.className = "audio-similarity-version-preview";
    const headphone = buildHeadphoneButton(candidate.id);
    headphone.disabled = !headphoneAvailable;
    headphone.addEventListener("click", async () => {
      await playOnChannel(
        "headphone", candidate.full_path, candidate.id, candidate, candidate.gain_db,
      );
      updateHeadphoneButtonIndicators();
    });
    previewCell.appendChild(headphone);
    const identity = document.createElement("td");
    identity.textContent = [candidate.artist, candidate.title, candidate.album, candidate.full_path]
      .filter(Boolean).join(" · ");
    row.append(previewCell, identity);
    table.appendChild(row);
  });
  body.appendChild(table);
};

const chooseConfirmedSimilarTrack = async (track: TrackRow): Promise<TrackRow | null> => {
  const candidates = await getConfirmedSimilarCandidates(track);
  if (candidates.length < 2) return track;
  if (audioSimilarityController.similarityRelationshipByTrackId.get(track.id) === "identical") {
    const preferredId = audioSimilarityController.similarityPreferredTrackIds.get(track.id);
    return candidates.find((candidate) => candidate.id === preferredId) ?? track;
  }
  return await new Promise<TrackRow | null>((resolve) => {
    const body = openAudioSimilarityOverlay(t("audioSimilarityConfirmedGroup", {
      type: t(audioSimilarityController.similarityRelationshipByTrackId.get(track.id) === "same-orchestra"
        ? "audioSimilaritySameOrchestra"
        : audioSimilarityController.similarityRelationshipByTrackId.get(track.id) === "same-composition"
          ? "audioSimilaritySameComposition"
          : "audioSimilaritySameRecording"),
      count: candidates.length,
    }));
    const overlay = body.closest<HTMLElement>(".audio-similarity-lazy-modal");
    let settled = false;
    let selectedTrackId = candidates.some((candidate) => candidate.id === track.id)
      ? track.id : null;
    const finish = (selected: TrackRow | null) => {
      if (settled) return;
      settled = true;
      overlay?.remove();
      resolve(selected);
    };
    overlay?.querySelector("header button")?.addEventListener("click", () => finish(null), { once: true });
    overlay?.addEventListener("click", (event) => {
      if (event.target === overlay) finish(null);
    }, { once: true });
    const table = document.createElement("table");
    table.className = "audio-similarity-version-table";
    candidates.forEach((candidate, index) => {
      const row = document.createElement("tr");
      if (candidate.id === track.id) row.classList.add("current");
      appendSimilarityVersionNumber(row, index);
      const selectionCell = document.createElement("td");
      selectionCell.className = "audio-similarity-version-selection";
      const selection = document.createElement("input");
      selection.type = "radio";
      selection.name = `similarity-version-${track.id}`;
      selection.value = candidate.id;
      selection.checked = selectedTrackId === candidate.id;
      selection.setAttribute("aria-label", t("audioSimilarityUseVersion", {
        track: candidate.title,
      }));
      selection.addEventListener("change", () => {
        if (selection.checked) selectedTrackId = candidate.id;
        apply.disabled = !selectedTrackId;
      });
      selectionCell.appendChild(selection);
      const previewCell = document.createElement("td");
      previewCell.className = "audio-similarity-version-preview";
      const headphone = buildHeadphoneButton(candidate.id);
      headphone.disabled = !headphoneAvailable;
      headphone.addEventListener("click", async () => {
        if (!headphoneAvailable) return;
        await stopMainForSimilarityAudition();
        await playOnChannel(
          "headphone", candidate.full_path, candidate.id, candidate, candidate.gain_db,
        );
        updateHeadphoneButtonIndicators();
      });
      previewCell.appendChild(headphone);
      const identity = document.createElement("td");
      identity.textContent = [candidate.artist, candidate.title, candidate.album, candidate.full_path]
        .filter(Boolean).join(" · ");
      row.append(selectionCell, previewCell, identity);
      table.appendChild(row);
    });
    body.appendChild(table);
    const actions = document.createElement("div");
    actions.className = "audio-similarity-actions audio-similarity-picker-footer";
    const cancel = document.createElement("button");
    cancel.textContent = t("cancel");
    cancel.addEventListener("click", () => finish(null));
    const apply = document.createElement("button");
    apply.textContent = t("audioSimilarityApply");
    apply.disabled = !selectedTrackId;
    apply.addEventListener("click", () => {
      finish(candidates.find((candidate) => candidate.id === selectedTrackId) ?? null);
    });
    actions.append(cancel, apply);
    body.appendChild(actions);
  });
};

const addTrackToActiveTanda = async (requestedTrack: TrackRow) => {
  let track: TrackRow | null;
  try {
    track = await chooseConfirmedSimilarTrack(requestedTrack);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error));
    return false;
  }
  if (!track) return true;
  const hostedPlaylistIndex = shouldRouteTToOpenPlaylistTanda({
    editorHostTab: tandaEditorHostTab,
    activeRightTab: rendererUiStore.getState().activeRightTab,
    openTandaIndex: playlistOpenTandaIndex,
    playlistLength: playlistItems.length,
    openItemKind:
      playlistOpenTandaIndex !== null
        ? playlistItems[playlistOpenTandaIndex]?.kind ?? null
        : null,
  })
      ? playlistOpenTandaIndex
      : null;
  if (hostedPlaylistIndex !== null) {
    const hostedItem = playlistItems[hostedPlaylistIndex];
    if (hostedItem?.kind === "tanda") {
      const hostedTanda = ensurePlaylistEditableTanda(
        hostedItem.tandaId,
        hostedPlaylistIndex,
      );
      if (hostedTanda) {
        playlistOpenTandaIndex = hostedPlaylistIndex;
        tandaEditorHostTab = "playlist-tab";
        const added = addTrackToTanda(hostedTanda.id, track, {
          hostTab: "playlist-tab",
        });
        if (added) {
          renderPlaylist();
        }
        return added;
      }
    }
  }
  let activeTanda = getActiveTanda();
  if (activeTanda?.origin === "playlist") {
    activeTanda = tandaDrafts.find(
      (draft) => draft.origin !== "playlist" && !isTandaEmpty(draft),
    ) ?? tandaDrafts.find((draft) => draft.origin !== "playlist") ?? null;
  }
  if (!activeTanda) {
    activeTanda = createEmptyTanda();
    ensureTandaDraft(activeTanda, "designer");
    selectedTandaId = activeTanda.id;
    tandaEditorReturnTab = null;
    tandaEditorHostTab = "tanda-designer-tab";
  }
  const added = addTrackToTanda(activeTanda.id, track);
  if (added) {
    preserveDesignerSourceStylesOnNextTabActivation = true;
    activateRightTab("tanda-designer-tab");
  }
  return added;
};

const addTandaToClipboard = (tandaId: string) => {
  const target = resolveCollectionForClipboardWrite(
    activeClipboardCollectionId,
    getGeneralCollection()?.id ?? null,
    CLIPBOARD_NEW_ID,
    [...READ_ONLY_CLIPBOARD_COLLECTION_IDS],
  );
  if (!target.targetCollectionId) {
    return;
  }
  if (target.switchedFromNew) {
    activeClipboardCollectionId = target.nextActiveCollectionId ?? "general";
    includedClipboardCollectionIds = includedClipboardCollectionIds.filter(
      (id) => id !== activeClipboardCollectionId,
    );
    saveClipboardCollections();
    renderClipboardCollections();
  }
  const collection = clipboardCollections.find(
    (item) => item.id === target.targetCollectionId,
  );
  if (!collection) {
    return;
  }
  if (!collection.tandaIds.includes(tandaId)) {
    collection.tandaIds.push(tandaId);
    saveClipboardCollections();
  }
  markClipboardTandaPulse(tandaId);
  activatePanelTab(clipPanel, "clip-tandas");
  renderClipboard();
};

const { addTandaToPlaylist, placeTandaInPlaylistSlot } = createPlaylistTandaEdits({
  ...playlistEditSurface,
  get ensureTandaDraft() { return ensureTandaDraft; },
  get getOpenPlaylistTandaIndex() { return getOpenPlaylistTandaIndex; },
  get resolveTandaDraft() { return resolveTandaDraft; },
  get finalizeTandaDraft() { return finalizeTandaDraft; },
  get clearPlaylistOpenTanda() { return clearPlaylistOpenTanda; },
  get normalizePlaylist() { return normalizePlaylist; },
  get getPlaylistTargetIndex() { return getPlaylistTargetIndex; },
  get isPlaylistIndexLocked() { return isPlaylistIndexLocked; },
  get setStatus() { return setStatus; },
  get t() { return t; },
  get validateTandaForSlot() { return validateTandaForSlot; },
  get showAlertAction() { return showAlertAction; },
  get getSequenceLabel() { return getSequenceLabel; },
  get getTandaSequenceLabel() { return getTandaSequenceLabel; },
  get markPlaylistPulse() { return markPlaylistPulse; },
  get renderPlaylist() { return renderPlaylist; },
  hasDesignerDraft: (id) => tandaDrafts.some((draft) => draft.id === id),
});

const removeClipboardTrack = (trackId: string) => {
  const collection = getActiveCollection();
  if (!collection) {
    return;
  }
  if (isReadOnlyCollectionId(collection.id)) {
    setStatus(t("statusClipboardCollectionReadOnly"));
    return;
  }
  if (!collection.trackIds.includes(trackId)) {
    setStatus(t("statusClipboardReadonlyRemove"));
    return;
  }
  collection.trackIds = collection.trackIds.filter((id) => id !== trackId);
  if (selectedClipboardTrackId === trackId) {
    selectedClipboardTrackId = null;
  }
  saveClipboardCollections();
};

const removeClipboardTanda = (tandaId: string) => {
  const collection = getActiveCollection();
  if (!collection) {
    return;
  }
  if (isReadOnlyCollectionId(collection.id)) {
    setStatus(t("statusClipboardCollectionReadOnly"));
    return;
  }
  if (!collection.tandaIds.includes(tandaId)) {
    setStatus(t("statusClipboardReadonlyRemove"));
    return;
  }
  collection.tandaIds = collection.tandaIds.filter((id) => id !== tandaId);
  if (selectedClipboardTandaId === tandaId) {
    selectedClipboardTandaId = null;
  }
  saveClipboardCollections();
};

const clearGeneralClipboard = () => {
  const collection = getGeneralCollection();
  if (!collection) {
    return;
  }
  collection.trackIds = [];
  collection.tandaIds = [];
  if (activeClipboardCollectionId === "general") {
    selectedClipboardTrackId = null;
    selectedClipboardTandaId = null;
  }
  saveClipboardCollections();
  renderClipboardCollections();
  renderClipboard();
  setStatus(t("statusClipboardCleared"));
};

const resolveTrackById = (trackId: string) => {
  const playlistTrack = playlistItems.find(
    (item): item is { kind: "track"; track: TrackRow } =>
      item?.kind === "track" && item.track.id === trackId,
  );
  return (
    trackCache.get(trackId) ??
    rendererUiStore.getState().search.items.find((item) => item.id === trackId) ??
    clipboardTracks.find((item) => item.id === trackId) ??
    playlistTrack?.track ??
    null
  );
};

const showAlert = (message: string) => {
  if (!alertBanner) {
    return;
  }
  alertBanner.textContent = message;
  alertBanner.classList.add("visible");
  alertBanner.classList.remove("pulse");
};

const formatAlertErrorMessage = (message: unknown) => {
  const normalized =
    typeof message === "string" ? message : message === null || message === undefined ? "" : String(message);
  const compact = normalized.replace(/\s+/g, " ").trim();
  if (!compact) {
    return t("statusUnknownError");
  }
  return compact.length > 220 ? `${compact.slice(0, 217)}...` : compact;
};

const clearAlert = () => {
  if (!alertBanner) {
    return;
  }
  alertBanner.textContent = "";
  alertBanner.classList.remove("visible");
  alertBanner.classList.remove("pulse");
};

const getDefaultCollectionName = () => t("clipboardCollectionGeneral");
const getNewCollectionName = () => t("clipboardCollectionNew");
const getTopCollectionName = () => t("clipboardCollectionTop");
const getLeastCollectionName = () => t("clipboardCollectionLeast");
const getAvailableCollectionName = () => t("clipboardCollectionAvailable");
const getUnstyledCollectionName = () => t("clipboardCollectionUnstyled");

const isReadOnlyCollectionId = isReadOnlyClipboardCollection;
const isPinnedCollectionId = isPinnedClipboardCollection;

const defaultCollectionNames = () =>
  (Object.keys(translations) as LanguageKey[]).map(
    (lang) => translations[lang].clipboardCollectionGeneral,
  );

const newCollectionNames = () =>
  (Object.keys(translations) as LanguageKey[]).map(
    (lang) => translations[lang].clipboardCollectionNew,
  );

const topCollectionNames = () =>
  (Object.keys(translations) as LanguageKey[]).map(
    (lang) => translations[lang].clipboardCollectionTop,
  );

const leastCollectionNames = () =>
  (Object.keys(translations) as LanguageKey[]).map(
    (lang) => translations[lang].clipboardCollectionLeast,
  );

const availableCollectionNames = () =>
  (Object.keys(translations) as LanguageKey[]).map(
    (lang) => translations[lang].clipboardCollectionAvailable,
  );

const unstyledCollectionNames = () =>
  (Object.keys(translations) as LanguageKey[]).map(
    (lang) => translations[lang].clipboardCollectionUnstyled,
  );


const ensureNamedClipboardCollection = (
  id: string,
  name: string,
  knownNames: readonly string[],
  afterId?: string | null,
) => ensureClipboardCollection(clipboardCollections, { id, name, knownNames }, afterId);

const ensureDefaultCollection = () =>
  ensureNamedClipboardCollection("general", getDefaultCollectionName(), defaultCollectionNames(), null);
const ensureNewCollection = () =>
  ensureNamedClipboardCollection(CLIPBOARD_NEW_ID, getNewCollectionName(), newCollectionNames(), "general");
const ensureTopCollection = () =>
  ensureNamedClipboardCollection(CLIPBOARD_TOP_ID, getTopCollectionName(), topCollectionNames(), CLIPBOARD_NEW_ID);
const ensureLeastCollection = () =>
  ensureNamedClipboardCollection(CLIPBOARD_LEAST_ID, getLeastCollectionName(), leastCollectionNames(), CLIPBOARD_TOP_ID);
const ensureAvailableCollection = () =>
  ensureNamedClipboardCollection(CLIPBOARD_AVAILABLE_ID, getAvailableCollectionName(), availableCollectionNames(), CLIPBOARD_LEAST_ID);
const ensureUnstyledCollection = () =>
  ensureNamedClipboardCollection(CLIPBOARD_UNSTYLED_ID, getUnstyledCollectionName(), unstyledCollectionNames(), CLIPBOARD_AVAILABLE_ID);

const refreshUnstyledCollection = async () => {
  if (!window.tanda) return;
  try {
    [unstyledTrackIds, styleReviewTrackIds] = await Promise.all([
      window.tanda.listUnstyledTrackIds(), window.tanda.listStyleReviewTrackIds(),
    ]);
  } catch {
    return;
  }
  const removeEmptyCollection = (id: string) => {
    clipboardCollections = clipboardCollections.filter(collection => collection.id !== id);
    includedClipboardCollectionIds = includedClipboardCollectionIds.filter(included => included !== id);
    if (activeClipboardCollectionId === id) {
      activeClipboardCollectionId = getGeneralCollection()?.id ?? "general";
    }
  };
  if (unstyledTrackIds.length > 0) ensureUnstyledCollection();
  else removeEmptyCollection(CLIPBOARD_UNSTYLED_ID);

  const hasReviewTracks = styleReviewTrackIds.length > 0;
  const reviewButton = document.querySelector<HTMLButtonElement>("#style-open-review");
  if (reviewButton) reviewButton.disabled = !hasReviewTracks;
  if (hasReviewTracks) {
    const review = clipboardCollections.find(collection => collection.id === CLIPBOARD_STYLE_REVIEW_ID);
    if (review) review.name = t("styleEngineReview");
    else clipboardCollections.push({ id: CLIPBOARD_STYLE_REVIEW_ID, name: t("styleEngineReview"), trackIds: [], tandaIds: [] });
  } else {
    removeEmptyCollection(CLIPBOARD_STYLE_REVIEW_ID);
  }
  saveClipboardCollections();
};

const getNewCollectionLimit = () => {
  const raw = localStorage.getItem(CLIPBOARD_NEW_LIMIT_KEY);
  const parsed = raw ? Number.parseInt(raw, 10) : DEFAULT_NEW_LIMIT;
  if (!Number.isFinite(parsed)) {
    return DEFAULT_NEW_LIMIT;
  }
  return Math.max(0, Math.min(500, parsed));
};

const getPlaylistArtistRepeatGapMinutes = () => {
  const raw = localStorage.getItem(PLAYLIST_ARTIST_REPEAT_GAP_MIN_KEY);
  const parsed = raw ? Number.parseInt(raw, 10) : DEFAULT_PLAYLIST_ARTIST_REPEAT_GAP_MIN;
  if (!Number.isFinite(parsed)) {
    return DEFAULT_PLAYLIST_ARTIST_REPEAT_GAP_MIN;
  }
  return Math.max(0, Math.min(180, parsed));
};

const loadPlayCounts = () => {
  const raw = localStorage.getItem(PLAY_COUNTS_KEY);
  if (!raw) {
    playCounts = { tracks: {}, tandas: {} };
    return;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<PlayCounts>;
    playCounts = {
      tracks: parsed.tracks ?? {},
      tandas: parsed.tandas ?? {},
    };
  } catch {
    playCounts = { tracks: {}, tandas: {} };
  }
};

const savePlayCounts = () => {
  localStorage.setItem(PLAY_COUNTS_KEY, JSON.stringify(playCounts));
};

const clearPlayCounts = () => {
  playCounts = { tracks: {}, tandas: {} };
  savePlayCounts();
  void renderClipboard();
  setStatus(t("statusPlayCountsCleared"));
};

const incrementTrackPlayCount = (trackId: string) => {
  playCounts.tracks[trackId] = (playCounts.tracks[trackId] ?? 0) + 1;
};

const incrementTandaPlayCount = (tandaId: string) => {
  playCounts.tandas[tandaId] = (playCounts.tandas[tandaId] ?? 0) + 1;
};

const invalidateSmartCollectionsCache = () => {
  allTracksForSmartCollections = null;
  allTandasForSmartCollections = null;
};

const ensureSmartCollectionCaches = async () => {
  if (!window.tanda) {
    return;
  }
  if (!allTracksForSmartCollections) {
    allTracksForSmartCollections = await window.tanda.listTracks();
    allTracksForSmartCollections.forEach((track) => trackCache.set(track.id, track));
  }
  if (!allTandasForSmartCollections) {
    const rows = await window.tanda.listTandas();
    rows.forEach(upsertTandaCache);
    allTandasForSmartCollections = rows
      .map((row) => resolveTandaDraft(row.id))
      .filter(Boolean) as TandaDraft[];
  }
};

const collectionIsSmart = (collectionId: string) =>
  collectionId === CLIPBOARD_TOP_ID ||
  collectionId === CLIPBOARD_LEAST_ID ||
  collectionId === CLIPBOARD_AVAILABLE_ID ||
  collectionId === CLIPBOARD_UNSTYLED_ID ||
  collectionId === CLIPBOARD_STYLE_REVIEW_ID;

const saveClipboardCollections = () => {
  void window.tanda?.setLibrarySetting(CLIPBOARD_COLLECTIONS_DB_KEY, clipboardCollections);
  if (activeClipboardCollectionId) {
    localStorage.setItem(CLIPBOARD_ACTIVE_KEY, activeClipboardCollectionId);
  }
  localStorage.setItem(
    CLIPBOARD_INCLUDE_KEY,
    JSON.stringify(includedClipboardCollectionIds),
  );
};

const commitClipboardCollections = (collections: ClipboardCollection[]) => {
  clipboardCollections = collections;
  saveClipboardCollections();
  renderClipboardCollections();
  void renderClipboard();
};

const loadClipboardCollections = async () => {
  const stored = await window.tanda?.getLibrarySetting(CLIPBOARD_COLLECTIONS_DB_KEY);
  const raw = localStorage.getItem(CLIPBOARD_COLLECTIONS_KEY);
  clipboardCollections = [];
  if (Array.isArray(stored)) {
    clipboardCollections = (stored as ClipboardCollection[]).map((item) => ({
      id: item.id,
      name: item.name,
      trackIds: Array.isArray(item.trackIds) ? item.trackIds : [],
      tandaIds: Array.isArray(item.tandaIds) ? item.tandaIds : [],
    }));
  } else if (raw) {
    try {
      const parsed = JSON.parse(raw) as ClipboardCollection[];
      if (Array.isArray(parsed)) {
        clipboardCollections = parsed.map((item) => ({
          id: item.id,
          name: item.name,
          trackIds: Array.isArray(item.trackIds) ? item.trackIds : [],
          tandaIds: Array.isArray(item.tandaIds) ? item.tandaIds : [],
        }));
      }
    } catch {
      clipboardCollections = [];
    }
  }
  if (clipboardCollections.length === 0) {
    clipboardCollections = [
      {
        id: "general",
        name: getDefaultCollectionName(),
        trackIds: [],
        tandaIds: [],
      },
    ];
  }
  ensureDefaultCollection();
  ensureNewCollection();
  ensureTopCollection();
  ensureLeastCollection();
  ensureAvailableCollection();
  if (!Array.isArray(stored) && clipboardCollections.length > 0) {
    const result = await window.tanda?.setLibrarySetting(
      CLIPBOARD_COLLECTIONS_DB_KEY,
      clipboardCollections,
    );
    if (result?.ok) localStorage.removeItem(CLIPBOARD_COLLECTIONS_KEY);
  }
  activeClipboardCollectionId =
    localStorage.getItem(CLIPBOARD_ACTIVE_KEY) ??
    clipboardCollections[0]?.id ??
    "general";
  const includeRaw = localStorage.getItem(CLIPBOARD_INCLUDE_KEY);
  includedClipboardCollectionIds = [];
  if (includeRaw) {
    try {
      const parsed = JSON.parse(includeRaw) as string[];
      if (Array.isArray(parsed)) {
        includedClipboardCollectionIds = parsed.filter(
          (id) => id !== activeClipboardCollectionId,
        );
      }
    } catch {
      includedClipboardCollectionIds = [];
    }
  }
  saveClipboardCollections();
};

const getActiveCollection = () =>
  clipboardCollections.find((item) => item.id === activeClipboardCollectionId) ??
  clipboardCollections[0] ??
  null;

const addTrackToActiveCollection = (track: TrackRow) => {
  const preferredActive =
    activeClipboardCollectionId && isReadOnlyCollectionId(activeClipboardCollectionId)
      ? getGeneralCollection()?.id ?? null
      : activeClipboardCollectionId;
  const target = resolveCollectionForClipboardWrite(
    preferredActive,
    getGeneralCollection()?.id ?? null,
    CLIPBOARD_NEW_ID,
    [...READ_ONLY_CLIPBOARD_COLLECTION_IDS],
  );
  if (!target.targetCollectionId) {
    return false;
  }
  if (target.switchedFromNew) {
    activeClipboardCollectionId = target.nextActiveCollectionId ?? "general";
    includedClipboardCollectionIds = includedClipboardCollectionIds.filter(
      (id) => id !== activeClipboardCollectionId,
    );
    saveClipboardCollections();
    renderClipboardCollections();
  }
  addTrackToCollection(target.targetCollectionId, track);
  selectedClipboardTrackId = track.id;
  selectedClipboardTandaId = null;
  return true;
};

const addTandaToActiveCollection = (tandaId: string) => {
  const preferredActive =
    activeClipboardCollectionId && isReadOnlyCollectionId(activeClipboardCollectionId)
      ? getGeneralCollection()?.id ?? null
      : activeClipboardCollectionId;
  const target = resolveCollectionForClipboardWrite(
    preferredActive,
    getGeneralCollection()?.id ?? null,
    CLIPBOARD_NEW_ID,
    [...READ_ONLY_CLIPBOARD_COLLECTION_IDS],
  );
  if (!target.targetCollectionId) {
    return false;
  }
  if (target.switchedFromNew) {
    activeClipboardCollectionId = target.nextActiveCollectionId ?? "general";
    includedClipboardCollectionIds = includedClipboardCollectionIds.filter(
      (id) => id !== activeClipboardCollectionId,
    );
    saveClipboardCollections();
    renderClipboardCollections();
  }
  addTandaToCollection(target.targetCollectionId, tandaId);
  selectedClipboardTandaId = tandaId;
  selectedClipboardTrackId = null;
  return true;
};

const getGeneralCollection = () =>
  clipboardCollections.find((item) => item.id === "general") ??
  clipboardCollections[0] ??
  null;

const getVisibleCollectionIds = () => {
  const ids = new Set<string>();
  if (activeClipboardCollectionId) {
    ids.add(activeClipboardCollectionId);
  }
  includedClipboardCollectionIds.forEach((id) => ids.add(id));
  return Array.from(ids);
};

const clipboardCollectionsController = createClipboardCollectionsController({
  tabs: clipboardCollectionsTabs,
  include: clipboardCollectionsInclude,
  getState: () => ({
    collections: clipboardCollections,
    activeId: activeClipboardCollectionId,
    includedIds: includedClipboardCollectionIds,
  }),
  setState: (state) => {
    clipboardCollections = state.collections;
    activeClipboardCollectionId = state.activeId;
    includedClipboardCollectionIds = state.includedIds;
  },
  styleReviewTrackCount: () => styleReviewTrackIds.length,
  onActivate: (collectionId) => {
    if (collectionId === CLIPBOARD_UNSTYLED_ID && selectedStyles.length > 0) {
      selectedStyles = [];
      void loadStyles();
    }
    if (collectionId === CLIPBOARD_STYLE_REVIEW_ID) {
      selectedStyles = [];
      setClipboardFilterTextState("");
      if (clipboardFilterInput) clipboardFilterInput.value = "";
      void loadStyles();
    }
    activeClipboardCollectionId = collectionId;
    includedClipboardCollectionIds = includedClipboardCollectionIds.filter(
      (id) => id !== collectionId,
    );
    saveClipboardCollections();
    renderClipboardCollections();
    void renderClipboard();
  },
  onChange: () => {
    void renderClipboard();
  },
  onPersist: saveClipboardCollections,
});

const renderClipboardCollections = () => clipboardCollectionsController.render();
const orchestraRegistryController = createOrchestraRegistryController({
  storage: localStorage,
  storageKey: ORCHESTRA_REGISTRY_KEY,
  list: orchestraListEl,
  t,
  filterInput: orchestraFilterInput,
  onSave: () => {
    invalidateSmartCollectionsCache();
    void renderClipboard();
  },
});

const getSettingsDiagnosticsController = () => {
  if (settingsDiagnosticsController) {
    return settingsDiagnosticsController;
  }
  if (
    !window.tanda?.getDiagnosticsPaths ||
    !window.tanda?.pickFfmpegToolsDir ||
    !window.tanda?.getFfmpegToolsDir ||
    !window.tanda?.setFfmpegToolsDir ||
    !window.tanda?.getDiagnosticsLogs ||
    !window.tanda?.clearDiagnosticsLogs ||
    !window.tanda?.getDiagnosticsDataReadiness
  ) {
    return null;
  }
  settingsDiagnosticsController = createSettingsDiagnosticsController({
    isCompressionEnabled: () => getAudioDynamicsConfig().enabled,
    translate: t,
    pickFfmpegToolsDir: window.tanda.pickFfmpegToolsDir,
    getFfmpegToolsDir: window.tanda.getFfmpegToolsDir,
    setFfmpegToolsDir: window.tanda.setFfmpegToolsDir,
    getDiagnosticsPaths: window.tanda.getDiagnosticsPaths,
    getDiagnosticsLogs: window.tanda.getDiagnosticsLogs,
    clearDiagnosticsLogs: window.tanda.clearDiagnosticsLogs,
    getDiagnosticsDataReadiness: window.tanda.getDiagnosticsDataReadiness,
    enumerateDevices: () => navigator.mediaDevices.enumerateDevices(),
    requestAudioAccess: async () => {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    },
    createAudioProbe: () => new Audio(),
  });
  return settingsDiagnosticsController;
};

const renderDiagnosticsPaths = async () => {
  if (!diagnosticsPathsEl) {
    return;
  }
  const controller = getSettingsDiagnosticsController();
  if (!controller) {
    return;
  }
  await controller.renderDiagnosticsPaths(diagnosticsPathsEl);
};

const renderFfmpegToolsDir = async () => {
  if (!diagnosticsFfmpegToolsResult) {
    return;
  }
  const controller = getSettingsDiagnosticsController();
  if (!controller) {
    return;
  }
  await controller.renderFfmpegToolsDir(diagnosticsFfmpegToolsResult);
};

const renderPlaybackDiagnosticsLog = async () => {
  if (!diagnosticsPlaybackLogResult) {
    return;
  }
  const controller = getSettingsDiagnosticsController();
  if (!controller) {
    return;
  }
  await controller.renderPlaybackDiagnosticsLog(diagnosticsPlaybackLogResult);
};

const clearDiagnosticsLogs = async () => {
  if (!diagnosticsPlaybackLogResult) {
    return;
  }
  const controller = getSettingsDiagnosticsController();
  if (!controller) {
    return;
  }
  await controller.clearPlaybackDiagnosticsLog(diagnosticsPlaybackLogResult);
};

const runAudioOutputProbe = async () => {
  if (!diagnosticsOutputProbeResult) {
    return;
  }
  const controller = getSettingsDiagnosticsController();
  if (!controller) {
    return;
  }
  await controller.runAudioOutputProbe(diagnosticsOutputProbeResult);
};

const stopMainForDiagnosticsAudition = async () => {
  if (!playback.main.active || playback.main.active.paused) return;
  await stopChannelPlayback("main", getStopFadeSeconds() * 1000);
};

const renderDiagnosticsDataReadiness = async () => {
  if (!diagnosticsDataReadinessEl) {
    return;
  }
  const controller = getSettingsDiagnosticsController();
  if (!controller) {
    return;
  }
  await controller.renderDiagnosticsDataReadiness(diagnosticsDataReadinessEl);
  if (diagnosticsTrackLengthIssuesEl) {
    await renderDiagnosticsTrackReview(diagnosticsTrackLengthIssuesEl);
  }
};

const verifyLegacyReadiness = async () => {
  if (!legacyReadinessResult) {
    return;
  }
  const controller = getSettingsDiagnosticsController();
  if (!controller) {
    return;
  }
  const result = await controller.verifyLegacyReadiness(legacyReadinessResult);
  if (result) {
    libraryWorkflowReadiness = result.status ?? "idle";
    renderLibraryWorkflow();
    setStatus(result.message);
  }
};

const ensureClipboardTracksLoaded = async (ids: string[]) => {
  if (!window.tanda) {
    return;
  }
  const missing = ids.filter((id) => !trackCache.has(id));
  if (missing.length === 0) {
    return;
  }
  const tracks = await window.tanda.getTracksByIds(missing);
  tracks.forEach((track) => trackCache.set(track.id, track));
};

const ensureClipboardTandasLoaded = async (ids: string[]) => {
  if (!window.tanda) {
    return;
  }
  const missing = ids.filter(
    (id) => !tandaDrafts.some((item) => item.id === id) && !tandaCache.has(id),
  );
  if (missing.length === 0) {
    return;
  }
  const tandas = await window.tanda.getTandasByIds(missing);
  tandas.forEach(upsertTandaCache);
};

const showAlertAction = (
  message: string,
  actionLabel: string,
  onAction: () => void,
) => {
  void showConfirmModal(message, actionLabel).then((confirmed) => {
    if (confirmed) {
      onAction();
    }
  });
};

const {
  toBaseStyleFilters,
  loadStyles,
  canonicalizeStyleForMatching,
  getExpandedStyleFilter,
  getActiveStyleFilter,
  styleMatchesFilter,
  ensureDefaultStyles,
} = createStylesCatalogController({
  get t() { return t; },
  get DEFAULT_STYLE_NAMES_KEY() { return DEFAULT_STYLE_NAMES_KEY; },
  get DEFAULT_STYLE_LANG_KEY() { return DEFAULT_STYLE_LANG_KEY; },
  get getLanguage() { return getLanguage; },
  get styleOptions() { return styleOptions; },
  get availableStyles() { return availableStyles; },
  set availableStyles(value) { availableStyles = value; },
  get styleDefinitions() { return styleDefinitions; },
  set styleDefinitions(value) { styleDefinitions = value; },
  get styleFamilies() { return styleFamilies; },
  set styleFamilies(value) { styleFamilies = value; },
  get getStyleFamilies() { return getStyleFamilies; },
  get STYLE_FAMILIES_KEY() { return STYLE_FAMILIES_KEY; },
  get DEFAULT_STYLE_FAMILIES() { return DEFAULT_STYLE_FAMILIES; },
  get familyStyleIndex() { return familyStyleIndex; },
  set familyStyleIndex(value) { familyStyleIndex = value; },
  get closeStyleVariantMenu() { return closeStyleVariantMenu; },
  get selectedStyles() { return selectedStyles; },
  set selectedStyles(value) { selectedStyles = value; },
  get refreshSearch() { return refreshSearch; },
  get renderClipboard() { return renderClipboard; },
  get getBaseStyles() { return getBaseStyles; },
  get openStyleVariantMenu() { return openStyleVariantMenu; },
  get STYLE_VARIANT_LONG_PRESS_MS() { return STYLE_VARIANT_LONG_PRESS_MS; },
  get renderStyleFamilyList() { return renderStyleFamilyList; },
  get renderLegacyStyleMappingTable() { return renderLegacyStyleMappingTable; },
  get trackEditorDraft() { return trackEditorDraft; },
});

const getSearchParams = () => {
  const config = getSearchConfig();
  return {
    query: searchInput?.value?.trim() ?? "",
    styles: getExpandedStyleFilter(),
    minScore: config.minScore,
    bpmRange: config.bpmRange,
    rating: { ...ratingFilter },
    ...(activeEnergySearch ?? {}),
  };
};

const updateSearchSortDefaults = () => {
  const query = searchInput?.value?.trim() ?? "";
  if (activeEnergySearch) {
    setSearchState({
      ...rendererUiStore.getState().search,
      sortBy: "score",
      sortDir: "desc",
      sortMode: "auto",
      lastQuery: query.toLowerCase(),
    });
    updateSortButtons();
    return;
  }
  setSearchState({
    ...rendererUiStore.getState().search,
    ...applySearchSortDefaults(query, rendererUiStore.getState().search),
  });
  updateSortButtons();
};

const updateSearchCount = async (
  paramsOverride?: ReturnType<typeof getSearchParams>,
) => {
  if (!window.tanda) {
    return;
  }
  const params = paramsOverride ?? getSearchParams();
  patchSearchState({ total: await window.tanda.searchTrackCount(params) });
};

const renderJumpIndex = (available: string[]) => {
  if (!searchJumpIndex) {
    return;
  }
  const availableSet = new Set(available.map((value) => value.toUpperCase()));
  searchJumpIndex.innerHTML = "";
  JUMP_PREFIXES.forEach((prefix) => {
    const button = document.createElement("button");
    button.textContent = prefix;
    const isAvailable = availableSet.has(prefix);
    button.classList.toggle("disabled", !isAvailable);
    button.disabled = !isAvailable;
    button.addEventListener("click", () => {
      if (isAvailable) {
        jumpToPrefix(prefix);
      }
    });
    searchJumpIndex.appendChild(button);
  });
};

const updateJumpIndex = async (
  paramsOverride?: ReturnType<typeof getSearchParams>,
) => {
  if (!window.tanda) {
    return;
  }
  if (rendererUiStore.getState().search.sortBy === "score") {
    renderJumpIndex([]);
    return;
  }
  const params = paramsOverride ?? getSearchParams();
  const available = await window.tanda.searchJumpIndex({
    ...params,
    sortBy: rendererUiStore.getState().search.sortBy,
    sortDir: rendererUiStore.getState().search.sortDir,
  });
  renderJumpIndex(available);
};

function updateSortButtons() {
  searchSortButtons.forEach((button) => {
    const sort = button.dataset.sort;
    const isActive = sort === rendererUiStore.getState().search.sortBy;
    button.classList.toggle("active", isActive);
    if (isActive) {
      button.dataset.dir = rendererUiStore.getState().search.sortDir === "asc" ? "ASC" : "DESC";
    } else {
      button.dataset.dir = "";
    }
  });
}

const loadSearchPage = async (
  offset: number,
  mode: "replace" | "append" | "prepend",
  paramsOverride?: ReturnType<typeof getSearchParams>,
) => {
  await getSearchController().loadSearchPage(offset, mode, paramsOverride);
};

const refreshSearch = async () => {
  await getSearchController().refreshSearch();
};

const jumpToPrefix = async (prefix: string) => {
  await getSearchController().jumpToPrefix(prefix);
};

const handleSearchScroll = async () => {
  await getSearchController().handleSearchScroll();
};

const { handleDropToTanda, handleDropToPlaylist, handleDropToClipboard } = createLibraryDropController({
  get resolveTrackById() { return resolveTrackById; },
  get isPlaylistIndexLocked() { return isPlaylistIndexLocked; },
  get setStatus() { return setStatus; },
  get t() { return t; },
  get playlistItems() { return playlistItems; },
  get normalizePlaylist() { return normalizePlaylist; },
  get renderPlaylist() { return renderPlaylist; },
  get addTrackToClipboard() { return addTrackToClipboard; },
  get activatePanelTab() { return activatePanelTab; },
  get clipPanel() { return clipPanel; },
  get appendTrackToPlaylist() { return appendTrackToPlaylist; },
  get playlistPanel() { return playlistPanel; },
  get removeClipboardTrack() { return removeClipboardTrack; },
  get renderClipboard() { return renderClipboard; },
  get markPlaylistPulse() { return markPlaylistPulse; },
  get resolveTandaDraft() { return resolveTandaDraft; },
  get createPlaceholderTanda() { return createPlaceholderTanda; },
  get clipboardTandas() { return clipboardTandas; },
  set clipboardTandas(value) { clipboardTandas = value; },
  get selectedTandaId() { return selectedTandaId; },
  get tandaDrafts() { return tandaDrafts; },
  get addTrackToTanda() { return addTrackToTanda; },
});

const scheduleSearch = () => searchRequests.scheduleInput(refreshSearch);

const getTrackDataFromRow = (row: HTMLElement) => {
  const trackId = row.dataset.trackId;
  const filePath = row.dataset.filePath;
  const gainDb =
    row.dataset.gainDb !== undefined && row.dataset.gainDb !== ""
      ? Number.parseFloat(row.dataset.gainDb)
      : null;
  if (!trackId || !filePath) {
    return null;
  }
  return { trackId, filePath, gainDb };
};

let settingsDiagnosticsRefresh: Promise<void> | undefined;

const setSettingsOpen = async (open: boolean) => {
  if (!open) {
    closeAvLagCalibration();
  }
  if (open && isTrackEditorOpen()) {
    if (!(await confirmTrackEditorDiscardIfDirty())) {
      return;
    }
    setTrackEditorOpen(false);
    clearTrackEditorState();
  }
  if (!settingsPanel) {
    return;
  }
  const wasOpen = settingsPanel.classList.contains("open");
  if (open && !wasOpen) {
    resetLibraryWorkflowExpansion();
  }
  settingsPanel.classList.toggle("open", open);
  settingsPanel.setAttribute("aria-hidden", open ? "false" : "true");
  if (open) {
    renderLibraryWorkflow();
    if (!wasOpen && !settingsDiagnosticsRefresh) {
      settingsDiagnosticsRefresh = hydrateSettingsDiagnostics({
        renderDiagnosticsPaths,
        renderFfmpegToolsDir,
        renderPlaybackDiagnosticsLog,
        renderDiagnosticsDataReadiness,
      }).finally(() => {
        settingsDiagnosticsRefresh = undefined;
      });
    }
  }
};

const updateSearchTabVisibility = () => {
  if (searchTrackHeader) {
    searchTrackHeader.classList.toggle(
      "hidden",
      rendererUiStore.getState().activeSearchTab !== "search-tracks",
    );
  }
  if (searchTandaHeader) {
    searchTandaHeader.classList.toggle(
      "hidden",
      rendererUiStore.getState().activeSearchTab !== "search-tandas",
    );
  }
  if (searchJumpIndex) {
    searchJumpIndex.classList.toggle(
      "hidden",
      rendererUiStore.getState().activeSearchTab !== "search-tracks",
    );
  }
};

const {
  resetLibraryWorkflowExpansion,
  toggleLibraryWorkflowStep,
  expandLibraryWorkflowStep,
  renderLibraryWorkflow,
  blockPlaybackForLibraryMaintenance,
  updateLegacyImport,
  renderRoots,
  renderDataLocation,
  renderDeletedTracks,
  withLibraryMaintenanceProgress,
  scrollLibraryWorkflowToTop,
  loadLegacyStylesForDisplay,
} = createLibrarySetupController({
  get libraryWorkflowPanels() { return libraryWorkflowPanels; },
  get libraryRootsSection() { return libraryRootsSection; },
  get styleFamiliesSection() { return styleFamiliesSection; },
  get legacyStyleReviewSection() { return legacyStyleReviewSection; },
  get libraryLegacyImportSection() { return libraryLegacyImportSection; },
  get libraryStartupFlowSection() { return libraryStartupFlowSection; },
  get libraryScanSection() { return libraryScanSection; },
  get libraryVerifySection() { return libraryVerifySection; },
  get legacyImportRootPath() { return legacyImportRootPath; },
  set legacyImportRootPath(value) { legacyImportRootPath = value; },
  get legacyStylesResult() { return legacyStylesResult; },
  get t() { return t; },
  get legacyStyleRows() { return legacyStyleRows; },
  set legacyStyleRows(value) { legacyStyleRows = value; },
  get renderLegacyStyleMappingTable() { return renderLegacyStyleMappingTable; },
  get refreshLegacyStyleRows() { return refreshLegacyStyleRows; },
  get libraryWorkflowGuidance() { return libraryWorkflowGuidance; },
  get libraryWorkflowDetail() { return libraryWorkflowDetail; },
  get libraryWorkflowSteps() { return libraryWorkflowSteps; },
  get libraryWorkflowRoots() { return libraryWorkflowRoots; },
  set libraryWorkflowRoots(value) { libraryWorkflowRoots = value; },
  get libraryWorkflowAnalysisCompleted() { return libraryWorkflowAnalysisCompleted; },
  set libraryWorkflowAnalysisCompleted(value) { libraryWorkflowAnalysisCompleted = value; },
  get libraryWorkflowLegacyImported() { return libraryWorkflowLegacyImported; },
  set libraryWorkflowLegacyImported(value) { libraryWorkflowLegacyImported = value; },
  get libraryWorkflowLegacyStylesReviewed() { return libraryWorkflowLegacyStylesReviewed; },
  set libraryWorkflowLegacyStylesReviewed(value) { libraryWorkflowLegacyStylesReviewed = value; },
  get libraryWorkflowReadiness() { return libraryWorkflowReadiness; },
  set libraryWorkflowReadiness(value) { libraryWorkflowReadiness = value; },
  get libraryWorkflowStepToggles() { return libraryWorkflowStepToggles; },
  get libraryWorkflowEmptyDetail() { return libraryWorkflowEmptyDetail; },
  get legacyStyleReviewDoneButton() { return legacyStyleReviewDoneButton; },
  get settingsContent() { return settingsContent; },
  get libraryWorkflowShell() { return libraryWorkflowShell; },
  get setStatus() { return setStatus; },
  get appMode() { return rendererUiStore.getState().appMode; },
  get isMainPlaybackActive() { return isMainPlaybackActive; },
  get hasMainPlaybackRequest() { return hasMainPlaybackRequest; },
  get playlistPlayback() { return playlistPlayback; },
  get modeSelect() { return modeSelect; },
  get rootList() { return rootList; },
  get rootBanner() { return rootBanner; },
  get rootBannerText() { return rootBannerText; },
  get relocateMusicRootsBtn() { return relocateMusicRootsBtn; },
  get copyMusicRootsBtn() { return copyMusicRootsBtn; },
  get showConfirmModal() { return showConfirmModal; },
  get trackCache() { return trackCache; },
  get tandaCache() { return tandaCache; },
  get loadStyles() { return loadStyles; },
  get loadTandaDrafts() { return loadTandaDrafts; },
  get loadCortinaSets() { return loadCortinaSets; },
  get refreshNewCollectionTracks() { return refreshNewCollectionTracks; },
  get refreshSearch() { return refreshSearch; },
  get renderDiagnosticsDataReadiness() { return renderDiagnosticsDataReadiness; },
  get renderClipboard() { return renderClipboard; },
  get renderPlaylist() { return renderPlaylist; },
  get renderAllLists() { return renderAllLists; },
  get undeleteTracksList() { return undeleteTracksList; },
  get undeleteTracksButton() { return undeleteTracksButton; },
  get dataLocationPathInput() { return dataLocationPathInput; },
  get legacyImportSection() { return legacyImportSection; },
  get legacyImportDescription() { return legacyImportDescription; },
  get legacyImportResult() { return legacyImportResult; },
  get legacyReadinessResult() { return legacyReadinessResult; },
  get legacyStyleTools() { return legacyStyleTools; },
});

const stopMainForSimilarityAudition = async () => {
  if (!playback.main.active || playback.main.active.paused) return;
  await stopChannelPlayback("main", getStopFadeSeconds() * 1000);
};

const initDuplicateFocusInteractions = () => {
  document.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement | null;
    const trigger = target?.closest<HTMLElement>(".duplicate-jump")
      ?? target?.closest<HTMLElement>("button")?.querySelector<HTMLElement>(".duplicate-jump");
    if (trigger) startPlaylistDuplicateFocus(trigger);
  });
  document.addEventListener("pointerup", cancelPlaylistDuplicateFocusTimer);
  document.addEventListener("pointercancel", () => {
    cancelPlaylistDuplicateFocusTimer();
    duplicateNavigation.suppressDuplicateJumpClick = false;
  });
  window.addEventListener("blur", cancelPlaylistDuplicateFocusTimer);
  playlistDuplicateFocusClear?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    clearPlaylistDuplicateFocus();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== " " && event.key !== "Enter") return;
    const target = event.target as HTMLElement | null;
    const trigger = target?.closest<HTMLElement>(".duplicate-jump")
      ?? target?.closest<HTMLElement>("button")?.querySelector<HTMLElement>(".duplicate-jump");
    if (trigger && !event.repeat) startPlaylistDuplicateFocus(trigger, true);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !playlistDuplicateFocusStatus?.classList.contains("hidden")) {
      clearPlaylistDuplicateFocus();
    }
  });
};

const applyEnergyFeatureSetting = (enabled: boolean) => {
  energyFeatureEnabled = enabled;
  const checkbox = document.querySelector<HTMLInputElement>("#energy-enabled");
  if (checkbox) checkbox.checked = enabled;
  const editorPanel = document.querySelector<HTMLElement>("#track-editor-energy");
  if (editorPanel) editorPanel.hidden = !enabled;
  if (!enabled) activeEnergySearch = null;
  renderAllLists();
  if (playlistStatsModal?.classList.contains("open")) renderPlaylistStats();
};

const initializeEnergyFeatureSetting = async (api: NonNullable<typeof window.tanda>) => {
  const checkbox = document.querySelector<HTMLInputElement>("#energy-enabled");
  const stored = await api.getLibrarySetting(ENERGY_FEATURE_SETTING_KEY);
  applyEnergyFeatureSetting(stored === true);
  checkbox?.addEventListener("change", async () => {
    applyEnergyFeatureSetting(checkbox.checked);
    await api.setLibrarySetting(ENERGY_FEATURE_SETTING_KEY, checkbox.checked);
    bpmController?.refreshLanguage();
    await refreshSearch();
  });
};

const initializeBpm = (api: NonNullable<typeof window.tanda>) => {
  void initializeEnergyFeatureSetting(api);
  bpmController = createBpmController({
    api, t, confirm: showConfirmModal,
    permitted: () => rendererUiStore.getState().appMode !== "live" && !isMainPlaybackActive(),
    error: setStatus,
    energyEnabled: isEnergyEnabled,
    styleBaselineChanged: (style) => {
      trackEditorDraft.syncStyleBaseline(style);
    },
    refresh: async () => {
      await refreshUnstyledCollection();
      renderClipboardCollections();
      void renderClipboard();
      const ids = [...trackCache.keys()];
      if (ids.length) (await window.tanda!.getTracksByIds(ids)).forEach(updateTrackCaches);
      await loadStyles();
      await refreshSearch();
      renderAllLists();
    },
  });
};

const refreshTrackEditorLists = async (afterSearch?: () => Promise<void>) => {
  await refreshSearch();
  if (afterSearch) await afterSearch();
  await refreshUnstyledCollection();
  renderClipboardCollections();
  renderAllLists();
};

const { init } = createRendererStartup({
  elements: rendererElements,
  initializeDiagnostics: () => initializeDiagnosticsActions({
    elements: rendererElements,
    getActiveTrackId: () => resolveNowPlayingState()?.state.track?.id ?? null,
    updateWaveformSource,
    t,
    renderPlaybackDiagnosticsLog,
    getSettingsDiagnosticsController,
    renderDiagnosticsPaths,
    clearDiagnosticsLogs,
    runAudioOutputProbe,
  }),
  initializeBpm,
  startBpm: () => bpmController?.start(),
  refreshBpmLanguage: () => bpmController?.refreshLanguage(),
  updateBpmPermission: () => bpmController?.permissionChanged(),
  clearOpenTrackDraft: () => {
    trackEditorDraft.track = null;
  },
  initializeTrackEditor: () => initializeTrackEditorActions({
    elements: rendererElements,
    trackEditorDraft,
    getBpmController: () => bpmController,
    getMode: () => rendererUiStore.getState().appMode,
    t,
    setStatus,
    searchByStyle: (style, query) => {
      selectedStyles = resolveTrackSearchStyles({ trackStyle: style, availableStyles });
      void loadStyles();
      runSearchQuery(query, true, "search-tracks", true);
    },
    runSearchQuery,
    clearSearchWithoutRefresh: () => {
      exactTrackTandaSearch = null;
      activeEnergySearch = null;
      selectedStyles = [];
      ratingFilter = { mode: "any", stars: 1 };
      if (searchInput) searchInput.value = "";
      localStorage.setItem(TANDA_SEARCH_SIZE_KEY, "");
      if (searchTandaSizeInput) searchTandaSizeInput.value = "";
      renderRatingFilter();
      void loadStyles();
    },
    searchByEnergy: ({ kinetic, expressive }) => {
      const kineticBand = buildEnergyColourNeighbourhood(kinetic);
      const expressiveBand = buildEnergyColourNeighbourhood(expressive);
      activeEnergySearch = {
        kineticEnergyMin: kineticBand.energyMin,
        kineticEnergyMax: kineticBand.energyMax,
        expressiveEnergyMin: expressiveBand.energyMin,
        expressiveEnergyMax: expressiveBand.energyMax,
        kineticEnergyTarget: kinetic,
        expressiveEnergyTarget: expressive,
      };
      runSearchQuery(searchInput?.value ?? "", true, "search-tracks", true);
    },
    resetEnergyFields: () => {
      if (trackEditorDraft.track) resetTrackEditorEnergySliders(trackEditorDraft.track);
    },
    showDeleteTrackModal,
    closeEditor: () => {
      setTrackEditorOpen(false);
      clearTrackEditorState();
    },
    updateTrackCaches,
    refreshAfterDelete: () => refreshTrackEditorLists(renderDeletedTracks),
    refreshAfterSave: async () => {
      await loadStyles();
      await refreshTrackEditorLists();
      if (audioSimilarityPage?.classList.contains("open")) {
        await loadAudioSimilarityReport();
        refreshOpenSimilarityMetadataOverlay();
      }
    },
  }),
  get setStatus() { return setStatus; },
  get t() { return t; },
  get initAudioSimilarityInteractions() { return initAudioSimilarityInteractions; },
  get initDuplicateFocusInteractions() { return initDuplicateFocusInteractions; },
  get appVersion() { return appVersion; },
  set appVersion(value) { appVersion = value; },
  get startupFlowPhaseItems() { return startupFlowPhaseItems; },
  get clearAlert() { return clearAlert; },
  get getAudioDynamicsConfig() { return getAudioDynamicsConfig; },
  get scheduleCompressionPrefetch() { return scheduleCompressionPrefetch; },
  get libraryWorkflowAnalysisCompleted() { return libraryWorkflowAnalysisCompleted; },
  set libraryWorkflowAnalysisCompleted(value) { libraryWorkflowAnalysisCompleted = value; },
  get libraryWorkflowReadiness() { return libraryWorkflowReadiness; },
  set libraryWorkflowReadiness(value) { libraryWorkflowReadiness = value; },
  get renderLibraryWorkflow() { return renderLibraryWorkflow; },
  toggleLibraryWorkflowStep,
  expandLibraryWorkflowStep,
  get loadStyles() { return loadStyles; },
  get loadCortinaSets() { return loadCortinaSets; },
  get refreshNewCollectionTracks() { return refreshNewCollectionTracks; },
  get refreshSearch() { return refreshSearch; },
  get renderDiagnosticsDataReadiness() { return renderDiagnosticsDataReadiness; },
  get renderAllLists() { return renderAllLists; },
  get trackCache() { return trackCache; },
  get updateNowPlayingDisplay() { return updateNowPlayingDisplay; },
  get renderDiagnosticsPaths() { return renderDiagnosticsPaths; },
  get loadTandaDrafts() { return loadTandaDrafts; },
  get updateLegacyImport() { return updateLegacyImport; },
  get tandaCache() { return tandaCache; },
  get clipboardTracks() { return clipboardTracks; },
  set clipboardTracks(value) { clipboardTracks = value; },
  get clipboardTandas() { return clipboardTandas; },
  set clipboardTandas(value) { clipboardTandas = value; },
  get playlistItems() { return playlistItems; },
  resetPlaylistForLibraryChange,
  stagePlaylistSlot: (index, item) => { playlistItems[index] = item; },
  get playlistPlayback() { return playlistPlayback; },
  get cortinaDisplayPhase() { return cortinaDisplayPhase; },
  set cortinaDisplayPhase(value) { cortinaDisplayPhase = value; },
  get isMarkedLastFinalCortinaActive() { return isMarkedLastFinalCortinaActive; },
  set isMarkedLastFinalCortinaActive(value) { isMarkedLastFinalCortinaActive = value; },
  get isPerformanceStopFinalCortinaActive() { return isPerformanceStopFinalCortinaActive; },
  set isPerformanceStopFinalCortinaActive(value) { isPerformanceStopFinalCortinaActive = value; },
  get isPausedForPerformanceStop() { return isPausedForPerformanceStop; },
  set isPausedForPerformanceStop(value) { isPausedForPerformanceStop = value; },
  get lastPausedPerformanceStopCortinaLabel() { return lastPausedPerformanceStopCortinaLabel; },
  set lastPausedPerformanceStopCortinaLabel(value) { lastPausedPerformanceStopCortinaLabel = value; },
  get holdPerformanceStopDisplayBlankWhenIdle() { return holdPerformanceStopDisplayBlankWhenIdle; },
  set holdPerformanceStopDisplayBlankWhenIdle(value) { holdPerformanceStopDisplayBlankWhenIdle = value; },
  get clearPlaylistTarget() { return clearPlaylistTarget; },
  get resetCortinaPlans() { return resetCortinaPlans; },
  get PLAYLIST_STORAGE_KEY() { return PLAYLIST_STORAGE_KEY; },
  get renderRoots() { return renderRoots; },
  get renderDataLocation() { return renderDataLocation; },
  get renderFfmpegToolsDir() { return renderFfmpegToolsDir; },
  get renderClipboard() { return renderClipboard; },
  get renderPlaylist() { return renderPlaylist; },
  get systemBackupStatus() { return systemBackupStatus; },
  set systemBackupStatus(value) { systemBackupStatus = value; },
  get PLAYLIST_LAST_TANDA_KEY() { return PLAYLIST_LAST_TANDA_KEY; },
  get PLAYLIST_LAST_TANDA_COUNT_KEY() { return PLAYLIST_LAST_TANDA_COUNT_KEY; },
  get PLAYLIST_PERFORMANCE_STOP_KEY() { return PLAYLIST_PERFORMANCE_STOP_KEY; },
  get CORTINA_SET_KEY() { return CORTINA_SET_KEY; },
  get CORTINA_DURATION_KEY() { return CORTINA_DURATION_KEY; },
  get DISPLAY_BACKGROUND_INTERVAL_KEY() { return DISPLAY_BACKGROUND_INTERVAL_KEY; },
  get DISPLAY_AV_LAG_KEY() { return DISPLAY_AV_LAG_KEY; },
  get DISPLAY_USE_IMAGES_KEY() { return DISPLAY_USE_IMAGES_KEY; },
  get DISPLAY_IMAGE_DIM_KEY() { return DISPLAY_IMAGE_DIM_KEY; },
  get DISPLAY_FONT_SCALE_KEY() { return DISPLAY_FONT_SCALE_KEY; },
  get DISPLAY_AUTO_FIT_TEXT_KEY() { return DISPLAY_AUTO_FIT_TEXT_KEY; },
  get DISPLAY_CORTINA_FONT_SCALE_KEY() { return DISPLAY_CORTINA_FONT_SCALE_KEY; },
  get DISPLAY_EDGE_PADDING_KEY() { return DISPLAY_EDGE_PADDING_KEY; },
  get PLAYLIST_END_TIME_KEY() { return PLAYLIST_END_TIME_KEY; },
  get PLAYLIST_ARTIST_REPEAT_GAP_MIN_KEY() { return PLAYLIST_ARTIST_REPEAT_GAP_MIN_KEY; },
  get getPlaylistLastTandaCount() { return getPlaylistLastTandaCount; },
  get getCortinaSet() { return getCortinaSet; },
  get getCortinaDuration() { return getCortinaDuration; },
  get getDisplayBackgroundIntervalSec() { return getDisplayBackgroundIntervalSec; },
  get getDisplayLagSeconds() { return getDisplayLagSeconds; },
  get getDisplayUseBackgroundImages() { return getDisplayUseBackgroundImages; },
  get getDisplayImageDimOpacity() { return getDisplayImageDimOpacity; },
  get getDisplayFontScale() { return getDisplayFontScale; },
  get getDisplayAutoFitText() { return getDisplayAutoFitText; },
  get getDisplayCortinaFontScale() { return getDisplayCortinaFontScale; },
  get getDisplayEdgePaddingVmin() { return getDisplayEdgePaddingVmin; },
  get getPlaylistStartTimeInput() { return getPlaylistStartTimeInput; },
  get getPlaylistEndTimeInput() { return getPlaylistEndTimeInput; },
  get getPlaylistArtistRepeatGapMinutes() { return getPlaylistArtistRepeatGapMinutes; },
  get syncMarkedLastTandaRemainingCount() { return syncMarkedLastTandaRemainingCount; },
  get updateExternalDisplay() { return updateExternalDisplay; },
  get displayLagScheduler() { return displayLagScheduler; },
  get lastDisplayPayloadSignature() { return lastDisplayPayloadSignature; },
  set lastDisplayPayloadSignature(value) { lastDisplayPayloadSignature = value; },
  get clearCalibrationFlashTimers() { return clearCalibrationFlashTimers; },
  get cortinaQueue() { return cortinaQueue; },
  set cortinaQueue(value) { cortinaQueue = value; },
  get lastCortinaId() { return lastCortinaId; },
  set lastCortinaId(value) { lastCortinaId = value; },
  get cortinaTracksBySet() { return cortinaTracksBySet; },
  get prefetchedCortinaTrackIds() { return prefetchedCortinaTrackIds; },
  get cortinaOverrideByIndex() { return cortinaOverrideByIndex; },
  get resetCortinaQueue() { return resetCortinaQueue; },
  get ensureCortinaPlans() { return ensureCortinaPlans; },
  get cortinaPickerController() { return cortinaPickerController; },
  get CLIPBOARD_NEW_LIMIT_KEY() { return CLIPBOARD_NEW_LIMIT_KEY; },
  get SEARCH_MIN_SCORE_KEY() { return SEARCH_MIN_SCORE_KEY; },
  get TANDA_SEARCH_SIZE_KEY() { return TANDA_SEARCH_SIZE_KEY; },
  get SEARCH_BPM_RANGE_KEY() { return SEARCH_BPM_RANGE_KEY; },
  get TRIM_PADDING_KEY() { return TRIM_PADDING_KEY; },
  get CORTINA_LEVEL_PERCENT_KEY() { return CORTINA_LEVEL_PERCENT_KEY; },
  get AUDIO_DYNAMICS_ENABLED_KEY() { return AUDIO_DYNAMICS_ENABLED_KEY; },
  get AUDIO_DYNAMICS_LIFT_THRESHOLD_KEY() { return AUDIO_DYNAMICS_LIFT_THRESHOLD_KEY; },
  get AUDIO_DYNAMICS_MAX_LIFT_KEY() { return AUDIO_DYNAMICS_MAX_LIFT_KEY; },
  get AUDIO_DYNAMICS_RATIO_KEY() { return AUDIO_DYNAMICS_RATIO_KEY; },
  get AUDIO_DYNAMICS_ATTACK_KEY() { return AUDIO_DYNAMICS_ATTACK_KEY; },
  get AUDIO_DYNAMICS_RELEASE_KEY() { return AUDIO_DYNAMICS_RELEASE_KEY; },
  get AUDIO_DYNAMICS_GATE_THRESHOLD_KEY() { return AUDIO_DYNAMICS_GATE_THRESHOLD_KEY; },
  get AUDIO_DYNAMICS_LIMITER_CEILING_KEY() { return AUDIO_DYNAMICS_LIMITER_CEILING_KEY; },
  get AUDIO_DYNAMICS_LIMITER_RELEASE_KEY() { return AUDIO_DYNAMICS_LIMITER_RELEASE_KEY; },
  get AUDIO_DYNAMICS_RAMP_KEY() { return AUDIO_DYNAMICS_RAMP_KEY; },
  get getDefaultTandaSize() { return getDefaultTandaSize; },
  get getNewCollectionLimit() { return getNewCollectionLimit; },
  get getSearchMinScore() { return getSearchMinScore; },
  get getSearchBpmRange() { return getSearchBpmRange; },
  get getTrimPaddingSeconds() { return getTrimPaddingSeconds; },
  get getGapBetweenTracks() { return getGapBetweenTracks; },
  get getGapBeforeTanda() { return getGapBeforeTanda; },
  get getGapBeforeCortina() { return getGapBeforeCortina; },
  get getStopFadeSeconds() { return getStopFadeSeconds; },
  get getCortinaFadeSeconds() { return getCortinaFadeSeconds; },
  get getCortinaLevelPercent() { return getCortinaLevelPercent; },
  get renderTandaSearchResults() { return renderTandaSearchResults; },
  get setMainCompressionDepthPercent() { return setMainCompressionDepthPercent; },
  get syncDynamicsRuntimeForActivePlayback() { return syncDynamicsRuntimeForActivePlayback; },
  get normalizeTandaSearchSizeInput() { return normalizeTandaSearchSizeInput; },
  get getLanguage() { return getLanguage; },
  get appMode() { return rendererUiStore.getState().appMode; },
  get applyTranslations() { return applyTranslations; },
  get clipboardCollections() { return clipboardCollections; },
  commitClipboardCollections,
  get ensureDefaultCollection() { return ensureDefaultCollection; },
  get ensureNewCollection() { return ensureNewCollection; },
  get ensureTopCollection() { return ensureTopCollection; },
  get ensureLeastCollection() { return ensureLeastCollection; },
  get ensureAvailableCollection() { return ensureAvailableCollection; },
  get saveClipboardCollections() { return saveClipboardCollections; },
  get renderClipboardCollections() { return renderClipboardCollections; },
  get ensureDefaultStyles() { return ensureDefaultStyles; },
  get blockPlaybackForLibraryMaintenance() { return blockPlaybackForLibraryMaintenance; },
  get setAppModeState() { return setAppModeState; },
  get attachActivePlaylistTrackToRun() { return attachActivePlaylistTrackToRun; },
  get setTrackEditorOpen() { return setTrackEditorOpen; },
  get setCortinaModalVisible() { return setCortinaModalVisible; },
  get updateTrackEditorPresentation() { return updateTrackEditorPresentation; },
  get renderTandaDesigner() { return renderTandaDesigner; },
  get updatePlaylistControls() { return updatePlaylistControls; },
  get verifyOutputSelection() { return verifyOutputSelection; },
  get ensureAudioOutputs() { return ensureAudioOutputs; },
  orchestraRegistry: orchestraRegistryController,
  get showConfirmModal() { return showConfirmModal; },
  get styleFamilies() { return styleFamilies; },
  get setStyleFamilies() { return setStyleFamilies; },
  get recomputePlaylistMismatches() { return recomputePlaylistMismatches; },
  get getActiveCollection() { return getActiveCollection; },
  get activeClipboardCollectionId() { return activeClipboardCollectionId; },
  set activeClipboardCollectionId(value) { activeClipboardCollectionId = value; },
  get styleReviewTrackIds() { return styleReviewTrackIds; },
  get headphoneAvailable() { return headphoneAvailable; },
  get isTrackEditorOpen() { return isTrackEditorOpen; },
  get getTrackDataFromRow() { return getTrackDataFromRow; },
  get resolveTrackById() { return resolveTrackById; },
  get resolveTandaForSearch() { return resolveTandaForSearch; },
  get getClipboardMoveTargets() { return getClipboardMoveTargets; },
  get handleDuplicateJump() { return handleDuplicateJump; },
  get toggleTandaRow() { return toggleTandaRow; },
  get closeDetailMenus() { return closeDetailMenus; },
  get closeRowMenus() { return closeRowMenus; },
  get toggleRowMenu() { return toggleRowMenu; },
  get openTrackEditor() { return openTrackEditor; },
  get runSearchForTrack() { return runSearchForTrack; },
  get runFindTandasForTrack() { return runFindTandasForTrack; },
  get runSearchForTanda() { return runSearchForTanda; },
  get playOnChannel() { return playOnChannel; },
  get previewSearchTrackOnHeadphones() { return previewSearchTrackOnHeadphones; },
  get playTrackForMode() { return playTrackForMode; },
  get updateHeadphoneButtonIndicators() { return updateHeadphoneButtonIndicators; },
  get addTrackToClipboard() { return addTrackToClipboard; },
  get addTandaToClipboard() { return addTandaToClipboard; },
  get openTandaInDesigner() { return openTandaInDesigner; },
  get addTrackToActiveTanda() { return addTrackToActiveTanda; },
  get sendTrackToPlaylistTanda() { return sendTrackToPlaylistTanda; },
  get addTandaToPlaylist() { return addTandaToPlaylist; },
  get moveTrackBetweenClipboardCollections() { return moveTrackBetweenClipboardCollections; },
  get moveTandaBetweenClipboardCollections() { return moveTandaBetweenClipboardCollections; },
  get openTrackMoveTargetMenu() { return openTrackMoveTargetMenu; },
  get openTandaMoveTargetMenu() { return openTandaMoveTargetMenu; },
  get removeClipboardTrack() { return removeClipboardTrack; },
  get removeClipboardTanda() { return removeClipboardTanda; },
  get activatePanelTab() { return activatePanelTab; },
  get clipPanel() { return clipPanel; },
  get selectedClipboardTrackId() { return selectedClipboardTrackId; },
  set selectedClipboardTrackId(value) { selectedClipboardTrackId = value; },
  get selectedClipboardTandaId() { return selectedClipboardTandaId; },
  set selectedClipboardTandaId(value) { selectedClipboardTandaId = value; },
  get panelTabButtons() { return panelTabButtons; },
  get handleTandaAction() { return handleTandaAction; },
  get handleDropToTanda() { return handleDropToTanda; },
  get closeStyleVariantMenu() { return closeStyleVariantMenu; },
  get closeCollectionTargetMenu() { return closeCollectionTargetMenu; },
  get setActiveSearchTabState() { return setActiveSearchTabState; },
  get updateSearchTabVisibility() { return updateSearchTabVisibility; },
  get setActiveRightTabState() { return setActiveRightTabState; },
  get preserveDesignerSourceStylesOnNextTabActivation() { return preserveDesignerSourceStylesOnNextTabActivation; },
  set preserveDesignerSourceStylesOnNextTabActivation(value) { preserveDesignerSourceStylesOnNextTabActivation = value; },
  get getPlaylistTargetIndex() { return getPlaylistTargetIndex; },
  get selectedStyles() { return selectedStyles; },
  set selectedStyles(value) { selectedStyles = value; },
  get toBaseStyleFilters() { return toBaseStyleFilters; },
  get getDefaultPlaylistStyles() { return getDefaultPlaylistStyles; },
  get playlistPanel() { return playlistPanel; },
  get resolvePlaylistRowIndex() { return resolvePlaylistRowIndex; },
  get resolveSearchStylesForPlaylistIndex() { return resolveSearchStylesForPlaylistIndex; },
  get isCortinaIndexEditable() { return isCortinaIndexEditable; },
  get isPlaylistIndexLocked() { return isPlaylistIndexLocked; },
  get isPlaylistTandaSlotLocked() { return isPlaylistTandaSlotLocked; },
  get getPlaylistTrackTargetIndex() { return getPlaylistTrackTargetIndex; },
  get playlistOpenTandaIndex() { return playlistOpenTandaIndex; },
  set playlistOpenTandaIndex(value) { playlistOpenTandaIndex = value; },
  get getRuleForSlot() { return getRuleForSlot; },
  get getPlaylistStyleMap() { return getPlaylistStyleMap; },
  get selectedTandaId() { return selectedTandaId; },
  get playback() { return playback; },
  get resolveTandaDraft() { return resolveTandaDraft; },
  get handleDropToPlaylist() { return handleDropToPlaylist; },
  get createEmptyTanda() { return createEmptyTanda; },
  get tandaEditorReturnTab() { return tandaEditorReturnTab; },
  set tandaEditorReturnTab(value) { tandaEditorReturnTab = value; },
  get tandaEditorHostTab() { return tandaEditorHostTab; },
  set tandaEditorHostTab(value) { tandaEditorHostTab = value; },
  get tandaDrafts() { return tandaDrafts; },
  set tandaDrafts(value) { tandaDrafts = value; },
  get generateDesignerTanda() { return generateDesignerTanda; },
  get setActiveTanda() { return setActiveTanda; },
  get openCortinaModal() { return openCortinaModal; },
  get showPlaylistTandaRemoveModal() { return showPlaylistTandaRemoveModal; },
  get retainPlaylistTargetAtIndex() { return retainPlaylistTargetAtIndex; },
  get retainPlaylistTrackTargetAtIndex() { return retainPlaylistTrackTargetAtIndex; },
  get applyPlaylistTargetStyles() { return applyPlaylistTargetStyles; },
  get playlistTargetIndex() { return playlistTargetIndex; },
  set playlistTargetIndex(value) { playlistTargetIndex = value; },
  get centerPlaylistTargetOnNextRender() { return centerPlaylistTargetOnNextRender; },
  set centerPlaylistTargetOnNextRender(value) { centerPlaylistTargetOnNextRender = value; },
  get isPlaylistRunActive() { return isPlaylistRunActive; },
  get confirmedLiveTandaEditIndex() { return confirmedLiveTandaEditIndex; },
  set confirmedLiveTandaEditIndex(value) { confirmedLiveTandaEditIndex = value; },
  get markPlaylistPulse() { return markPlaylistPulse; },
  get validateTandaForSlot() { return validateTandaForSlot; },
  get showAlertAction() { return showAlertAction; },
  get ensurePlaylistEditableTanda() { return ensurePlaylistEditableTanda; },
  get liveTandaEdit() { return liveTandaEdit; },
  set liveTandaEdit(value) { liveTandaEdit = value; },
  get createPlaceholderTanda() { return createPlaceholderTanda; },
  get addTandaToActiveCollection() { return addTandaToActiveCollection; },
  get addTrackToActiveCollection() { return addTrackToActiveCollection; },
  get normalizePlaylist() { return normalizePlaylist; },
  get getSearchPanel() { return getSearchPanel; },
  get createPlaylistTandaForSlot() { return createPlaylistTandaForSlot; },
  get ensureTandaDraft() { return ensureTandaDraft; },
  get startPlaylistFrom() { return startPlaylistFrom; },
  get placeTandaInPlaylistSlot() { return placeTandaInPlaylistSlot; },
  get availableStyles() { return availableStyles; },
  get getSequenceLabel() { return getSequenceLabel; },
  get getTandaSequenceLabel() { return getTandaSequenceLabel; },
  get searchSortButtons() { return searchSortButtons; },
  get searchState() { return rendererUiStore.getState().search; },
  get allowAppClose() { return allowAppClose; },
  set allowAppClose(value) { allowAppClose = value; },
  get getVolatileUnsavedTandaSummary() { return getVolatileUnsavedTandaSummary; },
  get scheduleSearch() { return scheduleSearch; },
  get patchSearchState() { return patchSearchState; },
  get updateSortButtons() { return updateSortButtons; },
  get handleSearchScroll() { return handleSearchScroll; },
  get handleDropToClipboard() { return handleDropToClipboard; },
  get markUserInteraction() { return markUserInteraction; },
  get tabButtons() { return tabButtons; },
  get tabPanels() { return tabPanels; },
  get setSettingsOpen() { return setSettingsOpen; },
  get showAlert() { return showAlert; },
  get formatAlertErrorMessage() { return formatAlertErrorMessage; },
  get loadPlayCounts() { return loadPlayCounts; },
  get loadClipboardCollections() { return loadClipboardCollections; },
  get invalidateSmartCollectionsCache() { return invalidateSmartCollectionsCache; },
  get showClipboardClearModal() { return showClipboardClearModal; },
  get isReadOnlyCollectionId() { return isReadOnlyCollectionId; },
  get includedClipboardCollectionIds() { return includedClipboardCollectionIds; },
  set includedClipboardCollectionIds(value) { includedClipboardCollectionIds = value; },
  get setRatingFilter() { return setRatingFilter; },
  get ratingFilter() { return ratingFilter; },
  get clipboardFilterText() { return rendererUiStore.getState().clipboardFilterText; },
  get setClipboardFilterTextState() { return setClipboardFilterTextState; },
  get playlistFilterText() { return rendererUiStore.getState().playlistFilterText; },
  get playlistFilterOrchestra() { return playlistFilterOrchestra; },
  set playlistFilterOrchestra(value) { playlistFilterOrchestra = value; },
  get playlistFilterTandaIds() { return playlistFilterTandaIds; },
  set playlistFilterTandaIds(value) { playlistFilterTandaIds = value; },
  get setPlaylistFilterTextState() { return setPlaylistFilterTextState; },
  get schedulePlaylistFilterAutoClear() { return schedulePlaylistFilterAutoClear; },
  get clearPlaylistFilterTimer() { return clearPlaylistFilterTimer; },
  get activeRightTab() { return rendererUiStore.getState().activeRightTab; },
  get clearTandaDesignerDrafts() { return clearTandaDesignerDrafts; },
  get showPlaylistClearModal() { return showPlaylistClearModal; },
  get clearAndAutofillPlaylist() { return clearAndAutofillPlaylist; },
  get clearPlaylist() { return clearPlaylist; },
  get renderPlaylistStats() { return renderPlaylistStats; },
  get setPlaylistStatsModalVisible() { return setPlaylistStatsModalVisible; },
  get searchDiversityRenderInFlight() { return searchDiversityRenderInFlight; },
  set searchDiversityRenderInFlight(value) { searchDiversityRenderInFlight = value; },
  get setSearchDiversityModalVisible() { return setSearchDiversityModalVisible; },
  get renderSearchDiversityStats() { return renderSearchDiversityStats; },
  get renderNowPlayingDynamicsControl() { return renderNowPlayingDynamicsControl; },
  get getAudioDynamicsDepthPercent() { return getAudioDynamicsDepthPercent; },
  get openAvLagCalibration() { return openAvLagCalibration; },
  get closeAvLagCalibration() { return closeAvLagCalibration; },
  get avLagCalibrationLoop() { return avLagCalibrationLoop; },
  get stopAvLagCalibration() { return stopAvLagCalibration; },
  get startAvLagCalibration() { return startAvLagCalibration; },
  get clearPlayCounts() { return clearPlayCounts; },
  get getPlaylistSequenceInput() { return getPlaylistSequenceInput; },
  get cortinaPlaying() { return cortinaPlaying; },
  get cortinaStopRequested() { return cortinaStopRequested; },
  set cortinaStopRequested(value) { cortinaStopRequested = value; },
  get requestImmediateCortinaStop() { return requestImmediateCortinaStop; },
  get setCortinaControlsVisible() { return setCortinaControlsVisible; },
  get cortinaAllowFull() { return cortinaAllowFull; },
  set cortinaAllowFull(value) { cortinaAllowFull = value; },
  get cortinaAutoStopRevision() { return cortinaAutoStopRevision; },
  set cortinaAutoStopRevision(value) { cortinaAutoStopRevision = value; },
  get applyDynamicLevelToChannel() { return applyDynamicLevelToChannel; },
  get runSearchQuery() { return runSearchQuery; },
  get clearTrackEditorState() { return clearTrackEditorState; },
  get renderDeletedTracks() { return renderDeletedTracks; },
  get refreshUnstyledCollection() { return refreshUnstyledCollection; },
  get loadAudioSimilarityReport() { return loadAudioSimilarityReport; },
  get resolveNowPlayingState() { return resolveNowPlayingState; },
  get stopChannelPlayback() { return stopChannelPlayback; },
  get seekToWaveformPosition() { return seekToWaveformPosition; },
  get renderPlaybackDiagnosticsLog() { return renderPlaybackDiagnosticsLog; },
  get resumePlaylistPlayback() { return resumePlaylistPlayback; },
  get startPlaylistPlayback() { return startPlaylistPlayback; },
  get stopPlaybackFromPlaylistControls() { return stopPlaybackFromPlaylistControls; },
  get showRootRelocationOptionsModal() { return showRootRelocationOptionsModal; },
  get libraryWorkflowRoots() { return libraryWorkflowRoots; },
  get legacyImportRootPath() { return legacyImportRootPath; },
  get withLibraryMaintenanceProgress() { return withLibraryMaintenanceProgress; },
  get applyStoredLegacyStyleMappingsForImport() { return applyStoredLegacyStyleMappingsForImport; },
  get libraryWorkflowLegacyStylesReviewed() { return libraryWorkflowLegacyStylesReviewed; },
  set libraryWorkflowLegacyStylesReviewed(value) { libraryWorkflowLegacyStylesReviewed = value; },
  get libraryWorkflowLegacyImported() { return libraryWorkflowLegacyImported; },
  set libraryWorkflowLegacyImported(value) { libraryWorkflowLegacyImported = value; },
  get verifyLegacyReadiness() { return verifyLegacyReadiness; },
  get libraryWorkflowStepToggles() { return libraryWorkflowStepToggles; },
  get libraryWorkflowStepMarkers() { return libraryWorkflowStepMarkers; },
  get libraryRootsDoneButton() { return libraryRootsDoneButton; },
  get legacyStyleReviewDoneButton() { return legacyStyleReviewDoneButton; },
  get scrollLibraryWorkflowToTop() { return scrollLibraryWorkflowToTop; },
  get legacyStylesButton() { return legacyStylesButton; },
  get loadLegacyStylesForDisplay() { return loadLegacyStylesForDisplay; },
  get exportTandasBtn() { return exportTandasBtn; },
  get tandaExportResult() { return tandaExportResult; },
  get derivedCachesSection() { return derivedCachesSection; },
  get verifyCachedFilesBtn() { return verifyCachedFilesBtn; },
  get clearCachedFilesBtn() { return clearCachedFilesBtn; },
  initializePlaylistTransfer: () => initializeTransferActions(rendererElements, {
    t,
    setStatus,
    refreshViews: () => {
      renderPlaylist();
      renderAllLists();
      updateNowPlayingDisplay();
    },
    showPlaylist: async () => {
      activateRightTab("playlist-tab");
      await setSettingsOpen(false);
    },
  }),
  get resetDbBtn() { return resetDbBtn; },
  get undeleteTracksButton() { return undeleteTracksButton; },
  get undeleteTracksList() { return undeleteTracksList; },
  get undeleteTracksResult() { return undeleteTracksResult; },
  get ensureCortinaDurationDefault() { return ensureCortinaDurationDefault; },
  get loadPlaylistFromStorage() { return loadPlaylistFromStorage; },
  get maybeShowAnalysisRefreshPopup() { return maybeShowAnalysisRefreshPopup; },
  get maybeShowReleaseUpdatePopup() { return maybeShowReleaseUpdatePopup; },
  get isMainPlaybackActive() { return isMainPlaybackActive; },
  get clipboardCollectionsTabs() { return clipboardCollectionsTabs; },
  get maybeAutoCenterPlaylist() { return maybeAutoCenterPlaylist; },
});

const audioSimilarityController = createAudioSimilarityController({
  t,
  releaseAudioDspRuntime,
  audioSimilarityGroups,
  audioSimilaritySummary,
  audioSimilaritySearch,
  audioSimilarityStatus,
  generateAudioSimilarityBtn,
  cancelAudioSimilarityBtn,
  showConfirmModal,
  renderAllLists,
  formatTime,
  trackCache,
  updateTrackCaches,
  openTrackEditor,
  tandaCache,
  loadTandaDrafts,
  setStatus,
  buildDetailMenuButton,
  closeDetailMenus,
  buildActionButton,
  runSearchForTrack,
  stopMainForSimilarityAudition,
  resolveOutputDeviceIdForChannel,
  shouldUseAudioDspForOutput,
  ensureAudioDspRuntime,
  setAudioLevel,
  gainForTrack,
  applyOutputDevice,
  invalidateTrackTandaUsage,
  openAudioSimilarityBtn,
  audioSimilarityPage,
  closeAudioSimilarityBtn,
});
const {
  openAudioSimilarityOverlay,
  initAudioSimilarityInteractions,
  loadAudioSimilarityReport,
  refreshOpenSimilarityMetadataOverlay,
} = audioSimilarityController;

const diagnosticsTrackReview = createDiagnosticsTrackReview({
  t,
  stopMainForDiagnosticsAudition,
  setStatus,
  renderDiagnosticsDataReadiness,
  showDeleteTrackModal,
});
const {
  renderDiagnosticsTrackReview,
} = diagnosticsTrackReview;

const statisticsController = createStatisticsController({
  t,
  formatTime,
  searchDiversityModal,
  resolveCanonicalArtistName,
  getOrchestraCanonicalNames: orchestraRegistryController.getCanonicalNames,
  searchDiversityOrchestraEl,
  runSearchQuery,
  setSettingsOpen,
  searchDiversityOpportunitiesEl,
  searchDiversityYearEl,
  searchDiversityTempoEl,
  searchDiversityStyleEl,
  searchDiversityStyleGapsEl,
  searchDiversitySummaryEl,
  playlistStatsModal,
  get playlistItems() { return playlistItems; },
  resolveTandaDraft,
  resolvePlaylistTracks,
  getEffectiveTrackDurationMs,
  yearValue,
  playlistStatsPurityEl,
  playlistStatsTempoTimelineEl,
  focusPlaylistIndex,
  getTempoSchedule: () => {
    const timeline = buildPlaylistTimeline();
    const liveStartMs = getLiveBaseStartMs(timeline);
    const liveStart = liveStartMs === null ? null : new Date(liveStartMs);
    return {
      offsets: new Map([...timeline.indexToOffset].map(([index, ms]) => [index, ms / 1000])),
      durations: new Map(timeline.entries.map(({ index, durationMs }) => [index, durationMs / 1000])),
      totalSeconds: timeline.totalMs / 1000,
      trackGapSeconds: getGapBetweenTracks(),
      startSeconds: liveStart
        ? liveStart.getHours() * 3600 + liveStart.getMinutes() * 60 + liveStart.getSeconds()
        : getPlaylistStartTimeMinutes() * 60,
      formatClockTime,
    };
  },
  get playlistFilterTandaIds() { return playlistFilterTandaIds; },
  set playlistFilterTandaIds(value) { playlistFilterTandaIds = value; },
  get playlistFilterOrchestra() { return playlistFilterOrchestra; },
  set playlistFilterOrchestra(value) { playlistFilterOrchestra = value; },
  setPlaylistFilterTextState,
  playlistFilterInput,
  activateRightTab,
  renderPlaylist,
  playlistStatsOrchestraEl,
  playlistStatsYearEl,
  playlistStatsTempoEl,
  isEnergyEnabled,
});
const {
  renderPlaylistStats,
  setPlaylistStatsModalVisible,
  setSearchDiversityModalVisible,
  renderSearchDiversityStats,
} = statisticsController;

const styleSettingsController = createStyleSettingsController({
  get styleFamilies() { return styleFamilies; },
  set styleFamilies(value) { styleFamilies = value; },
  get availableStyles() { return availableStyles; },
  set availableStyles(value) { availableStyles = value; },
  getPlaylistStyleMap,
  loadStyles,
  renderTandaDesigner,
  refreshSearch,
  styleFamilyList,
  t,
  styleFamilyCodeInput,
  styleFamilyBaseInput,
  styleFamilyVariantsInput,
  renameFamily: async (family, base, code) => {
    if (!window.tanda || rendererUiStore.getState().appMode === "live" || playlistPlayback.status !== "idle" ||
      isMainPlaybackActive() || hasMainPlaybackRequest() ||
      !base || !/^[A-Z]{1,3}$/.test(code) || !styleFamilies.includes(family) ||
      styleFamilies.some((other) => other !== family &&
        (other.code === code || other.base.toLowerCase() === base.toLowerCase()))) {
      return false;
    }
    if (family.base === base && family.code === code) return true;
    const result = await window.tanda.renameStyleFamily(family.base, base);
    if (!result.ok) return false;

    const renameLabel = (label: string) => {
      const parts = splitStyleLabel(label);
      return parts.base.toLowerCase() === family.base.toLowerCase()
        ? composeStyleLabel(base, parts.variant) : label;
    };
    if (base !== family.base) {
      for (const draft of new Set([...tandaDrafts, ...tandaCache.values()])) {
        draft.styles = [...new Set(draft.styles.map(renameLabel))];
      }
      const updateTrack = (track: TrackRow) => {
        if (track.genre) track.genre = renameLabel(track.genre);
      };
      trackCache.forEach(updateTrack);
      playlistItems.forEach((item) => { if (item?.kind === "track") updateTrack(item.track); });
      if (trackEditorDraft.track) {
        updateTrack(trackEditorDraft.track);
        trackEditorDraft.refreshStyleOptions(renameLabel(trackEditorGenreInput?.value ?? ""));
      }
      selectedStyles = [...new Set(selectedStyles.map(renameLabel))];
      for (const mappings of Object.values(legacyStyleMappings)) {
        for (const [key, label] of Object.entries(mappings)) mappings[key] = renameLabel(label);
      }
      localStorage.setItem(LEGACY_STYLE_MAPPINGS_KEY, JSON.stringify(legacyStyleMappings));
      savePlaylistToStorage();
    }
    const sequence = getPlaylistSequenceInput().replace(/(^|[\s(])(\d+)([a-z]+)(?=[\s)\[]|$)/gi,
      (token, prefix: string, count: string, oldCode: string) =>
        oldCode.toUpperCase() === family.code && family.code !== code
          ? prefix + count + (oldCode === oldCode.toLowerCase() ? code.toLowerCase() : code)
          : token);
    localStorage.setItem("tanda-playlist-sequence", sequence);
    if (playlistSequenceInput) playlistSequenceInput.value = formatSequenceInput(sequence);
    await setStyleFamilies(styleFamilies.map((other) =>
      other === family ? { ...other, base, code } : other));
    recomputePlaylistMismatches();
    renderAllLists();
    updateExternalDisplay();
    return true;
  },
  LEGACY_STYLE_MAPPINGS_KEY,
  get legacyStyleMappings() { return legacyStyleMappings; },
  set legacyStyleMappings(value) { legacyStyleMappings = value; },
  get legacyImportRootPath() { return legacyImportRootPath; },
  set legacyImportRootPath(value) { legacyImportRootPath = value; },
  get legacyStyleRows() { return legacyStyleRows; },
  set legacyStyleRows(value) { legacyStyleRows = value; },
  legacyStylesResult,
  legacyStyleMappingEl,
  legacyStyleMappingBody,
});
const {
  getBaseStyles,
  renderStyleFamilyList,
  renderLegacyStyleMappingTable,
  refreshLegacyStyleRows,
  setStyleFamilies,
  applyStoredLegacyStyleMappingsForImport,
} = styleSettingsController;

const { pickAutofillTandaForSlot, pickGeneratedTandaForSlot } = createTandaCandidateSelector({
  getTandaTracks,
  artistKey,
  yearValue,
  isAutofillTrackUsed,
  validateTandaForSlot,
  getDefaultTandaSize,
  getDefaultPlaylistTandaSize,
  getDefaultPlaylistStyles,
  styleMatchesFilter,
  normalizeTrackTitleForAutofill,
  canonicalizeStyleForMatching,
  cacheTrack: (track) => trackCache.set(track.id, track),
  getAvailableStyles: () => availableStyles,
  ensureTandaDraft,
  isEnergyEnabled,
});

init().catch((error) => {
  setStatus(error instanceof Error ? error.message : t("statusUnknownError"));
});
