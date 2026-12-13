import type Database from "better-sqlite3";
import { composeStyleLabel } from "../../shared/style-families";
import { normalizeStyleName } from "../../shared/tanda-utils";
import type { StyleFamily } from "../../shared/style-families";

export const ensureStyleFamilySchema = (db: Database.Database) => {
  db.exec(`
    create table if not exists style_families (
      code text primary key,
      base_style text not null unique,
      position integer not null
    );
    create table if not exists style_family_members (
      style_name text primary key,
      family_code text not null,
      variant text not null,
      position integer not null
    );
    create index if not exists idx_style_family_members_family
      on style_family_members(family_code, position);
  `);
};

export const listStyleFamilies = (db: Database.Database): StyleFamily[] => {
  const families = db.prepare(`
    select code, base_style as base from style_families order by position, code
  `).all() as Array<{ code: string; base: string }>;
  const members = db.prepare(`
    select family_code as code, variant from style_family_members
    where variant <> '' order by family_code, position, style_name
  `).all() as Array<{ code: string; variant: string }>;
  const variants = new Map<string, string[]>();
  members.forEach((member) => {
    const list = variants.get(member.code) ?? [];
    list.push(member.variant);
    variants.set(member.code, list);
  });
  return families.map((family) => ({ ...family, variants: variants.get(family.code) ?? [] }));
};

const normalizeFamilies = (families: StyleFamily[]) => families.map((family) => ({
  code: family.code.trim().toUpperCase(),
  base: normalizeStyleName(family.base),
  variants: Array.from(new Set(family.variants.map(normalizeStyleName).filter(Boolean))),
}));

export const replaceStyleFamilies = (db: Database.Database, input: StyleFamily[]) => {
  const families = normalizeFamilies(input);
  if (families.some((family) => !/^[A-Z]{1,3}$/.test(family.code) || !family.base)) return false;
  if (new Set(families.map(({ code }) => code)).size !== families.length) return false;
  if (new Set(families.map(({ base }) => base.toLowerCase())).size !== families.length) return false;
  return db.transaction(() => {
    db.prepare("delete from style_family_members").run();
    db.prepare("delete from style_families").run();
    const addStyle = db.prepare("insert or ignore into styles(name, normalized) values(?, ?)");
    const addFamily = db.prepare(
      "insert into style_families(code, base_style, position) values(?, ?, ?)",
    );
    const addMember = db.prepare(`
      insert into style_family_members(style_name, family_code, variant, position)
      values(?, ?, ?, ?)
    `);
    families.forEach((family, familyPosition) => {
      addStyle.run(family.base, family.base.toLowerCase());
      addFamily.run(family.code, family.base, familyPosition);
      addMember.run(family.base, family.code, "", 0);
      family.variants.forEach((variant, index) => {
        const style = composeStyleLabel(family.base, variant);
        addStyle.run(style, style.toLowerCase());
        addMember.run(style, family.code, variant, index + 1);
      });
    });
    return true;
  })();
};

export const attachStyleToExistingFamily = (db: Database.Database, style: string) => {
  const normalized = normalizeStyleName(style);
  const separator = normalized.indexOf(" - ");
  if (separator < 1) return;
  const base = normalized.slice(0, separator);
  const variant = normalized.slice(separator + 3);
  const family = db.prepare("select code from style_families where lower(base_style)=lower(?)")
    .get(base) as { code: string } | undefined;
  if (!family || !variant) return;
  const position = (db.prepare(
    "select coalesce(max(position), 0) + 1 as value from style_family_members where family_code=?",
  ).get(family.code) as { value: number }).value;
  db.prepare(`
    insert into style_family_members(style_name, family_code, variant, position)
    values(?, ?, ?, ?) on conflict(style_name) do nothing
  `).run(normalized, family.code, variant, position);
};
