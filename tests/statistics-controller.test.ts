import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStatisticsController, type StatisticsControllerOptions } from "../app/src/renderer/controllers/statistics-controller";
import type { TrackRow } from "../app/src/shared/types";

const charts = vi.hoisted(() => ({ renderMiniChart: vi.fn(), renderOrchestraChart: vi.fn(), renderStyleDistributionChart: vi.fn(), renderTempoTimeline: vi.fn() }));
vi.mock("../app/src/renderer/modules/statistics-charts.js", () => ({ createStatisticsCharts: () => charts }));
beforeEach(() => vi.clearAllMocks());
const setup = (
  resolvePlaylistTracks: StatisticsControllerOptions["resolvePlaylistTracks"] =
    (item) => item?.kind === "track" ? [item.track] : [],
  resolveTandaDraft: StatisticsControllerOptions["resolveTandaDraft"] = () => null,
  energyEnabled = true,
) => {
  const options: StatisticsControllerOptions = {
    t: key => key, formatTime: String, searchDiversityModal: null,
    resolveCanonicalArtistName: name => name, getOrchestraCanonicalNames: () => [], searchDiversityOrchestraEl: null,
    runSearchQuery: vi.fn(), setSettingsOpen: vi.fn(async () => {}), searchDiversityOpportunitiesEl: null,
    searchDiversityYearEl: null, searchDiversityTempoEl: null, searchDiversityStyleEl: null,
    searchDiversityStyleGapsEl: null, searchDiversitySummaryEl: null, playlistStatsModal: null,
    playlistItems: [], resolveTandaDraft,
    resolvePlaylistTracks,
    getEffectiveTrackDurationMs: () => 120000, yearValue: () => 1940, playlistStatsPurityEl: null,
    playlistFilterTandaIds: null, playlistFilterOrchestra: null, setPlaylistFilterTextState: vi.fn(),
    playlistFilterInput: null, activateRightTab: vi.fn(), renderPlaylist: vi.fn(),
    playlistStatsOrchestraEl: null, playlistStatsYearEl: null, playlistStatsTempoEl: null,
    playlistStatsTempoTimelineEl: null,
    focusPlaylistIndex: vi.fn(),
    isEnergyEnabled: () => energyEnabled,
    getTempoSchedule: () => ({
      offsets: new Map([[0, 0], [1, 130], [2, 260]]),
      durations: new Map([[0, 120], [1, 120], [2, 120]]),
      totalSeconds: 380,
      trackGapSeconds: 0,
      startSeconds: 19 * 3600,
      formatClockTime: String,
    }),
  };
  return { options, controller: createStatisticsController(options) };
};

