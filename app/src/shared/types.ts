import type { RatingFilter, RatingSnapshot } from "./rating-filter";
import type { PlaylistExportManifest } from "./library-transfer";
import type { StoredPlaylistState } from "./playlist-storage";
import type { StyleEngineStatus } from "./style-analysis";
import type {
  AudioSimilarityReport,
  AudioSimilarityRelationshipType,
  AudioSimilarityStatus,
  GenerateAudioSimilarityOptions,
  ReplicableAudioSimilarityField,
} from "./audio-similarity";

export type LibraryRoot = {
  id: string;
  kind: "music" | "cortina" | "background";
  path: string;
  label: string;
  available: boolean;
};

export type RootRemovalPreview = {
  rootId: string;
  kind: "music" | "cortina" | "background";
  path: string;
  label: string;
  trackCount: number;
  tandaCount: number;
  playlistCount: number;
};

export type DisplayUpdatePayload = {
  avLagMs?: number;
  title?: string;
  artist?: string;
  singer?: string;
  progressText?: string;
  nextTandaHintText?: string;
  nextTandaText?: string;
  backgroundIntervalSec?: number;
  useBackgroundImages?: boolean;
  imageDimOpacity?: number;
  fontScale?: number;
  cortinaFontScale?: number;
  edgePaddingVmin?: number;
  autoFitText?: boolean;
  mode?: "normal" | "cortina";
};

export type RemoteDisplayStatus =
  | { running: false }
  | { running: true; url: string; addresses: string[]; token: string; discoveryWarning: boolean };

export type TrackRow = {
  id: string;
  full_path: string;
  relative_path: string;
  title: string;
  artist: string;
  artist_summary: string;
  singer: string | null;
  album: string;
  year: string;
  genre: string;
  bpm: number | null;
  notes: string;
  instrumental: boolean | null;
  duration_ms: number;
  start_offset_ms: number;
  end_trim_ms: number;
  analysis_json: string;
  loudness_db: number | null;
  gain_db: number | null;
  tag_error: string;
  analysis_error: string;
  energy_score?: number | null;
  kinetic_energy_score?: number | null;
  expressive_energy_score?: number | null;
};

export type CortinaTrackRow = TrackRow & {
  cortina_set?: string;
};

export type TandaDetail = {
  id: string;
  name: string;
  styles: string[];
  rating: number;
  instrumental: boolean;
  total_duration_ms: number;
  slot_count: number;
  legacy_source_id?: string | null;
  legacy_source_path?: string | null;
  track_slots: (string | null)[];
  tracks: TrackRow[];
};

export type TandaSearchRow = {
  id: string;
  name: string;
  styles: string[];
  rating: number;
  instrumental: boolean;
  total_duration_ms: number;
  slot_count: number;
  track_count: number;
};

export type TrackTandaUsage = {
  trackId: string;
  recordingTrackIds: string[];
  tandaIds: string[];
};

export type ScanSummary = {
  scanned: number;
  added: number;
  updated: number;
  removed: number;
  errors: { filePath: string; message: string }[];
  inProgress?: boolean;
};

export type ScanProgress = {
  current: number;
  total: number;
  filePath: string;
  rootLabel: string;
  errors: number;
};

export type SuspiciousTrackLength = {
  id: string;
  title: string;
  fullPath: string;
  relativePath: string;
  durationMs: number;
  startOffsetMs: number;
  endTrimMs: number;
  effectiveDurationMs: number;
  removedMs: number;
  issueSignature: string;
  issueKinds: Array<"short" | "aggressive-trim">;
  acknowledged: boolean;
};

export type CompressionReadinessIssue = {
  id: string;
  relativePath: string;
  rootKind: "music" | "cortina";
  status: "missing" | "invalid-source";
};

export type StartupFlowPhase = "music" | "cortina" | "compression" | "complete" | "failed";

export type SystemBackupStepId =
  | "database"
  | "databaseWal"
  | "databaseShm"
  | "waveforms"
  | "compressedAudioCache"
  | "playableAudioCache"
  | "rendererErrorsLog"
  | "playbackDiagnosticsLog"
  | "manifest";

