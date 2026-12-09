import { CLIPBOARD_AVAILABLE_ID,CLIPBOARD_LEAST_ID,CLIPBOARD_NEW_ID,CLIPBOARD_STYLE_REVIEW_ID,CLIPBOARD_TOP_ID,CLIPBOARD_UNSTYLED_ID } from "../controllers/clipboard-collections-controller.js";
import { matchesRating,type RatingFilter,type RatingSnapshot } from "../../shared/rating-filter.js";
import { normalizeStyleName } from "../../shared/tanda-utils.js";
import type { ClipboardCollection,PlaylistItem,TandaDraft } from "../domain.js";
import { type PlaylistDuplicateIndex } from "../../shared/playlist-duplicates.js";
import { isTandaEmpty } from "../modules/tanda-draft-ownership.js";
import { collectEligibleArtistStyleGroups,isTandaArtistStyleAvailable,normalizeAvailabilityStyleGroup,normalizeArtistGroupKey } from "../../shared/playlist-diversity.js";
import { normalizeClipboardFilter } from "../modules/clipboard-view.js";

type TrackRow = import("../../shared/types").TrackRow;

type PlayCounts = {
  tracks: Record<string, number>;
  tandas: Record<string, number>;
};

type PlaylistDuplicateCounts = {
  trackCounts: Map<string, number>;
  tandaCounts: Map<string, number>;
};

interface ClipboardContentControllerDependencies {
  readonly resolveCanonicalArtistName: (rawArtist: string) => string;
  readonly playlistItems: (PlaylistItem | null)[];
  readonly resolveTandaDraft: (tandaId: string) => TandaDraft | null;
  readonly resolvePlaylistTracks: (item: PlaylistItem | null) => TrackRow[];
  readonly ensureSmartCollectionCaches: () => Promise<void>;
  readonly allTracksForSmartCollections: TrackRow[] | null;
  readonly allTandasForSmartCollections: TandaDraft[] | null;
  readonly playCounts: PlayCounts;
  readonly resolveNowPlayingTrackLabel: (track?: TrackRow) => string;
  readonly SMART_COLLECTION_LIMIT: number;
  readonly getTandaSortKey: (tanda: TandaDraft) => string;
  readonly getDefaultTandaSize: () => number;
  readonly normalizeTrackTitleForAutofill: (track: TrackRow) => string;
  readonly getTandaTracks: (tanda: TandaDraft) => TrackRow[];
  readonly collectionIsSmart: (collectionId: string) => collectionId is "top" | "least" | "available" | "unstyled" | "style-review";
  readonly clipboardCollections: ClipboardCollection[];
  readonly unstyledTrackIds: string[];
  readonly styleReviewTrackIds: string[];
  readonly clipTracksEl: HTMLDivElement | null;
  clipboardRenderVersion: number;
  readonly ratingFilter: RatingFilter;
  readonly setStatus: (message: string) => void;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly getVisibleCollectionIds: () => string[];
  readonly ensureClipboardTracksLoaded: (ids: string[]) => Promise<void>;
  readonly ensureClipboardTandasLoaded: (ids: string[]) => Promise<void>;
  clipboardTracks: TrackRow[];
  readonly trackCache: Map<string, TrackRow>;
  clipboardTandas: TandaDraft[];
  readonly createPlaceholderTanda: (tandaId: string) => TandaDraft;
  readonly saveClipboardCollections: () => void;
  readonly getActiveStyleFilter: () => string[];
  readonly clipboardFilterText: string;
  readonly activeClipboardCollectionId: string | null;
  readonly includedClipboardCollectionIds: string[];
  readonly buildPlaylistDuplicateIndexFromState: () => PlaylistDuplicateIndex;
  readonly selectedClipboardTrackId: string | null;
  readonly styleMatchesFilter: (style: string, filters: string[]) => boolean;
  readonly getClipboardTrackFilterText: (track: TrackRow) => string;
  readonly renderTrackRow: (track: TrackRow, context: "search" | "clipboard" | "playlist", isSelected?: boolean, duplicateIndex?: PlaylistDuplicateIndex, duplicateCounts?: PlaylistDuplicateCounts) => HTMLDivElement;
  readonly applyPulseToRow: <T>(row: HTMLElement, set: Set<T>, key: T) => void;
  readonly pulseClipboardTrackIds: Set<string>;
  readonly updateTabCount: (panel: Element | null, tabId: string, count: number) => void;
  readonly clipTandasEl: HTMLDivElement | null;
  readonly getTandaSearchSizeFilter: () => number | null;
  readonly getClipboardTandaFilterText: (tanda: TandaDraft) => string;
  readonly renderTandaRow: (tanda: TandaDraft, context: "search" | "clipboard" | "playlist", nameOverride?: string, options?: { expanded?: boolean; activeTrackId?: string | null; played?: boolean; locked?: boolean; allowSendToClipboard?: boolean; playlistStartTime?: string | null; playlistDuration?: string | null; duplicateIndex?: PlaylistDuplicateIndex; duplicateCounts?: PlaylistDuplicateCounts; playlistIndex?: number; }) => HTMLDivElement;
  readonly selectedClipboardTandaId: string | null;
  readonly pulseClipboardTandaIds: Set<string>;
}

