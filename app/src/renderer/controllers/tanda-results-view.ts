type TandaDetailLine = { text: string; trackId?: string; slotIndex?: number };
import { resolveSearchResultTanda } from "../../shared/tanda-search-resolution.js";
import { type RatingFilter } from "../../shared/rating-filter.js";
import type { ClipboardCollection,TandaDraft } from "../domain.js";
import { getDuplicateStatusForTanda,type PlaylistDuplicateIndex } from "../../shared/playlist-duplicates.js";
import { createPlaylistEnergyBar } from "../modules/playlist-energy-bar.js";

type PlaylistDuplicateCounts = {
  trackCounts: Map<string, number>;
  tandaCounts: Map<string, number>;
};

type TrackRow = import("../../shared/types").TrackRow;

type TrackTandaUsage = import("../../shared/types").TrackTandaUsage;

type TandaDetail = import("../../shared/types").TandaDetail;

type TandaSearchRow = import("../../shared/types").TandaSearchRow;
type TrackSearchRequest = import("../../shared/types").TrackSearchRequest;

interface TandaResultsViewDependencies {
  readonly getActiveCollection: () => ClipboardCollection;
  readonly isReadOnlyCollectionId: (id: string) => boolean;
  readonly buildActionButton: (labelKey: string, shortKey: string, action: string) => HTMLButtonElement;
  readonly playlistTargetIndex: number | null;
  readonly getTandaStyleBadge: (tanda: TandaDraft) => string;
  readonly isCortinaEnabled: () => boolean;
  readonly buildTandaSummaryText: (tanda: TandaDraft, fallbackName?: string) => string;
  readonly buildTandaExpandedSummaryText: (tanda: TandaDraft, fallbackName?: string) => string;
  readonly buildTandaDetailLines: (tanda: TandaDraft) => TandaDetailLine[];
  readonly queueTrackTandaUsage: (trackId: string) => void;
  readonly handleTandaDetailTrackClick: (context: "search" | "clipboard" | "playlist", trackId: string, playlistIndex?: number) => Promise<void>;
  readonly buildDetailMenuButton: () => HTMLButtonElement;
  readonly closeDetailMenus: () => void;
  readonly headphoneAvailable: boolean;
  readonly buildHeadphoneButton: (trackId?: string | null) => HTMLButtonElement;
  readonly trackTandaUsageCache: Map<string, TrackTandaUsage>;
  readonly trackCache: Map<string, TrackRow>;
  readonly addTrackToClipboard: (track: TrackRow) => void;
  readonly closeRowMenus: () => void;
  readonly isPlaylistTandaSlotLocked: (playlistIndex: number, slotIndex: number) => boolean;
  readonly getDuplicateReasonForTanda: (tanda: TandaDraft, duplicateStatus?: "partial" | "full", duplicateIndex?: PlaylistDuplicateIndex) => string;
  readonly buildTandaDuplicateKey: (trackIds: string[]) => string;
  readonly buildMoreButton: (duplicateStatus?: "partial" | "full", duplicateReason?: string, options?: { duplicateTrackId?: string; duplicateTandaTrackIds?: string[]; allowDuplicateJump?: boolean; }) => HTMLButtonElement;
  readonly isUnsavedTanda: (tanda: TandaDraft | null | undefined) => boolean;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly resolveTandaDraft: (tandaId: string) => TandaDraft | null;
  readonly searchTandasEl: HTMLDivElement | null;
  readonly buildPlaylistDuplicateIndexFromState: () => PlaylistDuplicateIndex;
  readonly getTandaSearchSizeFilter: () => number | null;
  tandaSearchResults: TandaSearchRow[];
  readonly updateTabCount: (panel: Element | null, tabId: string, count: number) => void;
  readonly tandaCache: Map<string, TandaDraft>;
  readonly clipboardTandas: TandaDraft[];
  readonly tandaDrafts: TandaDraft[];
  getTandaSearchRevision: () => number;
  nextTandaSearchRevision: () => number;
  readonly ratingFilter: RatingFilter;
  readonly searchInput: HTMLInputElement | null;
  readonly getExpandedStyleFilter: () => string[];
  readonly getSearchParams: () => TrackSearchRequest;
  readonly upsertTandaCache: (tanda: TandaDetail) => void;
  readonly isEnergyEnabled: () => boolean;
}

