import { describe, expect, it } from "vitest";
import {
  clampLastTandaOffset,
  decrementLastTandaRemainingCount,
  findPlaylistPositionForTrack,
  resolveClickStartTransitionFadeMs,
  resolveLastTandaRemainingCount,
  resolveContinuationIndexAfterEndCortina,
  resolveOverlapFadeMs,
  resolveTandaPlaylistDestination,
  resolveScheduledTransitionTimeSeconds,
  shouldEnablePlaylistStart,
  shouldPauseAfterMarkedPerformanceStop,
  shouldRouteTToOpenPlaylistTanda,
  shouldSkipClickStartGap,
  shouldPlayStandaloneTrackFromClick,
  shouldPreservePausedPerformanceResumeOnStop,
  shouldContinueAfterEndCortina,
  shouldEnablePlaylistStop,
  shouldInsertCortinaBeforeTanda,
  shouldSkipLeadInCortinaForSelectedStart,
  shouldStartPlaylistFromClick,
  shouldStopAfterMarkedLastTanda,
  shouldTreatClickStartAsIdle,
  shouldUseOverlapForGapMs,
} from "../app/src/shared/playlist-flow.js";

describe("click-start transitions", () => {
  it("uses a short outgoing fade for rapid prep-mode auditioning", () => {
    expect(resolveClickStartTransitionFadeMs("prep")).toBe(750);
  });

  it("retains the two-second edit-mode transition", () => {
    expect(resolveClickStartTransitionFadeMs("edit")).toBe(2_000);
  });

  it("leaves live-mode transitions unchanged", () => {
    expect(resolveClickStartTransitionFadeMs("live")).toBeUndefined();
  });

  it("skips the initial gap for prep and edit click-switches", () => {
    expect(shouldSkipClickStartGap("prep", false)).toBe(true);
    expect(shouldSkipClickStartGap("edit", false)).toBe(true);
    expect(shouldSkipClickStartGap("live", false)).toBe(false);
  });
});

describe("shouldRouteTToOpenPlaylistTanda", () => {
  const playlistContext = {
    editorHostTab: "playlist-tab" as const,
    activeRightTab: "playlist-tab" as const,
    openTandaIndex: 2,
    playlistLength: 3,
    openItemKind: "tanda" as const,
  };

  it("routes T to the playlist while its hosted tanda editor is open", () => {
    expect(shouldRouteTToOpenPlaylistTanda(playlistContext)).toBe(true);
  });

  it("falls back to Designer without an open playlist-hosted tanda", () => {
    expect(shouldRouteTToOpenPlaylistTanda({
      ...playlistContext,
      editorHostTab: "tanda-designer-tab",
    })).toBe(false);
    expect(shouldRouteTToOpenPlaylistTanda({
      ...playlistContext,
      openTandaIndex: null,
      openItemKind: null,
    })).toBe(false);
  });

  it("rejects stale or non-tanda playlist targets", () => {
    expect(shouldRouteTToOpenPlaylistTanda({
      ...playlistContext,
      openTandaIndex: 3,
    })).toBe(false);
    expect(shouldRouteTToOpenPlaylistTanda({
      ...playlistContext,
      openItemKind: "track",
    })).toBe(false);
  });
});

describe("resolveTandaPlaylistDestination", () => {
  it("prefers an explicitly marked target", () => {
    expect(resolveTandaPlaylistDestination(1, [{}, {}, null])).toBe(1);
  });

  it("uses the first empty slot when no target is marked", () => {
    expect(resolveTandaPlaylistDestination(null, [{}, null, {}])).toBe(1);
  });

  it("appends when there is no target or empty slot", () => {
    expect(resolveTandaPlaylistDestination(null, [{}, {}])).toBe(2);
  });
});

describe("shouldContinueAfterEndCortina", () => {
  it("returns true when new items were appended after the end cortina", () => {
    expect(shouldContinueAfterEndCortina(3, 4)).toBe(true);
  });

  it("returns false when still at the end of the playlist", () => {
    expect(shouldContinueAfterEndCortina(3, 3)).toBe(false);
  });

  it("returns false when trailing appended slots are not playable", () => {
    expect(shouldContinueAfterEndCortina(1, 3, [true, false, false])).toBe(false);
  });
});

describe("shouldInsertCortinaBeforeTanda", () => {
  it("returns false when continuing from a terminal cortina into newly appended tanda", () => {
    expect(shouldInsertCortinaBeforeTanda(true, 3, 0, false, true)).toBe(false);
  });

  it("returns true for normal tanda transitions with cortinas enabled", () => {
    expect(shouldInsertCortinaBeforeTanda(true, 2, 0, false, false)).toBe(true);
  });
});

