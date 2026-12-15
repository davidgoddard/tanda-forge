import { describe, expect, it } from "vitest";
import {
  computeTapTempoBpm,
  formatTrackEditorBpm,
  removeEditorSearchFragment,
  resolveTrackEditorFieldSearch,
  trackEditorBpmDiffers,
  trackEditorDraftDiffers,
  type TrackEditorDraft,
} from "../app/src/renderer/modules/track-editor-view";

describe("track editor field search", () => {
  it("appends BPM to the current query while album remains an exact scoped search", () => {
    expect(resolveTrackEditorFieldSearch("bpm", "63.6", "Canaro"))
      .toEqual({ kind: "query", query: "Canaro bpm:64", fragment: "bpm:64", forceTracks: true });
    expect(resolveTrackEditorFieldSearch("bpm", "1001", "Canaro")).toBeNull();
    expect(resolveTrackEditorFieldSearch("album", ' "Live" ', "Canaro"))
      .toEqual({ kind: "query", query: 'album:' + JSON.stringify('"Live"'), fragment: 'album:' + JSON.stringify('"Live"'), forceTracks: true });
  });

  it("retains instrumental and year refinements when BPM is added", () => {
    expect(resolveTrackEditorFieldSearch(
      "bpm",
      "64",
      "instrumental:false 1941",
    )).toEqual({
      kind: "query",
      query: "instrumental:false 1941 bpm:64",
      fragment: "bpm:64",
      forceTracks: true,
    });
  });

  it("distinguishes style filters from terms appended to the current query", () => {
    expect(resolveTrackEditorFieldSearch("genre", " Tango ", "Canaro"))
      .toEqual({ kind: "style", style: "Tango" });
    expect(resolveTrackEditorFieldSearch("artist", "Canaro Alberto", "Canaro"))
      .toEqual({ kind: "query", query: "Canaro Alberto", fragment: "Canaro Alberto", forceTracks: false });
    expect(resolveTrackEditorFieldSearch("title", " ", "Canaro")).toBeNull();
  });

  it("removes only the prior value produced by the same editor field", () => {
    expect(removeEditorSearchFragment("instrumental:false 1941 bpm:60", "bpm:60"))
      .toBe("instrumental:false 1941");
  });
});

describe("track editor tap tempo", () => {
  it("returns rounded bpm from tap intervals", () => {
    expect(computeTapTempoBpm([0, 500, 1000])).toBe(120);
  });

  it("returns null for insufficient taps", () => {
    expect(computeTapTempoBpm([100])).toBeNull();
  });

  it("formats bpm the same way the editor field displays it", () => {
    expect(formatTrackEditorBpm(65.4)).toBe("65");
    expect(formatTrackEditorBpm(65.6)).toBe("66");
    expect(formatTrackEditorBpm(null)).toBe("");
  });

  it("does not mark untouched rounded bpm values as dirty", () => {
    expect(trackEditorBpmDiffers(65.4, "65")).toBe(false);
    expect(trackEditorBpmDiffers(65.6, "66")).toBe(false);
    expect(trackEditorBpmDiffers(65.4, "66")).toBe(true);
    expect(trackEditorBpmDiffers(null, "")).toBe(false);
  });

  it("compares the current form against a captured baseline draft", () => {
    const baseline: TrackEditorDraft = {
      id: "track-1",
      title: "Didi 1937",
      artist: "Roberto Firpo",
      singer: "",
      instrumental: false,
      album: "Tangazos",
      year: "1937",
      genre: "Tango",
      notes: "",
      bpm: 65,
      kineticEnergy: 45,
      expressiveEnergy: 70,
    };

    expect(trackEditorDraftDiffers(baseline, { ...baseline })).toBe(false);
    expect(trackEditorDraftDiffers(baseline, { ...baseline, genre: "Vals" })).toBe(true);
  });
});