export type SystemBackupStepStatus = "pending" | "running" | "complete" | "failed";

export type SystemBackupStep = {
  id: SystemBackupStepId;
  status: SystemBackupStepStatus;
};

export type SystemBackupStatus = {
  state: "idle" | "running" | "succeeded" | "failed";
  path: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
  steps?: SystemBackupStep[];
  activeStepId?: SystemBackupStepId;
};

export type ReleaseUpdateInfo = {
  currentVersion: string;
  latestVersion: string;
  releasesUrl: string;
};

export type CompressedTrackLookupParams = {
  trackId: string;
  filePath: string;
  loudnessDb?: number | null;
  depthPercent: number;
  mode: "upward" | "track-leveler";
  liftThresholdDb: number;
  maxLiftDb: number;
  ratio: number;
  attackMs: number;
  releaseMs: number;
  gateThresholdDb: number;
  limiterCeilingDb: number;
  limiterReleaseMs: number;
};

export type TrackPageRequest = {
  offset?: number;
  limit?: number;
  sortBy?: string;
  sortDir?: string;
};

export type JumpRequest = {
  prefix: string;
  sortBy?: string;
  sortDir?: string;
};

export type TrackSearchRequest = {
  rating?: RatingFilter;
  query: string;
  styles: string[];
  limit?: number;
  offset?: number;
  sortBy?: string;
  sortDir?: string;
  minScore?: number;
  bpmRange?: number;
  energyDimension?: "kinetic" | "expressive";
  energyMin?: number;
  energyMax?: number;
  energyOrder?: "asc" | "desc" | "distance";
  energyTarget?: number;
  kineticEnergyMin?: number;
  kineticEnergyMax?: number;
  expressiveEnergyMin?: number;
  expressiveEnergyMax?: number;
  kineticEnergyTarget?: number;
  expressiveEnergyTarget?: number;
};

export type E2ESeedTrack = {
  analysisPipelineVersion?: number;
  id: string;
  root_id: "root-music" | "root-cortina";
  relative_path: string;
  full_path: string;
  file_hash: string;
  file_size: number;
  file_mtime_ms: number;
  title: string;
  artist: string;
  artist_summary: string;
  album: string;
  album_artist: string;
  singer: string;
  year: string;
  genre: string;
  bpm: number;
  notes: string;
  instrumental: number;
  duration_ms: number;
  kinetic_energy_score?: number;
  expressive_energy_score?: number;
};

export type E2ESeedTanda = {
  id: string;
  name: string;
  rating: number;
  instrumental: number;
  tracks: string[];
  style: string;
};

export type E2ESeedPayload = {
  roots: {
    musicRoot: string;
    cortinaRoot: string;
    backgroundRoot: string;
  };
  styles: string[];
  tracks: E2ESeedTrack[];
  tandas: E2ESeedTanda[];
};

