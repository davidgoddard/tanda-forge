import type { PlaylistPlaybackState,PlaylistResumeState,PlaybackState,OutputChannel } from "../playback-types.js";
import type { PlaylistItem,TandaDraft } from "../domain.js";
import { computeElapsedMsForEntry,getMinutesOfDayFromMs,type TimelineEntry } from "../../shared/playlist-live.js";
import { buildPlaylistTiming,computeCortinaDurationMs,computeTrackStartOffsetsMs } from "../../shared/playlist-timing.js";
import { type OutputMode } from "../../shared/state/renderer-ui-store.js";

type TrackRow = import("../../shared/types").TrackRow;

interface PlaylistTimelineControllerDependencies {
  readonly getTrimPaddingSeconds: () => number;
  readonly getGapBetweenTracks: () => number;
  readonly trackCache: Map<string, TrackRow>;
  readonly getCortinaDuration: () => number;
  readonly hasCortinasAt: (index: number) => boolean;
  readonly getCortinaRowTracks: (index: number) => TrackRow[];
  readonly playlistItems: (PlaylistItem | null)[];
  readonly resolvePlaylistTracks: (item: PlaylistItem | null) => TrackRow[];
  readonly getGapBeforeTanda: () => number;
  readonly getGapBeforeCortina: () => number;
  readonly appMode: OutputMode;
  readonly playlistPlayback: PlaylistPlaybackState;
  readonly playback: Record<OutputChannel, PlaybackState>;
  readonly cortinaPlaying: boolean;
  readonly cortinaActiveIndex: number | null;
  readonly cortinaActivePosition: number;
  readonly getPlaylistStartTimeMinutes: () => number;
}

