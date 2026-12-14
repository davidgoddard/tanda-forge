import type { PlaylistPlaybackState,PlaylistResumeState,PlaybackState,OutputChannel,CortinaDisplayPhase } from "../playback-types.js";
import type { PlaylistItem,TandaDraft } from "../domain.js";
import { type TimelineEntry } from "../../shared/playlist-live.js";
import { computeTrimmedEnd } from "../../shared/audio-trim.js";
import { decrementLastTandaRemainingCount,resolveContinuationIndexAfterEndCortina,resolveOverlapFadeMs,resolveScheduledTransitionTimeSeconds,shouldPauseAfterMarkedPerformanceStop,shouldContinueAfterEndCortina,shouldInsertCortinaBeforeTanda,shouldSkipLeadInCortinaForSelectedStart,shouldStopAfterMarkedLastTanda,shouldUseOverlapForGapMs } from "../../shared/playlist-flow.js";
import { resetPlaylistToggleState } from "../modules/playlist-view.js";
import { type OutputMode } from "../state/renderer-ui-store.js";

type TrackRow = import("../../shared/types").TrackRow;

type PlayOptions = {
  allowToggle?: boolean;
  startAtSeconds?: number;
  maxDurationSeconds?: number;
  isCortinaPlayback?: boolean;
  autoStopFadeMs?: number;
  fromPlaylist?: boolean;
  transitionFadeMs?: number;
};

interface PlaylistPlaybackSequenceDependencies {
  readonly playlistPlayback: PlaylistPlaybackState;
  readonly getGapBeforeCortina: () => number;
  readonly getGapBeforeTanda: () => number;
  readonly cortinaControls: HTMLDivElement | null;
  readonly cortinaPlayBtn: HTMLButtonElement | null;
  cortinaAllowFull: boolean;
  readonly cortinaStopBtn: HTMLButtonElement | null;
  readonly cortinaOverrideByIndex: Map<number, TrackRow[]>;
  lastCortinaId: string | null;
  readonly cortinaPlannedByIndex: Map<number, TrackRow>;
  cortinaOverrideTrack: TrackRow | null;
  readonly cortinaQueue: TrackRow[];
  readonly resetCortinaQueue: () => Promise<void>;
  cortinaStopRequested: boolean;
  cortinaStopPromise: Promise<void> | null;
  readonly playback: Record<OutputChannel, PlaybackState>;
  readonly getCortinaFadeSeconds: () => number;
  readonly manualCortinaFadeEnds: WeakMap<HTMLAudioElement, number>;
  readonly fadeOutAudio: (audio: HTMLAudioElement, durationMs: number, shouldCancel?: () => boolean, isCortina?: boolean) => Promise<boolean>;
  readonly activeAudioFades: WeakMap<HTMLAudioElement, symbol>;
  readonly isCortinaEnabled: () => boolean;
  readonly getCortinaSet: () => string;
  cortinaDisplayPhase: CortinaDisplayPhase;
  cortinaPlaying: boolean;
  cortinaAutoStopRevision: number;
  cortinaActiveIndex: number | null;
  readonly getCortinaDuration: () => number;
  readonly renderPlaylist: () => void;
  readonly playOnChannel: (channel: OutputChannel, filePath: string, trackId: string, track: TrackRow | null, gainDb: number | null | undefined, options?: PlayOptions | undefined) => Promise<boolean>;
  readonly getAdjustedTrimValues: (track: TrackRow | null) => { startOffsetMs: number; endTrimMs: number; };
  cortinaActivePosition: number;
  readonly getCortinaRowTracks: (index: number) => TrackRow[];
  holdCortinaDisplayWhenIdle: boolean;
  readonly hasCortinasAt: (index: number) => boolean;
  isPausedForPerformanceStop: boolean;
  holdPerformanceStopDisplayBlankWhenIdle: boolean;
  readonly PLAYLIST_PERFORMANCE_STOP_KEY: string;
  readonly playlistPerformanceStopToggle: HTMLInputElement | null;
  readonly syncMarkedLastTandaRemainingCount: () => void;
  readonly isCurrentTandaMarkedLast: () => boolean;
  markedLastTandaRemainingCount: number | null;
  isMarkedLastFinalCortinaActive: boolean;
  isPerformanceStopFinalCortinaActive: boolean;
  lastPausedPerformanceStopCortinaLabel: string | null;
  readonly computeLiveBaseStartMs: (timeline: { indexToOffset: Map<number, number>; offsets: number[]; cortinaOffsets: Map<number, number[]>; totalMs: number; entries: (TimelineEntry & { lastTrackDurationMs: number; cortinaDurationsMs: number[]; })[]; }, resumeState: PlaylistResumeState | null) => number | null;
  readonly buildPlaylistTimeline: () => { indexToOffset: Map<number, number>; offsets: number[]; cortinaOffsets: Map<number, number[]>; totalMs: number; entries: (TimelineEntry & { lastTrackDurationMs: number; cortinaDurationsMs: number[]; })[]; };
  confirmedLiveTandaEditIndex: number | null;
  readonly playlistItems: (PlaylistItem | null)[];
  readonly resolvePlaylistTracks: (item: PlaylistItem | null) => TrackRow[];
  readonly getGapBetweenTracks: () => number;
  readonly liveTandaEdit: { original: TandaDraft; startedThrough: number; } | null;
  readonly getMarkedLastTandaRemainingCount: () => number | null;
  readonly resolveMarkedLastCortinaIndex: (nextIndex: number) => number;
  readonly isCurrentTandaMarkedPerformanceStop: () => boolean;
  readonly appMode: OutputMode;
  readonly incrementTrackPlayCount: (trackId: string) => void;
  readonly incrementTandaPlayCount: (tandaId: string) => void;
  readonly savePlayCounts: () => void;
  readonly resolveFirstPlayablePlaylistPosition: (startIndex: number) => { itemIndex: number; trackIndex: number; trackId: string; } | null;
  performanceMarkerIndex: number | null;
  readonly resolveNowPlayingTrackLabel: (track?: TrackRow) => string;
}

