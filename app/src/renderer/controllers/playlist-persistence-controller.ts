import type { PlaylistPlaybackState,CortinaDisplayPhase } from "../playback-types.js";
import { deriveInstrumental,displayArtistName } from "../../shared/tanda-utils.js";
import type { PlaylistItem,TandaDraft } from "../domain.js";
import { type SequenceEntry } from "../../shared/playlist-sequence.js";
import { normalizePlaylistItems } from "../../shared/playlist-normalize.js";
import { collectStoredPlaylistTrackIds,parseStoredPlaylistState,type PlaylistTandaSnapshot,serializeStoredPlaylistState,type StoredCortinaAssignment,type StoredPlaylistItem,type StoredPlaylistState } from "../../shared/playlist-storage.js";
import { PLAYLIST_EXPORT_VERSION,type PlaylistExportManifest,type PortableTrackRef } from "../../shared/library-transfer.js";
import { getCortinaRowIndices } from "../../shared/cortina-plan.js";
import type { queryRendererElements } from "../modules/renderer-elements.js";

type TrackRow = import("../../shared/types").TrackRow;

type TandaDetail = import("../../shared/types").TandaDetail;

interface PlaylistPersistenceControllerDependencies {
  playlistItems: (PlaylistItem | null)[];
  readonly resolveTandaDraft: (tandaId: string) => TandaDraft | null;
  readonly validateTandaForSlot: (tanda: TandaDraft, slotIndex: number) => { ok: boolean; rule: null; reason?: undefined; trackCount?: undefined; } | { ok: boolean; rule: SequenceEntry; reason: "count" | "style" | undefined; trackCount: number; };
  readonly liveTandaEdit: { original: TandaDraft; startedThrough: number; } | null;
  readonly getCortinaRowTrack: (index: number) => TrackRow;
  readonly getCortinaSet: () => string;
  readonly cortinaOverrideByIndex: Map<number, TrackRow[]>;
  readonly trackCache: Map<string, TrackRow>;
  readonly PLAYLIST_STORAGE_KEY: string;
  readonly upsertTandaCache: (tanda: TandaDetail) => void;
  readonly ensureTandaDraft: (tanda: TandaDraft, origin?: TandaDraft["origin"]) => void;
  performanceMarkerIndex: number | null;
  readonly resetCortinaPlans: () => void;
  readonly cortinaPlannedByIndex: Map<number, TrackRow>;
  readonly clearPlaylistTarget: () => void;
  readonly playlistPlayback: PlaylistPlaybackState;
  cortinaDisplayPhase: CortinaDisplayPhase;
  isMarkedLastFinalCortinaActive: boolean;
  isPerformanceStopFinalCortinaActive: boolean;
  isPausedForPerformanceStop: boolean;
  lastPausedPerformanceStopCortinaLabel: string | null;
  holdPerformanceStopDisplayBlankWhenIdle: boolean;
}

