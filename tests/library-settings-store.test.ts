import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import {
  ensureLibrarySettingsSchema,
  getLibrarySetting,
  setLibrarySetting,
} from "../app/src/main/library/settings-store";

describe("library settings store", () => {
  it("round-trips database-owned collections and playlist patterns", () => {
    const db = new Database(":memory:");
    ensureLibrarySettingsSchema(db);
    const collections = [{ id: "general", name: "General", trackIds: ["t1"], tandaIds: [] }];
    const patterns = [{ id: "p1", name: "Traditional", sequence: "3T 3V", cortina: "", size: 3 }];
    expect(setLibrarySetting(db, "clipboard.collections.v1", collections)).toBe(true);
    expect(setLibrarySetting(db, "playlist.patterns.v1", patterns)).toBe(true);
    expect(getLibrarySetting(db, "clipboard.collections.v1")).toEqual(collections);
    expect(getLibrarySetting(db, "playlist.patterns.v1")).toEqual(patterns);
    db.close();
  });

  it("returns null for missing or invalid stored JSON", () => {
    const db = new Database(":memory:");
    ensureLibrarySettingsSchema(db);
    expect(getLibrarySetting(db, "missing")).toBeNull();
    db.prepare("insert into library_settings values(?,?,?)").run("bad", "{", "now");
    expect(getLibrarySetting(db, "bad")).toBeNull();
    db.close();
  });
});
