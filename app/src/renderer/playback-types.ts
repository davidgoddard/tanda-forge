import type { TrackRow } from "../shared/types.js";

export type PlaylistPlaybackState = {
  status: PlaylistPlaybackStatus;
  runId: number;
  currentIndex: number;
  currentTrackIndex: number;
  activeTandaId: string | null;
  activeTrackId: string | null;
  playedThroughIndex: number;
  resume: PlaylistResumeState | null;
  liveBaseStartMs: number | null;
};

export type PlaylistPlaybackStatus = "idle" | "playing" | "paused";

export type PlaylistResumeState = {
  itemIndex: number;
  trackIndex: number;
  trackId: string;
  resumeTime: number;
};

export type PlaybackState = {
  active?: HTMLAudioElement;
  compressedActive?: HTMLAudioElement;
  currentTrackId?: string;
  track?: TrackRow;
  appliedGainDb?: number | null;
  isCortinaPlayback?: boolean;
  usingCompressedSource?: boolean;
  activeSourcePath?: string;
  originalSourcePath?: string;
  compressedSourcePath?: string;
  wetCompensationGain?: number;
  wetCompensationReferenceRatio?: number;
  compressionTailAutoResetApplied?: boolean;
};

export type OutputChannel = "main" | "headphone";

export type AudioDynamicsConfig = {
  enabled: boolean;
  mode: "upward" | "track-leveler";
  depth: number;
  liftThresholdDb: number;
  maxLiftDb: number;
  ratio: number;
  attackMs: number;
  releaseMs: number;
  gateThresholdDb: number;
  limiterCeilingDb: number;
  limiterReleaseMs: number;
  rampMs: number;
};

export type OutputRoutingResult = {
  requestedDeviceId: string | null;
  appliedDeviceId: string | null;
  method: "default" | "setSinkId" | "selectAudioOutput" | "unsupported" | "failed";
  error: string | null;
  attemptedDeviceIds: string[];
};

export type CortinaDisplayPhase = "none" | "about" | "playing" | "after";
