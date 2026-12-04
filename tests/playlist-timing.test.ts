import { describe, expect, it } from "vitest";
import {
  buildPlaylistTiming,
  computeCortinaDurationMs,
  computeTrackStartOffsetsMs,
} from "../app/src/shared/playlist-timing";

const item = (index: number, cortinaDurationsMs: number[] = []) => ({
  index, durationMs: 60_000, lastTrackDurationMs: 10_000, cortinaDurationsMs,
});
const config = {
  gapBetweenTracksMs: 2500,
  gapBeforeTandaMs: -4000,
  gapBeforeCortinaMs: 2000,
  closingIndex: 2,
  closingDurationsMs: [] as number[],
  leadingCortinaDurationsMs: [] as number[],
};

describe("playlist timing", () => {
  it("uses the normal inter-track gap between tandas with no cortina", () => {
    expect(buildPlaylistTiming([item(0), item(1)], config)).toEqual({
      offsets: [0, 62_500], cortinaOffsets: new Map(), totalMs: 122_500,
    });
  });

  it("uses each cortina's playable time, skips the opening gap and includes the closing row", () => {
    expect(buildPlaylistTiming([item(0, [20_000, 12_000]), item(1, [18_000])], {
      ...config, gapBeforeTandaMs: 4000, closingDurationsMs: [20_000, 45_000],
    })).toEqual({
      offsets: [36_000, 120_000],
      cortinaOffsets: new Map([[0, [0, 20_000]], [1, [98_000]], [2, [182_000, 202_000]]]),
      totalMs: 247_000,
    });
  });

  it("bounds overlaps by outgoing audio and skips overlaps across empty slots", () => {
    expect(computeTrackStartOffsetsMs([1000, 9000, 4000], -2000)).toEqual([0, 0, 7000]);
    expect(buildPlaylistTiming([item(0), item(2, [2500])], {
      ...config, closingIndex: 3, gapBeforeTandaMs: -5000, gapBeforeCortinaMs: -3000,
      closingDurationsMs: [9000],
    })).toEqual({
      offsets: [0, 60_000],
      cortinaOffsets: new Map([[2, [60_000]], [3, [117_000]]]),
      totalMs: 126_000,
    });
  });

  it("uses the trimmed end for short or full-length cortinas and subtracts the intro", () => {
    expect(computeCortinaDurationMs(40_000, 3000, 5000, 20_000)).toBe(17_000);
    expect(computeCortinaDurationMs(18_000, 3000, 5000, 20_000)).toBe(10_000);
    expect(computeCortinaDurationMs(40_000, 3000, 5000, null)).toBe(32_000);
    expect(computeCortinaDurationMs(40_000, 22_000, 5000, 20_000)).toBe(13_000);
  });
});
