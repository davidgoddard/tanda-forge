import type { PlaybackState } from "../playback-types.js";
import type { ClipboardCollection } from "../domain.js";
import { getDuplicateStatusForTrack,type PlaylistDuplicateIndex } from "../../shared/playlist-duplicates.js";
import { buildTrackPrimaryLabel,buildTrackSecondaryLabel } from "../modules/track-display.js";
import { type SearchState } from "../state/renderer-ui-store.js";
import { createTrackEnergyBar } from "../modules/playlist-energy-bar.js";

type TrackRow = import("../../shared/types").TrackRow;

type PlaylistDuplicateCounts = {
  trackCounts: Map<string, number>;
  tandaCounts: Map<string, number>;
};

type TrackTandaUsage = import("../../shared/types").TrackTandaUsage;

interface TrackResultsViewDependencies {
  readonly getActiveCollection: () => ClipboardCollection;
  readonly isReadOnlyCollectionId: (id: string) => boolean;
  readonly resolveNowPlayingState: () => { channel: "headphone"; state: PlaybackState; } | { channel: "main"; state: PlaybackState; } | null;
  readonly queueTrackTandaUsage: (trackId: string) => void;
  readonly trackTandaUsageCache: Map<string, TrackTandaUsage>;
  readonly headphoneAvailable: boolean;
  readonly buildHeadphoneButton: (trackId?: string | null) => HTMLButtonElement;
  readonly buildActionButton: (labelKey: string, shortKey: string, action: string) => HTMLButtonElement;
  readonly getDuplicateReasonForTrack: (track: TrackRow, duplicateStatus?: "partial" | "full") => string;
  readonly buildMoreButton: (duplicateStatus?: "partial" | "full", duplicateReason?: string, options?: { duplicateTrackId?: string; duplicateTandaTrackIds?: string[]; allowDuplicateJump?: boolean; }) => HTMLButtonElement;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly searchTracksEl: HTMLDivElement | null;
  readonly buildPlaylistDuplicateIndexFromState: () => PlaylistDuplicateIndex;
  readonly searchState: SearchState<TrackRow>;
  readonly updateTabCount: (panel: Element | null, tabId: string, count: number) => void;
  readonly isEnergyEnabled: () => boolean;
}

