import { describe, expect, it } from "vitest";
import { createTandaCandidateSelector } from "../app/src/renderer/controllers/tanda-candidate-selector";
import type { TrackRow } from "../app/src/shared/types";

const track = (id: string, kinetic: number, expressive: number) => ({
  id,
  title: id,
  artist: "Test Orchestra",
  artist_summary: "Test Orchestra",
  singer: "",
  instrumental: true,
  genre: "Tango",
  year: "1940",
  bpm: 64,
  kinetic_energy_score: kinetic,
  expressive_energy_score: expressive,
} as TrackRow);

describe("tanda candidate energy cohesion", () => {
  it("uses energy to complete an anchored tanda with the closest compatible track", () => {
    const tracks = [track("seed", 65, 70), track("a-far", 10, 15), track("z-near", 68, 73)];
    const selector = createTandaCandidateSelector({
      getTandaTracks: () => [],
      artistKey: (item) => item.artist_summary || item.artist || "",
      yearValue: (item) => Number(item.year) || null,
      isAutofillTrackUsed: () => false,
      validateTandaForSlot: () => ({ ok: true }),
      getDefaultTandaSize: () => 2,
      getDefaultPlaylistTandaSize: () => 2,
      getDefaultPlaylistStyles: () => ["Tango"],
      styleMatchesFilter: (style, targets) => targets.includes(style),
      normalizeTrackTitleForAutofill: (item) => item.title.toLowerCase(),
      canonicalizeStyleForMatching: (style) => style.toLowerCase(),
      cacheTrack: () => {},
      getAvailableStyles: () => ["Tango"],
      ensureTandaDraft: () => {},
      isEnergyEnabled: () => true,
    });
    const generated = selector.pickGeneratedTandaForSlot(
      null, tracks, [], new Set(), new Map(), 0, 0, new Map(),
      {
        targetCount: 2,
        targetStyles: ["Tango"],
        anchorTrackIds: ["seed"],
        preferAnchorOrchestra: true,
        reconcileSavedMatch: false,
        registerDraft: false,
      },
    );
    expect(generated?.generatedTrackIds).toEqual(["z-near"]);
  });
});
