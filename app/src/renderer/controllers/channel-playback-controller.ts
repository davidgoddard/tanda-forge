import type { PlaylistPlaybackState,PlaybackState,OutputChannel,AudioDynamicsConfig,OutputRoutingResult,CortinaDisplayPhase } from "../playback-types.js";
import { createPlaybackCompressionController } from "./playback-compression-controller.js";
import { createLightingPlaybackNotifier } from "../../shared/lighting-notifier.js";
import { ensureAudioDspRuntime,releaseAudioDspRuntime,setAudioLevel,getAudioLevel } from "../modules/web-audio-runtime.js";
import { computeTrimmedEnd } from "../../shared/audio-trim.js";
import { COMPRESSION_TAIL_RESET_LEAD_SECONDS,shouldAutoResetCompressionMixNearEnd,shouldResetCompressionMixForNewTrack,shouldWarmCompressionInBackground } from "../../shared/audio-compression.js";
import { applyGainStepGuard,resolvePlaybackNormalization } from "../../shared/audio-normalization.js";
import { computeFadeDurationMs,computeCortinaFadeLevel } from "../../shared/audio-fade.js";
import { resolveClickStartTransitionFadeMs,shouldPlayStandaloneTrackFromClick } from "../../shared/playlist-flow.js";
import { type OutputMode } from "../state/renderer-ui-store.js";
import { displayArtistName } from "../../shared/tanda-utils.js";
import type { LightingEnergy } from "../../shared/lighting-notifier.js";

type TrackRow = import("../../shared/types").TrackRow;

export type PlayOptions = {
  allowToggle?: boolean;
  startAtSeconds?: number;
  maxDurationSeconds?: number;
  isCortinaPlayback?: boolean;
  autoStopFadeMs?: number;
  fromPlaylist?: boolean;
  transitionFadeMs?: number;
};

interface ChannelPlaybackControllerDependencies {
  readonly playbackCompressionController: ReturnType<typeof createPlaybackCompressionController<TrackRow, AudioDynamicsConfig>>;
  readonly blockPlaybackForLibraryMaintenance: () => boolean;
  readonly playRequestVersion: Record<OutputChannel, number>;
  readonly playback: Record<OutputChannel, PlaybackState>;
  readonly setMainCompressionDepthPercent: (depthPercent: number) => void;
  readonly setStatus: (message: string) => void;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly notifyLighting: (up: boolean) => void;
  readonly notifyLightingPlayback: ReturnType<typeof createLightingPlaybackNotifier>;
  readonly getTrackEnergyScores: (trackId: string) => LightingEnergy | null;
  readonly updateNowPlayingDisplay: () => void;
  readonly previewNowPlayingTrack: (channel: OutputChannel, track: TrackRow) => void;
  readonly stopCompressedCompanion: (state: PlaybackState) => Promise<void>;
  readonly lastAppliedGainDbByChannel: Record<OutputChannel, number | null>;
  readonly isCompressionRequestedForChannel: (channel: OutputChannel, options?: PlayOptions) => boolean;
  readonly requestCompressedSource: (track: TrackRow, config: AudioDynamicsConfig) => Promise<string | null>;
  readonly getAudioDynamicsConfig: () => AudioDynamicsConfig;
  readonly resolveOutputDeviceIdForChannel: (channel: OutputChannel) => string | null;
  readonly shouldUseAudioDspForOutput: (channel: OutputChannel, requestedOutputDeviceId: string | null) => boolean;
  readonly appMode: OutputMode;
  readonly MAX_GAIN_ONLY_STEP_DB: number;
  readonly MAX_GAIN_ONLY_STEP_DB_NON_LIVE: number;
  readonly gainForTrack: (gainDb: number | null | undefined) => number;
  readonly applyAudioDynamicsToGain: (linearGain: number) => number;
  readonly getCortinaLevelPercent: () => number;
  readonly applyOutputDevice: (element: HTMLAudioElement, deviceId: string | null) => Promise<OutputRoutingResult>;
  readonly logPlaybackDiagnostic: (payload: Parameters<NonNullable<typeof window.tanda>["logPlaybackDiagnostic"]>[0]) => void;
  readonly playlistPlayback: PlaylistPlaybackState;
  readonly buildOutputDiagnostics: (channel: OutputChannel, requestedDeviceId: string | null, appliedDeviceId: string | null) => { selectedOutputDeviceId: string | null; selectedOutputDeviceLabel: string | null; selectedOutputDeviceGroup: string | null; storedOutputDeviceId: string | null; storedOutputDeviceLabel: string | null; storedOutputDeviceGroup: string | null; requestedOutputDeviceId: string | null; requestedOutputDeviceLabel: string | null; requestedOutputDeviceGroup: string | null; appliedOutputDeviceId: string | null; appliedOutputDeviceLabel: string | null; appliedOutputDeviceGroup: string | null; availableOutputDevices: { deviceId: string; label: string; groupId: string; }[]; };
  readonly formatOutputRoutingFailure: (channel: OutputChannel, requestedDeviceId: string | null, error: string | null) => string;
  readonly updateWaveformSource: (trackId: string | null) => Promise<void>;
  readonly getAdjustedTrimValues: (track: TrackRow | null) => { startOffsetMs: number; endTrimMs: number; };
  readonly syncCompressedCompanion: (state: PlaybackState) => void;
  readonly cortinaAllowFull: boolean;
  readonly activeAudioFades: WeakMap<HTMLAudioElement, symbol>;
  readonly cortinaAutoStopRevision: number;
  readonly cortinaStopRequested: boolean;
  readonly applyDynamicLevelToChannel: (channel: OutputChannel) => void;
  readonly AUDIO_DYNAMICS_ENABLED_KEY: string;
  readonly getAudioDynamicsDepthPercent: () => number;
  readonly fadeBetween: (from: HTMLAudioElement | undefined, to: HTMLAudioElement, targetVolume: number, durationMs?: number, fromCortina?: boolean) => void;
  readonly prefetchNextPlaylistCompression: () => Promise<void>;
  readonly isMainPlaybackActive: () => boolean;
  readonly showConfirmModal: (message: string, confirmLabel?: string, options?: { title?: string; cancelLabel?: string; alternate?: { label: string; select: () => void; }; }) => Promise<boolean>;
  cortinaDisplayPhase: CortinaDisplayPhase;
  holdCortinaDisplayWhenIdle: boolean;
  isPerformanceStopFinalCortinaActive: boolean;
  holdPerformanceStopDisplayBlankWhenIdle: boolean;
  readonly isTrackEditorOpen: () => boolean;
  readonly openTrackEditor: (trackId: string) => Promise<void>;
  readonly getStopFadeSeconds: () => number;
  readonly renderPlaylist: () => void;
  performanceMarkerIndex: number | null;
}

