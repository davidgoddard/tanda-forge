import { describe, expect, it } from "vitest";
import {
  CLIPBOARD_NEW_ID,
  ensureClipboardCollection,
  isPinnedClipboardCollection,
  isReadOnlyClipboardCollection,
} from "../app/src/renderer/controllers/clipboard-collections-controller";
import type { ClipboardCollection } from "../app/src/renderer/domain";

describe("clipboard collections controller", () => {
  it("inserts a missing managed collection after its predecessor", () => {
    const collections: ClipboardCollection[] = [
      { id: "general", name: "General", trackIds: [], tandaIds: [] },
      { id: "custom", name: "Custom", trackIds: [], tandaIds: [] },
    ];

    ensureClipboardCollection(
      collections,
      { id: CLIPBOARD_NEW_ID, name: "New", knownNames: ["New"] },
      "general",
    );

    expect(collections.map(({ id }) => id)).toEqual(["general", "new", "custom"]);
  });

  it("updates translated managed names without replacing user names", () => {
    const translated: ClipboardCollection[] = [
      { id: "general", name: "General", trackIds: ["track"], tandaIds: [] },
    ];
    ensureClipboardCollection(translated, {
      id: "general",
      name: "Allgemein",
      knownNames: ["General", "Allgemein"],
    });
    expect(translated[0]).toMatchObject({ name: "Allgemein", trackIds: ["track"] });

    const renamed: ClipboardCollection[] = [
      { id: "general", name: "My crate", trackIds: [], tandaIds: [] },
    ];
    ensureClipboardCollection(renamed, {
      id: "general",
      name: "Allgemein",
      knownNames: ["General", "Allgemein"],
    });
    expect(renamed[0]?.name).toBe("My crate");
  });

  it("can restore the general collection at the front", () => {
    const collections: ClipboardCollection[] = [
      { id: "custom", name: "Custom", trackIds: [], tandaIds: [] },
    ];
    ensureClipboardCollection(
      collections,
      { id: "general", name: "General", knownNames: ["General"] },
      null,
    );
    expect(collections.map(({ id }) => id)).toEqual(["general", "custom"]);
  });

  it("keeps managed collections read-only and pinned", () => {
    expect(isReadOnlyClipboardCollection(CLIPBOARD_NEW_ID)).toBe(true);
    expect(isPinnedClipboardCollection(CLIPBOARD_NEW_ID)).toBe(true);
    expect(isReadOnlyClipboardCollection("general")).toBe(false);
    expect(isPinnedClipboardCollection("general")).toBe(true);
    expect(isPinnedClipboardCollection("custom")).toBe(false);
  });
});