describe("shouldSkipLeadInCortinaForSelectedStart", () => {
  it("skips selected-start lead-in only in preparation mode", () => {
    expect(
      shouldSkipLeadInCortinaForSelectedStart(true, true, 2, 0, 2),
    ).toBe(true);
    expect(
      shouldSkipLeadInCortinaForSelectedStart(false, true, 2, 0, 2),
    ).toBe(false);
  });

  it("does not skip when start is not from selected first track", () => {
    expect(
      shouldSkipLeadInCortinaForSelectedStart(true, true, 2, 1, 2),
    ).toBe(false);
    expect(
      shouldSkipLeadInCortinaForSelectedStart(true, true, 3, 0, 2),
    ).toBe(false);
    expect(
      shouldSkipLeadInCortinaForSelectedStart(true, false, 2, 0, 2),
    ).toBe(false);
  });
});

describe("shouldTreatClickStartAsIdle", () => {
  it("treats paused state with no active main playback as idle", () => {
    expect(shouldTreatClickStartAsIdle("paused", false)).toBe(true);
  });

  it("does not treat active playback as idle", () => {
    expect(shouldTreatClickStartAsIdle("playing", true)).toBe(false);
    expect(shouldTreatClickStartAsIdle("paused", true)).toBe(false);
  });
});

describe("shouldStartPlaylistFromClick", () => {
  it("allows preparation click-starts regardless of current main playback", () => {
    expect(shouldStartPlaylistFromClick("prep", false)).toBe(true);
    expect(shouldStartPlaylistFromClick("prep", true)).toBe(true);
  });

  it("allows live click-starts only when main playback is idle", () => {
    expect(shouldStartPlaylistFromClick("live", false)).toBe(true);
    expect(shouldStartPlaylistFromClick("live", true)).toBe(false);
  });

  it("blocks click-starts in edit mode", () => {
    expect(shouldStartPlaylistFromClick("edit", false)).toBe(false);
  });
});

describe("shouldPlayStandaloneTrackFromClick", () => {
  it("allows standalone track clicks only in live mode while main output is idle", () => {
    expect(shouldPlayStandaloneTrackFromClick("live", false)).toBe(true);
    expect(shouldPlayStandaloneTrackFromClick("live", true)).toBe(false);
    expect(shouldPlayStandaloneTrackFromClick("prep", false)).toBe(false);
    expect(shouldPlayStandaloneTrackFromClick("edit", false)).toBe(false);
  });
});

describe("shouldEnablePlaylistStop", () => {
  it("keeps stop enabled while playlist playback is active", () => {
    expect(shouldEnablePlaylistStop("playing", true)).toBe(true);
    expect(shouldEnablePlaylistStop("playing", false)).toBe(true);
  });

  it("keeps stop enabled for standalone main-output playback", () => {
    expect(shouldEnablePlaylistStop("idle", true)).toBe(true);
    expect(shouldEnablePlaylistStop("paused", true)).toBe(true);
  });

  it("disables stop only when nothing is actively playing", () => {
    expect(shouldEnablePlaylistStop("idle", false)).toBe(false);
    expect(shouldEnablePlaylistStop("paused", false)).toBe(false);
  });
});

describe("shouldEnablePlaylistStart", () => {
  it("disables play whenever main output is already active", () => {
    expect(shouldEnablePlaylistStart("idle", true, true, false)).toBe(false);
    expect(shouldEnablePlaylistStart("paused", true, true, true)).toBe(false);
    expect(shouldEnablePlaylistStart("playing", true, true, true)).toBe(false);
  });

  it("disables play when the playlist is already playing", () => {
    expect(shouldEnablePlaylistStart("playing", false, true, true)).toBe(false);
  });

  it("enables resume only when paused with resume state and no active output", () => {
    expect(shouldEnablePlaylistStart("paused", false, true, true)).toBe(true);
    expect(shouldEnablePlaylistStart("paused", false, true, false)).toBe(false);
  });

  it("enables idle play only when the playlist has content and nothing is active", () => {
    expect(shouldEnablePlaylistStart("idle", false, true, false)).toBe(true);
    expect(shouldEnablePlaylistStart("idle", false, false, false)).toBe(false);
  });
});

describe("shouldPreservePausedPerformanceResumeOnStop", () => {
  it("preserves paused performance-stop resume state when stopping a one-off live track", () => {
    expect(
      shouldPreservePausedPerformanceResumeOnStop("paused", true, true, true),
    ).toBe(true);
  });

  it("does not preserve state for normal idle or non-performance-stop cases", () => {
    expect(
      shouldPreservePausedPerformanceResumeOnStop("paused", true, false, true),
    ).toBe(false);
    expect(
      shouldPreservePausedPerformanceResumeOnStop("paused", false, true, true),
    ).toBe(false);
    expect(
      shouldPreservePausedPerformanceResumeOnStop("idle", true, true, true),
    ).toBe(false);
    expect(
      shouldPreservePausedPerformanceResumeOnStop("paused", true, true, false),
    ).toBe(false);
  });
});

