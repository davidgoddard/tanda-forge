import type { PlaybackState,CortinaDisplayPhase } from "../playback-types.js";
import type { DisplayLagScheduler } from "../modules/display-lag.js";
import type { DisplayUpdatePayload } from "../../shared/types.js";
import { resolveBaseDurationSeconds,resolveClampedCurrentSeconds,resolveDisplayDurationSeconds,resolveEffectiveDurationSeconds,resolveProgressRatio } from "../../shared/now-playing.js";

type TrackRow = import("../../shared/types").TrackRow;

interface NowPlayingDisplayControllerDependencies {
  readonly getNextTandaStyle: () => string;
  readonly getNextTandaArtistSummary: () => string;
  readonly isCurrentTandaMarkedLast: () => boolean;
  readonly isFinalCortinaForMarkedLast: (isMarkedLast: boolean, nextStyle: string) => boolean;
  readonly shouldSuppressPerformanceStopDisplayText: () => boolean;
  readonly isPerformanceStopFinalCortinaActive: boolean;
  readonly holdPerformanceStopDisplayBlankWhenIdle: boolean;
  readonly isCurrentTandaMarkedPerformanceStop: () => boolean;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly isCurrentTandaFinalLastCountdown: () => boolean;
  readonly isMarkedLastFinalCortinaActive: boolean;
  readonly resolveDisplayBoardPlayingState: () => { channel: "main"; state: PlaybackState; } | null;
  readonly cortinaDisplayPhase: CortinaDisplayPhase;
  holdCortinaDisplayWhenIdle: boolean;
  readonly getDisplayBackgroundIntervalSec: () => number;
  readonly getDisplayUseBackgroundImages: () => boolean;
  readonly getDisplayImageDimOpacity: () => number;
  readonly getDisplayFontScale: () => number;
  readonly getDisplayCortinaFontScale: () => number;
  readonly getDisplayEdgePaddingVmin: () => number;
  readonly getDisplayAutoFitText: () => boolean;
  lastDisplayPayloadSignature: string;
  readonly displayLagScheduler: DisplayLagScheduler<DisplayUpdatePayload>;
  readonly getDisplayTrackArtist: (track: TrackRow) => string;
  readonly getDisplayTrackSinger: (track: TrackRow) => string;
  readonly getCurrentProgressText: () => string;
  readonly getLastTandaCountdownLabel: () => string;
  readonly getNextTandaLabel: () => string;
  readonly bpmController: { refreshLanguage(): void; permissionChanged: () => void; start(): Promise<void>; load(id: string): Promise<void>; fill(): number | null | undefined; dirty(): boolean; editedStyle(): string | undefined; correction(editedBpm?: number | null): Promise<{ cancelled: boolean; derivedBpm?: number | null; }>; } | null;
  readonly nowPlayingTrack: HTMLDivElement | null;
  readonly nowPlayingTime: HTMLSpanElement | null;
  readonly nowPlayingSource: HTMLSpanElement | null;
  readonly resolveNowPlayingState: () => { channel: "headphone"; state: PlaybackState; } | { channel: "main"; state: PlaybackState; } | null;
  readonly formatTime: (seconds: number) => string;
  readonly updateWaveformSource: (trackId: string | null) => Promise<void>;
  readonly waveformWidgets: { container: HTMLDivElement | null; image: HTMLImageElement | null; placeholder: HTMLDivElement | null; progress: HTMLDivElement | null; playhead: HTMLDivElement | null; }[];
  readonly updatePlayingIndicators: () => void;
  readonly updateHeadphoneButtonIndicators: () => void;
  readonly updatePlaylistControls: () => void;
  readonly renderNowPlayingDynamicsControl: () => void;
  readonly getAdjustedTrimValues: (track: TrackRow | null) => { startOffsetMs: number; endTrimMs: number; };
  readonly cortinaPlaying: boolean;
  readonly cortinaAllowFull: boolean;
  readonly getCortinaDuration: () => number;
  readonly resolveNowPlayingTrackLabel: (track?: TrackRow) => string;
}

