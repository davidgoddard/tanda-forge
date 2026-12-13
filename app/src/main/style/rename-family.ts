import type Database from "better-sqlite3";
import { composeStyleLabel, splitStyleLabel } from "../../shared/style-families";

const sources = ["imported_style", "user_style", "derived_style"] as const;

export const renameStyleFamily = (db: Database.Database, from: string, to: string) =>
  db.transaction(() => {
    if (!from || !to || [from, to].some((name) => /[-:=;/\r\n]/.test(name))) {
      return false;
    }
    if (from === to) return true;
    const rows = db.prepare([
      "select name as label from styles",
      "select style_name from tanda_styles",
      "select style_name from style_aliases",
      ...sources.map((column) => `select ${column} from tracks`),
    ].join(" union ") + " order by label").all() as { label: string | null }[];
    const labels = rows.flatMap(({ label }) => label ? [label] : []);
    const baseKey = (label: string) => splitStyleLabel(label).base.toLowerCase();
    if (labels.some((label) => baseKey(label) === to.toLowerCase())) return false;
    const aliases = db.prepare("select alias_normalized, style_name from style_aliases")
      .all() as { alias_normalized: string; style_name: string }[];
    const aliasOwners = new Map(aliases.map((row) => [row.alias_normalized, row.style_name]));
    const mappings = new Map<string, string>();
    for (const label of new Set([from, ...labels])) {
      if (baseKey(label) !== from.toLowerCase()) continue;
      const target = composeStyleLabel(to, splitStyleLabel(label).variant);
      for (const key of [label, target]) {
        const owner = aliasOwners.get(key.toLowerCase());
        if (owner && baseKey(owner) !== from.toLowerCase()) return false;
      }
      mappings.set(label, target);
    }

    const insert = db.prepare("insert or ignore into styles (name, normalized) values (?, ?)");
    const deleteStyle = db.prepare("delete from styles where name = ?");
    const moveAliases = db.prepare("update style_aliases set style_name = ? where style_name = ?");
    const addAlias = db.prepare(`insert into style_aliases (style_name, alias, alias_normalized)
      values (?, ?, ?) on conflict(alias_normalized) do update set style_name = excluded.style_name`);
    const moveTandas = db.prepare("update tanda_styles set style_name = ? where style_name = ?");
    const moveFamilyMember = db.prepare(
      "update style_family_members set style_name = ?, variant = ? where style_name = ?",
    );
    const moveTracks = sources.map((column) =>
      db.prepare(`update tracks set ${column} = ? where ${column} = ?`));
    for (const [label, target] of mappings) {
      insert.run(target, target.toLowerCase());
      moveAliases.run(target, label);
      addAlias.run(target, label, label.toLowerCase());
      moveTandas.run(target, label);
      moveFamilyMember.run(target, splitStyleLabel(target).variant, label);
      for (const move of moveTracks) move.run(target, label);
      deleteStyle.run(label);
    }
    db.prepare("update style_families set base_style = ? where lower(base_style) = lower(?)")
      .run(to, from);
    return true;
  })();