export const createClipboardContentController = (deps: ClipboardContentControllerDependencies) => {
  const clipTracksEl = deps.clipTracksEl;
  const clipTandasEl = deps.clipTandasEl;
  const collectionArtistGroupKey = (track: TrackRow) =>
    normalizeArtistGroupKey(
      deps.resolveCanonicalArtistName(track.artist_summary || track.artist || ""),
    );

  const collectionStyleGroupKey = (style: string | null | undefined) =>
    normalizeAvailabilityStyleGroup(normalizeStyleName(style ?? ""));

  const getPlaylistArtistStyleGroups = () => {
    const used = new Set<string>();
    deps.playlistItems.forEach((item) => {
      if (!item) {
        return;
      }
      const tandaStyleFallback =
        item.kind === "tanda"
          ? (() => {
              const tanda = deps.resolveTandaDraft(item.tandaId);
              if (!tanda || tanda.styles.length === 0) {
                return "";
              }
              const normalized = tanda.styles
                .map(collectionStyleGroupKey)
                .filter(Boolean);
              return normalized[0] ?? "";
            })()
          : "";
      deps.resolvePlaylistTracks(item).forEach((track) => {
        const artist = collectionArtistGroupKey(track);
        const style = collectionStyleGroupKey(track.genre) || tandaStyleFallback;
        if (artist && style) {
          used.add(`${artist}|${style}`);
        }
      });
    });
    return used;
  };

  const buildTopOrLeastCollectionIds = async (least: boolean) => {
    await deps.ensureSmartCollectionCaches();
    const tracks = deps.allTracksForSmartCollections ?? [];
    const tandas = deps.allTandasForSmartCollections ?? [];
    const countForTrack = (id: string) => deps.playCounts.tracks[id] ?? 0;
    const countForTanda = (id: string) => deps.playCounts.tandas[id] ?? 0;
    const trackIds = tracks
      .slice()
      .sort((left, right) => {
        const diff = countForTrack(left.id) - countForTrack(right.id);
        const byCount = least ? diff : -diff;
        if (byCount !== 0) {
          return byCount;
        }
        return deps.resolveNowPlayingTrackLabel(left).localeCompare(deps.resolveNowPlayingTrackLabel(right));
      })
      .slice(0, deps.SMART_COLLECTION_LIMIT)
      .map((track) => track.id);
    const tandaIds = tandas
      .slice()
      .sort((left, right) => {
        const diff = countForTanda(left.id) - countForTanda(right.id);
        const byCount = least ? diff : -diff;
        if (byCount !== 0) {
          return byCount;
        }
        const ratingDiff = (right.rating ?? 0) - (left.rating ?? 0);
        if (ratingDiff !== 0) {
          return ratingDiff;
        }
        return deps.getTandaSortKey(left).localeCompare(deps.getTandaSortKey(right));
      })
      .slice(0, deps.SMART_COLLECTION_LIMIT)
      .map((tanda) => tanda.id);
    return { trackIds, tandaIds };
  };

  const buildAvailableCollectionIds = async () => {
    await deps.ensureSmartCollectionCaches();
    const tracks = deps.allTracksForSmartCollections ?? [];
    const tandas = deps.allTandasForSmartCollections ?? [];
    const requiredCount = Math.max(1, deps.getDefaultTandaSize());
    const usedGroups = getPlaylistArtistStyleGroups();
    const eligibleGroups = collectEligibleArtistStyleGroups({
      items: tracks,
      usedGroups,
      requiredCount,
      getArtistGroupKey: collectionArtistGroupKey,
      getStyleKey: (track) => collectionStyleGroupKey(track.genre),
      getTitleKey: deps.normalizeTrackTitleForAutofill,
    });
    const trackIds = tracks
      .filter((track) => {
        const artist = collectionArtistGroupKey(track);
        const style = collectionStyleGroupKey(track.genre);
        const group = artist && style ? `${artist}|${style}` : "";
        return group.length > 0 && eligibleGroups.has(group);
      })
      .slice()
      .sort((left, right) => {
        const leftGroup = collectionArtistGroupKey(left);
        const rightGroup = collectionArtistGroupKey(right);
        const groupOrder = leftGroup.localeCompare(rightGroup);
        if (groupOrder !== 0) {
          return groupOrder;
        }
        return deps.resolveNowPlayingTrackLabel(left).localeCompare(deps.resolveNowPlayingTrackLabel(right));
      })
      .slice(0, deps.SMART_COLLECTION_LIMIT)
      .map((track) => track.id);
    const tandaIds = tandas
      .filter((tanda) => {
        const tandaTracks = deps.getTandaTracks(tanda);
        const artists = Array.from(new Set(tandaTracks.map(collectionArtistGroupKey)));
        if (artists.length !== 1) {
          return false;
        }
        const styles = Array.from(
          new Set(
            tandaTracks
              .map((track) => collectionStyleGroupKey(track.genre))
              .filter(Boolean),
          ),
        );
        const styleFromTracks = styles.length === 1 ? styles[0] ?? "" : "";
        const styleFromTanda = tanda.styles
          .map(collectionStyleGroupKey)
          .find(Boolean) ?? "";
        const style = styleFromTracks || styleFromTanda;
        return isTandaArtistStyleAvailable({
          artistGroup: artists[0] ?? "",
          styleGroup: style,
          trackCount: tandaTracks.length,
          requiredCount,
          usedGroups,
        });
      })
      .slice()
      .sort((left, right) => deps.getTandaSortKey(left).localeCompare(deps.getTandaSortKey(right)))
      .slice(0, deps.SMART_COLLECTION_LIMIT)
      .map((tanda) => tanda.id);
    return { trackIds, tandaIds };
  };

  const getCollectionContentIds = async (collectionId: string) => {
    if (!deps.collectionIsSmart(collectionId)) {
      const collection = deps.clipboardCollections.find((item) => item.id === collectionId);
      return {
        trackIds: collection?.trackIds ?? [],
        tandaIds: collection?.tandaIds ?? [],
      };
    }
    if (collectionId === CLIPBOARD_TOP_ID) {
      return buildTopOrLeastCollectionIds(false);
    }
    if (collectionId === CLIPBOARD_LEAST_ID) {
      return buildTopOrLeastCollectionIds(true);
    }
    if (collectionId === CLIPBOARD_UNSTYLED_ID) {
      return { trackIds: deps.unstyledTrackIds, tandaIds: [] };
    }
    if (collectionId === CLIPBOARD_STYLE_REVIEW_ID) {
      return { trackIds: deps.styleReviewTrackIds, tandaIds: [] };
    }
    return buildAvailableCollectionIds();
  };

  const renderClipboard = async () => {
    if (!clipTracksEl) {
      return;
    }
    const version = ++deps.clipboardRenderVersion;
    const currentRatingFilter = { ...deps.ratingFilter };
    let ratings: RatingSnapshot = { tracks: [], tandas: [] };
    if (currentRatingFilter.mode !== "any") {
      try {
        if (!window.tanda) throw new Error("Rating API unavailable");
        ratings = await window.tanda.getRatingSnapshot();
      } catch {
        if (version === deps.clipboardRenderVersion) deps.setStatus(deps.t("ratingFilterFailed"));
        return;
      }
    }
    if (version !== deps.clipboardRenderVersion) return;
    const trackRatings = new Map(ratings.tracks.map((row) => [row.id, row.rating]));
    const tandaRatings = new Map(ratings.tandas.map((row) => [row.id, row.rating]));
    const visibleCollectionIds = deps.getVisibleCollectionIds();
    const visibleTrackIds: string[] = [];
    const visibleTandaIds: string[] = [];
    for (const id of visibleCollectionIds) {
      const content = await getCollectionContentIds(id);
      content.trackIds.forEach((trackId) => {
        if (!visibleTrackIds.includes(trackId)) {
          visibleTrackIds.push(trackId);
        }
      });
      content.tandaIds.forEach((tandaId) => {
        if (!visibleTandaIds.includes(tandaId)) {
          visibleTandaIds.push(tandaId);
        }
      });
    }
    await deps.ensureClipboardTracksLoaded(visibleTrackIds);
    await deps.ensureClipboardTandasLoaded(visibleTandaIds);
    if (version !== deps.clipboardRenderVersion) return;
    deps.clipboardTracks = visibleTrackIds
      .map((id) => deps.trackCache.get(id))
      .filter(Boolean) as TrackRow[];
    deps.clipboardTandas = visibleTandaIds.map(
      (id) => deps.resolveTandaDraft(id) ?? deps.createPlaceholderTanda(id),
    );
    const emptyTandaIds = deps.clipboardTandas
      .filter((tanda) => isTandaEmpty(tanda))
      .map((tanda) => tanda.id);
    if (emptyTandaIds.length > 0) {
      deps.clipboardCollections.forEach((collection) => {
        collection.tandaIds = collection.tandaIds.filter(
          (id) => !emptyTandaIds.includes(id),
        );
      });
      deps.saveClipboardCollections();
      deps.clipboardTandas = deps.clipboardTandas.filter(
        (tanda) => !emptyTandaIds.includes(tanda.id),
      );
    }
    const forcedStyles = deps.getActiveStyleFilter();
    const filterText = normalizeClipboardFilter(deps.clipboardFilterText);
    const showDuplicates =
      !(
        deps.activeClipboardCollectionId === CLIPBOARD_AVAILABLE_ID &&
        deps.includedClipboardCollectionIds.length === 0
      );
    const duplicateIndex = showDuplicates ? deps.buildPlaylistDuplicateIndexFromState() : undefined;
    clipTracksEl.innerHTML = "";
    const selectedId = deps.selectedClipboardTrackId;
    const filteredTracks =
      forcedStyles.length > 0
        ? deps.clipboardTracks.filter((track) =>
            deps.styleMatchesFilter(track.genre ?? "", forcedStyles),
          )
        : deps.clipboardTracks;
    const ratedTracks = filteredTracks.filter((track) => matchesRating(trackRatings.get(track.id), currentRatingFilter));
    const matchedTracks = filterText
      ? ratedTracks.filter((track) =>
          deps.getClipboardTrackFilterText(track).includes(filterText),
        )
      : ratedTracks;
    matchedTracks.forEach((track, index) => {
      const row = deps.renderTrackRow(
        track,
        "clipboard",
        selectedId === track.id,
        duplicateIndex,
      );
      deps.applyPulseToRow(row, deps.pulseClipboardTrackIds, track.id);
      clipTracksEl.appendChild(row);
    });
    deps.updateTabCount(
      clipTracksEl.closest(".panel"),
      "clip-tracks",
      matchedTracks.length,
    );
    if (clipTandasEl) {
      clipTandasEl.innerHTML = "";
      const sizeFilter = deps.getTandaSearchSizeFilter();
      const styleFilter = deps.getActiveStyleFilter().map((style) => normalizeStyleName(style));
      const filteredTandas = deps.clipboardTandas.filter((tanda) => {
        if (!matchesRating(tandaRatings.get(tanda.id) ?? tanda.rating, currentRatingFilter)) return false;
        if (sizeFilter && tanda.trackSlots.filter(Boolean).length !== sizeFilter) {
          return false;
        }
        if (styleFilter.length === 0) {
          return true;
        }
        return tanda.styles.some((style) => deps.styleMatchesFilter(style, styleFilter));
      });
      const matchedTandas = filterText
        ? filteredTandas.filter((tanda) =>
            deps.getClipboardTandaFilterText(tanda).includes(filterText),
          )
        : filteredTandas;
      const keepRecentOrder =
        deps.activeClipboardCollectionId === CLIPBOARD_NEW_ID &&
        deps.includedClipboardCollectionIds.length === 0;
      const orderedTandas = keepRecentOrder
        ? matchedTandas
        : matchedTandas
            .slice()
            .sort((a, b) => deps.getTandaSortKey(a).localeCompare(deps.getTandaSortKey(b)));
      orderedTandas.forEach((tanda) => {
        const row = deps.renderTandaRow(tanda, "clipboard", undefined, {
          duplicateIndex,
        });
        if (deps.selectedClipboardTandaId === tanda.id) {
          row.classList.add("selected");
        }
        deps.applyPulseToRow(row, deps.pulseClipboardTandaIds, tanda.id);
        clipTandasEl.appendChild(row);
      });
      deps.updateTabCount(
        clipTandasEl.closest(".panel"),
        "clip-tandas",
        matchedTandas.length,
      );
    }
  };

  return { renderClipboard };
};