describe("statistics controller", () => {
  it("omits energy timeline data when the feature is disabled", () => {
    const { options, controller } = setup(undefined, undefined, false);
    options.playlistItems = [{ kind: "track", track: {
      id: "a", title: "First", kinetic_energy_score: 72, expressive_energy_score: 35,
    } as TrackRow }];
    controller.renderPlaylistStats();
    expect(charts.renderTempoTimeline.mock.lastCall?.[4].energyTimeline).toEqual([]);
  });
  it("renders the latest replaced playlist instead of a construction-time snapshot", () => {
    const { options, controller } = setup();
    controller.renderPlaylistStats();
    expect(charts.renderOrchestraChart.mock.lastCall?.[1]).toEqual([]);
    options.playlistItems = [{ kind: "track", track: { id: "a", artist: "D'Arienzo", artist_summary: "", genre: "Tango", bpm: 120 } as TrackRow }];
    controller.renderPlaylistStats();
    expect(charts.renderOrchestraChart.mock.lastCall?.[1]).toEqual([{
      label: "D'Arienzo", totalSeconds: 120, styleSeconds: { Tango: 120 }, tandaCount: 0,
    }]);
    options.playlistItems = [];
    controller.renderPlaylistStats();
    expect(charts.renderOrchestraChart.mock.lastCall?.[1]).toEqual([]);
  });

  it("builds a duration-scaled tempo timeline in playlist order", () => {
    const { options, controller } = setup();
    options.playlistItems = [
      { kind: "track", track: { id: "a", title: "First", artist: "A", genre: "Tango", bpm: 120, kinetic_energy_score: 72, expressive_energy_score: 35 } as TrackRow },
      { kind: "track", track: { id: "b", title: "Second", artist: "B", genre: "Vals", bpm: null } as TrackRow },
      { kind: "track", track: { id: "c", title: "Third", artist: "C", genre: "Milonga", bpm: 190 } as TrackRow },
    ];

    controller.renderPlaylistStats();

    expect(charts.renderTempoTimeline).toHaveBeenCalledWith(null, [
      { elapsedSeconds: 60, bpm: 120, style: "Tango", title: "First", orchestra: "A", playlistIndex: 0, trackId: "a" },
      { elapsedSeconds: 320, bpm: 190, style: "Milonga", title: "Third", orchestra: "C", playlistIndex: 2, trackId: "c" },
    ], 380, expect.any(Function), expect.objectContaining({ startSeconds: 19 * 3600 }));
    expect(charts.renderTempoTimeline.mock.lastCall?.[4].energyTimeline).toEqual([
      { playlistIndex: 0, trackId: "a", title: "First", startSeconds: 0, endSeconds: 120, kineticScore: 72, expressiveScore: 35 },
      { playlistIndex: 1, trackId: "b", title: "Second", startSeconds: 130, endSeconds: 250, kineticScore: null, expressiveScore: null },
      { playlistIndex: 2, trackId: "c", title: "Third", startSeconds: 260, endSeconds: 380, kineticScore: null, expressiveScore: null },
    ]);
  });

  it("uses scheduled tanda spans independently of BPM and leaves standalone tracks out", () => {
    const { options, controller } = setup((item) =>
      item?.kind === "tanda" ? [{ id: "a", instrumental: true, bpm: null } as TrackRow] : [],
    );
    options.playlistItems = [
      { kind: "tanda", tandaId: "a" },
      { kind: "track", track: { id: "solo" } as TrackRow },
      { kind: "tanda", tandaId: "a" },
    ];
    controller.renderPlaylistStats();
    expect(charts.renderTempoTimeline.mock.lastCall?.[1]).toEqual([]);
    expect(charts.renderTempoTimeline.mock.lastCall?.[4].vocalTimeline).toEqual([
      { playlistIndex: 0, title: "", mix: "Instrumental", startSeconds: 0, endSeconds: 120 },
      { playlistIndex: 2, title: "", mix: "Instrumental", startSeconds: 260, endSeconds: 380 },
    ]);
  });

  it("counts only scheduled track styles, including variants without BPM", () => {
    const { options, controller } = setup(
      () => [
        { id: "a", genre: "Tango - Alternative", bpm: null } as TrackRow,
        { id: "b", genre: "Tango - Traditional", bpm: null } as TrackRow,
        { id: "c", genre: "Tango - Alternative", bpm: null } as TrackRow,
      ],
      () => ({
        name: "Alternative tanda",
        styles: ["Tango - Contemporary", "Tango - Electronic", "Milonga"],
      }) as NonNullable<ReturnType<StatisticsControllerOptions["resolveTandaDraft"]>>,
    );
    options.playlistItems = [null, { kind: "tanda", tandaId: "a" }];
    controller.renderPlaylistStats();
    expect(charts.renderTempoTimeline.mock.lastCall?.[4].styleTimeline).toEqual([
      { playlistIndex: 1, startSeconds: 130, endSeconds: 250, styles: ["Tango - Alternative", "Tango - Traditional"], title: "Alternative tanda" },
    ]);
  });

  it("closes the popup and focuses the selected timeline track", () => {
    const { options, controller } = setup();
    options.playlistItems = [
      { kind: "track", track: { id: "a", title: "First", artist: "A", genre: "Tango", bpm: 120 } as TrackRow },
    ];
    controller.renderPlaylistStats();
    const select = charts.renderTempoTimeline.mock.lastCall![3] as (point: { playlistIndex: number; trackId: string }) => void;
    select({ playlistIndex: 0, trackId: "a" });
    expect(options.setPlaylistFilterTextState).toHaveBeenCalledWith("");
    expect(options.renderPlaylist).toHaveBeenCalledOnce();
    expect(options.focusPlaylistIndex).toHaveBeenCalledWith(0, "a");
  });

  it("routes orchestra selection back to the current playlist filter and UI", () => {
    const { options, controller } = setup();
    options.playlistFilterTandaIds = new Set(["old"]);
    controller.renderPlaylistStats();
    const select = charts.renderOrchestraChart.mock.lastCall![3] as (artist: string) => void;
    select("Troilo");
    expect(options.playlistFilterOrchestra).toBe("Troilo");
    expect(options.playlistFilterTandaIds).toBeNull();
    expect(options.setPlaylistFilterTextState).toHaveBeenCalledWith("Troilo");
    expect(options.activateRightTab).toHaveBeenCalledWith("playlist-tab");
    expect(options.renderPlaylist).toHaveBeenCalledOnce();
  });
});
