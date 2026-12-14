import { describe, expect, it, vi } from "vitest";
import { createNowPlayingDisplayController } from "../app/src/renderer/controllers/now-playing-display-controller";

describe("pending playback display", () => {
  it("shows the selected track and requests its waveform before playback starts", () => {
    const nowPlayingTrack = { textContent: "Old track" };
    const nowPlayingSource = { textContent: "" };
    const nowPlayingTime = { textContent: "" };
    const progress = { style: { width: "25%" } };
    const playhead = { style: { left: "25%" } };
    const updateWaveformSource = vi.fn(async () => {});
    const controller = createNowPlayingDisplayController({
      nowPlayingTrack,
      nowPlayingSource,
      nowPlayingTime,
      waveformWidgets: [{ progress, playhead }],
      getAdjustedTrimValues: () => ({ startOffsetMs: 1_000, endTrimMs: 2_000 }),
      resolveNowPlayingTrackLabel: (track: { title: string }) => track.title,
      formatTime: (seconds: number) => `${seconds}s`,
      t: (key: string, params?: Record<string, string | number>) =>
        key === "nowPlayingTime"
          ? `${params?.current}/${params?.duration}`
          : key,
      updateWaveformSource,
    } as any);

    controller.previewNowPlayingTrack("main", {
      id: "track-2",
      title: "New track",
      duration_ms: 120_000,
    } as any);

    expect(nowPlayingTrack.textContent).toBe("New track");
    expect(nowPlayingSource.textContent).toBe("nowPlayingMain");
    expect(nowPlayingTime.textContent).toBe("0s/117s");
    expect(progress.style.width).toBe("0%");
    expect(playhead.style.left).toBe("0%");
    expect(updateWaveformSource).toHaveBeenCalledWith("track-2");
  });
});
