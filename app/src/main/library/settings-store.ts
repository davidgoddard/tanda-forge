import type Database from "better-sqlite3";

export const ensureLibrarySettingsSchema = (db: Database.Database) => db.exec(`
  create table if not exists library_settings (
    key text primary key,
    value_json text not null,
    updated_at text not null
  );
`);

export const getLibrarySetting = (db: Database.Database, key: string): unknown | null => {
  const row = db.prepare("select value_json from library_settings where key=?")
    .get(key) as { value_json: string } | undefined;
  if (!row) return null;
  try { return JSON.parse(row.value_json); } catch { return null; }
};

export const setLibrarySetting = (db: Database.Database, key: string, value: unknown) => {
  if (!key || value === undefined) return false;
  db.prepare(`
    insert into library_settings(key,value_json,updated_at) values(?,?,?)
    on conflict(key) do update set value_json=excluded.value_json,updated_at=excluded.updated_at
  `).run(key, JSON.stringify(value), new Date().toISOString());
  return true;
};