describe("overlap helpers", () => {
  it("treats only negative gaps as overlap", () => {
    expect(shouldUseOverlapForGapMs(-1500)).toBe(true);
    expect(shouldUseOverlapForGapMs(0)).toBe(false);
    expect(shouldUseOverlapForGapMs(1200)).toBe(false);
  });

  it("derives overlap fade from the absolute negative gap", () => {
    expect(resolveOverlapFadeMs(-2200)).toBe(2200);
    expect(resolveOverlapFadeMs(0)).toBe(0);
  });

  it("schedules overlap start before playback end and never before playback start", () => {
    expect(resolveScheduledTransitionTimeSeconds(10, 0, -2_000)).toBe(8);
    expect(resolveScheduledTransitionTimeSeconds(10, 9.5, -2_000)).toBe(9.5);
    expect(resolveScheduledTransitionTimeSeconds(10, 0, 500)).toBeNull();
  });
});

describe("shouldStopAfterMarkedLastTanda", () => {
  it("stops after tanda when the countdown reaches the final tanda", () => {
    expect(shouldStopAfterMarkedLastTanda("tanda", 1)).toBe(true);
    expect(shouldStopAfterMarkedLastTanda("tanda", 0)).toBe(true);
  });

  it("does not stop for tracks or when the countdown has more tandas left", () => {
    expect(shouldStopAfterMarkedLastTanda("track", 1)).toBe(false);
    expect(shouldStopAfterMarkedLastTanda("tanda", 2)).toBe(false);
    expect(shouldStopAfterMarkedLastTanda("tanda", null)).toBe(false);
  });
});

describe("last tanda countdown helpers", () => {
  it("clamps the UI offset to the supported range", () => {
    expect(clampLastTandaOffset(Number.NaN)).toBe(1);
    expect(clampLastTandaOffset(-3)).toBe(0);
    expect(clampLastTandaOffset(7)).toBe(4);
  });

  it("converts offsets to inclusive remaining tanda counts", () => {
    expect(resolveLastTandaRemainingCount(0)).toBe(1);
    expect(resolveLastTandaRemainingCount(1)).toBe(2);
    expect(resolveLastTandaRemainingCount(4)).toBe(5);
  });

  it("counts completed tandas down to zero", () => {
    expect(decrementLastTandaRemainingCount(2)).toBe(1);
    expect(decrementLastTandaRemainingCount(1)).toBe(0);
    expect(decrementLastTandaRemainingCount(null)).toBeNull();
  });
});

describe("shouldPauseAfterMarkedPerformanceStop", () => {
  it("pauses after tanda when marked for performance stop", () => {
    expect(shouldPauseAfterMarkedPerformanceStop("tanda", true)).toBe(true);
  });

  it("does not pause for tracks or when not marked", () => {
    expect(shouldPauseAfterMarkedPerformanceStop("track", true)).toBe(false);
    expect(shouldPauseAfterMarkedPerformanceStop("tanda", false)).toBe(false);
  });
});

describe("resolveContinuationIndexAfterEndCortina", () => {
  it("continues at first unplayed playable tanda after appending during end cortina", () => {
    expect(resolveContinuationIndexAfterEndCortina(2, 0, [true, true, false])).toBe(1);
  });

  it("falls back to current index when nothing playable was appended", () => {
    expect(resolveContinuationIndexAfterEndCortina(3, 2, [true, true, true, false])).toBe(3);
  });
});

describe("findPlaylistPositionForTrack", () => {
  it("finds a direct playlist track row", () => {
    const position = findPlaylistPositionForTrack(
      [
        { kind: "track", trackId: "track-1" },
        { kind: "tanda", trackIds: ["track-2", "track-3"] },
      ],
      "track-1",
    );
    expect(position).toEqual({ itemIndex: 0, trackIndex: 0 });
  });

  it("finds a track inside a tanda", () => {
    const position = findPlaylistPositionForTrack(
      [
        { kind: "track", trackId: "track-1" },
        { kind: "tanda", trackIds: ["track-2", "track-3"] },
      ],
      "track-3",
    );
    expect(position).toEqual({ itemIndex: 1, trackIndex: 1 });
  });

  it("returns null when the track is not present", () => {
    const position = findPlaylistPositionForTrack(
      [{ kind: "tanda", trackIds: ["track-2", "track-3"] }],
      "track-9",
    );
    expect(position).toBeNull();
  });

  it("targets the actual playlist recording from a confirmed equivalent set", () => {
    const position = findPlaylistPositionForTrack(
      [{ kind: "tanda", trackIds: ["intro", "alternate-recording", "finale"] }],
      "searched-recording",
      new Set(["searched-recording", "alternate-recording"]),
    );
    expect(position).toEqual({ itemIndex: 0, trackIndex: 1 });
  });
});
