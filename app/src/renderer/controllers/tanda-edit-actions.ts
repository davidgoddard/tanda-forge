type TandaSaveChoice = "new" | "replace" | null;
type PlaylistTandaDeleteChoice = "remove" | "delete" | null;
import { deriveInstrumental,normalizeStyleName,collectStylesFromTracks } from "../../shared/tanda-utils.js";
import { belongsToSavedTanda,getSavedTandaId } from "../tanda-deletion.js";
import type { ClipboardCollection,PlaylistItem,TandaDraft } from "../domain.js";
import { tandaContentsMatch } from "../../shared/playlist-tanda-variant.js";
import { type RightPanelTab } from "../../shared/state/renderer-ui-store.js";

type TrackRow = import("../../shared/types").TrackRow;

type TandaDetail = import("../../shared/types").TandaDetail;

interface TandaEditActionsDependencies {
  readonly closeDetailMenus: () => void;
  readonly resolveTandaDraft: (tandaId: string) => TandaDraft | null;
  readonly ensureTandaDraft: (tanda: TandaDraft, origin?: TandaDraft["origin"]) => void;
  liveTandaEdit: { original: TandaDraft; startedThrough: number; } | null;
  readonly showConfirmModal: (message: string, confirmLabel?: string, options?: { title?: string; cancelLabel?: string; alternate?: { label: string; select: () => void; }; }) => Promise<boolean>;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly isTandaLocked: (tandaId: string) => boolean;
  readonly setStatus: (message: string) => void;
  readonly tandaEditorHostTab: RightPanelTab;
  readonly playlistOpenTandaIndex: number | null;
  readonly isPlaylistTandaSlotLocked: (playlistIndex: number, slotIndex: number) => boolean;
  readonly fillPlaylistTanda: (tanda: TandaDraft) => Promise<void>;
  readonly setActiveTanda: (tandaId: string | null) => void;
  readonly activateRightTab: (tabId: RightPanelTab) => void;
  readonly renderTandaDesigner: () => void;
  readonly openTrackEditor: (trackId: string) => Promise<void>;
  readonly trackCache: Map<string, TrackRow>;
  readonly runSearchForTrack: (track: TrackRow, preferredStyles?: string[]) => void;
  readonly runFindTandasForTrack: (track: TrackRow) => Promise<void>;
  readonly getDefaultTandaSize: () => number;
  readonly getEffectiveTrackDurationMs: (track: TrackRow | null) => number;
  playlistItems: (PlaylistItem | null)[];
  readonly showTandaSaveChoiceModal: () => Promise<TandaSaveChoice>;
  readonly invalidateTrackTandaUsage: () => void;
  readonly upsertTandaCache: (tanda: TandaDetail) => void;
  readonly tandaCache: Map<string, TandaDraft>;
  tandaDrafts: TandaDraft[];
  readonly createEmptyTanda: () => TandaDraft;
  selectedTandaId: string | null;
  readonly renderPlaylist: () => void;
  readonly refreshNewCollectionTracks: () => Promise<void>;
  readonly renderClipboard: () => Promise<void>;
  readonly refreshSearch: () => Promise<void>;
  readonly finalizeTandaDraft: (tanda: TandaDraft, returnTab?: RightPanelTab | null) => void;
  tandaEditorReturnTab: RightPanelTab | null;
  readonly clearPlaylistOpenTanda: () => void;
  readonly persistedTandaIds: Set<string>;
  readonly showPlaylistTandaDeleteModal: (canDeleteSavedTanda: boolean) => Promise<PlaylistTandaDeleteChoice>;
  readonly normalizePlaylist: () => void;
  readonly clearPlaylistTarget: () => void;
  readonly clipboardCollections: ClipboardCollection[];
  selectedClipboardTandaId: string | null;
  readonly saveClipboardCollections: () => void;
  readonly renderClipboardCollections: () => void;
  readonly addTandaToClipboard: (tandaId: string) => void;
  readonly cloneTandaWithNewId: (tanda: TandaDraft, origin?: TandaDraft["origin"]) => TandaDraft;
  readonly addTandaToPlaylist: (tandaId: string, source?: TandaDraft | null) => void;
  readonly addTrackToClipboard: (track: TrackRow) => void;
  readonly availableStyles: string[];
  selectedStyles: string[];
  readonly toBaseStyleFilters: (styles: string[]) => string[];
  readonly loadStyles: () => Promise<void>;
  readonly updateSearchTabVisibility: () => void;
}

