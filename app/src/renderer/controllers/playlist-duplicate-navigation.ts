import type { PlaylistPlaybackState } from "../playback-types.js";
import type { AudioSimilarityRelationshipType } from "../../shared/audio-similarity.js";
import { ensureSharedAudioContextRunning } from "../modules/web-audio-runtime.js";
import type { PlaylistItem,TandaDraft } from "../domain.js";
import { buildPlaylistDuplicateIndex,type PlaylistDuplicateIndex,type PlaylistDuplicateSource } from "../../shared/playlist-duplicates.js";
import { shouldAutoCenterPlaylist } from "../../shared/playlist-autocenter.js";
import { type RightPanelTab } from "../../shared/state/renderer-ui-store.js";

type TrackRow = import("../../shared/types").TrackRow;

interface PlaylistDuplicateNavigationDependencies {
  readonly audioSimilarityController: { readonly similarityEquivalentTrackIds: Map<string, ReadonlySet<string>>; readonly similarityHiddenTrackIds: Set<string>; readonly similarityRelationshipByTrackId: Map<string, AudioSimilarityRelationshipType>; openAudioSimilarityOverlay: (titleText: string) => HTMLDivElement; readonly similarityPreferredTrackIds: Map<string, string>; initAudioSimilarityInteractions: () => void; loadAudioSimilarityReport: () => Promise<void>; refreshOpenSimilarityMetadataOverlay: () => void; };
  readonly playlistItems: (PlaylistItem | null)[];
  readonly resolveTandaDraft: (tandaId: string) => TandaDraft | null;
  readonly canonicalDuplicateTrackId: (trackId: string) => string;
  readonly buildCanonicalTandaKey: (trackIds: string[]) => string;
  readonly playlistListEl: HTMLDivElement | null;
  readonly activateRightTab: (tabId: RightPanelTab) => void;
  readonly toggleTandaRow: (row: HTMLElement) => void;
  readonly closeDetailMenus: () => void;
  readonly closeRowMenus: () => void;
  openRowMenuId: string | null;
  readonly playlistDuplicateFocusStatus: HTMLDivElement | null;
  readonly renderPlaylist: () => void;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly resolveNowPlayingTrackLabel: (track?: TrackRow) => string;
  readonly trackCache: Map<string, TrackRow>;
  lastUserInteractionAt: number;
  readonly PLAYLIST_AUTO_CENTER_IDLE_MS: number;
  readonly playlistPlayback: PlaylistPlaybackState;
  readonly activeRightTab: RightPanelTab;
}

