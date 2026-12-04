import { computeTrackStartOffsetsMs } from "./playlist-timing.js";

export type TimelineEntry = {
  index: number;
  durationMs: number;
  trackDurationsMs: number[];
};

export const computeElapsedMsForEntry = (params: {
  offsetMs: number;
  trackDurationsMs: number[];
  trackIndex: number;
  gapBetweenTracksMs: number;
  progressMs: number;
}) => {
  const trackIndex = Math.max(
    0,
    Math.min(params.trackIndex, params.trackDurationsMs.length - 1),
  );
  const offsets = computeTrackStartOffsetsMs(params.trackDurationsMs, params.gapBetweenTracksMs);
  return params.offsetMs + (offsets[trackIndex] ?? 0) + Math.max(0, params.progressMs);
};

export const getMinutesOfDayFromMs = (ms: number) => {
  const date = new Date(ms);
  return date.getHours() * 60 + date.getMinutes();
};

export const shouldShowDisplayNextTanda = (
  playlistStatus: "idle" | "playing" | "paused",
) => playlistStatus === "playing";

type PlaylistLockContext = {
  liveMode: boolean;
  playbackStatus: "idle" | "playing" | "paused";
  playedThroughIndex: number;
  currentIndex: number;
};

export const isPlaylistIndexLockedDuringLive = (
  context: PlaylistLockContext,
  index: number,
) => {
  if (!context.liveMode || context.playbackStatus !== "playing") {
    return false;
  }
  if (index <= context.playedThroughIndex) {
    return true;
  }
  return index === context.currentIndex;
};

export const isPlaylistTandaSlotLockedDuringLive = (
  context: PlaylistLockContext & { currentTrackIndex: number },
  playlistIndex: number,
  slotIndex: number,
) => {
  if (!context.liveMode || context.playbackStatus !== "playing") {
    return false;
  }
  if (playlistIndex <= context.playedThroughIndex) {
    return true;
  }
  if (playlistIndex < context.currentIndex) {
    return true;
  }
  if (playlistIndex > context.currentIndex) {
    return false;
  }
  const currentTrackIndex = Math.max(-1, context.currentTrackIndex);
  return slotIndex <= currentTrackIndex;
};