export const createNowPlayingDisplayController = (deps: NowPlayingDisplayControllerDependencies) => {
  const previewNowPlayingTrack = (
    channel: "main" | "headphone",
    track: TrackRow,
  ) => {
    if (!deps.nowPlayingTrack || !deps.nowPlayingTime || !deps.nowPlayingSource) {
      return;
    }
    const { startOffsetMs, endTrimMs } = deps.getAdjustedTrimValues(track);
    const durationSeconds = Math.max(
      0,
      (track.duration_ms - startOffsetMs - endTrimMs) / 1000,
    );
    deps.nowPlayingTrack.textContent = deps.resolveNowPlayingTrackLabel(track);
    deps.nowPlayingSource.textContent =
      channel === "headphone"
        ? deps.t("nowPlayingHeadphone")
        : deps.t("nowPlayingMain");
    deps.nowPlayingTime.textContent = deps.t("nowPlayingTime", {
      current: deps.formatTime(0),
      duration: deps.formatTime(durationSeconds),
    });
    deps.waveformWidgets.forEach((widget) => {
      if (widget.progress) {
        widget.progress.style.width = "0%";
      }
      if (widget.playhead) {
        widget.playhead.style.left = "0%";
      }
    });
    void deps.updateWaveformSource(track.id);
  };

  const updateExternalDisplay = () => {
    if (!window.tanda?.updateDisplay) {
      return;
    }
    const setE2eDisplaySnapshot = (payload: DisplayUpdatePayload) => {
      (
        window as Window & {
          __e2eDisplaySnapshot?: DisplayUpdatePayload;
        }
      ).__e2eDisplaySnapshot = payload;
    };
    const nextStyle = deps.getNextTandaStyle();
    const nextArtist = deps.getNextTandaArtistSummary();
    const isMarkedLast = deps.isCurrentTandaMarkedLast();
    const showFinalCortinaMessage = deps.isFinalCortinaForMarkedLast(isMarkedLast, nextStyle);
    const suppressPerformanceStopText = deps.shouldSuppressPerformanceStopDisplayText();
    const cortinaHeadline = deps.isPerformanceStopFinalCortinaActive ||
      (deps.holdPerformanceStopDisplayBlankWhenIdle && deps.isCurrentTandaMarkedPerformanceStop())
      ? deps.t("displaySpecialPerformance")
      : showFinalCortinaMessage
        ? deps.t("displayNoMoreTandas")
        : deps.isCurrentTandaFinalLastCountdown() && !deps.isMarkedLastFinalCortinaActive
          ? deps.t("displayLastTanda")
          : deps.t("cortinaRowLabel");
    const cortinaSubline = showFinalCortinaMessage || suppressPerformanceStopText
      ? ""
      : nextStyle
        ? deps.t("displayNowTanda", { style: nextStyle, artist: nextArtist })
        : "";
    const active = deps.resolveDisplayBoardPlayingState();
    const showCortinaDisplay = deps.cortinaDisplayPhase !== "none" ||
      (!active && deps.holdCortinaDisplayWhenIdle &&
        (showFinalCortinaMessage || deps.holdPerformanceStopDisplayBlankWhenIdle));
    if (!active && !showCortinaDisplay) {
      const payload: DisplayUpdatePayload = {
        title: "",
        artist: "",
        singer: "",
        progressText: "",
        nextTandaHintText: "",
        nextTandaText: "",
        backgroundIntervalSec: deps.getDisplayBackgroundIntervalSec(),
        useBackgroundImages: deps.getDisplayUseBackgroundImages(),
        imageDimOpacity: deps.getDisplayImageDimOpacity(),
        fontScale: deps.getDisplayFontScale(),
        cortinaFontScale: deps.getDisplayCortinaFontScale(),
        edgePaddingVmin: deps.getDisplayEdgePaddingVmin(),
        autoFitText: deps.getDisplayAutoFitText(),
        mode: "normal",
      };
      setE2eDisplaySnapshot(payload);
      const signature = JSON.stringify(payload);
      if (signature === deps.lastDisplayPayloadSignature) {
        return;
      }
      deps.lastDisplayPayloadSignature = signature;
      deps.displayLagScheduler.schedule(payload);
      return;
    }
    if (showCortinaDisplay) {
      deps.holdCortinaDisplayWhenIdle = true;
      const payload: DisplayUpdatePayload = {
        title: cortinaHeadline,
        artist: cortinaSubline,
        singer: "",
        progressText: "",
        nextTandaHintText: "",
        nextTandaText: "",
        backgroundIntervalSec: deps.getDisplayBackgroundIntervalSec(),
        useBackgroundImages: deps.getDisplayUseBackgroundImages(),
        imageDimOpacity: deps.getDisplayImageDimOpacity(),
        fontScale: deps.getDisplayFontScale(),
        cortinaFontScale: deps.getDisplayCortinaFontScale(),
        edgePaddingVmin: deps.getDisplayEdgePaddingVmin(),
        autoFitText: deps.getDisplayAutoFitText(),
        mode: "cortina",
      };
      setE2eDisplaySnapshot(payload);
      const signature = JSON.stringify(payload);
      if (signature === deps.lastDisplayPayloadSignature) {
        return;
      }
      deps.lastDisplayPayloadSignature = signature;
      deps.displayLagScheduler.schedule(payload);
      return;
    }
    const track = active?.state.track ?? null;
    if (!track) {
      return;
    }
    deps.holdCortinaDisplayWhenIdle = false;
    const title = track?.title?.trim() || deps.t("nowPlayingUnknown");
    const artist = deps.getDisplayTrackArtist(track);
    const singer = deps.getDisplayTrackSinger(track);
    const payload: DisplayUpdatePayload = {
      title,
      artist,
      singer,
      progressText: deps.getCurrentProgressText(),
      nextTandaHintText: deps.getLastTandaCountdownLabel(),
      nextTandaText: deps.getNextTandaLabel(),
      backgroundIntervalSec: deps.getDisplayBackgroundIntervalSec(),
      useBackgroundImages: deps.getDisplayUseBackgroundImages(),
      imageDimOpacity: deps.getDisplayImageDimOpacity(),
      fontScale: deps.getDisplayFontScale(),
      cortinaFontScale: deps.getDisplayCortinaFontScale(),
      edgePaddingVmin: deps.getDisplayEdgePaddingVmin(),
      autoFitText: deps.getDisplayAutoFitText(),
      mode: "normal",
    };
    setE2eDisplaySnapshot(payload);
    const signature = JSON.stringify(payload);
    if (signature === deps.lastDisplayPayloadSignature) {
      return;
    }
    deps.lastDisplayPayloadSignature = signature;
    deps.displayLagScheduler.schedule(payload);
  };

  const updateNowPlayingDisplay = () => {
    deps.bpmController?.permissionChanged();
    if (!deps.nowPlayingTrack || !deps.nowPlayingTime || !deps.nowPlayingSource) {
      return;
    }
    const active = deps.resolveNowPlayingState();
    if (!active) {
      deps.nowPlayingTrack.textContent = deps.t("nowPlayingIdle");
      deps.nowPlayingSource.textContent = deps.t("nowPlayingMain");
      deps.nowPlayingTime.textContent = deps.t("nowPlayingTime", {
        current: deps.formatTime(0),
        duration: deps.formatTime(0),
      });
      void deps.updateWaveformSource(null);
      deps.waveformWidgets.forEach((widget) => {
        if (widget.progress) {
          widget.progress.style.width = "0%";
        }
        if (widget.playhead) {
          widget.playhead.style.left = "0%";
        }
      });
      deps.updatePlayingIndicators();
      deps.updateHeadphoneButtonIndicators();
      deps.updatePlaylistControls();
      deps.renderNowPlayingDynamicsControl();
      updateExternalDisplay();
      return;
    }

    const { channel, state } = active;
    const track = state.track;
    const { startOffsetMs, endTrimMs } = deps.getAdjustedTrimValues(track ?? null);
    const baseDurationMs = track?.duration_ms ?? 0;
    const audioDurationSeconds = Number.isFinite(state.active?.duration ?? NaN)
      ? state.active?.duration ?? 0
      : 0;
    const baseDurationSeconds = resolveBaseDurationSeconds({
      audioDurationSeconds,
      baseDurationMs,
    });
    const effectiveDurationSeconds = resolveEffectiveDurationSeconds({
      baseDurationSeconds,
      startOffsetMs,
      endTrimMs,
    });
    const cortinaDisplayDurationSeconds = resolveDisplayDurationSeconds({
      effectiveDurationSeconds,
      cortinaPlaying: deps.cortinaPlaying,
      cortinaAllowFull: deps.cortinaAllowFull,
      hasTrack: Boolean(track),
      channel,
      cortinaDurationSeconds: deps.getCortinaDuration(),
    });
    const clampedCurrent = resolveClampedCurrentSeconds({
      currentTimeSeconds: state.active?.currentTime ?? 0,
      startOffsetMs,
      displayDurationSeconds: cortinaDisplayDurationSeconds,
    });

    deps.nowPlayingTrack.textContent = deps.resolveNowPlayingTrackLabel(track);
    deps.nowPlayingSource.textContent =
      channel === "headphone"
        ? deps.t("nowPlayingHeadphone")
        : deps.t("nowPlayingMain");
    deps.nowPlayingTime.textContent = deps.t("nowPlayingTime", {
      current: deps.formatTime(clampedCurrent),
      duration: deps.formatTime(cortinaDisplayDurationSeconds),
    });
    const progress = resolveProgressRatio({
      currentTimeSeconds: Math.max(0, state.active?.currentTime ?? 0),
      durationSeconds: baseDurationSeconds,
    });
    deps.waveformWidgets.forEach((widget) => {
      if (widget.progress) {
        widget.progress.style.width = `${Math.min(100, Math.max(0, progress * 100))}%`;
      }
      if (widget.playhead) {
        widget.playhead.style.left = `${Math.min(100, Math.max(0, progress * 100))}%`;
      }
    });
    void deps.updateWaveformSource(track?.id ?? null);
    deps.updatePlayingIndicators();
    deps.updateHeadphoneButtonIndicators();
    deps.updatePlaylistControls();
    deps.renderNowPlayingDynamicsControl();
    updateExternalDisplay();
  };

  return { previewNowPlayingTrack, updateNowPlayingDisplay, updateExternalDisplay };
};
