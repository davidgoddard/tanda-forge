import type { RatingFilter } from "../../shared/rating-filter";
import { buildRatingWhere, trackRatingSql } from "./rating-filter";
import Database from "better-sqlite3";
import { TrackRow } from "../../shared/types";
import { filterAndScoreTracks, parseScopedSearchQuery, type SearchTrackRow } from "./fuzzy-search";
import { buildSearchVisibilityWhere } from "../search-config";
import { findIndexedTrackCandidateIds } from "./search-index";

export type SearchFilters = {
  rating?: RatingFilter;
  query: string;
  styles: string[];
  minScore: number;
  bpmRange: number;
};

type ScoredTrack = ReturnType<typeof filterAndScoreTracks>[number];
type CachedSearch = {
  changeCount: number;
  key: string;
  rows: ScoredTrack[];
};

const scoredSearchCache = new WeakMap<Database.Database, Map<string, CachedSearch>>();
const albumMatchingRegistered = new WeakSet<Database.Database>();

const ensureAlbumMatching = (db: Database.Database) => {
  if (albumMatchingRegistered.has(db)) return;
  db.function("search_album_key", { deterministic: true }, (album: string | null) =>
    album?.trim().toLowerCase() ?? "",
  );
  albumMatchingRegistered.add(db);
};

export const invalidateTrackSearchCache = (db: Database.Database) => {
  scoredSearchCache.delete(db);
};

const getDatabaseChangeCount = (db: Database.Database) =>
  Number(db.prepare("select total_changes() as count").pluck().get() ?? 0);

const buildSearchCacheKey = (
  filters: SearchFilters,
  sortBy = "score",
  sortDir: "asc" | "desc" = "desc",
) => JSON.stringify({
  query: filters.query,
  styles: filters.styles,
  rating: filters.rating ?? null,
  minScore: filters.minScore,
  bpmRange: filters.bpmRange,
  sortBy,
  sortDir,
});

const searchColumns = `t.id, t.title, t.artist, t.artist_summary, t.singer, t.album,
  t.album_artist, t.year, t.genre, t.bpm, t.notes, t.instrumental`;
const trackSource = `from tracks t
join library_roots r on r.id = t.root_id
where r.kind = 'music' and t.deleted_at is null${buildSearchVisibilityWhere()}`;
const selectTrackSql = `select ${searchColumns}, t.full_path, t.relative_path,
  t.duration_ms, t.start_offset_ms, t.end_trim_ms, t.analysis_json,
  t.loudness_db, t.gain_db, t.tag_error, t.analysis_error
${trackSource}`;

export const findSearchCandidateIds = (
  db: Database.Database,
  filters: SearchFilters,
) => {
  const trimmed = filters.query.trim();
  const scoped = parseScopedSearchQuery(trimmed);
  if (scoped.scope === "album") return scoped.query ? null : [];
  const scopedBpm = trimmed.match(/^bpm\s*:\s*(1000|[1-9]\d{0,2})$/i);
  if (scopedBpm || /^\d{2,3}$/.test(trimmed)) {
    const bpm = Number.parseInt(scopedBpm?.[1] ?? trimmed, 10);
    return (db.prepare(
      `select id from tracks where deleted_at is null and bpm between ? and ?`,
    ).all(bpm - filters.bpmRange, bpm + filters.bpmRange) as Array<{ id: string }>)
      .map((row) => row.id);
  }
  const remainingText = trimmed
    .replace(/\binstrumental\s*:\s*(?:true|false)\b/gi, " ")
    .trim();
  if (!remainingText) return null;
  return findIndexedTrackCandidateIds(db, remainingText);
};

export const fetchSearchCandidates = (
  db: Database.Database,
  styles: string[],
  rating?: RatingFilter,
  candidateIds?: string[] | null,
  album?: string,
) => {
  const condition = buildRatingWhere(trackRatingSql, rating);
  const styleSql = styles.length ? ` and t.genre in (${styles.map(() => "?").join(", ")})` : "";
  const ratingSql = condition.sql ? ` and ${condition.sql}` : "";
  if (candidateIds && candidateIds.length === 0) return [];
  const candidateSql = candidateIds
    ? " and t.id in (select value from json_each(?))"
    : "";
  if (album !== undefined) ensureAlbumMatching(db);
  const albumSql = album === undefined ? "" : " and search_album_key(t.album) = ?";
  return db.prepare(`select ${searchColumns} ${trackSource}${styleSql}${ratingSql}${candidateSql}${albumSql}`)
    .all(
      ...styles,
      ...condition.values,
      ...(candidateIds ? [JSON.stringify(candidateIds)] : []),
      ...(album === undefined ? [] : [album.toLowerCase()]),
    ) as SearchTrackRow[];
};

export const getScoredSearchTracks = (
  db: Database.Database,
  filters: SearchFilters,
  sortBy = "score",
  sortDir: "asc" | "desc" = "desc",
) => {
  const key = buildSearchCacheKey(filters, sortBy, sortDir);
  const changeCount = getDatabaseChangeCount(db);
  let cache = scoredSearchCache.get(db);
  if (!cache) {
    cache = new Map();
    scoredSearchCache.set(db, cache);
  }
  const cached = cache.get(key);
  if (cached?.changeCount === changeCount) {
    return cached.rows;
  }
  const scoped = parseScopedSearchQuery(filters.query.trim());
  const rows = filterAndScoreTracks(
    fetchSearchCandidates(
      db,
      filters.styles,
      filters.rating,
      findSearchCandidateIds(db, filters),
      scoped.scope === "album" ? scoped.query : undefined,
    ),
    {
      query: filters.query,
      minScore: filters.minScore,
      bpmRange: filters.bpmRange,
      sortBy,
      sortDir,
    },
  );
  if (cached?.changeCount !== undefined && cached.changeCount !== changeCount) {
    cache.clear();
  }
  cache.set(key, { changeCount, key, rows });
  if (cache.size > 8) {
    cache.delete(cache.keys().next().value as string);
  }
  return rows;
};

export const fuzzySearchTracks = (
  db: Database.Database,
  filters: SearchFilters,
  limit: number,
  offset: number,
  sortBy: string,
  sortDir: "asc" | "desc",
) => {
  const scored = getScoredSearchTracks(db, filters, sortBy, sortDir);
  const total = scored.length;
  const ids = scored.slice(offset, offset + limit).map(({ track }) => track.id);
  if (ids.length === 0) return { total, page: [] as TrackRow[] };
  const rows = db.prepare(`${selectTrackSql} and t.id in (select value from json_each(?))`)
    .all(JSON.stringify(ids)) as TrackRow[];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const page = ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
  return { total, page };
};

export const countFuzzyTracks = (
  db: Database.Database,
  filters: SearchFilters,
  sortBy = "score",
  sortDir: "asc" | "desc" = "desc",
) => {
  return getScoredSearchTracks(db, filters, sortBy, sortDir).length;
};