export const createChannelPlaybackController = (deps: ChannelPlaybackControllerDependencies) => {
  const resolvePlaybackSource = async (
    channel: OutputChannel,
    track: TrackRow | null,
    originalPath: string,
    options?: PlayOptions,
  ) =>
    deps.playbackCompressionController.resolvePlaybackSource(
      channel,
      track,
      originalPath,
      options,
    );

  const ensureMainCompressedCompanion = async (
    state: PlaybackState,
    track: TrackRow | null,
  ) => deps.playbackCompressionController.ensureMainCompressedCompanion(state, track);

  const lightingEnergySource = (trackId: string, options?: PlayOptions) =>
    options?.isCortinaPlayback ? undefined : () => deps.getTrackEnergyScores(trackId);

  let mainPlaybackRequestsInFlight = 0;
  const playOnChannel = async (...args: Parameters<typeof playOnChannelImpl>): Promise<boolean> => {
    const isMain = args[0] === "main";
    if (isMain && deps.blockPlaybackForLibraryMaintenance()) return false;
    if (isMain) mainPlaybackRequestsInFlight++;
    try { return await playOnChannelImpl(...args); }
    finally { if (isMain) mainPlaybackRequestsInFlight--; }
  };

  const playOnChannelImpl = async (
    channel: OutputChannel,
    filePath: string,
    trackId: string,
    track: TrackRow | null,
    gainDb: number | null | undefined,
    options?: PlayOptions,
  ): Promise<boolean> => {
    const requestVersion = ++deps.playRequestVersion[channel];
    const isStaleRequest = () => deps.playRequestVersion[channel] !== requestVersion;
    const discardAudio = async (audio: HTMLAudioElement | undefined) => {
      if (!audio) {
        return;
      }
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore cleanup errors for stale requests.
      }
      await releaseAudioDspRuntime(audio);
    };
    const state = deps.playback[channel];
    if (
      shouldResetCompressionMixForNewTrack({
        channel,
        previousTrackId: state.currentTrackId,
        nextTrackId: trackId,
      })
    ) {
      deps.setMainCompressionDepthPercent(0);
    }
    if (isStaleRequest()) {
      return false;
    }
    const allowToggle = options?.allowToggle !== false;
    if (state.currentTrackId === trackId && state.active) {
      if (!allowToggle) {
        if (Number.isFinite(options?.startAtSeconds)) {
          state.active.currentTime = Math.max(0, options?.startAtSeconds ?? 0);
          if (state.compressedActive) {
            state.compressedActive.currentTime = state.active.currentTime;
          }
        }
        if (state.active.paused) {
          try {
            await state.active.play();
            if (state.compressedActive) {
              await state.compressedActive.play().catch(() => undefined);
            }
          } catch (error) {
            deps.setStatus(
              error instanceof Error
                ? deps.t("playbackFailedDetail", { message: error.message })
                : deps.t("playbackFailed"),
            );
            return false;
          }
        }
        if (channel === "main") deps.notifyLighting(Boolean(options?.isCortinaPlayback));
        if (channel === "main") deps.notifyLightingPlayback.start(
          state.active,
          state.originalSourcePath ?? filePath,
          options?.isCortinaPlayback ? "cortina" : "tango",
          lightingEnergySource(trackId, options),
        );
        deps.updateNowPlayingDisplay();
        return true;
      }
      state.active.pause();
      state.active.currentTime = 0;
      await releaseAudioDspRuntime(state.active);
      await deps.stopCompressedCompanion(state);
      state.currentTrackId = undefined;
      state.active = undefined;
      state.track = undefined;
      state.appliedGainDb = null;
      state.isCortinaPlayback = false;
      state.usingCompressedSource = false;
      state.activeSourcePath = undefined;
      state.originalSourcePath = undefined;
      state.compressedSourcePath = undefined;
      state.compressionTailAutoResetApplied = undefined;
      if (channel === "main") deps.notifyLightingPlayback.stop();
      deps.lastAppliedGainDbByChannel[channel] = null;
      deps.updateNowPlayingDisplay();
      return false;
    }

    if (track) {
      deps.previewNowPlayingTrack(channel, track);
    }

    if (
      track &&
      shouldWarmCompressionInBackground({
        channel,
        fromPlaylist: options?.fromPlaylist === true,
        compressionRequested: deps.isCompressionRequestedForChannel(channel, options),
      })
    ) {
      void deps.requestCompressedSource(track, deps.getAudioDynamicsConfig());
    }
    const source = await resolvePlaybackSource(channel, track, filePath, options);
    if (isStaleRequest()) {
      return false;
    }
    const requestedOutputDeviceId = deps.resolveOutputDeviceIdForChannel(channel);
    const next = new Audio();
    next.loop = false;
    if (deps.shouldUseAudioDspForOutput(channel, requestedOutputDeviceId)) {
      ensureAudioDspRuntime(next);
    }
    const normalization = resolvePlaybackNormalization(gainDb, track?.loudness_db);
    let appliedGainDb = normalization.gainDb;
    let stepCorrectionDb = 0;
    if (normalization.source === "gain" && normalization.loudnessDb === null) {
      const maxStepDb =
        deps.appMode === "live" ? deps.MAX_GAIN_ONLY_STEP_DB : deps.MAX_GAIN_ONLY_STEP_DB_NON_LIVE;
      const stepGuard = applyGainStepGuard(
        normalization.gainDb,
        deps.lastAppliedGainDbByChannel[channel],
        maxStepDb,
      );
      appliedGainDb = stepGuard.gainDb;
      stepCorrectionDb = stepGuard.correctionDb;
    }
    let targetVolume = deps.gainForTrack(appliedGainDb);
    const gainSource =
      normalization.source === "gain"
        ? "gain_db"
        : normalization.source === "loudness"
          ? "loudness_db"
          : "none";
    setAudioLevel(next, targetVolume);
    targetVolume = deps.applyAudioDynamicsToGain(targetVolume);
    if (options?.isCortinaPlayback && channel === "main") {
      targetVolume *= deps.getCortinaLevelPercent() / 100;
    }
    const preAttachRouting = await deps.applyOutputDevice(next, requestedOutputDeviceId);
    if (isStaleRequest()) {
      await discardAudio(next);
      return false;
    }
    next.src = source.filePath;
    const postAttachRouting = await deps.applyOutputDevice(next, requestedOutputDeviceId);
    if (isStaleRequest()) {
      await discardAudio(next);
      return false;
    }
    const outputRouting =
      postAttachRouting.appliedDeviceId || !preAttachRouting.appliedDeviceId
        ? postAttachRouting
        : preAttachRouting;
    if (requestedOutputDeviceId && !outputRouting.appliedDeviceId) {
      await discardAudio(next);
      await deps.stopCompressedCompanion(state);
      deps.logPlaybackDiagnostic({
        channel,
        mode: deps.appMode,
        trackId,
        title: track?.title ?? "",
        artist: displayArtistName(track?.artist),
        playlistStatus: deps.playlistPlayback.status,
        playlistIndex: deps.playlistPlayback.currentIndex,
        trackIndex: deps.playlistPlayback.currentTrackIndex,
        gainSource,
        gainDb: appliedGainDb,
        loudnessDb: normalization.loudnessDb,
        linearGain: targetVolume,
        correctionDb: normalization.correctionDb + stepCorrectionDb,
        driftDb: normalization.driftDb,
        targetLoudnessDb: normalization.targetLoudnessDb,
        expectedOutputLoudnessDb:
          normalization.loudnessDb !== null && appliedGainDb !== null
            ? normalization.loudnessDb + appliedGainDb
            : null,
          ...deps.buildOutputDiagnostics(
            channel,
            requestedOutputDeviceId,
            outputRouting.appliedDeviceId,
          ),
        outputRouteMethod: outputRouting.method,
        outputRouteError: outputRouting.error,
        attemptedOutputDeviceIds: [
          ...preAttachRouting.attemptedDeviceIds,
          ...postAttachRouting.attemptedDeviceIds,
        ],
      });
      deps.setStatus(
        deps.formatOutputRoutingFailure(
          channel,
          requestedOutputDeviceId,
          outputRouting.error,
        ),
      );
      if (!isStaleRequest()) {
        deps.updateNowPlayingDisplay();
      }
      return false;
    }
    deps.logPlaybackDiagnostic({
      channel,
      mode: deps.appMode,
      trackId,
      title: track?.title ?? "",
      artist: displayArtistName(track?.artist),
      playlistStatus: deps.playlistPlayback.status,
      playlistIndex: deps.playlistPlayback.currentIndex,
      trackIndex: deps.playlistPlayback.currentTrackIndex,
      gainSource,
      gainDb: appliedGainDb,
      loudnessDb: normalization.loudnessDb,
      linearGain: targetVolume,
      correctionDb: normalization.correctionDb + stepCorrectionDb,
      driftDb: normalization.driftDb,
      targetLoudnessDb: normalization.targetLoudnessDb,
      expectedOutputLoudnessDb:
        normalization.loudnessDb !== null && appliedGainDb !== null
          ? normalization.loudnessDb + appliedGainDb
          : null,
      ...deps.buildOutputDiagnostics(
        channel,
        requestedOutputDeviceId,
        outputRouting.appliedDeviceId,
      ),
      outputRouteMethod: outputRouting.method,
      outputRouteError: outputRouting.error,
      attemptedOutputDeviceIds: [
        ...preAttachRouting.attemptedDeviceIds,
        ...postAttachRouting.attemptedDeviceIds,
      ],
    });

    const previous = state.active;
    const previousCompressed = state.compressedActive;
    const previousStateSnapshot = {
      active: state.active,
      compressedActive: state.compressedActive,
      currentTrackId: state.currentTrackId,
      track: state.track,
      appliedGainDb: state.appliedGainDb,
      isCortinaPlayback: state.isCortinaPlayback,
      usingCompressedSource: state.usingCompressedSource,
      activeSourcePath: state.activeSourcePath,
      originalSourcePath: state.originalSourcePath,
      compressedSourcePath: state.compressedSourcePath,
      wetCompensationGain: state.wetCompensationGain,
      wetCompensationReferenceRatio: state.wetCompensationReferenceRatio,
      compressionTailAutoResetApplied: state.compressionTailAutoResetApplied,
    };
    state.active = next;
    state.compressedActive = undefined;
    state.currentTrackId = trackId;
    state.track = track ?? undefined;
    state.appliedGainDb = appliedGainDb;
    state.isCortinaPlayback = options?.isCortinaPlayback ?? false;
    state.usingCompressedSource = source.compressed;
    state.activeSourcePath = source.filePath;
    state.originalSourcePath = track?.full_path ?? filePath;
    state.compressedSourcePath = source.compressed ? source.filePath : undefined;
    state.compressionTailAutoResetApplied = false;
    void deps.updateWaveformSource(trackId);
    if (isStaleRequest()) {
      await discardAudio(next);
      if (state.active === next) {
        state.active = previousStateSnapshot.active;
        state.compressedActive = previousStateSnapshot.compressedActive;
        state.currentTrackId = previousStateSnapshot.currentTrackId;
        state.track = previousStateSnapshot.track;
        state.appliedGainDb = previousStateSnapshot.appliedGainDb;
        state.isCortinaPlayback = previousStateSnapshot.isCortinaPlayback;
        state.usingCompressedSource = previousStateSnapshot.usingCompressedSource;
        state.activeSourcePath = previousStateSnapshot.activeSourcePath;
        state.originalSourcePath = previousStateSnapshot.originalSourcePath;
        state.compressedSourcePath = previousStateSnapshot.compressedSourcePath;
        state.wetCompensationGain = previousStateSnapshot.wetCompensationGain;
        state.wetCompensationReferenceRatio =
          previousStateSnapshot.wetCompensationReferenceRatio;
        state.compressionTailAutoResetApplied =
          previousStateSnapshot.compressionTailAutoResetApplied;
        deps.updateNowPlayingDisplay();
      }
      return false;
    }
    const { startOffsetMs, endTrimMs } = deps.getAdjustedTrimValues(track);
    const startOffsetSeconds = startOffsetMs > 0 ? startOffsetMs / 1000 : 0;
    const endTrimSeconds = endTrimMs > 0 ? endTrimMs / 1000 : 0;
    const startAt =
      Number.isFinite(options?.startAtSeconds) && (options?.startAtSeconds ?? 0) > 0
        ? options?.startAtSeconds ?? 0
        : startOffsetSeconds;
    let maxDurationSeconds =
      Number.isFinite(options?.maxDurationSeconds) &&
      (options?.maxDurationSeconds ?? 0) > 0
        ? options?.maxDurationSeconds ?? 0
        : null;
    const autoStopFadeMs =
      Number.isFinite(options?.autoStopFadeMs) && (options?.autoStopFadeMs ?? 0) > 0
        ? options?.autoStopFadeMs ?? 0
        : 0;
    let trimmedEndSeconds: number | null = null;
    let trimHandled = false;
    let trackDurationSeconds = 0;
    if (Number.isFinite(startAt) && (startAt ?? 0) > 0) {
      next.addEventListener(
        "loadedmetadata",
        () => {
          const duration = Number.isFinite(next.duration) ? next.duration : startAt;
          next.currentTime = Math.min(startAt ?? 0, duration ?? 0);
        },
        { once: true },
      );
    }

    next.addEventListener("ended", () => {
      if (channel === "main" && options?.isCortinaPlayback && state.active === next) {
        deps.notifyLighting(false);
      }
      if (state.active === next) {
        void releaseAudioDspRuntime(next);
        void deps.stopCompressedCompanion(state);
        state.active = undefined;
        state.currentTrackId = undefined;
        state.track = undefined;
        state.appliedGainDb = null;
        state.isCortinaPlayback = false;
        state.usingCompressedSource = false;
        state.activeSourcePath = undefined;
        state.originalSourcePath = undefined;
        state.compressedSourcePath = undefined;
        state.compressionTailAutoResetApplied = undefined;
        deps.updateNowPlayingDisplay();
      }
    });
    next.addEventListener("loadedmetadata", () => {
      trackDurationSeconds = Number.isFinite(next.duration) ? next.duration : 0;
      trimmedEndSeconds = computeTrimmedEnd(
        trackDurationSeconds,
        startAt,
        endTrimSeconds,
      );
      if (maxDurationSeconds !== null) {
        if (trackDurationSeconds > 0) {
          maxDurationSeconds = Math.min(maxDurationSeconds, trackDurationSeconds);
        }
        if (maxDurationSeconds <= startAt) {
          maxDurationSeconds = null;
        }
      }
      deps.updateNowPlayingDisplay();
    });
    next.addEventListener("pause", () => {
      if (channel === "main" && options?.isCortinaPlayback && state.active === next) {
        deps.notifyLighting(false);
      }
      if (state.active === next && state.compressedActive && !state.compressedActive.paused) {
        state.compressedActive.pause();
      }
      deps.updateNowPlayingDisplay();
    });
    next.addEventListener("timeupdate", () => {
      if (state.active !== next) return;
      deps.syncCompressedCompanion(state);
      const durationCutoffSeconds =
        options?.isCortinaPlayback && deps.cortinaAllowFull
          ? null
          : maxDurationSeconds;
      const effectiveEndSeconds =
        trimmedEndSeconds !== null && durationCutoffSeconds !== null
          ? Math.min(trimmedEndSeconds, durationCutoffSeconds)
          : trimmedEndSeconds ?? durationCutoffSeconds;
      const autoStopCanBeCancelled =
        Boolean(options?.isCortinaPlayback) &&
        durationCutoffSeconds !== null &&
        (trimmedEndSeconds === null || durationCutoffSeconds <= trimmedEndSeconds + 0.001);
      const fadeLeadSeconds =
        autoStopFadeMs > 0 ? Math.max(0, autoStopFadeMs / 1000) : 0.14;
      const fadeStartSeconds =
        effectiveEndSeconds !== null
          ? Math.max(0, effectiveEndSeconds - fadeLeadSeconds)
          : null;
      if (
        !trimHandled &&
        !deps.activeAudioFades.has(next) &&
        effectiveEndSeconds !== null &&
        fadeStartSeconds !== null &&
        next.currentTime >= fadeStartSeconds
      ) {
        trimHandled = true;
        const isTrimmedEarly =
          trackDurationSeconds > 0 &&
          effectiveEndSeconds < Math.max(0, trackDurationSeconds - 0.05);
        const finalize = async () => {
          const autoStopRevision = deps.cortinaAutoStopRevision;
          const remainingMs = Math.max(
            0,
            (effectiveEndSeconds - next.currentTime) * 1000,
          );
          const shouldCancelAutoStop = () =>
            (autoStopCanBeCancelled && deps.cortinaAllowFull) ||
            (options?.isCortinaPlayback === true && (deps.cortinaStopRequested ||
              autoStopRevision !== deps.cortinaAutoStopRevision));
          const restoreAfterOverride = () => {
            trimHandled = false;
            if (state.active === next && autoStopCanBeCancelled && deps.cortinaAllowFull &&
              !deps.cortinaStopRequested && !deps.activeAudioFades.has(next)) {
              deps.applyDynamicLevelToChannel(channel);
              deps.updateNowPlayingDisplay();
            }
          };
          if (autoStopFadeMs > 0 || isTrimmedEarly) {
            const preferredFadeMs = autoStopFadeMs > 0 ? autoStopFadeMs : 140;
            const fadeMs = computeFadeDurationMs(preferredFadeMs, remainingMs);
            if (fadeMs > 0) {
              const completed = await fadeOutAudio(next, fadeMs, shouldCancelAutoStop);
              if (!completed) {
                restoreAfterOverride();
                return;
              }
            }
          }
          if (shouldCancelAutoStop()) {
            restoreAfterOverride();
            return;
          }
          setAudioLevel(next, 0);
          next.currentTime = effectiveEndSeconds ?? next.currentTime;
          next.pause();
          next.dispatchEvent(new Event("ended"));
        };
        void finalize();
        return;
      }
      if (
        channel === "main" &&
        !deps.activeAudioFades.has(next) &&
        !state.compressionTailAutoResetApplied &&
        shouldAutoResetCompressionMixNearEnd({
          enabled: localStorage.getItem(deps.AUDIO_DYNAMICS_ENABLED_KEY) === "1",
          depthPercent: deps.getAudioDynamicsDepthPercent(),
          currentTimeSeconds: next.currentTime ?? 0,
          startAtSeconds: startAt,
          effectiveEndSeconds,
          leadSeconds: COMPRESSION_TAIL_RESET_LEAD_SECONDS,
        })
      ) {
        state.compressionTailAutoResetApplied = true;
        deps.setMainCompressionDepthPercent(0);
      }
      deps.updateNowPlayingDisplay();
    });

    try {
      await next.play();
      if (isStaleRequest()) {
        await discardAudio(next);
        if (state.active === next) {
          state.active = previousStateSnapshot.active;
          state.compressedActive = previousStateSnapshot.compressedActive;
          state.currentTrackId = previousStateSnapshot.currentTrackId;
          state.track = previousStateSnapshot.track;
          state.appliedGainDb = previousStateSnapshot.appliedGainDb;
          state.isCortinaPlayback = previousStateSnapshot.isCortinaPlayback;
          state.usingCompressedSource = previousStateSnapshot.usingCompressedSource;
          state.activeSourcePath = previousStateSnapshot.activeSourcePath;
          state.originalSourcePath = previousStateSnapshot.originalSourcePath;
          state.compressedSourcePath = previousStateSnapshot.compressedSourcePath;
          state.wetCompensationGain = previousStateSnapshot.wetCompensationGain;
          state.wetCompensationReferenceRatio =
            previousStateSnapshot.wetCompensationReferenceRatio;
          state.compressionTailAutoResetApplied =
            previousStateSnapshot.compressionTailAutoResetApplied;
          deps.updateNowPlayingDisplay();
        }
        return false;
      }
      if (channel === "main") deps.notifyLighting(Boolean(options?.isCortinaPlayback));
      if (channel === "main") deps.notifyLightingPlayback.start(
        next,
        state.originalSourcePath ?? filePath,
        options?.isCortinaPlayback ? "cortina" : "tango",
        lightingEnergySource(trackId, options),
      );
      const transitionFadeMs =
        Number.isFinite(options?.transitionFadeMs) && (options?.transitionFadeMs ?? 0) > 0
          ? options?.transitionFadeMs ?? 0
          : 600;
      const outgoingIsCortina = previousStateSnapshot.isCortinaPlayback;
      deps.fadeBetween(previous, next, targetVolume, transitionFadeMs, outgoingIsCortina);
      if (previousCompressed) {
        if (transitionFadeMs <= 0) {
          previousCompressed.pause();
          previousCompressed.currentTime = 0;
          void releaseAudioDspRuntime(previousCompressed);
        } else {
          void fadeOutAudio(previousCompressed, transitionFadeMs, undefined, outgoingIsCortina).then((completed) => {
            if (!completed) return;
            previousCompressed.pause();
            previousCompressed.currentTime = 0;
            void releaseAudioDspRuntime(previousCompressed);
          });
        }
      }
      deps.lastAppliedGainDbByChannel[channel] = appliedGainDb;
      if (channel === "main") {
        if (options?.fromPlaylist) {
          void deps.prefetchNextPlaylistCompression();
        }
        void ensureMainCompressedCompanion(state, track);
      }
      deps.updateNowPlayingDisplay();
      return true;
    } catch (error) {
      // If new playback cannot start, restore prior channel state so we do not
      // orphan already-playing audio and lose control of stop/pause operations.
      await releaseAudioDspRuntime(next);
      if (state.active === next) {
        state.active = previousStateSnapshot.active;
        state.compressedActive = previousStateSnapshot.compressedActive;
        state.currentTrackId = previousStateSnapshot.currentTrackId;
        state.track = previousStateSnapshot.track;
        state.appliedGainDb = previousStateSnapshot.appliedGainDb;
        state.isCortinaPlayback = previousStateSnapshot.isCortinaPlayback;
        state.usingCompressedSource = previousStateSnapshot.usingCompressedSource;
        state.activeSourcePath = previousStateSnapshot.activeSourcePath;
        state.originalSourcePath = previousStateSnapshot.originalSourcePath;
        state.compressedSourcePath = previousStateSnapshot.compressedSourcePath;
        state.wetCompensationGain = previousStateSnapshot.wetCompensationGain;
        state.wetCompensationReferenceRatio =
          previousStateSnapshot.wetCompensationReferenceRatio;
        state.compressionTailAutoResetApplied =
          previousStateSnapshot.compressionTailAutoResetApplied;
        deps.updateNowPlayingDisplay();
      }
      deps.setStatus(
        error instanceof Error
          ? deps.t("playbackFailedDetail", { message: error.message })
          : deps.t("playbackFailed"),
      );
      if (!isStaleRequest()) {
        deps.updateNowPlayingDisplay();
      }
      return false;
    }
  };

  const playTrackForMode = async (
    track: TrackRow,
    data: { filePath: string; trackId: string; gainDb: number | null },
    options?: PlayOptions,
  ) => {
    if (deps.appMode === "live") {
      if (!shouldPlayStandaloneTrackFromClick(deps.appMode, deps.isMainPlaybackActive())) {
        return false;
      }
      const confirmed = await deps.showConfirmModal(
        deps.t("confirmLivePerformanceTrackPlay", { title: track.title }),
        deps.t("confirmOk"),
      );
      if (!confirmed) {
        return false;
      }
      return showPerformanceCue(track.title, () => {
        deps.cortinaDisplayPhase = "none";
        deps.holdCortinaDisplayWhenIdle = false;
        deps.isPerformanceStopFinalCortinaActive = false;
        deps.holdPerformanceStopDisplayBlankWhenIdle = false;
        return playOnChannel("main", data.filePath, data.trackId, track, data.gainDb, {
          ...options,
          allowToggle: false,
        });
      });
    }
    const started = await playOnChannel(
      "main",
      data.filePath,
      data.trackId,
      track,
      data.gainDb,
      {
        transitionFadeMs: options?.fromPlaylist
          ? options.transitionFadeMs
          : resolveClickStartTransitionFadeMs(deps.appMode),
        ...options,
      },
    );
    if (started && (deps.appMode === "edit" || deps.isTrackEditorOpen())) {
      deps.openTrackEditor(track.id);
    }
    return started;
  };

  const showPerformanceCue = (title: string, start: () => Promise<boolean>) =>
    new Promise<boolean>((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "confirm-dialog performance-cue-dialog";
      dialog.setAttribute("aria-label", title);
      const heading = document.createElement("div");
      heading.className = "confirm-title";
      heading.textContent = title;
      const instructions = document.createElement("div");
      instructions.textContent = deps.t("performanceCueKeys");
      const actions = document.createElement("div");
      actions.className = "confirm-actions";
      const makeButton = (label: string) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        actions.append(button);
        return button;
      };
      const close = makeButton(deps.t("close"));
      const stop = makeButton(deps.t("playlistStop"));
      const play = makeButton(deps.t("playNow"));
      play.className = "confirm-ok";
      stop.disabled = true;
      let busy = false;
      let started = false;
      let audio: HTMLAudioElement | undefined;
      const finish = () => {
        audio?.removeEventListener("ended", finish);
        dialog.close();
        dialog.remove();
        resolve(started);
      };
      const stopCue = async () => {
        if (busy || !audio) return;
        busy = true;
        audio.removeEventListener("ended", finish);
        if (deps.playback.main.active === audio) {
          await stopChannelPlayback("main", deps.getStopFadeSeconds() * 1000);
        }
        audio = undefined;
        busy = false;
        play.disabled = false;
        stop.disabled = true;
        close.disabled = false;
        play.focus();
        deps.renderPlaylist();
      };
      play.onclick = async () => {
        if (busy || audio || deps.appMode !== "live" || deps.isMainPlaybackActive()) return;
        busy = true;
        close.disabled = play.disabled = true;
        try {
          if (!(await start())) return;
          started = true;
          deps.performanceMarkerIndex = deps.playlistPlayback.resume?.itemIndex ??
            (deps.playlistPlayback.status === "idle" ? 0 : deps.playlistPlayback.currentIndex);
          deps.renderPlaylist();
          audio = deps.playback.main.active;
          if (!audio || audio.ended || audio.paused) {
            finish();
            return;
          }
          audio.addEventListener("ended", finish, { once: true });
          stop.disabled = false;
          close.disabled = false;
          stop.focus();
        } finally {
          busy = false;
          if (!audio) close.disabled = play.disabled = false;
        }
      };
      stop.onclick = () => void stopCue();
      close.onclick = finish;
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        if (!busy) finish();
      });
      dialog.addEventListener("keydown", (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const button = event.key === " " || event.key === "Enter" ? play
          : event.key.toLowerCase() === "s" ? stop : null;
        if (!button) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) button.click();
      });
      dialog.append(heading, instructions, actions);
      document.body.append(dialog);
      dialog.showModal();
      play.focus();
    });

  const fadeOutAudio = async (
    audio: HTMLAudioElement,
    durationMs: number,
    shouldCancel?: () => boolean,
    isCortina = Object.values(deps.playback).some((state) =>
      state.isCortinaPlayback && (state.active === audio || state.compressedActive === audio),
    ),
  ) => {
    const startVolume = getAudioLevel(audio);
    const fade = Symbol();
    deps.activeAudioFades.set(audio, fade);
    const start = performance.now();
    return new Promise<boolean>((resolve) => {
      const step = () => {
        if (deps.activeAudioFades.get(audio) !== fade) {
          resolve(false);
          return;
        }
        if (shouldCancel?.()) {
          deps.activeAudioFades.delete(audio);
          resolve(false);
          return;
        }
        const elapsed = performance.now() - start;
        const t = Math.min(1, durationMs > 0 ? elapsed / durationMs : 1);
        setAudioLevel(audio, isCortina
          ? computeCortinaFadeLevel(startVolume, t)
          : Math.max(0, startVolume * (1 - t)));
        if (t >= 1) {
          deps.activeAudioFades.delete(audio);
          resolve(true);
          return;
        }
        window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    });
  };

  const stopChannelPlayback = async (channel: OutputChannel, fadeMs: number) => {
    const state = deps.playback[channel];
    const active = state.active;
    if (!active) {
      await deps.stopCompressedCompanion(state);
      return;
    }
    if (fadeMs > 0) {
      await fadeOutAudio(active, fadeMs);
      if (state.compressedActive) {
        await fadeOutAudio(state.compressedActive, fadeMs);
      }
    } else {
      deps.activeAudioFades.delete(active);
    }
    active.pause();
    if (channel === "main") deps.notifyLightingPlayback.stop();
    active.currentTime = 0;
    await releaseAudioDspRuntime(active);
    await deps.stopCompressedCompanion(state);
    state.active = undefined;
    state.currentTrackId = undefined;
    state.track = undefined;
    state.appliedGainDb = null;
    state.isCortinaPlayback = false;
    state.usingCompressedSource = false;
    state.activeSourcePath = undefined;
    state.originalSourcePath = undefined;
    state.compressedSourcePath = undefined;
    state.compressionTailAutoResetApplied = undefined;
    deps.lastAppliedGainDbByChannel[channel] = null;
    deps.updateNowPlayingDisplay();
  };

  return {
    ensureMainCompressedCompanion,
    fadeOutAudio,
    playTrackForMode,
    playOnChannel,
    stopChannelPlayback,
    hasMainPlaybackRequest: () => mainPlaybackRequestsInFlight > 0,
  };
};
