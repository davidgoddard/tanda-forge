import { describe, expect, it } from "vitest";
import {
  computeElapsedMsForEntry,
  isPlaylistIndexLockedDuringLive,
  isPlaylistTandaSlotLockedDuringLive,
  shouldShowDisplayNextTanda,
} from "../app/src/shared/playlist-live";

describe("playlist live timing helpers", () => {
  it("computes elapsed time within an entry", () => {
    const elapsed = computeElapsedMsForEntry({
      offsetMs: 0,
      trackDurationsMs: [180000, 120000, 180000],
      trackIndex: 1,
      gapBetweenTracksMs: 2000,
      progressMs: 30000,
    });
    expect(elapsed).toBe(180000 + 2000 + 30000);
  });

  it("clamps overlap to the outgoing track before adding live progress", () => {
    expect(computeElapsedMsForEntry({
      offsetMs: 10000, trackDurationsMs: [1000, 60000], trackIndex: 1,
      gapBetweenTracksMs: -2000, progressMs: 500,
    })).toBe(10500);
  });

  it("shows next tanda label only during active playlist playback", () => {
    expect(shouldShowDisplayNextTanda("playing")).toBe(true);
    expect(shouldShowDisplayNextTanda("paused")).toBe(false);
    expect(shouldShowDisplayNextTanda("idle")).toBe(false);
  });

  it("locks only played and current playlist items during live playback", () => {
    const context = {
      liveMode: true,
      playbackStatus: "playing" as const,
      playedThroughIndex: 1,
      currentIndex: 2,
    };
    expect(isPlaylistIndexLockedDuringLive(context, 1)).toBe(true);
    expect(isPlaylistIndexLockedDuringLive(context, 2)).toBe(true);
    expect(isPlaylistIndexLockedDuringLive(context, 3)).toBe(false);
  });

  it("locks only past/current tracks within the current tanda during live playback", () => {
    const context = {
      liveMode: true,
      playbackStatus: "playing" as const,
      playedThroughIndex: 0,
      currentIndex: 1,
      currentTrackIndex: 1,
    };
    expect(isPlaylistTandaSlotLockedDuringLive(context, 1, 0)).toBe(true);
    expect(isPlaylistTandaSlotLockedDuringLive(context, 1, 1)).toBe(true);
    expect(isPlaylistTandaSlotLockedDuringLive(context, 1, 2)).toBe(false);
    expect(isPlaylistTandaSlotLockedDuringLive(context, 2, 0)).toBe(false);
  });
});