export const createTandaEditActions = (deps: TandaEditActionsDependencies) => {
  const handleTandaAction = async (event: Event) => {
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLButtonElement>("button[data-action]");
    if (!button) {
      return;
    }
    const action = button.dataset.action;
    const tandaId =
      button.dataset.tandaId ??
      target.closest<HTMLElement>(".tanda-card")?.dataset.tandaId ??
      target.closest<HTMLElement>(".tanda-track-row")?.dataset.tandaId;
    if (!action || !tandaId) {
      return;
    }
    if (action === "tanda-track-menu") {
      const row = button.closest<HTMLElement>(".tanda-track-row");
      if (!row) return;
      const wasOpen = row.classList.contains("track-menu-open");
      deps.closeDetailMenus();
      row.classList.toggle("track-menu-open", !wasOpen);
      return;
    }
    const resolved = deps.resolveTandaDraft(tandaId);
    if (!resolved) {
      return;
    }
    deps.ensureTandaDraft(resolved);
    const tanda = resolved;
    const liveEdit = deps.liveTandaEdit?.original.id === tandaId ? deps.liveTandaEdit : null;
    const rejectsLiveEdit = () => {
      if (!liveEdit) return false;
      const edited = tanda.trackSlots.filter(Boolean);
      const original = liveEdit.original.trackSlots.filter(Boolean);
      if (!original.slice(0, liveEdit.startedThrough + 1).some((id, i) => edited[i] !== id)) {
        return false;
      }
      void deps.showConfirmModal(deps.t("liveTandaEditTooLate"));
      return true;
    };
    const commitsEdit = action === "tanda-save" || action === "tanda-done";
    if (liveEdit && action === "tanda-delete") return;
    if (commitsEdit && rejectsLiveEdit()) return;
    if (deps.isTandaLocked(tandaId) && !(liveEdit && commitsEdit)) {
      deps.setStatus(deps.t("statusTandaLocked"));
      return;
    }
    const tandaTrackRow = button.closest<HTMLElement>(".tanda-track-row");
    const tandaSlotIndex = tandaTrackRow?.dataset.slotIndex
      ? Number.parseInt(tandaTrackRow.dataset.slotIndex, 10)
      : -1;
    if (
      deps.tandaEditorHostTab === "playlist-tab" &&
      deps.playlistOpenTandaIndex !== null &&
      tandaSlotIndex >= 0 &&
      deps.isPlaylistTandaSlotLocked(deps.playlistOpenTandaIndex, tandaSlotIndex)
    ) {
      deps.setStatus(deps.t("statusPlaylistLocked"));
      return;
    }
    if (action === "tanda-fill-playlist") {
      await deps.fillPlaylistTanda(tanda);
      return;
    }
    if (action === "tanda-edit") {
      deps.setActiveTanda(tanda.id);
      deps.activateRightTab("tanda-designer-tab");
      deps.renderTandaDesigner();
      return;
    }
    if (action === "tanda-edit-track") {
      const trackId = target
        .closest<HTMLElement>(".tanda-track-row")
        ?.dataset.trackId;
      if (trackId) {
        deps.openTrackEditor(trackId);
      }
      return;
    }
    if (action === "tanda-search-track" || action === "tanda-find-track-tandas") {
      const trackId = target
        .closest<HTMLElement>(".tanda-track-row")
        ?.dataset.trackId;
      const track = trackId ? deps.trackCache.get(trackId) : null;
      if (track) {
        if (action === "tanda-search-track") {
          deps.runSearchForTrack(track);
        } else {
          await deps.runFindTandasForTrack(track);
        }
      }
      deps.closeDetailMenus();
      return;
    }
    if (action === "tanda-add-slot") {
      tanda.trackSlots.push(null);
      deps.renderTandaDesigner();
      return;
    }
    if (action === "tanda-save") {
      if (!window.tanda) {
        return;
      }
      const minSize = deps.getDefaultTandaSize();
      const cleanedSlots = tanda.trackSlots.filter(
        (trackId) => trackId !== null,
      );
      if (cleanedSlots.length < minSize) {
        const confirmed = await deps.showConfirmModal(
          deps.t("confirmTandaTooSmall", {
            count: cleanedSlots.length,
            min: minSize,
          }),
        );
        if (!confirmed) {
          return;
        }
      }
      const totalDurationMs = cleanedSlots.reduce((sum, trackId) => {
        if (!trackId) {
          return sum;
        }
        return sum + deps.getEffectiveTrackDurationMs(deps.trackCache.get(trackId) ?? null);
      }, 0);
      const instrumental = deriveInstrumental(
        cleanedSlots.map((trackId) =>
          trackId ? deps.trackCache.get(trackId) ?? null : null,
        ),
      );
      const hostedPlaylistItem = deps.playlistOpenTandaIndex !== null
        ? deps.playlistItems[deps.playlistOpenTandaIndex]
        : null;
      const isHostedPlaylistDraft =
        deps.tandaEditorHostTab === "playlist-tab" &&
        hostedPlaylistItem?.kind === "tanda" &&
        hostedPlaylistItem.tandaId === tanda.id;
      const wasPlaylistVariant =
        tanda.playlistUnsaved === true &&
        (tanda.origin === "playlist" || isHostedPlaylistDraft);
      const existingId = wasPlaylistVariant ? tanda.masterTandaId ?? tanda.id : tanda.id;
      const [persistedMaster] = await window.tanda.getTandasByIds([existingId]);
      let savedId = existingId;
      if (persistedMaster && !tandaContentsMatch({ ...tanda, trackSlots: cleanedSlots }, {
        name: persistedMaster.name,
        styles: persistedMaster.styles,
        rating: persistedMaster.rating,
        trackSlots: persistedMaster.track_slots,
      })) {
        const choice = await deps.showTandaSaveChoiceModal();
        if (!choice) return;
        if (choice === "new") savedId = crypto.randomUUID();
      }
      if ((liveEdit && deps.liveTandaEdit !== liveEdit) || rejectsLiveEdit()) return;
      const saved = await window.tanda.saveTanda({
        id: savedId,
        name: tanda.name,
        styles: tanda.styles,
        rating: tanda.rating,
        instrumental,
        total_duration_ms: totalDurationMs,
        track_slots: cleanedSlots,
      });
      if (deps.liveTandaEdit === liveEdit) deps.liveTandaEdit = null;
      deps.invalidateTrackTandaUsage();
      deps.upsertTandaCache(saved);
      if (wasPlaylistVariant) {
        deps.playlistItems = deps.playlistItems.map((item) =>
          item?.kind === "tanda" && item.tandaId === tanda.id
            ? { ...item, tandaId: saved.id }
            : item,
        );
        if (isHostedPlaylistDraft && deps.playlistOpenTandaIndex !== null) {
          const current = deps.playlistItems[deps.playlistOpenTandaIndex];
          if (current?.kind === "tanda") {
            deps.playlistItems[deps.playlistOpenTandaIndex] = {
              ...current,
              tandaId: saved.id,
            };
          }
        }
        if (tanda.id !== saved.id) {
          deps.tandaCache.delete(tanda.id);
        }
      }
      deps.tandaDrafts = deps.tandaDrafts.filter((item) => item.id !== tanda.id);
      const fresh = deps.createEmptyTanda();
      deps.tandaDrafts = [fresh, ...deps.tandaDrafts];
      deps.selectedTandaId = fresh.id;
      deps.setStatus(deps.t("statusTandaSaved"));
      deps.renderTandaDesigner();
      deps.renderPlaylist();
      await deps.refreshNewCollectionTracks();
      await deps.renderClipboard();
      await deps.refreshSearch();
      return;
    }
    if (action === "tanda-done") {
      if (deps.liveTandaEdit === liveEdit) deps.liveTandaEdit = null;
      deps.finalizeTandaDraft(tanda, deps.tandaEditorReturnTab);
      deps.tandaEditorReturnTab = null;
      if (deps.tandaEditorHostTab === "playlist-tab") {
        deps.clearPlaylistOpenTanda();
        deps.renderPlaylist();
        deps.renderTandaDesigner();
      }
      return;
    }
    if (action === "tanda-delete") {
      const wasPlaylistHosted = deps.tandaEditorHostTab === "playlist-tab";
      const savedTandaId = getSavedTandaId(tanda, deps.persistedTandaIds);
      if (wasPlaylistHosted) {
        const choice = await deps.showPlaylistTandaDeleteModal(savedTandaId !== null);
        if (!choice) return;
        if (choice === "remove") {
          const openIndex = deps.playlistOpenTandaIndex;
          if (openIndex !== null && deps.playlistItems[openIndex]?.kind === "tanda") {
            deps.playlistItems[openIndex] = null;
            deps.normalizePlaylist();
            deps.clearPlaylistTarget();
          }
          if (tanda.playlistUnsaved) {
            deps.tandaCache.delete(tanda.id);
            deps.tandaDrafts = deps.tandaDrafts.filter((item) => item.id !== tanda.id);
          }
          deps.clearPlaylistOpenTanda();
          deps.activateRightTab("playlist-tab");
          deps.setStatus(deps.t("statusTandaRemovedFromPlaylist"));
          deps.renderTandaDesigner();
          deps.renderPlaylist();
          return;
        }
      } else {
        const confirmed = await deps.showConfirmModal(deps.t("confirmDeleteTanda"));
        if (!confirmed) return;
      }
      const databaseTandaId = savedTandaId ?? tandaId;
      if (window.tanda && savedTandaId) {
        await window.tanda.deleteTanda(databaseTandaId);
        deps.invalidateTrackTandaUsage();
      }
      const removedFromPlaylist = deps.playlistItems.reduce((count, item, index) => {
        if (item?.kind !== "tanda") {
          return count;
        }
        if (!belongsToSavedTanda(deps.resolveTandaDraft(item.tandaId), item.tandaId, databaseTandaId)) {
          return count;
        }
        deps.playlistItems[index] = null;
        return count + 1;
      }, 0);
      if (removedFromPlaylist > 0) {
        deps.normalizePlaylist();
        deps.clearPlaylistTarget();
        if (deps.playlistOpenTandaIndex !== null) {
          const openItem = deps.playlistItems[deps.playlistOpenTandaIndex];
          if (!openItem || openItem.kind !== "tanda" || openItem.tandaId === tandaId) {
            deps.clearPlaylistOpenTanda();
          }
        }
      }
      deps.clipboardCollections.forEach((collection) => {
        collection.tandaIds = collection.tandaIds.filter((id) => id !== databaseTandaId);
      });
      if (deps.selectedClipboardTandaId === databaseTandaId) {
        deps.selectedClipboardTandaId = null;
      }
      deps.saveClipboardCollections();
      deps.tandaCache.delete(databaseTandaId);
      deps.tandaCache.delete(tandaId);
      deps.persistedTandaIds.delete(databaseTandaId);
      deps.persistedTandaIds.delete(tandaId);
      deps.tandaDrafts = deps.tandaDrafts.filter((item) =>
        item.id !== tandaId && item.id !== databaseTandaId && item.masterTandaId !== databaseTandaId
      );
      if (deps.selectedTandaId === tandaId || deps.selectedTandaId === databaseTandaId) {
        deps.selectedTandaId = deps.tandaDrafts[0]?.id ?? null;
      }
      deps.setStatus(deps.t("statusTandaDeleted"));
      if (wasPlaylistHosted) {
        deps.clearPlaylistOpenTanda();
        deps.activateRightTab("playlist-tab");
      }
      deps.renderTandaDesigner();
      deps.renderPlaylist();
      deps.renderClipboardCollections();
      deps.renderClipboard();
      await deps.refreshNewCollectionTracks();
      await deps.refreshSearch();
      return;
    }
    if (action === "tanda-clip") {
      deps.ensureTandaDraft(tanda);
      deps.addTandaToClipboard(tanda.id);
      deps.setStatus(deps.t("statusTandaSentToClipboard"));
      return;
    }
    if (action === "tanda-playlist") {
      const playlistCopy = deps.cloneTandaWithNewId(tanda, "playlist");
      playlistCopy.masterTandaId =
        tanda.masterTandaId ?? (deps.tandaCache.has(tanda.id) ? tanda.id : null);
      playlistCopy.playlistUnsaved = true;
      deps.ensureTandaDraft(playlistCopy, "playlist");
      deps.addTandaToPlaylist(playlistCopy.id, playlistCopy);
      return;
    }
    const slotIndexRaw = target.closest<HTMLElement>(".tanda-track-row")
      ?.dataset.slotIndex;
    const slotIndex = slotIndexRaw ? Number.parseInt(slotIndexRaw, 10) : -1;
    if (slotIndex < 0) {
      return;
    }
    if (action === "tanda-up" && slotIndex > 0) {
      [tanda.trackSlots[slotIndex - 1], tanda.trackSlots[slotIndex]] = [
        tanda.trackSlots[slotIndex],
        tanda.trackSlots[slotIndex - 1],
      ];
      deps.renderTandaDesigner();
      return;
    }
    if (action === "tanda-down" && slotIndex < tanda.trackSlots.length - 1) {
      [tanda.trackSlots[slotIndex + 1], tanda.trackSlots[slotIndex]] = [
        tanda.trackSlots[slotIndex],
        tanda.trackSlots[slotIndex + 1],
      ];
      deps.renderTandaDesigner();
      return;
    }
    if (action === "tanda-remove" || action === "tanda-discard-track") {
      const trackId = tanda.trackSlots[slotIndex];
      if (trackId && action === "tanda-remove") {
        const track = deps.trackCache.get(trackId);
        if (track) {
          deps.addTrackToClipboard(track);
        }
      }
      tanda.trackSlots[slotIndex] = null;
      if (trackId && tanda.manualTrackIds?.includes(trackId)) {
        tanda.manualTrackIds = tanda.manualTrackIds.filter((id) => id !== trackId);
        tanda.triedGeneratedCombinations = [];
      }
      if (trackId && tanda.generatedTrackIds?.includes(trackId)) {
        tanda.generatedTrackIds = tanda.generatedTrackIds.filter((id) => id !== trackId);
      }
      const tracks = tanda.trackSlots.map((id) =>
        id ? deps.trackCache.get(id) ?? null : null,
      );
      const derivedStyles = collectStylesFromTracks(tracks, deps.availableStyles);
      const normalizedExisting = tanda.styles
        .map((style) => normalizeStyleName(style))
        .map((normalized) =>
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
      deps.renderTandaDesigner();
    }
  };

  return { handleTandaAction };
};