export const createTandaResultsView = (deps: TandaResultsViewDependencies) => {
  const searchTandasEl = deps.searchTandasEl;
  const renderTandaRow = (
    tanda: TandaDraft,
    context: "search" | "clipboard" | "playlist",
    nameOverride?: string,
    options?: {
      expanded?: boolean;
      activeTrackId?: string | null;
      played?: boolean;
      locked?: boolean;
      allowSendToClipboard?: boolean;
      playlistStartTime?: string | null;
      playlistDuration?: string | null;
      duplicateIndex?: PlaylistDuplicateIndex;
      duplicateCounts?: PlaylistDuplicateCounts;
      playlistIndex?: number;
    },
  ) => {
    const activeCollection = context === "clipboard" ? deps.getActiveCollection() : null;
    const canRemoveFromClipboard =
      context === "clipboard" &&
      Boolean(activeCollection && !deps.isReadOnlyCollectionId(activeCollection.id));
    const canMoveAcrossCollections = context === "clipboard" && Boolean(activeCollection);
    const row = document.createElement("div");
    row.className = "list-row tanda-row";
    row.dataset.tandaId = tanda.id;
    row.dataset.menuId = `${context}-tanda-${tanda.id}`;
    row.dataset.menuOpen = "0";
    row.dataset.context = context;
    const expanded = options?.expanded ?? false;
    row.classList.toggle("expanded", expanded);
    row.classList.toggle("played", options?.played ?? false);
    row.classList.toggle("locked", options?.locked ?? false);
    row.setAttribute("aria-expanded", expanded ? "true" : "false");
    const actions = document.createElement("div");
    actions.className = "row-actions";
    const menu = document.createElement("div");
    menu.className = "row-menu";
    if (context !== "playlist") {
      menu.appendChild(
        deps.buildActionButton(
          "actionSearch",
          "actionSearchShort",
          "search-tanda",
        ),
      );
    }
    if (context === "search") {
      menu.appendChild(
        deps.buildActionButton(
          "actionEditTanda",
          "actionEditTandaShort",
          "tanda-edit",
        ),
      );
      menu.appendChild(
        deps.buildActionButton(
          "actionAddPlaylist",
          "actionAddPlaylistShort",
          "add-playlist-tanda",
        ),
      );
      menu.appendChild(
        deps.buildActionButton(
          "actionAddClipboard",
          "actionAddClipboardShort",
          "add-clip-tanda",
        ),
      );
    }
    if (context === "clipboard") {
      menu.appendChild(
        deps.buildActionButton(
          "actionEditTanda",
          "actionEditTandaShort",
          "tanda-edit",
        ),
      );
      menu.appendChild(
        deps.buildActionButton(
          "actionAddPlaylist",
          "actionAddPlaylistShort",
          "add-playlist-tanda",
        ),
      );
      if (canMoveAcrossCollections) {
        menu.appendChild(
          deps.buildActionButton(
            "actionMoveCollection",
            "actionMoveCollectionShort",
            "move-clip-tanda-collection",
          ),
        );
      }
      if (canRemoveFromClipboard) {
        menu.appendChild(
          deps.buildActionButton(
            "actionRemoveClipboard",
            "actionRemoveClipboardShort",
            "remove-clip-tanda",
          ),
        );
      }
    }
    if (context === "playlist") {
      menu.appendChild(
        deps.buildActionButton(
          "actionEditTanda",
          "actionEditTandaShort",
          "tanda-edit",
        ),
      );
      const markButton = deps.buildActionButton(
        "actionMarkPlaylist",
        "actionMarkPlaylistShort",
        "mark-playlist-target",
      );
      if (options?.locked) {
        markButton.disabled = true;
      }
      menu.appendChild(markButton);
      if (
        typeof options?.playlistIndex === "number" &&
        deps.playlistTargetIndex !== null &&
        deps.playlistTargetIndex !== options.playlistIndex
      ) {
        const swapButton = deps.buildActionButton(
          "actionSwapPlaylist",
          "actionSwapPlaylistShort",
          "swap-playlist-target",
        );
        if (options?.locked) {
          swapButton.disabled = true;
        }
        menu.appendChild(swapButton);
      }
      if (options?.allowSendToClipboard && !options?.locked) {
        menu.appendChild(
          deps.buildActionButton(
            "actionSendClipboard",
            "actionSendClipboardShort",
            "send-playlist-tanda",
          ),
        );
      }
      if (!options?.locked) {
        menu.appendChild(
          deps.buildActionButton(
            "actionRemovePlaylist",
            "actionRemovePlaylistShort",
            "remove-playlist-tanda",
          ),
        );
      }
    }
    const badge = document.createElement("div");
    badge.className = "tanda-style-badge";
    badge.textContent = deps.getTandaStyleBadge(tanda);
    const summary = document.createElement("div");
    summary.className = "tanda-summary";
    if (context === "playlist" && !expanded) {
      const titleLine = document.createElement("div");
      titleLine.className = "tanda-title-line";
      const startText = deps.isCortinaEnabled() ? "" : options?.playlistStartTime ?? "";
      const summaryText = deps.buildTandaSummaryText(tanda, nameOverride);
      titleLine.textContent = `${startText ? `${startText} ` : ""}${summaryText}`;
      summary.append(titleLine);
    } else {
      summary.textContent = expanded
        ? deps.buildTandaExpandedSummaryText(tanda, nameOverride)
        : deps.buildTandaSummaryText(tanda, nameOverride);
    }
    summary.title = summary.textContent ?? "";
    const details = document.createElement("div");
    details.className = "tanda-details";
    deps.buildTandaDetailLines(tanda).forEach((line) => {
      const lineEl = document.createElement("div");
      lineEl.className = "tanda-detail-line";
      if (line.trackId) {
        lineEl.dataset.trackId = line.trackId;
        deps.queueTrackTandaUsage(line.trackId);
      }
      if (line.slotIndex !== undefined) {
        lineEl.dataset.slotIndex = line.slotIndex.toString();
      }
      if (line.trackId && line.trackId === options?.activeTrackId) {
        lineEl.classList.add("active");
      }
      if (line.trackId) {
        lineEl.addEventListener("click", (event) => {
          const target = event.target as HTMLElement | null;
          if (target?.closest("button")) {
            return;
          }
          event.stopPropagation();
          void deps.handleTandaDetailTrackClick(
            context,
            line.trackId!,
            options?.playlistIndex,
          );
        });
      }
      lineEl.textContent = line.text;
      if (line.trackId) {
        const actionWrap = document.createElement("div");
        actionWrap.className = "tanda-detail-actions-right";
        const menuButton = deps.buildDetailMenuButton();
        menuButton.addEventListener("click", (event) => {
          event.stopPropagation();
          if (lineEl.classList.contains("detail-menu-open")) {
            lineEl.classList.remove("detail-menu-open");
          } else {
            deps.closeDetailMenus();
            lineEl.classList.add("detail-menu-open");
          }
        });
        const menuWrap = document.createElement("div");
        menuWrap.className = "tanda-detail-menu";
      if (deps.headphoneAvailable) {
        const headphoneButton = deps.buildHeadphoneButton(line.trackId);
        headphoneButton.classList.add("detail-headphone");
        actionWrap.appendChild(headphoneButton);
      }
        const editButton = deps.buildActionButton(
          "actionEditTrack",
          "actionEditTrackShort",
          "edit-track",
        );
        editButton.classList.add("detail-edit");
        menuWrap.appendChild(editButton);
        const searchButton = deps.buildActionButton(
          "actionSearch",
          "actionSearchShort",
          "search-track",
        );
        searchButton.classList.add("detail-search");
        menuWrap.appendChild(searchButton);
        if ((deps.trackTandaUsageCache.get(line.trackId)?.tandaIds.length ?? 0) > 0) {
          const findTandasButton = deps.buildActionButton(
            "actionFindTandas",
            "actionFindTandasShort",
            "find-track-tandas",
          );
          findTandasButton.classList.add("detail-search");
          menuWrap.appendChild(findTandasButton);
        }
        if (context === "search") {
          const clipButton = deps.buildActionButton(
            "actionAddClipboard",
            "actionAddClipboardShort",
            "add-clip-track-from-tanda",
          );
          clipButton.classList.add("detail-send");
          clipButton.addEventListener("click", (event) => {
            event.stopPropagation();
            const track = deps.trackCache.get(line.trackId!);
            if (track) {
              deps.addTrackToClipboard(track);
            }
            deps.closeRowMenus();
            deps.closeDetailMenus();
          });
          menuWrap.appendChild(clipButton);
        }
        if (context === "playlist" && options?.allowSendToClipboard) {
          const sendButton = deps.buildActionButton(
            "actionSendClipboard",
            "actionSendClipboardShort",
            "send-playlist-tanda-track",
          );
          const playlistIndex = options?.playlistIndex ?? -1;
          const slotLocked =
            line.slotIndex !== undefined && playlistIndex >= 0
              ? deps.isPlaylistTandaSlotLocked(playlistIndex, line.slotIndex)
              : options?.locked ?? false;
          sendButton.disabled = slotLocked;
          sendButton.classList.add("detail-send");
          menuWrap.appendChild(sendButton);
        }
        actionWrap.append(menuButton, menuWrap);
        lineEl.appendChild(actionWrap);
      }
      details.appendChild(lineEl);
    });
    row.dataset.tandaName = nameOverride ?? "";
    const content = document.createElement("div");
    content.className = "tanda-content";
    content.append(summary, details);
    let duplicateStatus: "partial" | "full" | undefined;
    let duplicateReason = "";
    if (context !== "playlist" && options?.duplicateIndex) {
      const trackIds = tanda.trackSlots.filter(Boolean) as string[];
      duplicateStatus =
        getDuplicateStatusForTanda(trackIds, options.duplicateIndex) ?? undefined;
      duplicateReason = deps.getDuplicateReasonForTanda(
        tanda,
        duplicateStatus,
        options.duplicateIndex,
      );
    } else if (context === "playlist" && options?.duplicateCounts) {
      const trackIds = tanda.trackSlots.filter(Boolean) as string[];
      const tandaKey = deps.buildTandaDuplicateKey(trackIds);
      const isWholeDuplicate =
        tandaKey.length > 0 && (options.duplicateCounts.tandaCounts.get(tandaKey) ?? 0) > 1;
      if (isWholeDuplicate) {
        duplicateStatus = "full";
        duplicateReason = deps.getDuplicateReasonForTanda(tanda, "full");
      } else {
        const duplicateTrackIds = trackIds.filter(
          (trackId) => (options.duplicateCounts!.trackCounts.get(trackId) ?? 0) > 1,
        );
        if (duplicateTrackIds.length > 0) {
          duplicateStatus = "partial";
          const partialIndex: PlaylistDuplicateIndex = {
            trackIds: new Set<string>(duplicateTrackIds),
            tandaKeys: new Set<string>(),
          };
          duplicateReason = deps.getDuplicateReasonForTanda(
            tanda,
            "partial",
            partialIndex,
          );
        }
      }
    }
    actions.append(
      menu,
      deps.buildMoreButton(duplicateStatus, duplicateReason, {
        duplicateTandaTrackIds: duplicateStatus
          ? (tanda.trackSlots.filter(Boolean) as string[])
          : undefined,
        allowDuplicateJump: context !== "playlist",
      }),
    );
    row.append(badge, content, actions);
    if (deps.isEnergyEnabled()) {
      row.append(createPlaylistEnergyBar(tanda.trackSlots.filter(Boolean) as string[], deps.trackCache, deps.t));
    }
    if (context === "clipboard" && deps.isUnsavedTanda(tanda)) {
      row.classList.add("clipboard-unsaved");
      const unsavedIndicator = document.createElement("span");
      unsavedIndicator.className = "playlist-unsaved-indicator";
      unsavedIndicator.textContent = "✎";
      const unsavedLabel = deps.t("clipboardUnsavedTandaTooltip");
      unsavedIndicator.title = unsavedLabel;
      unsavedIndicator.setAttribute("aria-label", unsavedLabel);
      row.appendChild(unsavedIndicator);
    }
    return row;
  };

  const toggleTandaRow = (row: HTMLElement) => {
    const expanded = row.classList.toggle("expanded");
    row.setAttribute("aria-expanded", expanded ? "true" : "false");
    const tandaId = row.dataset.tandaId;
    if (!tandaId) {
      return;
    }
    const tanda = deps.resolveTandaDraft(tandaId);
    if (!tanda) {
      return;
    }
    const summaryEl = row.querySelector<HTMLElement>(".tanda-summary");
    if (!summaryEl) {
      return;
    }
    const fallbackName = row.dataset.tandaName || undefined;
    const isPlaylist = row.dataset.context === "playlist";
    summaryEl.innerHTML = "";
    if (isPlaylist && !expanded) {
      const startText = deps.isCortinaEnabled() ? "" : row.dataset.playlistStartTime ?? "";
      const titleLine = document.createElement("div");
      titleLine.className = "tanda-title-line";
      titleLine.textContent = `${startText ? `${startText} ` : ""}${deps.buildTandaSummaryText(
        tanda,
        fallbackName,
      )}`;
      summaryEl.append(titleLine);
    } else {
      summaryEl.textContent = expanded
        ? deps.buildTandaExpandedSummaryText(tanda, fallbackName)
        : deps.buildTandaSummaryText(tanda, fallbackName);
    }
    summaryEl.title = summaryEl.textContent ?? "";
  };

  const renderTandaSearchResults = (updateCount = false) => {
    if (!searchTandasEl) {
      return;
    }
    const duplicateIndex = deps.buildPlaylistDuplicateIndexFromState();
    const sizeFilter = deps.getTandaSearchSizeFilter();
    const filtered = sizeFilter
      ? deps.tandaSearchResults.filter((row) => row.track_count === sizeFilter)
      : deps.tandaSearchResults;
    searchTandasEl.innerHTML = "";
    if (filtered.length === 0) {
      searchTandasEl.textContent = deps.t("tandasEmpty");
      if (updateCount) {
        deps.updateTabCount(searchTandasEl.closest(".panel"), "search-tandas", 0);
      }
      return;
    }
    filtered.forEach((tanda) => {
      const draft =
        resolveSearchResultTanda({
          cached: deps.tandaCache.get(tanda.id) ?? null,
          clipboard: deps.clipboardTandas.find((item) => item.id === tanda.id) ?? null,
          draft: deps.tandaDrafts.find((item) => item.id === tanda.id) ?? null,
        }) ??
        ({
          id: tanda.id,
          name: tanda.name,
          styles: tanda.styles,
          rating: tanda.rating,
          trackSlots: Array.from({ length: tanda.track_count }, () => null),
        } as TandaDraft);
      searchTandasEl.appendChild(
        renderTandaRow(draft, "search", tanda.name, { duplicateIndex }),
      );
    });
    if (updateCount) {
      deps.updateTabCount(
        searchTandasEl.closest(".panel"),
        "search-tandas",
        filtered.length,
      );
    }
  };

  const loadTandaSearchResults = async () => {
    if (!window.tanda) {
      return;
    }
    const version = deps.nextTandaSearchRevision();
    const rows = await window.tanda.searchTandas({
      ...deps.getSearchParams(),
      size: deps.getTandaSearchSizeFilter(),
    });
    if (version !== deps.getTandaSearchRevision()) return;
    deps.tandaSearchResults = rows;
    const ids = rows.map((row) => row.id);
    if (ids.length > 0 && window.tanda.getTandasByIds) {
      const details = await window.tanda.getTandasByIds(ids);
      if (version !== deps.getTandaSearchRevision()) return;
      details.forEach(deps.upsertTandaCache);
    }
    renderTandaSearchResults(true);
  };

  return { toggleTandaRow, renderTandaSearchResults, loadTandaSearchResults, renderTandaRow };
};
