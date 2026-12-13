import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import {
  attachStyleToExistingFamily,
  ensureStyleFamilySchema,
  listStyleFamilies,
  replaceStyleFamilies,
} from "../app/src/main/style/families-store";

const setup = () => {
  const db = new Database(":memory:");
  db.exec("create table styles(name text primary key, normalized text not null unique)");
  ensureStyleFamilySchema(db);
  return db;
};

describe("database-owned style families", () => {
  it("stores ordered families, concrete styles, and subtype membership atomically", () => {
    const db = setup();
    expect(replaceStyleFamilies(db, [
      { code: "T", base: "Tango", variants: ["Traditional", "Electro"] },
      { code: "O", base: "Other", variants: ["Tango"] },
    ])).toBe(true);
    expect(listStyleFamilies(db)).toEqual([
      { code: "T", base: "Tango", variants: ["Traditional", "Electro"] },
      { code: "O", base: "Other", variants: ["Tango"] },
    ]);
    expect(db.prepare("select name from styles order by name").all()).toEqual([
      { name: "Other" }, { name: "Other - Tango" }, { name: "Tango" },
      { name: "Tango - Electro" }, { name: "Tango - Traditional" },
    ]);
    db.close();
  });

  it("rejects duplicate codes and bases without replacing existing definitions", () => {
    const db = setup();
    replaceStyleFamilies(db, [{ code: "O", base: "Other", variants: ["Tango"] }]);
    expect(replaceStyleFamilies(db, [
      { code: "O", base: "Other", variants: [] },
      { code: "O", base: "Music", variants: [] },
    ])).toBe(false);
    expect(listStyleFamilies(db)).toEqual([
      { code: "O", base: "Other", variants: ["Tango"] },
    ]);
    db.close();
  });

  it("attaches a newly added concrete subtype to its database family", () => {
    const db = setup();
    replaceStyleFamilies(db, [{ code: "O", base: "Other", variants: [] }]);
    db.prepare("insert into styles(name, normalized) values(?, ?)")
      .run("Other - Salsa", "other - salsa");
    attachStyleToExistingFamily(db, "Other - Salsa");
    expect(listStyleFamilies(db)).toEqual([
      { code: "O", base: "Other", variants: ["Salsa"] },
    ]);
    db.close();
  });
});