export const createPlaylistDuplicateNavigation = (deps: PlaylistDuplicateNavigationDependencies) => {
  const playlistListEl = deps.playlistListEl;
  const findPlaylistDuplicateLocationForTrack = (trackId: string) => {
    const wanted = deps.audioSimilarityController.similarityEquivalentTrackIds.get(trackId) ?? new Set([trackId]);
    for (let index = 0; index < deps.playlistItems.length; index += 1) {
      const item = deps.playlistItems[index];
      if (!item) {
        continue;
      }
      if (item.kind === "track" && wanted.has(item.track.id)) {
        return { index, trackId: item.track.id };
      }
      if (item.kind === "tanda") {
        const tanda = deps.resolveTandaDraft(item.tandaId);
        const matchedTrackId = tanda?.trackSlots.find((candidate) => Boolean(candidate && wanted.has(candidate)));
        if (matchedTrackId) {
          return { index, trackId: matchedTrackId };
        }
      }
    }
    return null;
  };

  const findPlaylistDuplicateLocationForTandaTracks = (
    trackIds: string[],
    status?: "partial" | "full" | null,
  ) => {
    const wanted = new Set(trackIds.filter(Boolean));
    if (wanted.size === 0) {
      return null;
    }
    const wantedCanonicalIds = new Set(Array.from(wanted, deps.canonicalDuplicateTrackId));
    const wantedKey = deps.buildCanonicalTandaKey(Array.from(wanted));
    for (let index = 0; index < deps.playlistItems.length; index += 1) {
      const item = deps.playlistItems[index];
      if (!item) {
        continue;
      }
      if (item.kind === "track") {
        if (status !== "full"
          && wantedCanonicalIds.has(deps.canonicalDuplicateTrackId(item.track.id))) {
          return { index, trackIds: [item.track.id] };
        }
        continue;
      }
      const tanda = deps.resolveTandaDraft(item.tandaId);
      if (!tanda) {
        continue;
      }
      const tandaTrackIds = (tanda.trackSlots.filter(Boolean) as string[]);
      const matchingTrackIds = tandaTrackIds.filter((trackId) =>
        wantedCanonicalIds.has(deps.canonicalDuplicateTrackId(trackId)));
      if (status === "full") {
        if (deps.buildCanonicalTandaKey(tandaTrackIds) === wantedKey) {
          return { index, trackIds: matchingTrackIds };
        }
        continue;
      }
      if (matchingTrackIds.length > 0) {
        return { index, trackIds: matchingTrackIds };
      }
    }
    return null;
  };

  const DUPLICATE_JUMP_HIGHLIGHT_DELAY_MS = 650;
  const DUPLICATE_JUMP_HIGHLIGHT_DURATION_MS = 2800;

  const focusPlaylistIndex = (
    index: number,
    trackIds?: string | string[],
    highlightTanda = false,
  ) => {
    if (!playlistListEl || index < 0 || index >= deps.playlistItems.length) {
      return;
    }
    deps.activateRightTab("playlist-tab");
    window.requestAnimationFrame(() => {
      const row = playlistListEl.querySelector<HTMLElement>(
        `.list-row[data-index="${index}"]`,
      );
      if (!row) {
        return;
      }
      const matchedTrackIds = typeof trackIds === "string" ? [trackIds] : trackIds ?? [];
      if (matchedTrackIds.length > 0 && !row.classList.contains("expanded")) {
        deps.toggleTandaRow(row);
      }
      row.scrollIntoView({ block: "center", behavior: "smooth" });
      window.setTimeout(() => {
        const matchedTracks = matchedTrackIds
          .map((trackId) => row.querySelector<HTMLElement>(
            `.tanda-detail-line[data-track-id="${CSS.escape(trackId)}"]`,
          ))
          .filter((track): track is HTMLElement => Boolean(track));
        const target = matchedTracks[0] ?? row;
        if (!target) return;
        row.classList.remove("jump-highlight");
        matchedTracks.forEach((track) => track.classList.remove("track-jump-highlight"));
        // Restart animation after scroll settles so feedback is visible on arrival.
        void target.offsetWidth;
        if (highlightTanda || matchedTracks.length === 0) row.classList.add("jump-highlight");
        matchedTracks.forEach((track) => track.classList.add("track-jump-highlight"));
      }, DUPLICATE_JUMP_HIGHLIGHT_DELAY_MS);
      window.setTimeout(() => {
        row.classList.remove("jump-highlight");
        row.querySelectorAll(".track-jump-highlight").forEach((element) =>
          element.classList.remove("track-jump-highlight"));
      }, DUPLICATE_JUMP_HIGHLIGHT_DELAY_MS + DUPLICATE_JUMP_HIGHLIGHT_DURATION_MS);
    });
  };

  const handleDuplicateJump = (target: HTMLElement) => {
    const jumpTrigger = target.closest<HTMLElement>(".duplicate-jump");
    if (!jumpTrigger) {
      return false;
    }
    if (suppressDuplicateJumpClick) {
      suppressDuplicateJumpClick = false;
      return true;
    }
    const sourceRow = jumpTrigger.closest<HTMLElement>(".list-row");
    const openSourceRowMenu = () => {
      if (!sourceRow) {
        return;
      }
      const menuId = sourceRow.dataset.menuId;
      if (!menuId) {
        return;
      }
      deps.closeDetailMenus();
      deps.closeRowMenus();
      sourceRow.classList.add("menu-open");
      deps.openRowMenuId = menuId;
    };
    const trackId = jumpTrigger.dataset.duplicateTrackId ?? "";
    if (trackId) {
      const location = findPlaylistDuplicateLocationForTrack(trackId);
      if (location) {
        focusPlaylistIndex(location.index, location.trackId);
      }
      openSourceRowMenu();
      return true;
    }
    const tandaTrackIdsRaw = jumpTrigger.dataset.duplicateTandaTrackIds ?? "";
    const tandaTrackIds = tandaTrackIdsRaw
      .split(",")
      .map((value) => value.trim())
      .filter((value) => value.length > 0);
    if (tandaTrackIds.length === 0) {
      return false;
    }
    const status = (jumpTrigger.dataset.duplicateStatus ?? "") as
      | "partial"
      | "full"
      | "";
    const location = findPlaylistDuplicateLocationForTandaTracks(
      tandaTrackIds,
      status || null,
    );
    if (location) {
      focusPlaylistIndex(location.index, location.trackIds, true);
    }
    openSourceRowMenu();
    return true;
  };

  let duplicateFocusTimer: number | null = null;
  let suppressDuplicateJumpClick = false;
  let playlistDuplicateFocusTrackIds: Set<string> | null = null;
  const cancelPlaylistDuplicateFocusTimer = () => {
    if (duplicateFocusTimer !== null) window.clearTimeout(duplicateFocusTimer);
    duplicateFocusTimer = null;
  };
  const clearPlaylistDuplicateFocus = () => {
    const wasFocused = playlistDuplicateFocusTrackIds !== null;
    cancelPlaylistDuplicateFocusTimer();
    suppressDuplicateJumpClick = false;
    playlistDuplicateFocusTrackIds = null;
    deps.playlistDuplicateFocusStatus?.classList.add("hidden");
    if (wasFocused) deps.renderPlaylist();
  };

  const startPlaylistDuplicateFocus = (trigger: HTMLElement, immediate = false) => {
    clearPlaylistDuplicateFocus();
    const rawIds = trigger.dataset.duplicateTrackId
      ? [trigger.dataset.duplicateTrackId]
      : (trigger.dataset.duplicateTandaTrackIds ?? "").split(",").filter(Boolean);
    const targetIds = new Set<string>();
    rawIds.forEach((trackId) =>
      (deps.audioSimilarityController.similarityEquivalentTrackIds.get(trackId) ?? new Set([trackId]))
        .forEach((equivalent) => targetIds.add(equivalent)));
    if (targetIds.size === 0) return;
    const apply = () => {
      playlistDuplicateFocusTrackIds = targetIds;
      deps.renderPlaylist();
      const firstMatch = playlistListEl?.querySelector<HTMLElement>(".list-row[data-index]");
      if (firstMatch) {
        deps.playlistDuplicateFocusStatus?.classList.remove("hidden");
        suppressDuplicateJumpClick = true;
        window.requestAnimationFrame(() => {
          firstMatch.scrollIntoView({ block: "center", behavior: "smooth" });
        });
      }
      duplicateFocusTimer = null;
    };
    duplicateFocusTimer = immediate ? window.setTimeout(apply, 0) : window.setTimeout(apply, 450);
  };

  const buildPlaylistDuplicateIndexFromState = (): PlaylistDuplicateIndex => {
    const sources: PlaylistDuplicateSource[] = [];
    deps.playlistItems.forEach((item) => {
      if (!item) {
        return;
      }
      if (item.kind === "track") {
        sources.push({ kind: "track", trackId: item.track.id });
        return;
      }
      const tanda = deps.resolveTandaDraft(item.tandaId);
      if (!tanda) {
        return;
      }
      const trackIds = tanda.trackSlots.filter(Boolean) as string[];
      if (trackIds.length === 0) {
        return;
      }
      sources.push({ kind: "tanda", trackIds });
    });
    return buildPlaylistDuplicateIndex(sources, deps.audioSimilarityController.similarityEquivalentTrackIds);
  };

  type PlaylistDuplicateCounts = {
    trackCounts: Map<string, number>;
    tandaCounts: Map<string, number>;
  };

  const buildTandaDuplicateKey = (trackIds: string[]) =>
    Array.from(new Set(trackIds.filter(Boolean).map((trackId) =>
      [...(deps.audioSimilarityController.similarityEquivalentTrackIds.get(trackId) ?? new Set([trackId]))].sort()[0],
    ))).sort().join("|");

  const buildPlaylistDuplicateCountsFromState = (): PlaylistDuplicateCounts => {
    const trackCounts = new Map<string, number>();
    const tandaCounts = new Map<string, number>();
    deps.playlistItems.forEach((item) => {
      if (!item) {
        return;
      }
      if (item.kind === "track") {
        const equivalents = deps.audioSimilarityController.similarityEquivalentTrackIds.get(item.track.id) ?? new Set([item.track.id]);
        equivalents.forEach((trackId) =>
          trackCounts.set(trackId, (trackCounts.get(trackId) ?? 0) + 1));
        return;
      }
      const tanda = deps.resolveTandaDraft(item.tandaId);
      if (!tanda) {
        return;
      }
      const trackIds = tanda.trackSlots.filter(Boolean) as string[];
      trackIds.forEach((trackId) => {
        const equivalents = deps.audioSimilarityController.similarityEquivalentTrackIds.get(trackId) ?? new Set([trackId]);
        equivalents.forEach((equivalent) =>
          trackCounts.set(equivalent, (trackCounts.get(equivalent) ?? 0) + 1));
      });
      const key = buildTandaDuplicateKey(trackIds);
      if (!key) {
        return;
      }
      tandaCounts.set(key, (tandaCounts.get(key) ?? 0) + 1);
    });
    return { trackCounts, tandaCounts };
  };

  const getDuplicateReasonForTrack = (
    track: TrackRow,
    duplicateStatus?: "partial" | "full",
  ) => {
    if (!duplicateStatus) {
      return "";
    }
    return deps.t("duplicateReasonTrack", { track: deps.resolveNowPlayingTrackLabel(track) });
  };

  const getDuplicateReasonForTanda = (
    tanda: TandaDraft,
    duplicateStatus?: "partial" | "full",
    duplicateIndex?: PlaylistDuplicateIndex,
  ) => {
    if (!duplicateStatus) {
      return "";
    }
    if (duplicateStatus === "full") {
      return deps.t("duplicateReasonWholeTanda");
    }
    if (!duplicateIndex) {
      return "";
    }
    const duplicateTracks = (tanda.trackSlots.filter(Boolean) as string[])
      .filter((trackId) => duplicateIndex.trackIds.has(trackId))
      .map((trackId) => deps.trackCache.get(trackId))
      .filter(Boolean) as TrackRow[];
    if (duplicateTracks.length === 0) {
      return "";
    }
    const labels = Array.from(
      new Set(duplicateTracks.map((track) => deps.resolveNowPlayingTrackLabel(track))),
    ).slice(0, 4);
    const hasMore = duplicateTracks.length > labels.length;
    const list = hasMore ? `${labels.join("; ")}; ...` : labels.join("; ");
    return deps.t("duplicateReasonTracks", { tracks: list });
  };

  const markUserInteraction = () => {
    deps.lastUserInteractionAt = Date.now();
    void ensureSharedAudioContextRunning();
  };

  const scrollPlaylistToIndex = (index: number) => {
    if (!playlistListEl) {
      return;
    }
    const target = playlistListEl.querySelector<HTMLElement>(
      `[data-index="${index}"]`,
    );
    if (!target) {
      return;
    }
    target.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const maybeAutoCenterPlaylist = () => {
    if (
      !shouldAutoCenterPlaylist({
        lastInteractionAt: deps.lastUserInteractionAt,
        now: Date.now(),
        idleMs: deps.PLAYLIST_AUTO_CENTER_IDLE_MS,
        playbackStatus: deps.playlistPlayback.status,
        activeTab: deps.activeRightTab,
      })
    ) {
      return;
    }
    if (deps.playlistPlayback.currentIndex < 0) {
      return;
    }
    scrollPlaylistToIndex(deps.playlistPlayback.currentIndex);
  };

  return {
    getDuplicateReasonForTrack,
    buildPlaylistDuplicateIndexFromState,
    getDuplicateReasonForTanda,
    buildTandaDuplicateKey,
    buildPlaylistDuplicateCountsFromState,
    get playlistDuplicateFocusTrackIds() { return playlistDuplicateFocusTrackIds; },
    scrollPlaylistToIndex,
    startPlaylistDuplicateFocus,
    cancelPlaylistDuplicateFocusTimer,
    get suppressDuplicateJumpClick() { return suppressDuplicateJumpClick; },
    set suppressDuplicateJumpClick(value: boolean) { suppressDuplicateJumpClick = value; },
    clearPlaylistDuplicateFocus,
    handleDuplicateJump,
    markUserInteraction,
    maybeAutoCenterPlaylist,
    focusPlaylistIndex,
  };
};