export const createPlaylistTimelineController = (deps: PlaylistTimelineControllerDependencies) => {
  const getAdjustedTrimValues = (track: TrackRow | null) => {
    const paddingMs = deps.getTrimPaddingSeconds() * 1000;
    const startOffsetMs = Math.max(
      0,
      (track?.start_offset_ms ?? 0) - paddingMs,
    );
    const endTrimMs = Math.max(0, (track?.end_trim_ms ?? 0) - paddingMs);
    return { startOffsetMs, endTrimMs };
  };

  const getEffectiveTrackDurationMs = (track: TrackRow | null) => {
    if (!track) {
      return 0;
    }
    const { startOffsetMs, endTrimMs } = getAdjustedTrimValues(track);
    return computeCortinaDurationMs(track.duration_ms, startOffsetMs, endTrimMs, null);
  };

  const getScheduledTrackSequenceDurationMs = (durations: number[]) =>
    (computeTrackStartOffsetsMs(durations, deps.getGapBetweenTracks() * 1000)[durations.length - 1] ?? 0) +
    (durations[durations.length - 1] ?? 0);

  const getTandaDurationMs = (tanda: TandaDraft) => {
    const tracks = tanda.trackSlots.map((trackId) =>
      trackId ? deps.trackCache.get(trackId) ?? null : null,
    );
    const durationMs = getScheduledTrackSequenceDurationMs(
      tracks.filter(Boolean).map(getEffectiveTrackDurationMs),
    );
    if (durationMs > 0) {
      return durationMs;
    }
    const fallback =
      typeof tanda.totalDurationMs === "number" && Number.isFinite(tanda.totalDurationMs)
        ? Math.max(0, tanda.totalDurationMs)
        : 0;
    return fallback;
  };

  const buildPlaylistTimeline = () => {
    const configuredCortinaMs = deps.getCortinaDuration() * 1000 || 20_000;
    const estimateCortinas = (index: number, playFinalToEnd = false) => {
      if (!deps.hasCortinasAt(index)) return [];
      const tracks = deps.getCortinaRowTracks(index);
      if (!tracks.length) return [configuredCortinaMs];
      return tracks.map((track, position) => {
        const { startOffsetMs, endTrimMs } = getAdjustedTrimValues(track);
        const cutoff = playFinalToEnd && position === tracks.length - 1
          ? null
          : configuredCortinaMs;
        return track.duration_ms > 0
          ? computeCortinaDurationMs(track.duration_ms, startOffsetMs, endTrimMs, cutoff)
          : configuredCortinaMs;
      });
    };
    const entries: (TimelineEntry & { lastTrackDurationMs: number; cortinaDurationsMs: number[] })[] = [];
    deps.playlistItems.forEach((item, index) => {
      const tracks = deps.resolvePlaylistTracks(item);
      if (tracks.length === 0) return;
      const trackDurationsMs = tracks.map((track) => getEffectiveTrackDurationMs(track));
      entries.push({
        index,
        durationMs: getScheduledTrackSequenceDurationMs(trackDurationsMs),
        trackDurationsMs,
        lastTrackDurationMs: trackDurationsMs[trackDurationsMs.length - 1] ?? 0,
        cortinaDurationsMs: estimateCortinas(index),
      });
    });
    const timing = buildPlaylistTiming(entries, {
      gapBetweenTracksMs: deps.getGapBetweenTracks() * 1000,
      gapBeforeTandaMs: deps.getGapBeforeTanda() * 1000,
      gapBeforeCortinaMs: deps.getGapBeforeCortina() * 1000,
      closingIndex: deps.playlistItems.length,
      closingDurationsMs: estimateCortinas(deps.playlistItems.length, true),
      leadingCortinaDurationsMs: estimateCortinas(0),
    });
    const indexToOffset = new Map<number, number>();
    timing.offsets.forEach((offset, idx) => {
      indexToOffset.set(entries[idx].index, offset);
    });
    return { entries, ...timing, indexToOffset };
  };

  const computeLiveBaseStartMs = (
    timeline: ReturnType<typeof buildPlaylistTimeline>,
    resumeState: PlaylistResumeState | null,
  ) => {
    if (deps.appMode !== "live" || deps.playlistPlayback.status !== "playing") {
      return null;
    }
    if (timeline.entries.length === 0) {
      return null;
    }
    let elapsedMs = 0;
    if (resumeState) {
      const entryIndex = timeline.entries.findIndex(
        (entry) => entry.index === resumeState.itemIndex,
      );
      const entry = entryIndex >= 0 ? timeline.entries[entryIndex] : null;
      const offsetMs =
        entryIndex >= 0 ? timeline.offsets[entryIndex] ?? 0 : 0;
      if (entry) {
        const track = deps.resolvePlaylistTracks(deps.playlistItems[resumeState.itemIndex] ?? null)[resumeState.trackIndex] ?? null;
        elapsedMs = computeElapsedMsForEntry({
          offsetMs,
          trackDurationsMs: entry.trackDurationsMs,
          trackIndex: resumeState.trackIndex,
          gapBetweenTracksMs: deps.getGapBetweenTracks() * 1000,
          progressMs: (resumeState.resumeTime ?? 0) * 1000 - getAdjustedTrimValues(track).startOffsetMs,
        });
      }
    }
    return Date.now() - elapsedMs;
  };

  const getLiveBaseStartMs = (
    timeline: ReturnType<typeof buildPlaylistTimeline>,
  ) => {
    if (deps.appMode !== "live" || deps.playlistPlayback.status !== "playing") {
      return null;
    }
    const elapsedMs = getLiveElapsedMs(timeline);
    if (elapsedMs !== null) {
      const recalibrated = Date.now() - elapsedMs;
      deps.playlistPlayback.liveBaseStartMs = recalibrated;
      return recalibrated;
    }
    if (deps.playlistPlayback.liveBaseStartMs) {
      return deps.playlistPlayback.liveBaseStartMs;
    }
    return null;
  };

  const getLiveElapsedMs = (timeline: ReturnType<typeof buildPlaylistTimeline>) => {
    const { active, track } = deps.playback.main;
    if (!active || !track || active.paused || active.ended) return null;
    const progressMs = Math.max(0, active.currentTime * 1000 - getAdjustedTrimValues(track).startOffsetMs);
    if (deps.cortinaPlaying && deps.cortinaActiveIndex !== null) {
      const offset = timeline.cortinaOffsets.get(deps.cortinaActiveIndex)?.[deps.cortinaActivePosition];
      return deps.playback.main.isCortinaPlayback && offset !== undefined &&
        deps.getCortinaRowTracks(deps.cortinaActiveIndex)[deps.cortinaActivePosition]?.id === track.id
        ? offset + progressMs
        : null;
    }
    if (deps.playback.main.isCortinaPlayback || track.id !== deps.playlistPlayback.activeTrackId) return null;
    const entry = timeline.entries.find(({ index }) => index === deps.playlistPlayback.currentIndex);
    if (!entry) return null;
    return computeElapsedMsForEntry({
      offsetMs: timeline.indexToOffset.get(entry.index) ?? 0,
      trackDurationsMs: entry.trackDurationsMs,
      trackIndex: deps.playlistPlayback.currentTrackIndex,
      gapBetweenTracksMs: deps.getGapBetweenTracks() * 1000,
      progressMs,
    });
  };

  const getPlaylistScheduledTimes = (timeline: ReturnType<typeof buildPlaylistTimeline>) => {
    const baseStartMs = getLiveBaseStartMs(timeline);
    const startMinutes = deps.getPlaylistStartTimeMinutes();
    const nowMs = Date.now();
    const toMinutes = (offsetMs: number) => {
      if (baseStartMs === null) return startMinutes + Math.ceil(offsetMs / 60000);
      const eventMs = baseStartMs + offsetMs;
      return getMinutesOfDayFromMs(eventMs + (eventMs > nowMs ? 59_999 : 0));
    };
    return {
      startTimes: new Map([...timeline.indexToOffset].map(([index, offset]) => [index, toMinutes(offset)])),
      cortinaStartTimes: new Map([...timeline.cortinaOffsets].map(([index, offsets]) => [
        index, offsets.map(toMinutes),
      ])),
    };
  };

  return {
    getAdjustedTrimValues,
    getEffectiveTrackDurationMs,
    getPlaylistScheduledTimes,
    buildPlaylistTimeline,
    getTandaDurationMs,
    computeLiveBaseStartMs,
    getLiveBaseStartMs,
  };
};
