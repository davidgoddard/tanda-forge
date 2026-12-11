import { describe, expect, it } from "vitest";
import { countFuzzyTracks, fetchSearchCandidates, fuzzySearchTracks } from "../app/src/main/library/search";

type MockTrack = {
  id: string;
  genre: string;
  rootKind: "music" | "cortina";
  hidden?: boolean;
  searchRepresentativeId?: string;
};

const makeMockDb = (tracks: MockTrack[]) => {
  return {
    prepare: (sql: string) => ({
      all: (...values: unknown[]) => {
        const styleSet = new Set(values as string[]);
        return tracks.filter((track) => {
          if (track.rootKind !== "music") {
            return false;
          }
          if (sql.includes("hidden_tracks") && track.hidden) {
            return false;
          }
          if (sql.includes("'same-recording'")
            && track.searchRepresentativeId && track.searchRepresentativeId !== track.id) {
            return false;
          }
          if (sql.includes("t.genre in (") && styleSet.size > 0) {
            return styleSet.has(track.genre);
          }
          return true;
        });
      },
    }),
  };
};

describe("search candidate source filtering", () => {
  it("ranks lightweight rows and hydrates only page IDs in ranked order", () => {
    const candidates = [
      { id: "a", title: "A", album: "tángo" },
      { id: "b", title: "B", album: "\u00a0TÁNGO\t" },
      { id: "c", title: "C", album: "Tángo" },
      { id: "d", title: "D", album: "Tango" },
    ];
    const reads: Array<{ sql: string; params: unknown[] }> = [];
    let albumKey: (album: string) => string;
    const db = {
      function: (_name: string, _options: unknown, normalize: typeof albumKey) => {
        albumKey = normalize;
      },
      prepare: (sql: string) => ({
        pluck: () => ({ get: () => 1 }),
        all: (...params: unknown[]) => {
          reads.push({ sql, params });
          if (!sql.includes("t.analysis_json")) {
            expect(sql).toContain("search_album_key(t.album) = ?");
            return candidates.filter(({ album }) => albumKey(album) === params[0]);
          }
          const ids = JSON.parse(String(params[0])) as string[];
          return candidates.filter(({ id }) => ids.includes(id)).reverse()
            .map((row) => ({ ...row, analysis_json: "{}" }));
        },
      }),
    } as unknown as Parameters<typeof fuzzySearchTracks>[0];
    const filters = { query: 'album:"Tángo"', styles: [], minScore: 0.19, bpmRange: 5 };

    const result = fuzzySearchTracks(db, filters, 2, 1, "title", "asc");
    expect(result.total).toBe(3);
    expect(result.page.map(({ id, analysis_json }) => [id, analysis_json]))
      .toEqual([["b", "{}"], ["c", "{}"]]);
    expect(reads).toHaveLength(2);
    expect(reads[0].sql).not.toContain("t.analysis_json");
    expect(reads[0].sql).not.toContain("t.full_path");
    expect(reads[0].params).toEqual(["tángo"]);
    expect(reads[1].params).toEqual(['["b","c"]']);
    expect(countFuzzyTracks(db, filters, "title", "asc")).toBe(3);
    expect(fuzzySearchTracks(db, filters, 2, 3, "title", "asc").page).toEqual([]);
    expect(reads).toHaveLength(2);
  });

  it("includes only music-root tracks and applies optional style filter", () => {
    const db = makeMockDb([
      { id: "music-tango", rootKind: "music", genre: "Tango" },
      { id: "music-milonga", rootKind: "music", genre: "Milonga" },
      { id: "cortina-track", rootKind: "cortina", genre: "Tango" },
    ]);

    const all = fetchSearchCandidates(db as any, []);
    expect(all.map((row: any) => row.id)).toEqual(["music-tango", "music-milonga"]);

    const tangoOnly = fetchSearchCandidates(db as any, ["Tango"]);
    expect(tangoOnly.map((row: any) => row.id)).toEqual(["music-tango"]);
  });

  it("renders one representative for identical and same-recording groups", () => {
    const db = makeMockDb([
      { id: "master", rootKind: "music", genre: "Tango", searchRepresentativeId: "master" },
      { id: "identical-copy", rootKind: "music", genre: "Tango", searchRepresentativeId: "master" },
      { id: "recording-a", rootKind: "music", genre: "Tango", searchRepresentativeId: "recording-a" },
      { id: "recording-b", rootKind: "music", genre: "Tango", searchRepresentativeId: "recording-a" },
      { id: "different-performance", rootKind: "music", genre: "Tango" },
      { id: "hidden", rootKind: "music", genre: "Tango", hidden: true },
    ]);

    const candidates = fetchSearchCandidates(db as any, []);

    expect(candidates.map((row: any) => row.id)).toEqual([
      "master", "recording-a", "different-performance",
    ]);
  });
});
