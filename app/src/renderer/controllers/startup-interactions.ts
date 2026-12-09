import { CLIPBOARD_STYLE_REVIEW_ID } from "../controllers/clipboard-collections-controller.js";
import { normalizeStyleName,collectStylesFromTracks } from "../../shared/tanda-utils.js";
import { shouldStartPlaylistFromClick } from "../../shared/playlist-flow.js";
import { cloneTanda,isTandaEmpty } from "../modules/tanda-draft-ownership.js";
import { createLibraryListInteractionsController } from "../controllers/library-list-interactions-controller.js";
import { createPanelInteractionsController } from "../controllers/panel-interactions-controller.js";
import { createPlaylistInteractionsController } from "../controllers/playlist-interactions-controller.js";
import { type RightPanelTab,type SearchTab } from "../../shared/state/renderer-ui-store.js";
import type { RendererStartupDependencies } from "./startup-dependencies.js";

export const composeStartupInteractions = (deps: Pick<RendererStartupDependencies,
  | "elements"
  | "clipboardTandas"
  | "clipboardTracks"
  | "getActiveCollection"
  | "appMode"
  | "activeClipboardCollectionId"
  | "styleReviewTrackIds"
  | "headphoneAvailable"
  | "isTrackEditorOpen"
  | "getTrackDataFromRow"
  | "resolveTrackById"
  | "trackCache"
  | "resolveTandaForSearch"
  | "getClipboardMoveTargets"
  | "handleDuplicateJump"
  | "toggleTandaRow"
  | "closeDetailMenus"
  | "closeRowMenus"
  | "toggleRowMenu"
  | "openTrackEditor"
  | "runSearchForTrack"
  | "runFindTandasForTrack"
  | "runSearchForTanda"
  | "playOnChannel"
  | "previewSearchTrackOnHeadphones"
  | "playTrackForMode"
  | "updateHeadphoneButtonIndicators"
  | "addTrackToClipboard"
  | "addTandaToClipboard"
  | "openTandaInDesigner"
  | "addTrackToActiveTanda"
  | "sendTrackToPlaylistTanda"
  | "addTandaToPlaylist"
  | "moveTrackBetweenClipboardCollections"
  | "moveTandaBetweenClipboardCollections"
  | "openTrackMoveTargetMenu"
  | "openTandaMoveTargetMenu"
  | "removeClipboardTrack"
  | "removeClipboardTanda"
  | "activatePanelTab"
  | "clipPanel"
  | "selectedClipboardTrackId"
  | "selectedClipboardTandaId"
  | "renderClipboard"
  | "setStatus"
  | "t"
  | "panelTabButtons"
  | "handleTandaAction"
  | "handleDropToTanda"
  | "closeStyleVariantMenu"
  | "closeCollectionTargetMenu"
  | "setActiveSearchTabState"
  | "refreshSearch"
  | "updateSearchTabVisibility"
  | "setActiveRightTabState"
  | "preserveDesignerSourceStylesOnNextTabActivation"
  | "getPlaylistTargetIndex"
  | "selectedStyles"
  | "toBaseStyleFilters"
  | "getDefaultPlaylistStyles"
  | "loadStyles"
  | "renderTandaDesigner"
  | "playlistPanel"
  | "resolvePlaylistRowIndex"
  | "resolveSearchStylesForPlaylistIndex"
  | "isCortinaIndexEditable"
  | "isPlaylistIndexLocked"
  | "playlistPlayback"
  | "isPlaylistTandaSlotLocked"
  | "getPlaylistTrackTargetIndex"
  | "playlistItems"
  | "playlistOpenTandaIndex"
  | "getRuleForSlot"
  | "getPlaylistStyleMap"
  | "selectedTandaId"
  | "playback"
  | "resolveTandaDraft"
  | "handleDropToPlaylist"
  | "createEmptyTanda"
  | "tandaEditorReturnTab"
  | "tandaEditorHostTab"
  | "tandaDrafts"
  | "generateDesignerTanda"
  | "setActiveTanda"
  | "openCortinaModal"
  | "showPlaylistTandaRemoveModal"
  | "clearPlaylistTarget"
  | "retainPlaylistTargetAtIndex"
  | "retainPlaylistTrackTargetAtIndex"
  | "applyPlaylistTargetStyles"
  | "playlistTargetIndex"
  | "centerPlaylistTargetOnNextRender"
  | "renderPlaylist"
  | "showConfirmModal"
  | "isPlaylistRunActive"
  | "confirmedLiveTandaEditIndex"
  | "markPlaylistPulse"
  | "validateTandaForSlot"
  | "showAlertAction"
  | "ensurePlaylistEditableTanda"
  | "liveTandaEdit"
  | "createPlaceholderTanda"
  | "addTandaToActiveCollection"
  | "addTrackToActiveCollection"
  | "normalizePlaylist"
  | "getSearchPanel"
  | "createPlaylistTandaForSlot"
  | "ensureTandaDraft"
  | "startPlaylistFrom"
  | "saveClipboardCollections"
  | "placeTandaInPlaylistSlot"
  | "availableStyles"
  | "getSequenceLabel"
  | "getTandaSequenceLabel"
>) => {
  const libraryListInteractionsController = createLibraryListInteractionsController({
    elements: {
      clipTandasEl: deps.elements.clipTandasEl,
      searchTracksEl: deps.elements.searchTracksEl,
      searchTandasEl: deps.elements.searchTandasEl,
      clipTracksEl: deps.elements.clipTracksEl,
    },
    readers: {
      getClipboardTandas: () => deps.clipboardTandas,
      getClipboardTracks: () => deps.clipboardTracks,
      getActiveCollectionId: () => deps.getActiveCollection()?.id ?? null,
      getAppMode: () => deps.appMode,
      shouldEditClipboardTrack: (id) => deps.appMode === "edit" &&
        deps.activeClipboardCollectionId === CLIPBOARD_STYLE_REVIEW_ID && deps.styleReviewTrackIds.includes(id),
      isHeadphoneAvailable: () => deps.headphoneAvailable,
      isTrackEditorOpen: deps.isTrackEditorOpen,
      getTrackDataFromRow: deps.getTrackDataFromRow,
      getTrackById: deps.resolveTrackById,
      getTrackFromCache: (id) => deps.trackCache.get(id) ?? null,
      resolveTandaForSearch: deps.resolveTandaForSearch,
      getClipboardMoveTargets: deps.getClipboardMoveTargets,
    },
    actions: {
      handleDuplicateJump: deps.handleDuplicateJump,
      toggleTandaRow: deps.toggleTandaRow,
      closeDetailMenus: deps.closeDetailMenus,
      closeRowMenus: deps.closeRowMenus,
      toggleRowMenu: deps.toggleRowMenu,
      openTrackEditor: deps.openTrackEditor,
      runSearchForTrack: deps.runSearchForTrack,
      runFindTandasForTrack: deps.runFindTandasForTrack,
      runSearchForTanda: deps.runSearchForTanda,
      playOnChannel: deps.playOnChannel,
      previewSearchTrackOnHeadphones: deps.previewSearchTrackOnHeadphones,
      playTrackForMode: deps.playTrackForMode,
      updateHeadphoneButtonIndicators: deps.updateHeadphoneButtonIndicators,
      addTrackToClipboard: deps.addTrackToClipboard,
      addTandaToClipboard: deps.addTandaToClipboard,
      openTandaInDesigner: deps.openTandaInDesigner,
      addTrackToActiveTanda: deps.addTrackToActiveTanda,
      appendTrackToPlaylist: deps.sendTrackToPlaylistTanda,
      addTandaToPlaylist: deps.addTandaToPlaylist,
      moveTrackBetweenClipboardCollections: deps.moveTrackBetweenClipboardCollections,
      moveTandaBetweenClipboardCollections: deps.moveTandaBetweenClipboardCollections,
      openTrackMoveTargetMenu: deps.openTrackMoveTargetMenu,
      openTandaMoveTargetMenu: deps.openTandaMoveTargetMenu,
      removeClipboardTrack: deps.removeClipboardTrack,
      removeClipboardTanda: deps.removeClipboardTanda,
      activateClipboardTab: (tabId) => deps.activatePanelTab(deps.clipPanel, tabId),
      setSelectedClipboardTrackId: (trackId) => {
        deps.selectedClipboardTrackId = trackId;
      },
      setSelectedClipboardTandaId: (tandaId) => {
        deps.selectedClipboardTandaId = tandaId;
      },
      renderClipboard: deps.renderClipboard,
      setStatusNoTandaSelected: () => {
        deps.setStatus(deps.t("statusNoTandaSelected"));
      },
    },
  });
  const panelInteractionsController = createPanelInteractionsController({
    elements: {
      tandaListEl: deps.elements.tandaListEl,
      playlistTandaEditorEl: deps.elements.playlistTandaEditorEl,
      panelTabButtons: deps.panelTabButtons,
      documentBody: document,
    },
    readers: {
      getTrackFromCache: (trackId) => deps.trackCache.get(trackId) ?? null,
    },
    actions: {
      handleTandaAction: deps.handleTandaAction,
      playTrackForMode: deps.playTrackForMode,
      handleDropToTanda: deps.handleDropToTanda,
      closeRowMenus: deps.closeRowMenus,
      closeDetailMenus: deps.closeDetailMenus,
      closeStyleVariantMenu: deps.closeStyleVariantMenu,
      closeCollectionTargetMenu: deps.closeCollectionTargetMenu,
      setActiveSearchTab: (tabId) => {
        deps.setActiveSearchTabState(tabId as SearchTab);
        void deps.refreshSearch();
      },
      updateSearchTabVisibility: deps.updateSearchTabVisibility,
      setActiveRightTab: (tabId) => {
        const nextTab = tabId as RightPanelTab;
        deps.setActiveRightTabState(nextTab);
        if (nextTab !== "tanda-designer-tab") return;
        if (deps.preserveDesignerSourceStylesOnNextTabActivation) {
          deps.preserveDesignerSourceStylesOnNextTabActivation = false;
          return;
        }
        const markedTargetIndex = deps.getPlaylistTargetIndex();
        if (markedTargetIndex !== null) {
          deps.selectedStyles = deps.toBaseStyleFilters(
            deps.getDefaultPlaylistStyles(markedTargetIndex),
          );
          deps.loadStyles();
          deps.updateSearchTabVisibility();
          deps.refreshSearch();
        }
      },
      renderTandaDesigner: deps.renderTandaDesigner,
    },
  });
  const playlistInteractionsController = createPlaylistInteractionsController({
    elements: {
      playlistPanel: deps.playlistPanel as HTMLElement | null,
      playlistListEl: deps.elements.playlistListEl,
      addTandaBtn: deps.elements.addTandaBtn,
      generateTandaBtn: deps.elements.generateTandaBtn,
    },
    readers: {
      getHeadphoneAvailable: () => deps.headphoneAvailable,
      getTrackDataFromRow: deps.getTrackDataFromRow,
      getTrackFromCache: (trackId) => deps.trackCache.get(trackId) ?? null,
      getTrackById: deps.resolveTrackById,
      resolveTandaForSearch: deps.resolveTandaForSearch,
      resolvePlaylistRowIndex: deps.resolvePlaylistRowIndex,
      resolveSearchStylesForPlaylistIndex: deps.resolveSearchStylesForPlaylistIndex,
      isCortinaIndexEditable: deps.isCortinaIndexEditable,
      isPlaylistIndexLocked: deps.isPlaylistIndexLocked,
      isCurrentPlaylistIndex: (index) =>
        deps.playlistPlayback.status === "playing" && deps.playlistPlayback.currentIndex === index,
      isPlaylistTandaSlotLocked: deps.isPlaylistTandaSlotLocked,
      getPlaylistTargetIndex: deps.getPlaylistTargetIndex,
      getPlaylistTrackTargetIndex: deps.getPlaylistTrackTargetIndex,
      getPlaylistItems: () => deps.playlistItems,
      getPlaylistOpenTandaIndex: () => deps.playlistOpenTandaIndex,
      getRuleForSlot: deps.getRuleForSlot,
      getPlaylistStyleMap: deps.getPlaylistStyleMap,
      getSelectedTandaId: () => deps.selectedTandaId,
      getSelectedClipboardTandaId: () => deps.selectedClipboardTandaId,
      getSelectedClipboardTrackId: () => deps.selectedClipboardTrackId,
      getClipboardTandas: () => deps.clipboardTandas,
      getClipboardTracks: () => deps.clipboardTracks,
      getActiveCollection: deps.getActiveCollection,
      getAppMode: () => deps.appMode,
      isMainPlaying: () => !!deps.playback.main.active && !deps.playback.main.active.paused,
      shouldStartPlaylistFromClick: (mode, isMainPlaying) =>
        shouldStartPlaylistFromClick(
          mode as "prep" | "live" | "edit",
          isMainPlaying,
        ),
      resolveTandaDraft: deps.resolveTandaDraft,
    },
    actions: {
      handleDropToPlaylist: deps.handleDropToPlaylist,
      createEmptyTanda: deps.createEmptyTanda,
      appendTandaDraft: (draft) => {
        deps.tandaEditorReturnTab = null;
        deps.tandaEditorHostTab = "tanda-designer-tab";
        const existingEmpty = deps.tandaDrafts.find(
          (item) => item.origin !== "playlist" && isTandaEmpty(item),
        );
        if (existingEmpty) return existingEmpty;
        deps.tandaDrafts = [...deps.tandaDrafts, draft];
        return draft;
      },
      generateDesignerTanda: deps.generateDesignerTanda,
      setActiveTanda: deps.setActiveTanda,
      openCortinaModal: deps.openCortinaModal,
      toggleTandaRow: deps.toggleTandaRow,
      closeDetailMenus: deps.closeDetailMenus,
      closeRowMenus: deps.closeRowMenus,
      openTrackEditor: deps.openTrackEditor,
      playOnChannel: deps.playOnChannel,
      runSearchForTanda: deps.runSearchForTanda,
      runSearchForTrack: deps.runSearchForTrack,
      runFindTandasForTrack: deps.runFindTandasForTrack,
      confirmPlaylistTandaRemoval: deps.showPlaylistTandaRemoveModal,
      toggleRowMenu: deps.toggleRowMenu,
      clearPlaylistTarget: deps.clearPlaylistTarget,
      retainPlaylistTargetAtIndex: deps.retainPlaylistTargetAtIndex,
      retainPlaylistTrackTargetAtIndex: deps.retainPlaylistTrackTargetAtIndex,
      applyPlaylistTargetStyles: deps.applyPlaylistTargetStyles,
      setPlaylistTargetIndex: (index) => {
        deps.playlistTargetIndex = index;
      },
      setCenterPlaylistTargetOnNextRender: (value) => {
        deps.centerPlaylistTargetOnNextRender = value;
      },
      renderPlaylist: deps.renderPlaylist,
      setStatusPlaylistLocked: () => {
        deps.setStatus(deps.t("statusPlaylistLocked"));
      },
      confirmLiveTandaEdit: async () => {
        const { currentIndex, runId } = deps.playlistPlayback;
        const confirmed = await deps.showConfirmModal(deps.t("confirmLiveTandaEdit"));
        if (!confirmed || !deps.isPlaylistRunActive(runId) ||
            currentIndex !== deps.playlistPlayback.currentIndex) {
          return false;
        }
        deps.confirmedLiveTandaEditIndex = currentIndex;
        return true;
      },
      setStatusPlaylistSwapInvalid: () => {
        deps.setStatus(deps.t("statusPlaylistSwapInvalid"));
      },
      setStatusClipboardReadonlyRemove: () => {
        deps.setStatus(deps.t("statusClipboardReadonlyRemove"));
      },
      setStatusCortinaLocked: () => {
        deps.setStatus(deps.t("statusCortinaLocked"));
      },
      markPlaylistPulse: deps.markPlaylistPulse,
      validateTandaForSlot: deps.validateTandaForSlot,
      confirmPlaylistCountOverride: (ruleLabel, expected, count, onConfirm) => {
        deps.showAlertAction(
          deps.t("confirmPlaylistSequenceOverride", {
            rule: ruleLabel,
            expected,
            count,
          }),
          deps.t("allowOverride"),
          onConfirm,
        );
      },
      confirmPlaylistStyleOverride: (ruleLabel, tandaLabel, onConfirm) => {
        deps.showAlertAction(
          deps.t("confirmPlaylistSequenceStyleOverride", {
            rule: ruleLabel,
            tanda: tandaLabel,
          }),
          deps.t("allowOverride"),
          onConfirm,
        );
      },
      setPlaylistItem: (index, item) => {
        deps.playlistItems[index] = item;
      },
      setPlaylistOpenTandaIndex: (index) => {
        deps.playlistOpenTandaIndex = index;
      },
      ensurePlaylistEditableTanda: (id, index) => {
        const draft = deps.ensurePlaylistEditableTanda(id, index);
        if (draft && index === deps.confirmedLiveTandaEditIndex &&
            deps.liveTandaEdit?.original.id !== draft.id) {
          deps.liveTandaEdit = {
            original: cloneTanda(draft),
            startedThrough: deps.playlistPlayback.currentTrackIndex,
          };
        }
        return draft;
      },
      createPlaceholderTanda: deps.createPlaceholderTanda,
      openTandaInDesigner: deps.openTandaInDesigner,
      addTandaToActiveCollection: deps.addTandaToActiveCollection,
      addTrackToActiveCollection: deps.addTrackToActiveCollection,
      normalizePlaylist: deps.normalizePlaylist,
      renderClipboard: deps.renderClipboard,
      setSelectedStylesFromRule: (styles) => {
        deps.selectedStyles = deps.toBaseStyleFilters(styles);
        deps.loadStyles();
        deps.updateSearchTabVisibility();
        deps.refreshSearch();
        deps.activatePanelTab(deps.getSearchPanel(), "search-tracks");
        deps.setActiveSearchTabState("search-tracks");
      },
      createPlaylistTandaForSlot: deps.createPlaylistTandaForSlot,
      ensureTandaDraft: deps.ensureTandaDraft,
      startPlaylistFrom: deps.startPlaylistFrom,
      setSelectedClipboardTandaId: (tandaId) => {
        deps.selectedClipboardTandaId = tandaId;
      },
      setSelectedClipboardTrackId: (trackId) => {
        deps.selectedClipboardTrackId = trackId;
      },
      saveClipboardCollections: deps.saveClipboardCollections,
      placeTandaInPlaylistSlot: deps.placeTandaInPlaylistSlot,
      playTrackForMode: deps.playTrackForMode,
      refreshPlaylistTandaStyles: (tanda) => {
        const tracks = tanda.trackSlots.map((id: string | null) =>
          id ? deps.trackCache.get(id) ?? null : null,
        );
        const derivedStyles = collectStylesFromTracks(tracks, deps.availableStyles);
        const normalizedExisting = tanda.styles
          .map((style: string) => normalizeStyleName(style))
          .map((normalized: string) =>
            deps.availableStyles.find(
              (style) => normalizeStyleName(style) === normalized,
            ),
          )
          .filter(Boolean) as string[];
        tanda.styles = Array.from(new Set([...normalizedExisting, ...derivedStyles]));
        if (deps.selectedTandaId === tanda.id) {
          deps.selectedStyles = deps.toBaseStyleFilters(tanda.styles);
          deps.loadStyles();
          deps.updateSearchTabVisibility();
          deps.refreshSearch();
        }
      },
      setTrackInCache: (track) => {
        deps.trackCache.set(track.id, track);
      },
      updateHeadphoneButtonIndicators: deps.updateHeadphoneButtonIndicators,
      getSequenceLabel: deps.getSequenceLabel,
      getTandaSequenceLabel: deps.getTandaSequenceLabel,
    },
  });
  return { libraryListInteractionsController, panelInteractionsController, playlistInteractionsController };
};
