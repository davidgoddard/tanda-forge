import { describe, expect, it } from "vitest";
import { buildTandaSearchWhere, getTrackTandaUsage } from "../app/src/main/library/tandas";

describe("tanda search helpers", () => {
  it("returns the baseline valid-tanda filter when no filters", () => {
    const result = buildTandaSearchWhere({ query: "", styles: [], size: null });
    expect(result.whereSql).toContain("where coalesce(tandas.invalid, 0) = 0");
    expect(result.whereSql).toContain("deleted_t.deleted_at is not null");
    expect(result.values).toEqual([]);
  });

  it("builds where for query and styles using per-track token matching", () => {
    const result = buildTandaSearchWhere({
      query: "troilo 1937 64",
      styles: ["Tango", "Vals"],
      size: null,
    });
    expect(result.whereSql).toContain("lower(coalesce(tandas.name, '')) like ?");
    expect(result.whereSql).toContain("exists (");
    expect(result.whereSql).toContain("join tracks t on t.id = tt.track_id");
    expect(result.whereSql).toContain("cast(round(t.bpm) as text) like ?");
    expect(result.whereSql).toContain("and (");
    expect(result.whereSql).toContain("style_name in (?, ?)");
    const likeCount = result.values.filter(
      (value) => value === "%troilo%",
    ).length;
    expect(likeCount).toBe(10);
    const yearLikeCount = result.values.filter(
      (value) => value === "%1937%",
    ).length;
    expect(yearLikeCount).toBe(10);
    const bpmLikeCount = result.values.filter(
      (value) => value === "%64%",
    ).length;
    expect(bpmLikeCount).toBe(10);
    expect(result.values.slice(-2)).toEqual(["Tango", "Vals"]);
  });

  it("allows an unscoped saved-tanda name fallback", () => {
    const result = buildTandaSearchWhere({
      query: "Tango Trio",
      styles: [],
      size: null,
    });
    expect(result.whereSql).toContain("lower(coalesce(tandas.name, '')) like ?");
    expect(result.whereSql).toContain("join tracks t on t.id = tt.track_id");
    expect(result.values).toContain("%tango%");
    expect(result.values).toContain("%trio%");
  });

  it("matches tanda metadata without requiring a constituent track match", () => {
    const result = buildTandaSearchWhere({
      query: "Golden Age",
      styles: ["Tango"],
      size: null,
      rating: { mode: "atLeast", stars: 4 },
      tandaMetadataOnly: true,
    });
    expect(result.whereSql).toContain("lower(coalesce(tandas.name, '')) like ?");
    expect(result.whereSql).not.toContain("join tracks t on t.id = tt.track_id");
    expect(result.whereSql).toContain("style_name in (?)");
    expect(result.whereSql).toContain("coalesce(tandas.rating, 0) >= ?");
    expect(result.values).toContain("%golden%");
    expect(result.values).toContain("%age%");
    expect(result.values).toContain("Tango");
    expect(result.values).toContain(4);
  });

  it("uses a complete matching-track result without also requiring tanda metadata", () => {
    const result = buildTandaSearchWhere({
      query: "Pugliese",
      styles: ["Tango"],
      size: null,
      rating: { mode: "atLeast", stars: 4 },
      trackCandidateIds: ["matching-track"],
    });
    expect(result.whereSql).toContain("matching_tt.track_id in");
    expect(result.whereSql).not.toContain("tandas.rating");
    expect(result.whereSql).not.toContain("tanda_styles");
    expect(result.values).toEqual([JSON.stringify(["matching-track"])]);
  });

  it("applies instrumental searches to constituent tracks and removes the structured token from text search", () => {
    const result = buildTandaSearchWhere({
      query: "instrumental:false",
      styles: [],
      size: null,
    });
    expect(result.whereSql).toContain("instrumental_t.instrumental");
    expect(result.whereSql).not.toContain("like ?");
    expect(result.values).toContain(0);
  });

  it("applies both energy ranges to the same constituent track", () => {
    const result = buildTandaSearchWhere({
      query: "",
      styles: [],
      size: null,
      kineticEnergyMin: 20,
      kineticEnergyMax: 30,
      expressiveEnergyMin: 70,
      expressiveEnergyMax: 80,
    });
    expect(result.whereSql).toContain("join tracks energy_t on energy_t.id = energy_tt.track_id");
    expect(result.whereSql).toContain("kinetic_score");
    expect(result.whereSql).toContain("expressive_score");
    expect(result.values).toEqual([20, 30, 70, 80]);
  });

  it("builds artist-scoped query against track artist fields only", () => {
    const result = buildTandaSearchWhere({
      query: "artist: Juan Maglio",
      styles: [],
      size: null,
    });
    expect(result.whereSql).toContain("join tracks t on t.id = tt.track_id");
    expect(result.whereSql).toContain("t.artist_summary");
    expect(result.whereSql).toContain("t.artist");
    expect(result.whereSql).not.toContain("t.title like");
    expect(result.values.length).toBeGreaterThanOrEqual(2);
  });

  it("treats a registered orchestra name as an artist-only query", () => {
    const result = buildTandaSearchWhere({
      query: "Miguel Calo",
      styles: [],
      size: null,
    });
    expect(result.whereSql).toContain("t.artist_summary");
    expect(result.whereSql).toContain("t.artist");
    expect(result.whereSql).not.toContain("lower(coalesce(tandas.name, '')) like ?");
    expect(result.values).toContain("%miguel caló%");
    expect(result.values).toContain("%miguel calo%");
  });

  it("filters out invalid tandas and matches requested actual track count", () => {
    const result = buildTandaSearchWhere({
      query: "",
      styles: [],
      size: 4,
    });
    expect(result.whereSql).toContain("coalesce(tandas.invalid, 0) = 0");
    expect(result.whereSql).toContain("select count(*) from tanda_tracks tt");
    expect(result.whereSql).toContain("join tracks t on t.id = tt.track_id");
    expect(result.values).toEqual([4]);
  });

  it("counts persisted tandas across identical and same-recording versions", () => {
    let query = "";
    let values: unknown[] = [];
    const db = {
      prepare: (sql: string) => {
        query = sql;
        return {
          all: (...params: unknown[]) => {
            values = params;
            return [
              { requestedId: "a", recordingTrackId: "a", tandaId: "one" },
              { requestedId: "a", recordingTrackId: "b", tandaId: null },
              { requestedId: "a", recordingTrackId: "c", tandaId: "two" },
              { requestedId: "d", recordingTrackId: "d", tandaId: null },
            ];
          },
        };
      },
    };
    expect(getTrackTandaUsage(db as never, ["a", "d"])).toEqual([
      {
        trackId: "a",
        recordingTrackIds: ["a", "b", "c"],
        tandaIds: ["one", "two"],
      },
      { trackId: "d", recordingTrackIds: ["d"], tandaIds: [] },
    ]);
    expect(query).toContain("with recursive");
    expect(query).toContain("relationship_type in ('identical', 'same-recording')");
    expect(query).toContain("coalesce(tandas.invalid, 0) = 0");
    expect(values).toEqual(["a", "a", "d", "d"]);
  });
});