export const createPlaylistPlaybackSequence = (deps: PlaylistPlaybackSequenceDependencies) => {
  const isPlaylistRunActive = (runId: number) =>
    deps.playlistPlayback.runId === runId && deps.playlistPlayback.status === "playing";

  const waitForGap = (ms: number, runId: number) =>
    new Promise<boolean>((resolve) => {
      if (ms <= 0) {
        resolve(true);
        return;
      }
      const deadline = performance.now() + ms;
      const tick = () => {
        if (!isPlaylistRunActive(runId)) {
          resolve(false);
          return;
        }
        const remaining = deadline - performance.now();
        if (remaining <= 0) {
          resolve(true);
          return;
        }
        window.setTimeout(tick, Math.min(50, Math.max(10, remaining)));
      };
      tick();
    });

  const resolvePlaybackEndSeconds = (params: {
    durationMs: number;
    startAtSeconds: number;
    endTrimMs: number;
    maxDurationSeconds?: number | null;
  }) => {
    const durationSeconds = Math.max(0, params.durationMs) / 1000;
    const startAtSeconds = Math.max(0, params.startAtSeconds);
    const endTrimSeconds = Math.max(0, params.endTrimMs) / 1000;
    const trimmedEndSeconds = computeTrimmedEnd(
      durationSeconds,
      startAtSeconds,
      endTrimSeconds,
    );
    const maxDurationSeconds =
      Number.isFinite(params.maxDurationSeconds) && (params.maxDurationSeconds ?? 0) > startAtSeconds
        ? Math.max(0, params.maxDurationSeconds ?? 0)
        : null;
    if (trimmedEndSeconds === null) {
      return maxDurationSeconds;
    }
    if (maxDurationSeconds === null) {
      return trimmedEndSeconds;
    }
    return Math.min(trimmedEndSeconds, maxDurationSeconds);
  };

  const waitForPlaybackThreshold = (
    audio: HTMLAudioElement,
    runId: number,
    reachedThreshold: () => boolean,
  ) =>
    new Promise<boolean>((resolve) => {
      const tick = () => {
        if (!isPlaylistRunActive(runId)) {
          resolve(false);
          return;
        }
        if (audio.paused || audio.ended || reachedThreshold()) {
          resolve(true);
          return;
        }
        window.setTimeout(tick, 40);
      };
      tick();
    });

  const waitBeforeCortina = (runId: number) =>
    waitForGap(deps.getGapBeforeCortina() * 1000, runId);

  const waitBeforeTanda = (runId: number) =>
    waitForGap(deps.getGapBeforeTanda() * 1000, runId);

  const waitForAudioEnd = (audio: HTMLAudioElement, runId: number) =>
    new Promise<boolean>((resolve) => {
      if (audio.paused || audio.ended) {
        resolve(true);
        return;
      }
      const handleEnd = () => {
        cleanup();
        resolve(true);
      };
      const interval = window.setInterval(() => {
        if (!isPlaylistRunActive(runId)) {
          cleanup();
          resolve(false);
        }
      }, 200);
      const cleanup = () => {
        audio.removeEventListener("ended", handleEnd);
        window.clearInterval(interval);
      };
      audio.addEventListener("ended", handleEnd);
    });

  const setCortinaControlsVisible = (visible: boolean) => {
    if (!deps.cortinaControls) {
      return;
    }
    deps.cortinaControls.classList.toggle("visible", visible);
    if (deps.cortinaPlayBtn) {
      deps.cortinaPlayBtn.disabled = !visible || deps.cortinaAllowFull;
      deps.cortinaPlayBtn.setAttribute("aria-disabled", deps.cortinaPlayBtn.disabled ? "true" : "false");
    }
    if (deps.cortinaStopBtn) {
      deps.cortinaStopBtn.disabled = !visible;
      deps.cortinaStopBtn.setAttribute("aria-disabled", deps.cortinaStopBtn.disabled ? "true" : "false");
    }
  };

  const pickNextCortina = async (targetIndex: number) => {
    const overrideForIndex = deps.cortinaOverrideByIndex.get(targetIndex);
    if (overrideForIndex) {
      deps.lastCortinaId = overrideForIndex[0]?.id ?? null;
      return overrideForIndex[0] ?? null;
    }
    const planned = deps.cortinaPlannedByIndex.get(targetIndex);
    if (planned) {
      deps.lastCortinaId = planned.id;
      return planned;
    }
    if (deps.cortinaOverrideTrack) {
      const override = deps.cortinaOverrideTrack;
      deps.cortinaOverrideTrack = null;
      deps.lastCortinaId = override.id;
      return override;
    }
    if (deps.cortinaQueue.length === 0) {
      await deps.resetCortinaQueue();
    }
    if (deps.cortinaQueue.length === 0) {
      return null;
    }
    const next = deps.cortinaQueue.shift() ?? null;
    if (next && deps.lastCortinaId && deps.cortinaQueue.length === 0 && next.id === deps.lastCortinaId) {
      await deps.resetCortinaQueue();
    }
    if (next) {
      deps.lastCortinaId = next.id;
    }
    return next;
  };

  const waitForCortina = async (
    audio: HTMLAudioElement,
    runId: number,
    durationMs: number,
    fadeMs: number,
  ) =>
    new Promise<boolean>((resolve) => {
      const cutoffMs =
        Number.isFinite(durationMs) && durationMs > 0
          ? durationMs + Math.max(0, fadeMs) + 250
          : 20_000;
      const start = Date.now();
      const interval = window.setInterval(() => {
        if (!isPlaylistRunActive(runId)) {
          window.clearInterval(interval);
          resolve(false);
          return;
        }
        if (audio.paused || audio.ended) {
          window.clearInterval(interval);
          resolve(true);
          return;
        }
        if (deps.cortinaStopRequested) {
          window.clearInterval(interval);
          resolve(true);
          return;
        }
        if (deps.cortinaAllowFull) {
          if (audio.ended) {
            window.clearInterval(interval);
            resolve(true);
          }
          return;
        }
        if (Date.now() - start >= cutoffMs) {
          window.clearInterval(interval);
          resolve(true);
        }
      }, 200);
    });

  const requestImmediateCortinaStop = () => {
    if (deps.cortinaStopPromise) {
      return deps.cortinaStopPromise;
    }
    const activeAudio = deps.playback.main.active;
    if (!activeAudio || activeAudio.paused || activeAudio.ended) {
      deps.cortinaStopPromise = Promise.resolve();
      return deps.cortinaStopPromise;
    }
    const activeCompanion = deps.playback.main.compressedActive;
    const fadeMs = Math.max(0, deps.getCortinaFadeSeconds() * 1000);
    deps.manualCortinaFadeEnds.set(activeAudio, performance.now() + fadeMs);
    const stopPromise = (async () => {
      if (fadeMs > 0) {
        const [completed] = await Promise.all([
          deps.fadeOutAudio(activeAudio, fadeMs),
          activeCompanion && !activeCompanion.paused
            ? deps.fadeOutAudio(activeCompanion, fadeMs)
            : Promise.resolve(),
        ]);
        // The playlist crossfade may take over the outgoing audio.
        if (!completed) return;
      } else {
        deps.activeAudioFades.delete(activeAudio);
      }
      activeAudio.pause();
    })().finally(() => {
      if (deps.cortinaStopPromise === stopPromise) deps.cortinaStopPromise = null;
    });
    deps.cortinaStopPromise = stopPromise;
    return stopPromise;
  };

  const playSingleCortina = async (
    runId: number,
    targetIndex: number,
    options?: {
      transitionFadeMs?: number;
      allowOverlapIntoNextTanda?: boolean;
      playToEnd?: boolean;
      track?: TrackRow;
    },
  ): Promise<{
    ok: boolean;
    overlappedIntoNext: boolean;
    overlapFadeMs: number | null;
    track: TrackRow | null;
  }> => {
    if (!deps.isCortinaEnabled()) {
      return { ok: true, overlappedIntoNext: false, overlapFadeMs: null, track: null };
    }
    const setName = deps.getCortinaSet();
    if (!setName) {
      return { ok: true, overlappedIntoNext: false, overlapFadeMs: null, track: null };
    }
    const track = options?.track ?? await pickNextCortina(targetIndex);
    if (!track) {
      deps.cortinaDisplayPhase = "none";
      return { ok: true, overlappedIntoNext: false, overlapFadeMs: null, track: null };
    }
    deps.cortinaDisplayPhase = "playing";
    deps.cortinaPlaying = true;
    deps.cortinaAllowFull = options?.playToEnd ?? false;
    deps.cortinaStopRequested = false;
    deps.cortinaStopPromise = null;
    deps.cortinaAutoStopRevision += 1;
    deps.cortinaActiveIndex = targetIndex;
    const configuredDurationMs = deps.getCortinaDuration() * 1000;
    const effectiveDurationMs =
      Number.isFinite(configuredDurationMs) && configuredDurationMs > 0
        ? configuredDurationMs
        : 20_000;
    const autoStopFadeMs = Math.max(0, deps.getCortinaFadeSeconds() * 1000);
    setCortinaControlsVisible(true);
    deps.renderPlaylist();
    const started = await deps.playOnChannel(
      "main",
      track.full_path,
      track.id,
      track,
      track.gain_db ?? null,
      {
        allowToggle: false,
        isCortinaPlayback: true,
        maxDurationSeconds: options?.playToEnd ? undefined : effectiveDurationMs / 1000,
        autoStopFadeMs: options?.playToEnd ? 0 : autoStopFadeMs,
        fromPlaylist: true,
        transitionFadeMs: options?.transitionFadeMs,
      },
    );
    if (!started) {
      deps.cortinaDisplayPhase = "none";
      deps.cortinaPlaying = false;
      deps.cortinaActiveIndex = null;
      setCortinaControlsVisible(false);
      deps.renderPlaylist();
      return { ok: false, overlappedIntoNext: false, overlapFadeMs: null, track };
    }
    // Re-render after playback starts so the active cortina row reflects the
    // actual track now playing instead of any previously active main track.
    deps.renderPlaylist();
    const activeAudio = deps.playback.main.active;
    if (!activeAudio) {
      deps.cortinaDisplayPhase = "none";
      deps.cortinaPlaying = false;
      deps.cortinaActiveIndex = null;
      setCortinaControlsVisible(false);
      deps.renderPlaylist();
      return { ok: false, overlappedIntoNext: false, overlapFadeMs: null, track };
    }
    if (options?.allowOverlapIntoNextTanda && !options.playToEnd) {
      const gapBeforeTandaMs = deps.getGapBeforeTanda() * 1000;
      const { startOffsetMs, endTrimMs } = deps.getAdjustedTrimValues(track);
      const startAtSeconds = startOffsetMs / 1000;
      const playbackEndSeconds = resolvePlaybackEndSeconds({
        durationMs: track.duration_ms,
        startAtSeconds,
        endTrimMs,
        maxDurationSeconds: effectiveDurationMs / 1000,
      });
      const transitionTimeSeconds = resolveScheduledTransitionTimeSeconds(
        playbackEndSeconds,
        startAtSeconds,
        gapBeforeTandaMs,
      );
      if (transitionTimeSeconds !== null) {
        const overlapMs = resolveOverlapFadeMs(gapBeforeTandaMs);
        const remainingManualFadeMs = () =>
          (deps.manualCortinaFadeEnds.get(activeAudio) ?? 0) - performance.now();
        const thresholdReached = await waitForPlaybackThreshold(
          activeAudio,
          runId,
          () => deps.cortinaStopRequested
            ? remainingManualFadeMs() <= overlapMs
            : !deps.cortinaAllowFull && activeAudio.currentTime >= transitionTimeSeconds,
        );
        if (!thresholdReached) {
          return { ok: false, overlappedIntoNext: false, overlapFadeMs: null, track };
        }
        const fadeMs = deps.cortinaStopRequested
          ? Math.min(overlapMs, remainingManualFadeMs())
          : deps.cortinaAllowFull ? 0 : overlapMs;
        if (fadeMs > 0 && !activeAudio.paused && !activeAudio.ended
          && deps.cortinaActivePosition === deps.getCortinaRowTracks(targetIndex).length - 1) {
          deps.cortinaDisplayPhase = "none";
          deps.holdCortinaDisplayWhenIdle = false;
          deps.cortinaPlaying = false;
          deps.cortinaActiveIndex = null;
          setCortinaControlsVisible(false);
          deps.renderPlaylist();
          return {
            ok: true,
            overlappedIntoNext: true,
            overlapFadeMs: fadeMs,
            track,
          };
        }
      }
    }
    if (!await waitForCortina(activeAudio, runId, effectiveDurationMs, autoStopFadeMs)) {
      return { ok: false, overlappedIntoNext: false, overlapFadeMs: null, track };
    }
    const activeCompanion = deps.playback.main.compressedActive;
    if (!deps.cortinaAllowFull || deps.cortinaStopRequested) {
      if (activeAudio.paused || activeAudio.ended) {
        deps.cortinaDisplayPhase = "after";
        deps.cortinaPlaying = false;
        deps.cortinaActiveIndex = null;
        setCortinaControlsVisible(false);
        deps.renderPlaylist();
        return { ok: true, overlappedIntoNext: false, overlapFadeMs: null, track };
      }
      if (deps.cortinaStopRequested) {
        if (deps.cortinaStopPromise) {
          await deps.cortinaStopPromise;
        } else {
          await requestImmediateCortinaStop();
        }
      } else {
        const settled = await waitForGap(Math.max(300, autoStopFadeMs + 250), runId);
        if (!settled) {
          return { ok: false, overlappedIntoNext: false, overlapFadeMs: null, track };
        }
        if (deps.cortinaStopRequested) {
          if (deps.cortinaStopPromise) {
            await deps.cortinaStopPromise;
          } else {
            await requestImmediateCortinaStop();
          }
        } else if (deps.cortinaAllowFull) {
          await waitForAudioEnd(activeAudio, runId);
        } else if (!activeAudio.paused && !activeAudio.ended) {
          const fadeMs = Math.max(400, deps.getCortinaFadeSeconds() * 1000);
          await Promise.all([
            deps.fadeOutAudio(activeAudio, fadeMs),
            activeCompanion && !activeCompanion.paused
              ? deps.fadeOutAudio(activeCompanion, fadeMs)
              : Promise.resolve(),
          ]);
          activeAudio.pause();
        }
      }
    } else {
      await waitForAudioEnd(activeAudio, runId);
    }
    deps.cortinaDisplayPhase = "after";
    deps.cortinaPlaying = false;
    deps.cortinaActiveIndex = null;
    setCortinaControlsVisible(false);
    deps.renderPlaylist();
    return { ok: true, overlappedIntoNext: false, overlapFadeMs: null, track };
  };

  const playCortina = async (
    runId: number,
    targetIndex: number,
    options?: { transitionFadeMs?: number; allowOverlapIntoNextTanda?: boolean; playToEnd?: boolean },
  ): ReturnType<typeof playSingleCortina> => {
    let result: Awaited<ReturnType<typeof playSingleCortina>> = {
      ok: true, overlappedIntoNext: false, overlapFadeMs: null, track: null,
    };
    if (!deps.hasCortinasAt(targetIndex)) return result;
    if (!deps.getCortinaRowTracks(targetIndex).length) {
      const track = await pickNextCortina(targetIndex);
      if (!track) return result;
      deps.cortinaPlannedByIndex.set(targetIndex, track);
    }
    for (let position = 0; position < deps.getCortinaRowTracks(targetIndex).length; position += 1) {
      if (!isPlaylistRunActive(runId)) return { ...result, ok: false };
      deps.cortinaActivePosition = position;
      result = await playSingleCortina(runId, targetIndex, {
        track: deps.getCortinaRowTracks(targetIndex)[position],
        playToEnd: options?.playToEnd && position === deps.getCortinaRowTracks(targetIndex).length - 1,
        transitionFadeMs: position === 0 ? options?.transitionFadeMs : undefined,
        allowOverlapIntoNextTanda: options?.allowOverlapIntoNextTanda
          && position === deps.getCortinaRowTracks(targetIndex).length - 1,
      });
      if (!result.ok || !isPlaylistRunActive(runId)) return { ...result, ok: false };
    }
    return result;
  };

  const runPlaylistPlayback = async (
    resume: boolean,
    options?: {
      skipInitialCortinaGap?: boolean;
      startFromIdle?: boolean;
      suppressLeadInCortinaForSelectedStart?: boolean;
      selectedStartTransitionFadeMs?: number;
    },
  ) => {
    if (deps.isPausedForPerformanceStop || deps.holdPerformanceStopDisplayBlankWhenIdle) {
      resetPlaylistToggleState(localStorage, deps.PLAYLIST_PERFORMANCE_STOP_KEY);
      if (deps.playlistPerformanceStopToggle) deps.playlistPerformanceStopToggle.checked = false;
    }
    deps.playlistPlayback.runId += 1;
    const runId = deps.playlistPlayback.runId;
    const resumeState = resume ? deps.playlistPlayback.resume : null;
    deps.playlistPlayback.resume = null;
    if (!resume) {
      deps.playlistPlayback.currentIndex = 0;
      deps.playlistPlayback.currentTrackIndex = 0;
      deps.playlistPlayback.playedThroughIndex = -1;
      deps.playlistPlayback.resume = null;
      deps.syncMarkedLastTandaRemainingCount();
    } else if (resumeState) {
      deps.playlistPlayback.currentIndex = resumeState.itemIndex;
      deps.playlistPlayback.currentTrackIndex = resumeState.trackIndex;
      if (!deps.isCurrentTandaMarkedLast()) {
        deps.markedLastTandaRemainingCount = null;
      } else if (deps.markedLastTandaRemainingCount === null) {
        deps.syncMarkedLastTandaRemainingCount();
      }
    }
    deps.playlistPlayback.status = "playing";
    deps.isMarkedLastFinalCortinaActive = false;
    deps.isPerformanceStopFinalCortinaActive = false;
    deps.isPausedForPerformanceStop = false;
    deps.lastPausedPerformanceStopCortinaLabel = null;
    deps.holdPerformanceStopDisplayBlankWhenIdle = false;
    deps.playlistPlayback.activeTrackId = null;
    deps.playlistPlayback.activeTandaId = null;
    deps.playlistPlayback.liveBaseStartMs = deps.computeLiveBaseStartMs(
      deps.buildPlaylistTimeline(),
      resumeState,
    );
    let runCompleted = false;
    const finalizeRunAsIdle = () => {
      deps.playlistPlayback.status = "idle";
      deps.confirmedLiveTandaEditIndex = null;
      deps.cortinaDisplayPhase = "none";
      deps.playlistPlayback.activeTrackId = null;
      deps.playlistPlayback.activeTandaId = null;
      deps.playlistPlayback.resume = null;
      deps.playlistPlayback.liveBaseStartMs = null;
      deps.isPerformanceStopFinalCortinaActive = false;
      deps.isPausedForPerformanceStop = false;
      deps.lastPausedPerformanceStopCortinaLabel = null;
      deps.holdPerformanceStopDisplayBlankWhenIdle = false;
      deps.renderPlaylist();
      runCompleted = true;
    };
    deps.renderPlaylist();
    let skipInitialGapPending = options?.skipInitialCortinaGap ?? false;
    const startFromIdle = options?.startFromIdle ?? false;
    const suppressLeadInCortinaForSelectedStart =
      options?.suppressLeadInCortinaForSelectedStart ?? false;
    const selectedStartIndex = resumeState?.itemIndex ?? null;
    let selectedStartTransitionFadeMs = options?.selectedStartTransitionFadeMs;
    let continuedFromEndCortina = false;
    let leadInCortinaPlayed = false;
    let continuedFromGapOverlap = false;
    let pendingTransitionFadeMs: number | null = null;
    try {
      const hasPlayableItems = deps.playlistItems.some((item) => {
        if (!item) {
          return false;
        }
        return deps.resolvePlaylistTracks(item).length > 0;
      });
      if (!resume && hasPlayableItems && deps.hasCortinasAt(deps.playlistPlayback.currentIndex)) {
        deps.isMarkedLastFinalCortinaActive = false;
        deps.cortinaDisplayPhase = "about";
        const cortinaResult = await playCortina(runId, deps.playlistPlayback.currentIndex, {
          allowOverlapIntoNextTanda: true,
        });
        if (!cortinaResult.ok) {
          return;
        }
        if (cortinaResult.overlappedIntoNext) {
          continuedFromGapOverlap = true;
          pendingTransitionFadeMs = cortinaResult.overlapFadeMs;
        } else {
          deps.cortinaDisplayPhase = "after";
          const postOk = await waitBeforeTanda(runId);
          if (!postOk) {
            return;
          }
          deps.cortinaDisplayPhase = "none";
        }
      }
      if (
        resume &&
        startFromIdle &&
        deps.hasCortinasAt(deps.playlistPlayback.currentIndex) &&
        !suppressLeadInCortinaForSelectedStart
      ) {
        const item = deps.playlistItems[deps.playlistPlayback.currentIndex];
        if (
          item?.kind === "tanda" &&
          deps.playlistPlayback.currentTrackIndex === 0 &&
          !resumeState?.resumeTime
        ) {
          if (skipInitialGapPending) {
            skipInitialGapPending = false;
          } else {
            deps.isMarkedLastFinalCortinaActive = false;
            deps.cortinaDisplayPhase = "about";
            const gapOk = await waitBeforeCortina(runId);
            if (!gapOk) {
              return;
            }
          }
          const cortinaResult = await playCortina(runId, deps.playlistPlayback.currentIndex, {
            allowOverlapIntoNextTanda: true,
          });
          if (!cortinaResult.ok) {
            return;
          }
          if (cortinaResult.overlappedIntoNext) {
            continuedFromGapOverlap = true;
            pendingTransitionFadeMs = cortinaResult.overlapFadeMs;
          } else {
            deps.cortinaDisplayPhase = "after";
            const postOk = await waitBeforeTanda(runId);
            if (!postOk) {
              return;
            }
            deps.cortinaDisplayPhase = "none";
            deps.holdCortinaDisplayWhenIdle = false;
          }
          leadInCortinaPlayed = true;
        }
      }

      let playedAny = false;
      while (isPlaylistRunActive(runId)) {
      if (deps.playlistPlayback.currentIndex >= deps.playlistItems.length) {
        if (playedAny && deps.hasCortinasAt(deps.playlistPlayback.currentIndex)) {
          // The physical end also closes a marked-last session, even when fewer
          // tandas remain in the playlist than the configured countdown.
          deps.isMarkedLastFinalCortinaActive = deps.isCurrentTandaMarkedLast();
          deps.cortinaDisplayPhase = "about";
          const gapOk = await waitBeforeCortina(runId);
          if (!gapOk) {
            return;
          }
          const cortinaResult = await playCortina(runId, deps.playlistPlayback.currentIndex, {
            playToEnd: true,
          });
          if (!cortinaResult.ok) {
            return;
          }
          const hasPlayableByIndex = deps.playlistItems.map((entry) =>
            entry ? deps.resolvePlaylistTracks(entry).length > 0 : false,
          );
          if (
            shouldContinueAfterEndCortina(
              deps.playlistPlayback.currentIndex,
              deps.playlistItems.length,
              hasPlayableByIndex,
            )
          ) {
            deps.playlistPlayback.currentIndex = resolveContinuationIndexAfterEndCortina(
              deps.playlistPlayback.currentIndex,
              deps.playlistPlayback.playedThroughIndex,
              hasPlayableByIndex,
            );
            deps.playlistPlayback.currentTrackIndex = 0;
            continuedFromEndCortina = true;
            continue;
          }
        }
        finalizeRunAsIdle();
        return;
      }
      const item = deps.playlistItems[deps.playlistPlayback.currentIndex];
      if (!item) {
        deps.playlistPlayback.currentIndex += 1;
        deps.playlistPlayback.currentTrackIndex = 0;
        continue;
      }
      const tracks = deps.resolvePlaylistTracks(item);
      if (tracks.length === 0) {
        deps.playlistPlayback.playedThroughIndex = Math.max(
          deps.playlistPlayback.playedThroughIndex,
          deps.playlistPlayback.currentIndex,
        );
        deps.playlistPlayback.currentIndex += 1;
        deps.playlistPlayback.currentTrackIndex = 0;
        deps.renderPlaylist();
        continue;
      }
      const isResumeSameItem =
        resumeState &&
        resumeState.itemIndex === deps.playlistPlayback.currentIndex &&
        resumeState.trackIndex === deps.playlistPlayback.currentTrackIndex;
      const isResumeWithOffset =
        Boolean(isResumeSameItem) && (resumeState?.resumeTime ?? 0) > 0;
      const skipLeadInCortinaForSelectedStart = shouldSkipLeadInCortinaForSelectedStart(
        suppressLeadInCortinaForSelectedStart,
        resume,
        deps.playlistPlayback.currentIndex,
        deps.playlistPlayback.currentTrackIndex,
        selectedStartIndex,
      );
      if (
        shouldInsertCortinaBeforeTanda(
          deps.hasCortinasAt(deps.playlistPlayback.currentIndex),
          deps.playlistPlayback.currentIndex,
          deps.playlistPlayback.currentTrackIndex,
          isResumeWithOffset,
          continuedFromEndCortina || leadInCortinaPlayed,
        ) &&
        !skipLeadInCortinaForSelectedStart
      ) {
        if (skipInitialGapPending) {
          skipInitialGapPending = false;
        } else {
          deps.cortinaDisplayPhase = "about";
          const gapOk = await waitBeforeCortina(runId);
          if (!gapOk) {
            return;
          }
        }
        const cortinaResult = await playCortina(runId, deps.playlistPlayback.currentIndex, {
          transitionFadeMs: pendingTransitionFadeMs ?? undefined,
          allowOverlapIntoNextTanda: true,
        });
        pendingTransitionFadeMs = null;
        if (!cortinaResult.ok) {
          return;
        }
        if (cortinaResult.overlappedIntoNext) {
          continuedFromGapOverlap = true;
          pendingTransitionFadeMs = cortinaResult.overlapFadeMs;
        } else {
          deps.cortinaDisplayPhase = "after";
          const postOk = await waitBeforeTanda(runId);
          if (!postOk) {
            return;
          }
          deps.cortinaDisplayPhase = "none";
          deps.holdCortinaDisplayWhenIdle = false;
        }
      }
      if (continuedFromEndCortina) {
        deps.cortinaDisplayPhase = "after";
        const postOk = await waitBeforeTanda(runId);
        if (!postOk) {
          return;
        }
        deps.cortinaDisplayPhase = "none";
        deps.holdCortinaDisplayWhenIdle = false;
      }
      leadInCortinaPlayed = false;
      if (
        deps.playlistPlayback.currentTrackIndex === 0 &&
        deps.playlistPlayback.currentIndex > 0 &&
        !isResumeWithOffset
      ) {
        if (!deps.hasCortinasAt(deps.playlistPlayback.currentIndex) && !skipInitialGapPending &&
          !continuedFromGapOverlap && !continuedFromEndCortina) {
          const ok = await waitForGap(deps.getGapBetweenTracks() * 1000, runId);
          if (!ok) {
            return;
          }
        }
      }
      skipInitialGapPending = false;
      continuedFromEndCortina = false;
      continuedFromGapOverlap = false;
      let tailTransitionStartedByOverlap = false;
      for (
        let index = deps.playlistPlayback.currentTrackIndex;
        ;
        index += 1
      ) {
        const currentItem = deps.playlistItems[deps.playlistPlayback.currentIndex];
        if (!currentItem) {
          break;
        }
        const currentTracks = deps.resolvePlaylistTracks(currentItem);
        if (index >= currentTracks.length) {
          break;
        }
        const track = currentTracks[index];
        if (currentItem.kind === "tanda" && deps.liveTandaEdit?.original.id === currentItem.tandaId) {
          deps.liveTandaEdit.startedThrough = Math.max(deps.liveTandaEdit.startedThrough, index);
        }
        deps.playlistPlayback.currentTrackIndex = index;
        deps.playlistPlayback.activeTrackId = track.id;
        deps.playlistPlayback.activeTandaId =
          currentItem.kind === "tanda" ? currentItem.tandaId : null;
        deps.renderPlaylist();
        const resumeSeconds =
          resumeState &&
          resumeState.trackId === track.id &&
          resumeState.itemIndex === deps.playlistPlayback.currentIndex
            ? resumeState.resumeTime
            : undefined;
        deps.playlistPlayback.resume = null;
        deps.cortinaDisplayPhase = "none";
        deps.isMarkedLastFinalCortinaActive = false;
        const started = await deps.playOnChannel(
          "main",
          track.full_path,
          track.id,
          track,
          track.gain_db,
          {
            allowToggle: false,
            startAtSeconds: resumeSeconds,
            fromPlaylist: true,
            transitionFadeMs:
              pendingTransitionFadeMs ?? selectedStartTransitionFadeMs,
          },
        );
        pendingTransitionFadeMs = null;
        selectedStartTransitionFadeMs = undefined;
        if (!started) {
          finalizeRunAsIdle();
          deps.isMarkedLastFinalCortinaActive = false;
          return;
        }
        const activeAudio = deps.playback.main.active;
        if (!activeAudio) {
          finalizeRunAsIdle();
          deps.isMarkedLastFinalCortinaActive = false;
          return;
        }
        const isLastTrackInItem = index === currentTracks.length - 1;
        const endsAtThisTanda = isLastTrackInItem &&
          shouldStopAfterMarkedLastTanda(item.kind, deps.getMarkedLastTandaRemainingCount());
        const nextCortinaIndex = endsAtThisTanda
          ? deps.resolveMarkedLastCortinaIndex(deps.playlistPlayback.currentIndex + 1)
          : deps.playlistPlayback.currentIndex + 1;
        const gapAfterTrackMs = !isLastTrackInItem
          ? deps.getGapBetweenTracks() * 1000
            : deps.hasCortinasAt(nextCortinaIndex)
              ? deps.getGapBeforeCortina() * 1000
              : !endsAtThisTanda && deps.playlistPlayback.currentIndex < deps.playlistItems.length - 1 &&
                  !shouldPauseAfterMarkedPerformanceStop(item.kind, deps.isCurrentTandaMarkedPerformanceStop())
              ? deps.getGapBetweenTracks() * 1000
              : 0;
        const { startOffsetMs, endTrimMs } = deps.getAdjustedTrimValues(track);
        const startAtSeconds =
          Number.isFinite(resumeSeconds) && (resumeSeconds ?? 0) > 0
            ? resumeSeconds ?? 0
            : startOffsetMs / 1000;
        if (shouldUseOverlapForGapMs(gapAfterTrackMs)) {
          const playbackEndSeconds = resolvePlaybackEndSeconds({
            durationMs: track.duration_ms,
            startAtSeconds,
            endTrimMs,
          });
          const transitionTimeSeconds = resolveScheduledTransitionTimeSeconds(
            playbackEndSeconds,
            startAtSeconds,
            gapAfterTrackMs,
          );
          if (transitionTimeSeconds !== null) {
            const thresholdReached = await waitForPlaybackThreshold(
              activeAudio,
              runId,
              () => activeAudio.currentTime >= transitionTimeSeconds,
            );
            if (!thresholdReached) {
              return;
            }
            if (!activeAudio.paused && !activeAudio.ended) {
              const refreshedItem = deps.playlistItems[deps.playlistPlayback.currentIndex];
              const hasUpcomingTrack = refreshedItem
                ? index < deps.resolvePlaylistTracks(refreshedItem).length - 1
                : false;
              if (hasUpcomingTrack || isLastTrackInItem) {
                if (deps.appMode === "live") {
                  deps.incrementTrackPlayCount(track.id);
                }
                pendingTransitionFadeMs = resolveOverlapFadeMs(gapAfterTrackMs);
              }
              if (hasUpcomingTrack) {
                continue;
              }
              if (isLastTrackInItem) {
                continuedFromGapOverlap = true;
                tailTransitionStartedByOverlap = true;
                break;
              }
            }
          }
        }
        const ended = await waitForAudioEnd(activeAudio, runId);
        if (!ended) {
          return;
        }
        if (deps.appMode === "live") {
          deps.incrementTrackPlayCount(track.id);
        }
        const refreshedItem = deps.playlistItems[deps.playlistPlayback.currentIndex];
        const hasUpcomingTrack = refreshedItem
          ? index < deps.resolvePlaylistTracks(refreshedItem).length - 1
          : false;
        if (hasUpcomingTrack) {
          const ok = await waitForGap(Math.max(0, deps.getGapBetweenTracks() * 1000), runId);
          if (!ok) {
            return;
          }
        }
      }
      playedAny = true;
      const completedItem = deps.playlistItems[deps.playlistPlayback.currentIndex] ?? item;
      if (deps.appMode === "live" && completedItem.kind === "tanda") {
        deps.incrementTandaPlayCount(completedItem.tandaId);
      }
      if (deps.appMode === "live") {
        deps.savePlayCounts();
      }
      const stopAfterThisTanda = shouldStopAfterMarkedLastTanda(
        completedItem.kind,
        deps.getMarkedLastTandaRemainingCount(),
      );
      const pauseAfterThisTandaForPerformance = shouldPauseAfterMarkedPerformanceStop(
        completedItem.kind,
        deps.isCurrentTandaMarkedPerformanceStop(),
      );
      if (completedItem.kind === "tanda" && deps.isCurrentTandaMarkedLast()) {
        deps.markedLastTandaRemainingCount = decrementLastTandaRemainingCount(
          deps.getMarkedLastTandaRemainingCount(),
        );
      }
      deps.playlistPlayback.playedThroughIndex = Math.max(
        deps.playlistPlayback.playedThroughIndex,
        deps.playlistPlayback.currentIndex,
      );
        deps.playlistPlayback.currentIndex += 1;
        deps.playlistPlayback.currentTrackIndex = 0;
        deps.playlistPlayback.activeTrackId = null;
        deps.playlistPlayback.activeTandaId = null;
        deps.renderPlaylist();
        const performanceResume = pauseAfterThisTandaForPerformance
          ? deps.resolveFirstPlayablePlaylistPosition(deps.playlistPlayback.currentIndex)
          : null;
      if (stopAfterThisTanda) {
        if (deps.hasCortinasAt(deps.resolveMarkedLastCortinaIndex(deps.playlistPlayback.currentIndex))) {
          deps.isMarkedLastFinalCortinaActive = true;
          deps.cortinaDisplayPhase = "about";
          if (!tailTransitionStartedByOverlap) {
            const gapOk = await waitBeforeCortina(runId);
            if (!gapOk) {
              return;
            }
          }
          const cortinaResult = await playCortina(runId, deps.resolveMarkedLastCortinaIndex(deps.playlistPlayback.currentIndex), {
            playToEnd: true,
            transitionFadeMs: pendingTransitionFadeMs ?? undefined,
          });
          pendingTransitionFadeMs = null;
          if (!cortinaResult.ok) {
            return;
          }
        }
        finalizeRunAsIdle();
        return;
      }
      if (pauseAfterThisTandaForPerformance) {
        let finalCortinaTrack: TrackRow | null = null;
        if (deps.hasCortinasAt(deps.playlistPlayback.currentIndex)) {
          deps.isPerformanceStopFinalCortinaActive = true;
          deps.cortinaDisplayPhase = "about";
          if (!tailTransitionStartedByOverlap) {
            const gapOk = await waitBeforeCortina(runId);
            if (!gapOk) {
              return;
            }
          }
          const cortinaResult = await playCortina(runId, deps.playlistPlayback.currentIndex, {
            transitionFadeMs: pendingTransitionFadeMs ?? undefined,
          });
          pendingTransitionFadeMs = null;
          if (!cortinaResult.ok) {
            return;
          }
          finalCortinaTrack = cortinaResult.track;
        }
        deps.playlistPlayback.status = performanceResume ? "paused" : "idle";
        deps.performanceMarkerIndex = performanceResume?.itemIndex ?? deps.playlistPlayback.currentIndex;
        deps.playlistPlayback.activeTrackId = null;
        deps.playlistPlayback.activeTandaId = null;
        deps.playlistPlayback.liveBaseStartMs = null;
        deps.cortinaDisplayPhase = "none";
        if (performanceResume) {
          deps.playlistPlayback.currentIndex = performanceResume.itemIndex;
          deps.playlistPlayback.currentTrackIndex = performanceResume.trackIndex;
          deps.playlistPlayback.resume = {
            itemIndex: performanceResume.itemIndex,
            trackIndex: performanceResume.trackIndex,
            trackId: performanceResume.trackId,
            resumeTime: 0,
          };
          if (finalCortinaTrack) {
            if (!deps.cortinaOverrideByIndex.has(performanceResume.itemIndex)) {
              deps.cortinaPlannedByIndex.set(performanceResume.itemIndex, finalCortinaTrack);
            }
          }
          deps.isPausedForPerformanceStop = true;
          deps.lastPausedPerformanceStopCortinaLabel = finalCortinaTrack
            ? deps.resolveNowPlayingTrackLabel(finalCortinaTrack)
            : null;
        } else {
          deps.playlistPlayback.resume = null;
          deps.isPausedForPerformanceStop = false;
          deps.lastPausedPerformanceStopCortinaLabel = null;
        }
        deps.isPerformanceStopFinalCortinaActive = false;
        deps.holdPerformanceStopDisplayBlankWhenIdle = true;
        deps.renderPlaylist();
        runCompleted = true;
        return;
      }
      }
    } finally {
      if (!runCompleted && isPlaylistRunActive(runId)) {
        finalizeRunAsIdle();
      }
    }
  };

  return { runPlaylistPlayback, setCortinaControlsVisible, isPlaylistRunActive, requestImmediateCortinaStop };
};