export const createPlaylistPersistenceController = (deps: PlaylistPersistenceControllerDependencies) => {
  let playlistSaveSnapshot = "";

  const normalizePlaylist = () => {
    deps.playlistItems = normalizePlaylistItems(deps.playlistItems);
  };

  const countPlaylistSequenceMismatches = (items: (PlaylistItem | null)[]) => {
    let mismatches = 0;
    items.forEach((item, index) => {
      if (!item || item.kind !== "tanda") {
        return;
      }
      const tanda = deps.resolveTandaDraft(item.tandaId);
      if (!tanda) {
        return;
      }
      const validation = deps.validateTandaForSlot(tanda, index);
      if (!validation.ok && validation.reason) {
        mismatches += 1;
      }
    });
    return mismatches;
  };

  const maybeRepairLeadingPlaylistSlot = () => {
    if (deps.playlistItems.length === 0 || deps.playlistItems[0] === null) {
      return;
    }
    if (!deps.playlistItems.some((item) => item?.kind === "tanda")) {
      return;
    }
    const currentMismatchCount = countPlaylistSequenceMismatches(deps.playlistItems);
    const candidate = normalizePlaylistItems([null, ...deps.playlistItems]);
    const shiftedMismatchCount = countPlaylistSequenceMismatches(candidate);
    if (shiftedMismatchCount + 1 < currentMismatchCount) {
      deps.playlistItems = candidate;
    }
  };

  const recomputePlaylistMismatches = () => {
    deps.playlistItems = deps.playlistItems.map((item, index) => {
      if (!item || item.kind !== "tanda") {
        return item;
      }
      const tanda = deps.resolveTandaDraft(item.tandaId);
      if (!tanda) {
        return item;
      }
      const validation = deps.validateTandaForSlot(tanda, index);
      const mismatch =
        validation.ok || !validation.reason ? undefined : validation.reason;
      if (item.mismatch === mismatch) {
        return item;
      }
      return { ...item, mismatch };
    });
  };

  const serializePlaylistItems = (items: (PlaylistItem | null)[]) => {
    const serialized: StoredPlaylistItem[] = items.map((item) => {
      if (!item) {
        return null;
      }
      if (item.kind === "track") {
        return { kind: "track", id: item.track.id };
      }
      const snapshotSource = deps.liveTandaEdit?.original.id === item.tandaId
        ? deps.liveTandaEdit.original : deps.resolveTandaDraft(item.tandaId);
      const snapshot: PlaylistTandaSnapshot | undefined = snapshotSource?.playlistUnsaved
        ? {
            id: snapshotSource.id,
            masterTandaId: snapshotSource.masterTandaId ?? null,
            unsaved: true,
            autoGenerated: snapshotSource.autoGenerated === true,
            name: snapshotSource.name,
            styles: [...snapshotSource.styles],
            rating: snapshotSource.rating,
            trackSlots: [...snapshotSource.trackSlots],
            totalDurationMs: snapshotSource.totalDurationMs,
          }
        : undefined;
      return {
        kind: "tanda",
        id: item.tandaId,
        mismatch: item.mismatch,
        snapshot,
      };
    });
    return serialized;
  };

  const serializePlaylistState = () => {
    const validCortinaIndices = new Set(getCortinaRowIndices(deps.playlistItems));
    const cortinaAssignments: StoredCortinaAssignment[] = [...validCortinaIndices]
      .map((index) => {
        const track = deps.getCortinaRowTrack(index);
        return track?.id ? { index, trackId: track.id } : null;
      })
      .filter((entry): entry is StoredCortinaAssignment => Boolean(entry))
      .sort((a, b) => a.index - b.index);
    return serializeStoredPlaylistState({
      version: 2,
      items: serializePlaylistItems(deps.playlistItems),
      cortinaSet: deps.getCortinaSet() || undefined,
      cortinaAssignments,
      cortinaLists: [...deps.cortinaOverrideByIndex].filter(([index]) => validCortinaIndices.has(index))
        .map(([index, tracks]) => ({ index, trackIds: tracks.map((track) => track.id) })),
    });
  };

  const buildPortableTrackRefForExport = (track: TrackRow): PortableTrackRef => ({
    fullPath: track.full_path,
    relativePath: track.relative_path,
    title: track.title ?? "",
    artist: displayArtistName(track.artist),
  });

  const buildPlaylistExportManifest = (includeCortinas = true): PlaylistExportManifest => {
    const createdAt = new Date().toISOString();
    const validCortinaIndices = new Set(getCortinaRowIndices(deps.playlistItems));
    return {
      format: "tanda-forge-playlist",
      version: PLAYLIST_EXPORT_VERSION,
      createdAt,
      appVersion: "renderer",
      cortinaSet: includeCortinas ? deps.getCortinaSet() || undefined : undefined,
      cortinaAssignments: includeCortinas ? [...validCortinaIndices]
        .map((index) => {
          const track = deps.getCortinaRowTrack(index);
          return track ? { index, track: buildPortableTrackRefForExport(track) } : null;
        })
        .filter((entry): entry is { index: number; track: PortableTrackRef } => Boolean(entry))
        .sort((a, b) => a.index - b.index) : [],
      cortinaLists: includeCortinas ? [...deps.cortinaOverrideByIndex]
        .filter(([index]) => validCortinaIndices.has(index))
        .map(([index, tracks]) => ({ index, tracks: tracks.map(buildPortableTrackRefForExport) })) : [],
      items: deps.playlistItems.map((item) => {
        if (!item) {
          return null;
        }
        if (item.kind === "track") {
          return { kind: "track", track: buildPortableTrackRefForExport(item.track) };
        }
        const tanda = deps.resolveTandaDraft(item.tandaId);
        if (!tanda) {
          return null;
        }
        const tracks = tanda.trackSlots
          .map((trackId) => (trackId ? deps.trackCache.get(trackId) ?? null : null))
          .filter((track): track is TrackRow => Boolean(track));
        return {
          kind: "tanda",
          savedTandaId: tanda.playlistUnsaved
            ? tanda.masterTandaId ?? undefined
            : tanda.masterTandaId ?? tanda.id,
          name: tanda.name,
          styles: [...tanda.styles],
          rating: tanda.rating,
          instrumental: deriveInstrumental(tracks),
          mismatch: item.mismatch,
          totalDurationMs: tanda.totalDurationMs,
          trackRefs: tanda.trackSlots.map((trackId) => {
            if (!trackId) {
              return null;
            }
            const track = deps.trackCache.get(trackId);
            return track ? buildPortableTrackRefForExport(track) : null;
          }),
        };
      }),
    };
  };

  const savePlaylistToStorage = () => {
    const serialized = serializePlaylistState();
    if (serialized === playlistSaveSnapshot) {
      return;
    }
    playlistSaveSnapshot = serialized;
    localStorage.setItem(deps.PLAYLIST_STORAGE_KEY, serialized);
  };

  const loadPlaylistFromStorage = async () => {
    if (!window.tanda) {
      return;
    }
    const raw = localStorage.getItem(deps.PLAYLIST_STORAGE_KEY);
    if (!raw) {
      return;
    }
    const storedState = parseStoredPlaylistState(raw);
    if (!storedState || storedState.items.length === 0) {
      return;
    }
    await applyStoredPlaylistState(storedState);
  };

  const applyStoredPlaylistState = async (storedState: StoredPlaylistState) => {
    if (!window.tanda) {
      return { resolvedCount: 0, missingCount: 0 };
    }
    const trackIds = collectStoredPlaylistTrackIds(storedState);
    const tandaIds = storedState.items
      .filter((item): item is { kind: "tanda"; id: string } =>
        Boolean(item && item.kind === "tanda"),
      )
      .map((item) => item.id);
    const tracks = await window.tanda.getTracksByIds(trackIds);
    const tandas = await window.tanda.getTandasByIds(tandaIds);
    const trackMap = new Map(tracks.map((track) => [track.id, track]));
    const tandaMap = new Map(tandas.map((tanda) => [tanda.id, tanda]));
    tandas.forEach((tanda) => deps.upsertTandaCache(tanda));
    tracks.forEach((track) => deps.trackCache.set(track.id, track));
    const hydratedItems = storedState.items.map((item): PlaylistItem | null => {
      if (!item) {
        return null;
      }
      if (item.kind === "track") {
        const track = trackMap.get(item.id);
        return track ? { kind: "track", track } : null;
      }
      if (item.snapshot) {
        const snapshot = item.snapshot;
        const savedTanda = tandaMap.get(item.id);
        const legacySnapshotMatchesMaster =
          snapshot.unsaved !== true &&
          savedTanda !== undefined &&
          snapshot.name === savedTanda.name &&
          snapshot.rating === savedTanda.rating &&
          JSON.stringify(snapshot.styles) === JSON.stringify(savedTanda.styles) &&
          JSON.stringify(snapshot.trackSlots) === JSON.stringify(savedTanda.track_slots);
        if (legacySnapshotMatchesMaster) {
          return { kind: "tanda", tandaId: item.id, mismatch: item.mismatch };
        }
        const variantId = snapshot.unsaved === true ? item.id : crypto.randomUUID();
        const hydrated: TandaDraft = {
          id: variantId,
          name: snapshot.name,
          styles: [...snapshot.styles],
          rating: snapshot.rating,
          trackSlots: [...snapshot.trackSlots],
          totalDurationMs: snapshot.totalDurationMs,
          origin: "playlist",
          masterTandaId:
            snapshot.unsaved === true
              ? snapshot.masterTandaId ?? null
              : savedTanda
                ? item.id
                : null,
          playlistUnsaved: true,
          autoGenerated: snapshot.autoGenerated === true,
        };
        deps.ensureTandaDraft(hydrated, "playlist");
        return { kind: "tanda", tandaId: hydrated.id, mismatch: item.mismatch };
      }
      const tanda = tandaMap.get(item.id);
      if (tanda) {
        return { kind: "tanda", tandaId: item.id, mismatch: item.mismatch };
      }
      return null;
    });
    deps.performanceMarkerIndex = null;
    deps.playlistItems = hydratedItems;
    deps.cortinaOverrideByIndex.clear();
    deps.resetCortinaPlans();
    if (storedState.cortinaSet === deps.getCortinaSet()) {
      storedState.cortinaAssignments?.forEach((entry) => {
        const track = trackMap.get(entry.trackId);
        if (track) {
          deps.cortinaPlannedByIndex.set(entry.index, track);
        }
      });
    }
    storedState.cortinaLists?.forEach((entry) => {
      deps.cortinaOverrideByIndex.set(entry.index, entry.trackIds.flatMap((id) => {
        const track = trackMap.get(id);
        return track ? [track] : [];
      }));
    });
    maybeRepairLeadingPlaylistSlot();
    playlistSaveSnapshot = serializePlaylistState();
    deps.clearPlaylistTarget();
    return {
      resolvedCount: hydratedItems.filter((item) => Boolean(item)).length,
      missingCount:
        storedState.items.filter((item) => Boolean(item)).length -
        hydratedItems.filter((item) => Boolean(item)).length,
    };
  };

  const resetPlaylistRuntimeStateForImport = () => {
    deps.playlistPlayback.status = "idle";
    deps.playlistPlayback.resume = null;
    deps.playlistPlayback.currentIndex = 0;
    deps.playlistPlayback.currentTrackIndex = 0;
    deps.playlistPlayback.playedThroughIndex = -1;
    deps.playlistPlayback.activeTrackId = null;
    deps.playlistPlayback.activeTandaId = null;
    deps.playlistPlayback.liveBaseStartMs = null;
    deps.cortinaDisplayPhase = "none";
    deps.isMarkedLastFinalCortinaActive = false;
    deps.isPerformanceStopFinalCortinaActive = false;
    deps.isPausedForPerformanceStop = false;
    deps.lastPausedPerformanceStopCortinaLabel = null;
    deps.holdPerformanceStopDisplayBlankWhenIdle = false;
    deps.clearPlaylistTarget();
  };

  const initializeTransferActions = (
    elements: Pick<ReturnType<typeof queryRendererElements>,
      "playlistSaveBtn" | "playlistTransferResult" | "playlistSaveCortinasInput" | "playlistImportBtn">,
    actions: {
      t: (key: string, params?: Record<string, string | number>) => string;
      setStatus: (message: string) => void;
      refreshViews: () => void;
      showPlaylist: () => Promise<void>;
    },
  ) => {
    elements.playlistSaveBtn?.addEventListener("click", async () => {
      if (!window.tanda || !elements.playlistTransferResult) {
        return;
      }
      elements.playlistTransferResult.textContent = actions.t("playlistExportRunning");
      const result = await window.tanda.exportPlaylistData(
        buildPlaylistExportManifest(elements.playlistSaveCortinasInput?.checked !== false),
      );
      if (result.cancelled) {
        elements.playlistTransferResult.textContent = actions.t("playlistTransferCancelled");
        return;
      }
      if (!result.ok) {
        elements.playlistTransferResult.textContent = actions.t("playlistExportFailed", {
          message: result.error ?? actions.t("statusUnknownError"),
        });
        return;
      }
      elements.playlistTransferResult.textContent = actions.t("playlistExportDone", { path: result.path });
    });

    elements.playlistImportBtn?.addEventListener("click", async () => {
      if (!window.tanda || !elements.playlistTransferResult) {
        return;
      }
      if (deps.playlistPlayback.status !== "idle") {
        actions.setStatus(actions.t("statusPlaylistImportDuringPlayback"));
        return;
      }
      elements.playlistTransferResult.textContent = actions.t("playlistImportRunning");
      const result = await window.tanda.importPlaylistData();
      if (result.cancelled) {
        elements.playlistTransferResult.textContent = actions.t("playlistTransferCancelled");
        return;
      }
      if (!result.ok || !result.state) {
        elements.playlistTransferResult.textContent = actions.t("playlistImportFailed", {
          message: result.error ?? actions.t("statusUnknownError"),
        });
        return;
      }
      resetPlaylistRuntimeStateForImport();
      const applied = await applyStoredPlaylistState(result.state);
      playlistSaveSnapshot = "";
      savePlaylistToStorage();
      actions.refreshViews();
      const warnings = [...(result.warnings ?? [])];
      if (applied.missingCount > 0) {
        warnings.push(actions.t("playlistImportMissingItems", { count: applied.missingCount }));
      }
      const formatLabel =
        result.format === "m3u" ? actions.t("playlistImportFormatM3u") : actions.t("playlistImportFormatJson");
      elements.playlistTransferResult.textContent = actions.t("playlistImportDone", {
        path: result.path,
        format: formatLabel,
        count: applied.resolvedCount,
        warnings: warnings.length,
      });
      if (warnings.length > 0) {
        elements.playlistTransferResult.textContent += `\n${warnings.join("\n")}`;
      }
      actions.setStatus(elements.playlistTransferResult.textContent);
      await actions.showPlaylist();
    });
  };

  return {
    normalizePlaylist,
    recomputePlaylistMismatches,
    savePlaylistToStorage,
    initializeTransferActions,
    loadPlaylistFromStorage,
  };
};