export const createTrackResultsView = (deps: TrackResultsViewDependencies) => {
  const searchTracksEl = deps.searchTracksEl;
  const attachRowDrag = (row: HTMLElement, track: TrackRow, context: string) => {
    row.draggable = true;
    row.addEventListener("dragstart", (event) => {
      if (!event.dataTransfer) {
        return;
      }
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData(
        "application/x-tanda-track",
        JSON.stringify({ trackId: track.id, context, index: row.dataset.index }),
      );
      event.dataTransfer.setData("text/plain", track.title);
    });
  };

  const renderTrackRow = (
    track: TrackRow,
    context: "search" | "clipboard" | "playlist",
    isSelected = false,
    duplicateIndex?: PlaylistDuplicateIndex,
    duplicateCounts?: PlaylistDuplicateCounts,
  ) => {
    const activeCollection = context === "clipboard" ? deps.getActiveCollection() : null;
    const canRemoveFromClipboard =
      context === "clipboard" &&
      Boolean(activeCollection && !deps.isReadOnlyCollectionId(activeCollection.id));
    const canMoveAcrossCollections = context === "clipboard" && Boolean(activeCollection);
    const row = document.createElement("div");
    const active = deps.resolveNowPlayingState();
    const isPlaying = active?.state.currentTrackId === track.id;
    const playingClass = isPlaying ? "playing" : "";
    const headphoneClass =
      isPlaying && active?.channel === "headphone" ? "playing-headphone" : "";
    row.className = (
      `list-row track-row ${isSelected ? "selected" : ""} ${playingClass} ${headphoneClass}`
    ).trim();
    row.dataset.trackId = track.id;
    row.dataset.filePath = track.full_path;
    row.dataset.menuId = `${context}-track-${track.id}`;
    row.dataset.menuOpen = "0";
    row.dataset.gainDb =
      track.gain_db !== null && track.gain_db !== undefined
        ? track.gain_db.toString()
        : "";
    row.dataset.context = context;
    deps.queueTrackTandaUsage(track.id);
    const actions = document.createElement("div");
    actions.className = "row-actions";
    const tandaCount = deps.trackTandaUsageCache.get(track.id)?.tandaIds.length ?? 0;
    if (deps.headphoneAvailable) {
      actions.appendChild(deps.buildHeadphoneButton(track.id));
    }
    const menu = document.createElement("div");
    menu.className = "row-menu";
    menu.appendChild(
      deps.buildActionButton(
        "actionEditTrack",
        "actionEditTrackShort",
        "edit-track",
      ),
    );
    menu.appendChild(
      deps.buildActionButton(
        "actionSearch",
        "actionSearchShort",
        "search-track",
      ),
    );
    if (tandaCount > 0) {
      menu.appendChild(
        deps.buildActionButton(
          "actionFindTandas",
          "actionFindTandasShort",
          "find-track-tandas",
        ),
      );
    }
    if (context === "search") {
      menu.appendChild(
        deps.buildActionButton(
          "actionAddClipboard",
          "actionAddClipboardShort",
          "add-clip",
        ),
      );
      menu.appendChild(
        deps.buildActionButton(
          "actionAddPlaylist",
          "actionAddPlaylistShort",
          "add-playlist-track",
        ),
      );
      menu.appendChild(
        deps.buildActionButton(
          "actionAddTanda",
          "actionAddTandaShort",
          "add-tanda",
        ),
      );
    }
    if (context === "clipboard") {
      menu.appendChild(
        deps.buildActionButton(
          "actionAddPlaylist",
          "actionAddPlaylistShort",
          "add-playlist-track",
        ),
      );
      menu.appendChild(
        deps.buildActionButton(
          "actionAddTanda",
          "actionAddTandaShort",
          "add-tanda",
        ),
      );
      if (canMoveAcrossCollections) {
        menu.appendChild(
          deps.buildActionButton(
            "actionMoveCollection",
            "actionMoveCollectionShort",
            "move-clip-track-collection",
          ),
        );
      }
      if (canRemoveFromClipboard) {
        menu.appendChild(
          deps.buildActionButton(
            "actionRemoveClipboard",
            "actionRemoveClipboardShort",
            "remove-clip",
          ),
        );
      }
    }
    if (context === "playlist") {
      menu.appendChild(
        deps.buildActionButton(
          "actionSendClipboard",
          "actionSendClipboardShort",
          "send-playlist-track",
        ),
      );
    }
    const trackTargetButton =
      context === "playlist"
        ? deps.buildActionButton(
            "actionMarkPlaylistTrack",
            "actionMarkPlaylistTrackShort",
            "mark-playlist-track-target",
          )
        : null;
    let duplicateStatus: "partial" | "full" | undefined;
    let duplicateReason = "";
    if (context !== "playlist" && duplicateIndex) {
      duplicateStatus = getDuplicateStatusForTrack(track.id, duplicateIndex) ?? undefined;
      duplicateReason = deps.getDuplicateReasonForTrack(track, duplicateStatus);
    } else if (context === "playlist" && duplicateCounts) {
      duplicateStatus = (duplicateCounts.trackCounts.get(track.id) ?? 0) > 1 ? "full" : undefined;
      duplicateReason = deps.getDuplicateReasonForTrack(track, duplicateStatus);
    }
    if (trackTargetButton) {
      actions.appendChild(trackTargetButton);
    }
    actions.append(
      menu,
      deps.buildMoreButton(duplicateStatus, duplicateReason, {
        duplicateTrackId: duplicateStatus ? track.id : undefined,
        allowDuplicateJump: context !== "playlist",
      }),
    );
    const details = document.createElement("div");
    details.className = "track-details";
    const primary = document.createElement("div");
    primary.className = "track-primary";
    const primaryLabel = document.createElement("span");
    primaryLabel.className = "track-primary-label";
    primaryLabel.textContent = buildTrackPrimaryLabel(track);
    primary.title = primaryLabel.textContent;
    primary.appendChild(primaryLabel);
    if (tandaCount > 0) {
      const tandaCountBadge = document.createElement("span");
      tandaCountBadge.className = "track-tanda-count";
      tandaCountBadge.textContent = `${tandaCount}`;
      tandaCountBadge.title = deps.t("trackTandaCount", { count: tandaCount });
      tandaCountBadge.setAttribute("aria-label", tandaCountBadge.title);
      primary.appendChild(tandaCountBadge);
    }
    const secondary = document.createElement("div");
    secondary.className = "track-secondary";
    const bpmLabel =
      track.bpm !== null && track.bpm !== undefined && track.bpm > 0
        ? `${Math.round(track.bpm)} bpm`
        : "";
    secondary.textContent = buildTrackSecondaryLabel([
      track.year,
      track.album,
      track.genre,
      bpmLabel,
      track.notes,
    ]);
    secondary.title = secondary.textContent;
    details.appendChild(primary);
    if (secondary.textContent) details.appendChild(secondary);
    row.append(details, actions);
    if (deps.isEnergyEnabled()) row.append(createTrackEnergyBar(track, deps.t));
    attachRowDrag(row, track, context);
    return row;
  };

  const renderSearchResults = () => {
    if (!searchTracksEl) {
      return;
    }
    const duplicateIndex = deps.buildPlaylistDuplicateIndexFromState();
    searchTracksEl.innerHTML = "";
    deps.searchState.items.forEach((track) => {
      searchTracksEl.appendChild(renderTrackRow(track, "search", false, duplicateIndex));
    });
    searchTracksEl.dataset.renderedRows = `${deps.searchState.items.length}`;
    if (deps.searchState.isLoading) {
      searchTracksEl.dataset.state = "loading";
    }
    deps.updateTabCount(searchTracksEl.closest(".panel"), "search-tracks", deps.searchState.total);
  };

  return { renderSearchResults, renderTrackRow };
};