export type AppApi = {
  analyseBpm: () => Promise<import("./bpm").BpmStatus>;
  getStyleStatus: () => Promise<import("./style-analysis").StyleStatus>;
  testStyleEngine: () => Promise<StyleEngineStatus>;
  getStyleEngineRelease: () => Promise<{ version: string; compatible: boolean; hasDownloads: boolean } | null>;
  openStyleEngineGitHub: (page: "repo" | "releases") => Promise<void>;
  browseStyleEngine: () => Promise<StyleEngineStatus | null>;
  configureStyle: (config: import("./style-analysis").StyleConfig) => Promise<import("./style-analysis").StyleStatus>;
  getTrackStyle: (id: string) => Promise<import("./style-analysis").StyleTrack | null>;
  analyseStyle: () => Promise<import("./style-analysis").StyleStatus>;
  retryStyle: () => Promise<import("./style-analysis").StyleStatus>;
  getBpmStatus: () => Promise<import("./bpm").BpmStatus>;
  configureBpm: (config: import("./bpm").BpmConfig) => Promise<import("./bpm").BpmStatus>;
  getTrackBpm: (id: string) => Promise<import("./bpm").BpmTrack | null>;
  retryBpm: () => Promise<import("./bpm").BpmStatus>;
  permitBpm: (allowed: boolean) => Promise<void>;
  ping: () => Promise<string>;
  getAppVersion: () => Promise<string>;
  getReleaseUpdateInfo: () => Promise<ReleaseUpdateInfo | null>;
  getAnalysisRefreshVersion: () => Promise<number | null>;
  dismissAnalysisRefresh: (version: number) => Promise<void>;
  openReleasePage: (url?: string | null) => Promise<{ ok: boolean; error?: string }>;
  pickRoot: (kind: "music" | "cortina" | "background") => Promise<string | null>;
  pickDataLocation: () => Promise<string | null>;
  getDataLocation: () => Promise<{ path: string; defaultPath: string }>;
  setDataLocation: (path: string | null) => Promise<{ path: string }>;
  addRoot: (kind: "music" | "cortina" | "background", path: string) => Promise<LibraryRoot>;
  listRoots: () => Promise<LibraryRoot[]>;
  relocateMusicRoots: (
    destination: string,
    mode: "copy" | "move",
    selectedKinds: Array<"music" | "cortina" | "background">,
  ) => Promise<{
    ok: boolean;
    destination: string;
    rootsMoved: number;
    tracksMoved: number;
    warnings: string[];
    error?: string;
  }>;
  onRootRelocationProgress: (handler: (progress: {
    stage: "preparing" | "copying" | "switching" | "cleanup";
    completed: number;
    total: number;
    currentPath: string;
  }) => void) => () => void;
  getRootRemovalPreview: (rootId: string) => Promise<RootRemovalPreview | null>;
  removeRoot: (rootId: string) => Promise<(RootRemovalPreview & { removed: boolean }) | null>;
  detectLegacy: (
    path?: string | null,
  ) => Promise<{ available: boolean; rootPath: string }>;
  importLegacy: (rootPath: string) => Promise<{
    tandasImported: number;
    tracksAdded: number;
    tracksUpdated: number;
    missingTracks: number;
    missingFiles: { filePath: string; message: string }[];
    rootPath: string;
  }>;
  listLegacyStyles: (rootPath: string) => Promise<{
    ok: boolean;
    styles: Array<{
      value: string;
      normalized: string;
      count: number;
      mappedTo: string;
    }>;
  }>;
  scanAll: () => Promise<ScanSummary>;
  scanKind: (kind: "music" | "cortina") => Promise<ScanSummary>;
  refreshStoredMetadata: () => Promise<{
    ok: boolean;
    total: number;
    updated: number;
    unchanged: number;
    error?: string;
  }>;
  runStartupFlow: (params: {
    enabled?: boolean;
    mode: "upward" | "track-leveler";
    liftThresholdDb: number;
    maxLiftDb: number;
    ratio: number;
    attackMs: number;
    releaseMs: number;
    gateThresholdDb: number;
    limiterCeilingDb: number;
    limiterReleaseMs: number;
  }) => Promise<
    | {
        ok: true;
        musicScan: ScanSummary;
        cortinaScan: ScanSummary;
        precompute: {
          rendered: number;
          cached: number;
          failed: number;
          eligible: number;
          ready: number;
          missing: number;
          invalidSource: number;
          missingTracks: CompressionReadinessIssue[];
          errors: { filePath: string; message: string }[];
        };
      }
    | {
        ok: false;
        error: string;
      }
  >;
  listTracks: () => Promise<TrackRow[]>;
  listUnstyledTrackIds: () => Promise<string[]>;
  listStyleReviewTrackIds: () => Promise<string[]>;
  getAudioSimilarityReport: () => Promise<AudioSimilarityReport>;
  generateAudioSimilarityReport: (
    options?: GenerateAudioSimilarityOptions,
  ) => Promise<AudioSimilarityStatus>;
  cancelAudioSimilarityAnalysis: () => Promise<{ ok: boolean }>;
  confirmAudioSimilarityGroup: (
    candidateTrackIds: string[],
    acceptedTrackIds: string[],
    relationshipType: AudioSimilarityRelationshipType,
    preferredTrackId?: string | null,
  ) => Promise<{ ok: boolean; groupId: string }>;
  rejectAudioSimilarityPair: (
    leftTrackId: string,
    rightTrackId: string,
  ) => Promise<{ ok: boolean }>;
  reconsiderAudioSimilarityPair: (
    leftTrackId: string,
    rightTrackId: string,
  ) => Promise<{ ok: boolean }>;
  withdrawConfirmedAudioSimilarityGroup: (groupId: string) => Promise<{ ok: boolean }>;
  setTrackHidden: (trackId: string, hidden: boolean) => Promise<{ ok: boolean }>;
  replicateAudioSimilarityMetadata: (
    sourceTrackId: string,
    targetTrackIds: string[],
    field: ReplicableAudioSimilarityField,
  ) => Promise<{ ok: boolean; updated: number; conflicts: string[]; changes: import("./audio-similarity").AudioSimilarityMetadataChange[] }>;
  undoAudioSimilarityMetadata: (
    changes: import("./audio-similarity").AudioSimilarityMetadataChange[],
  ) => Promise<{ ok: boolean; updated: number; conflicts: string[]; changes: import("./audio-similarity").AudioSimilarityMetadataChange[] }>;
  replaceAudioSimilarityTandaTrack: (
    tandaId: string,
    position: number,
    replacementTrackId: string,
  ) => Promise<{ ok: boolean }>;
  replaceAudioSimilarityTandaReferences: (
    references: import("./audio-similarity").AudioSimilarityTandaReference[],
    replacementTrackId: string,
  ) => Promise<{ ok: boolean; updated: number }>;
  onLibraryMaintenanceProgress: (handler: (progress: { operation: "import" | "remove" | "preview"; rootId?: string; percent: number }) => void) => () => void;
  onScanProgress: (handler: (progress: ScanProgress) => void) => () => void;
  onStartupFlowProgress: (handler: (progress: {
    phase: StartupFlowPhase;
  }) => void) => () => void;
  resetDatabase: () => Promise<{ ok: boolean }>;
  clearCachedFiles: () => Promise<{ ok: boolean }>;
  exportSystemData: () => Promise<{
    ok: boolean;
    cancelled?: boolean;
    path: string;
    error?: string;
    started?: boolean;
  }>;
  getSystemBackupStatus: () => Promise<SystemBackupStatus>;
  onSystemBackupStatus: (handler: (status: SystemBackupStatus) => void) => () => void;
  importSystemData: () => Promise<{
    ok: boolean;
    cancelled?: boolean;
    path: string;
    error?: string;
  }>;
  exportTandasData: () => Promise<{
    ok: boolean;
    cancelled?: boolean;
    path: string;
    error?: string;
  }>;
  exportPlaylistData: (manifest: PlaylistExportManifest) => Promise<{
    ok: boolean;
    cancelled?: boolean;
    path: string;
    error?: string;
  }>;
  importPlaylistData: () => Promise<{
    ok: boolean;
    cancelled?: boolean;
    path: string;
    error?: string;
    format?: "tanda-forge-playlist" | "m3u";
    state?: StoredPlaylistState;
    warnings?: string[];
  }>;
  listTrackPage: (params: TrackPageRequest) => Promise<TrackRow[]>;
  jumpToPrefix: (params: JumpRequest) => Promise<{ offset: number }>;
  getJumpIndex: (params: { sortBy?: string }) => Promise<string[]>;
  getRatingSnapshot: () => Promise<RatingSnapshot>;
  searchTracks: (params: TrackSearchRequest) => Promise<TrackRow[]>;
  searchTrackCount: (params: {
    rating?: RatingFilter;
    query: string;
    styles: string[];
    minScore?: number;
    bpmRange?: number;
    energyDimension?: "kinetic" | "expressive";
    energyMin?: number;
    energyMax?: number;
  }) => Promise<number>;
  searchJumpIndex: (params: {
    rating?: RatingFilter;
    query: string;
    styles: string[];
    sortBy?: string;
    sortDir?: string;
    minScore?: number;
    bpmRange?: number;
    energyDimension?: "kinetic" | "expressive";
    energyMin?: number;
    energyMax?: number;
  }) => Promise<string[]>;
  searchJumpToPrefix: (params: {
    rating?: RatingFilter;
    query: string;
    styles: string[];
    prefix: string;
    sortBy?: string;
    sortDir?: string;
    minScore?: number;
    bpmRange?: number;
  }) => Promise<{ offset: number }>;
  getTracksByIds: (ids: string[]) => Promise<TrackRow[]>;
  listRecentTracks: (limit: number) => Promise<string[]>;
  listRecentTandas: (limit: number) => Promise<string[]>;
  getTrackStyles: () => Promise<string[]>;
  updateTrack: (payload: {
    id: string;
    title?: string | null;
    artist?: string | null;
    singer?: string | null;
    album?: string | null;
    year?: string | null;
    genre?: string | null;
    bpm?: number | null;
    derivedBpm?: number | null;
    notes?: string | null;
    instrumental?: boolean | null;
    kineticEnergy?: number | null;
    expressiveEnergy?: number | null;
  }) => Promise<TrackRow | null>;
  deleteTrack: (payload: { id: string; removeFile: boolean }) => Promise<{
    ok: boolean;
    fileRemoved: boolean;
    fileRemovalError?: string;
  }>;
  listDeletedTracks: () => Promise<Array<{
    id: string;
    title: string;
    artist: string;
    deleted_at: string;
  }>>;
  restoreDeletedTracks: (ids: string[]) => Promise<{ restored: number }>;
  getWaveform: (trackId: string) => Promise<string | null>;
  generateWaveform: (trackId: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  getCompressedTrackPath: (params: CompressedTrackLookupParams) => Promise<{
    ok: boolean;
    filePath?: string;
    cached?: boolean;
    error?: string;
  }>;
  renderCompressedTrack: (params: CompressedTrackLookupParams) => Promise<{
    ok: boolean;
    filePath?: string;
    cached?: boolean;
    error?: string;
  }>;
  renderPlayableTrack: (params: {
    trackId?: string;
    filePath: string;
  }) => Promise<{
    ok: boolean;
    filePath?: string;
    cached?: boolean;
    error?: string;
  }>;
  precomputeCompressedTracks: (params: {
    mode: "upward" | "track-leveler";
    liftThresholdDb: number;
    maxLiftDb: number;
    ratio: number;
    attackMs: number;
    releaseMs: number;
    gateThresholdDb: number;
    limiterCeilingDb: number;
    limiterReleaseMs: number;
  }) => Promise<{
    ok: boolean;
    rendered: number;
    cached: number;
    failed: number;
    eligible: number;
    ready: number;
    missing: number;
    invalidSource: number;
    missingTracks?: CompressionReadinessIssue[];
    errors?: { filePath: string; message: string }[];
    error?: string;
  }>;
  onPrecomputeCompressedProgress: (handler: (progress: {
    current: number;
    total: number;
    rendered: number;
    cached: number;
    failed: number;
    currentFile?: string | null;
    latestError?: { filePath: string; message: string } | null;
    done: boolean;
  }) => void) => () => void;
  getSearchDiversityStats: () => Promise<{
    orchestraRows: Array<{ artist: string; total: number; styles: Record<string, number> }>;
    availableOrchestraRows: Array<{
      artist: string;
      trackCount: number;
      styles: Record<string, number>;
      yearCount: number;
      tempoCount: number;
    }>;
    yearBuckets: Array<[number, number]>;
    yearStyleBuckets: Array<[number, Array<[string, number]>]>;
    tempoBuckets: Array<[number, number]>;
    tempoStyleBuckets: Array<[number, Array<[string, number]>]>;
    styleBuckets: Array<[string, number]>;
    availableYearBuckets: Array<[number, number]>;
    availableTempoBuckets: Array<[number, number]>;
    availableStyleBuckets: Array<[string, number]>;
  }>;
  getDiagnosticsPaths: () => Promise<{
    userData: string;
    waveformsDir: string;
    compressedCacheDir: string;
    ffmpegPath: string;
    ffmpegSource: "bundled" | "override" | "path";
    ffprobePath: string;
    ffprobeSource: "bundled" | "override" | "path";
    ffmpegToolsDir: string;
    playbackLogPath: string;
  }>;
  pickFfmpegToolsDir: () => Promise<string | null>;
  getFfmpegToolsDir: () => Promise<{ path: string }>;
  setFfmpegToolsDir: (path: string | null) => Promise<{ path: string }>;
  verifyCachedFiles: () => Promise<{
    ok: boolean;
    waveformFiles: number;
    waveformRemoved: number;
    compressedFiles: number;
    compressedRemoved: number;
    eligible: number;
    ready: number;
    missing: number;
    invalidSource: number;
  }>;
  getDiagnosticsLogs: (params: {
    kind: "playback" | "renderer";
    limit?: number;
  }) => Promise<{ path: string; lines: string[] }>;
  clearDiagnosticsLogs: () => Promise<{ ok: boolean }>;
  getDiagnosticsDataReadiness: () => Promise<{
    totalTracks: number;
    missingDuration: number;
    missingLoudness: number;
    missingTrimSignals: number;
    analysisErrors: number;
    missingWaveforms: number;
    compressedEligible: number;
    compressedReady: number;
    compressedMissing: number;
    compressedInvalidSource: number;
    missingCompressedTracks: CompressionReadinessIssue[];
    shortDurationTracks: SuspiciousTrackLength[];
    aggressivelyTrimmedTracks: SuspiciousTrackLength[];
  }>;
  acknowledgeDiagnosticsTrack: (payload: { id: string; issueSignature: string }) => Promise<{ ok: boolean }>;
  saveDiagnosticsTrackTrim: (payload: { id: string; startOffsetMs: number; endTrimMs: number }) => Promise<{ ok: boolean }>;
  resetDiagnosticsTrackTrim: (id: string) => Promise<{ ok: boolean; startOffsetMs?: number; endTrimMs?: number }>;
  logPlaybackDiagnostic: (params: {
    channel: "main" | "headphone";
    mode: "prep" | "live" | "edit";
    trackId: string;
    title: string;
    artist: string;
    playlistStatus: "idle" | "playing" | "paused";
    playlistIndex: number;
    trackIndex: number;
    gainSource: "gain_db" | "loudness_db" | "none";
    gainDb: number | null;
    loudnessDb: number | null;
    linearGain: number;
    correctionDb?: number;
    driftDb?: number;
    targetLoudnessDb?: number;
    expectedOutputLoudnessDb?: number | null;
    requestedOutputDeviceId?: string | null;
    requestedOutputDeviceLabel?: string | null;
    requestedOutputDeviceGroup?: string | null;
    appliedOutputDeviceId?: string | null;
    appliedOutputDeviceLabel?: string | null;
    appliedOutputDeviceGroup?: string | null;
    selectedOutputDeviceId?: string | null;
    selectedOutputDeviceLabel?: string | null;
    selectedOutputDeviceGroup?: string | null;
    storedOutputDeviceId?: string | null;
    storedOutputDeviceLabel?: string | null;
    storedOutputDeviceGroup?: string | null;
    outputRouteMethod?: string;
    outputRouteError?: string | null;
    attemptedOutputDeviceIds?: string[];
    availableOutputDevices?: Array<{
      deviceId: string;
      label: string;
      groupId: string;
    }>;
  }) => Promise<void>;
  listStyles: () => Promise<string[]>;
  listStyleDefinitions: () => Promise<Array<{ name: string; aliases: string[] }>>;
  listStyleFamilies: () => Promise<import("./style-families").StyleFamily[]>;
  replaceStyleFamilies: (families: import("./style-families").StyleFamily[]) => Promise<{ ok: boolean }>;
  getLibrarySetting: (key: string) => Promise<unknown | null>;
  setLibrarySetting: (key: string, value: unknown) => Promise<{ ok: boolean }>;
  addStyle: (name: string) => Promise<{ ok: boolean }>;
  renameStyleFamily: (from: string, to: string) => Promise<{ ok: boolean }>;
  removeStyle: (name: string) => Promise<{ ok: boolean }>;
  replaceDefaultStyles: (params: {
    oldStyles: string[];
    newStyles: string[];
  }) => Promise<{ ok: boolean }>;
  listTandas: () => Promise<TandaDetail[]>;
  getTandasByIds: (ids: string[]) => Promise<TandaDetail[]>;
  getTrackTandaUsage: (trackIds: string[]) => Promise<TrackTandaUsage[]>;
  saveTanda: (payload: {
    id: string;
    name: string;
    styles: string[];
    rating: number;
    instrumental: boolean;
    total_duration_ms: number;
    track_slots: (string | null)[];
  }) => Promise<TandaDetail>;
  deleteTanda: (id: string) => Promise<{ ok: boolean }>;
  searchTandas: (params: {
    rating?: RatingFilter;
    query: string;
    styles: string[];
    size?: number | null;
    minScore?: number;
    bpmRange?: number;
    energyDimension?: "kinetic" | "expressive";
    energyMin?: number;
    energyMax?: number;
    kineticEnergyMin?: number;
    kineticEnergyMax?: number;
    expressiveEnergyMin?: number;
    expressiveEnergyMax?: number;
  }) => Promise<TandaSearchRow[]>;
  searchTandaCount: (params: {
    rating?: RatingFilter;
    query: string;
    styles: string[];
    size?: number | null;
    minScore?: number;
    bpmRange?: number;
    energyDimension?: "kinetic" | "expressive";
    energyMin?: number;
    energyMax?: number;
    kineticEnergyMin?: number;
    kineticEnergyMax?: number;
    expressiveEnergyMin?: number;
    expressiveEnergyMax?: number;
  }) => Promise<number>;
  listCortinaSets: () => Promise<string[]>;
  listCortinas: (setName: string) => Promise<CortinaTrackRow[]>;
  searchCortinas: (params: {
    query: string;
    setName?: string;
  }) => Promise<CortinaTrackRow[]>;
  listBackgroundImages: (group?: "images" | "cortina_images") => Promise<string[]>;
  listDisplayBackgrounds: (group: "images" | "cortina_images") => Promise<Array<{ id: string; url: string }>>;
  selectDisplayBackground: (id: string | null, upcoming?: string[]) => Promise<void>;
  openDisplay: () => Promise<{ ok: boolean }>;
  getDisplayStatus: () => Promise<{
    open: boolean;
    lastPayload: DisplayUpdatePayload | null;
  }>;
  updateDisplay: (payload: DisplayUpdatePayload) => Promise<void>;
  setRemoteDisplayEnabled: (enabled: boolean) => Promise<RemoteDisplayStatus>;
  pairRemoteDisplay: (action: "start" | "submit" | "status" | "revoke", code?: string,
    remember?: boolean) => Promise<"idle" | "waiting" | "paired">;
  inviteBrowserDisplay: () => Promise<{ code: string; addresses: Array<{ address: string; qr: string }> }>;
  onDisplayUpdate: (handler: (payload: DisplayUpdatePayload) => void) => () => void;
  closeApp: () => Promise<void>;
  respondToCloseRequest: (allowed: boolean) => Promise<void>;
  onAppCloseRequest: (handler: () => void) => () => void;
  logClientError: (params: { message: string; stack?: string }) => Promise<void>;
  toggleFullscreen: () => Promise<{ fullscreen: boolean }>;
  seedE2eData: (payload: E2ESeedPayload) => Promise<{ ok: boolean }>;
  setE2eDialogResponses: (payload: {
    saveFilePaths?: string[];
    openFilePaths?: string[];
  }) => Promise<{ ok: boolean }>;
  getE2eScanSummaries: () => Promise<
    Array<{
      kind: "music" | "cortina" | "all";
      summary: ScanSummary;
    }>
  >;
};

declare global {
  interface Window {
    tanda?: AppApi;
  }
}

export {};
