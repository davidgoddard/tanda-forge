export const clampLastTandaOffset = (value: number) => {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.min(4, Math.max(0, Math.trunc(value)));
};

export const resolveLastTandaRemainingCount = (offset: number) =>
  clampLastTandaOffset(offset) + 1;

export const decrementLastTandaRemainingCount = (remainingCount: number | null) => {
  if (remainingCount === null) {
    return null;
  }
  return Math.max(0, remainingCount - 1);
};

export const shouldContinueAfterEndCortina = (
  currentIndex: number,
  playlistLength: number,
  hasPlayableByIndex?: boolean[],
) => {
  if (!(playlistLength > currentIndex)) {
    return false;
  }
  if (!hasPlayableByIndex) {
    return true;
  }
  return hasPlayableByIndex
    .slice(Math.max(0, currentIndex))
    .some((isPlayable) => isPlayable);
};

export const shouldInsertCortinaBeforeTanda = (
  cortinasEnabled: boolean,
  currentIndex: number,
  currentTrackIndex: number,
  isResumeWithOffset: boolean,
  continuedFromEndCortina: boolean,
) =>
  cortinasEnabled &&
  currentTrackIndex === 0 &&
  currentIndex > 0 &&
  !isResumeWithOffset &&
  !continuedFromEndCortina;

export const shouldSkipLeadInCortinaForSelectedStart = (
  suppressLeadInCortinaForSelectedStart: boolean,
  isResume: boolean,
  currentIndex: number,
  currentTrackIndex: number,
  selectedStartIndex: number | null,
) =>
  suppressLeadInCortinaForSelectedStart &&
  isResume &&
  currentTrackIndex === 0 &&
  selectedStartIndex !== null &&
  currentIndex === selectedStartIndex;

export const shouldTreatClickStartAsIdle = (
  playbackStatus: "idle" | "paused" | "playing",
  isMainChannelActivelyPlaying: boolean,
) =>
  playbackStatus === "idle" ||
  (!isMainChannelActivelyPlaying && playbackStatus !== "playing");

export const shouldStartPlaylistFromClick = (
  appMode: "prep" | "live" | "edit",
  isMainChannelActivelyPlaying: boolean,
) => {
  if (appMode === "prep") {
    return true;
  }
  if (appMode === "live") {
    return !isMainChannelActivelyPlaying;
  }
  return false;
};

export const resolveClickStartTransitionFadeMs = (
  appMode: "prep" | "live" | "edit",
) => appMode === "prep" ? 750 : appMode === "edit" ? 2_000 : undefined;

export const shouldSkipClickStartGap = (
  appMode: "prep" | "live" | "edit",
  startsFromIdle: boolean,
) => startsFromIdle || appMode !== "live";

export const resolveTandaPlaylistDestination = (
  explicitTargetIndex: number | null,
  items: readonly unknown[],
) => {
  if (
    explicitTargetIndex !== null &&
    explicitTargetIndex >= 0 &&
    explicitTargetIndex < items.length
  ) {
    return explicitTargetIndex;
  }
  const emptyIndex = items.findIndex((item) => item === null);
  return emptyIndex >= 0 ? emptyIndex : items.length;
};

export const shouldPlayStandaloneTrackFromClick = (
  appMode: "prep" | "live" | "edit",
  isMainChannelActivelyPlaying: boolean,
) => appMode === "live" && !isMainChannelActivelyPlaying;

export const shouldEnablePlaylistStop = (
  playbackStatus: "idle" | "paused" | "playing",
  isMainChannelActivelyPlaying: boolean,
) => playbackStatus === "playing" || isMainChannelActivelyPlaying;

export const shouldEnablePlaylistStart = (
  playbackStatus: "idle" | "paused" | "playing",
  isMainChannelActivelyPlaying: boolean,
  hasItems: boolean,
  hasResume: boolean,
) => {
  if (playbackStatus === "playing" || isMainChannelActivelyPlaying) {
    return false;
  }
  if (playbackStatus === "paused") {
    return hasResume;
  }
  return hasItems;
};

export const shouldPreservePausedPerformanceResumeOnStop = (
  playbackStatus: "idle" | "paused" | "playing",
  hasResume: boolean,
  pausedForPerformanceStop: boolean,
  isMainChannelActivelyPlaying: boolean,
) =>
  playbackStatus === "paused" &&
  hasResume &&
  pausedForPerformanceStop &&
  isMainChannelActivelyPlaying;

export const shouldUseOverlapForGapMs = (gapMs: number) => gapMs < 0;

export const resolveOverlapFadeMs = (gapMs: number) =>
  shouldUseOverlapForGapMs(gapMs) ? Math.abs(gapMs) : 0;

export const resolveScheduledTransitionTimeSeconds = (
  playbackEndSeconds: number | null,
  playbackStartSeconds: number,
  gapMs: number,
) => {
  if (!playbackEndSeconds || gapMs >= 0) {
    return null;
  }
  return Math.max(playbackStartSeconds, playbackEndSeconds + gapMs / 1000);
};

export const shouldStopAfterMarkedLastTanda = (
  itemKind: "track" | "tanda",
  remainingTandas: number | null,
) => itemKind === "tanda" && remainingTandas !== null && remainingTandas <= 1;

export const shouldPauseAfterMarkedPerformanceStop = (
  itemKind: "track" | "tanda",
  markedForPerformanceStop: boolean,
) => itemKind === "tanda" && markedForPerformanceStop;

export const shouldRouteTToOpenPlaylistTanda = (params: {
  editorHostTab: "playlist-tab" | "tanda-designer-tab";
  activeRightTab: "playlist-tab" | "tanda-designer-tab";
  openTandaIndex: number | null;
  playlistLength: number;
  openItemKind: "track" | "tanda" | null;
}) =>
  params.editorHostTab === "playlist-tab" &&
  params.activeRightTab === "playlist-tab" &&
  params.openTandaIndex !== null &&
  params.openTandaIndex >= 0 &&
  params.openTandaIndex < params.playlistLength &&
  params.openItemKind === "tanda";

export const resolveContinuationIndexAfterEndCortina = (
  currentIndex: number,
  playedThroughIndex: number,
  hasPlayableByIndex: boolean[],
) => {
  const start = Math.max(0, playedThroughIndex + 1);
  for (let index = start; index < hasPlayableByIndex.length; index += 1) {
    if (hasPlayableByIndex[index]) {
      return index;
    }
  }
  return currentIndex;
};

export type PlaylistTrackSource =
  | { kind: "track"; trackId: string }
  | { kind: "tanda"; trackIds: string[] };

export const findPlaylistPositionForTrack = (
  items: PlaylistTrackSource[],
  wantedTrackId: string,
  equivalentTrackIds: ReadonlySet<string> = new Set([wantedTrackId]),
) => {
  if (!wantedTrackId) {
    return null;
  }
  for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
    const item = items[itemIndex];
    if (item.kind === "track") {
      if (equivalentTrackIds.has(item.trackId)) {
        return { itemIndex, trackIndex: 0 };
      }
      continue;
    }
    const trackIndex = item.trackIds.findIndex((trackId) => equivalentTrackIds.has(trackId));
    if (trackIndex >= 0) {
      return { itemIndex, trackIndex };
    }
  }
  return null;
};
