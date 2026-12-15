import type { RatingFilter } from "../../shared/rating-filter";
import { buildRatingWhere } from "./rating-filter";
import type Database from "better-sqlite3";
import type { TrackTandaUsage } from "../../shared/types";
import { effectiveDurationMs } from "../../shared/tanda-utils";
import { ORCHESTRA_SEED_DATA } from "../../shared/orchestra-seed";
import {
  buildOrchestraAliasIndex,
  convertSeedToRegistry,
  normalizeOrchestraText,
} from "../../shared/orchestra-registry";
import { parseScopedSearchQuery } from "./fuzzy-search";
import { buildEnergySearchWhere, getScoredSearchTracks, type SearchFilters } from "./search";

type TandaEnergyFilters = Pick<SearchFilters,
  | "energyDimension" | "energyMin" | "energyMax"
  | "kineticEnergyMin" | "kineticEnergyMax"
  | "expressiveEnergyMin" | "expressiveEnergyMax"
>;

type TandaSearchParams = TandaEnergyFilters & {
  rating?: RatingFilter;
  query: string;
  styles: string[];
  size: number | null;
  candidateIds?: string[] | null;
  trackCandidateIds?: string[];
  minScore?: number;
  bpmRange?: number;
  tandaMetadataOnly?: boolean;
};

const INSTRUMENTAL_FILTER = /\binstrumental\s*:\s*(true|false)\b/i;

const parseTandaStructuredQuery = (rawQuery: string) => {
  const instrumentalMatch = rawQuery.match(INSTRUMENTAL_FILTER);
  return {
    instrumental: instrumentalMatch ? instrumentalMatch[1].toLowerCase() === "true" : null,
    textQuery: rawQuery.replace(new RegExp(INSTRUMENTAL_FILTER.source, "gi"), " ")
      .replace(/\s+/g, " ")
      .trim(),
  };
};

const ORCHESTRA_REGISTRY = convertSeedToRegistry(ORCHESTRA_SEED_DATA);
const ORCHESTRA_ALIAS_INDEX = buildOrchestraAliasIndex(ORCHESTRA_REGISTRY);
const ORCHESTRA_BY_ID = new Map(
  ORCHESTRA_REGISTRY.map((entry) => [entry.id, entry]),
);

const resolveArtistScopedCandidates = (artistQuery: string) => {
  const trimmed = artistQuery.trim();
  if (!trimmed) {
    return [] as string[];
  }
  const normalized = normalizeOrchestraText(trimmed);
  if (!normalized) {
    return [trimmed];
  }
  const direct = ORCHESTRA_ALIAS_INDEX.get(normalized);
  if (!direct) {
    return [trimmed];
  }
  const entry = ORCHESTRA_BY_ID.get(direct);
  if (!entry) {
    return [trimmed];
  }
  return [entry.canonical, ...entry.aliases]
    .map((value) => value.trim())
    .filter((value, index, list) => value.length > 0 && list.indexOf(value) === index);
};

export type TandaSavePayload = {
  id: string;
  name: string;
  styles: string[];
  rating: number;
  instrumental: boolean;
  total_duration_ms: number;
  track_slots: (string | null)[];
};

export type TandaDetail = {
  id: string;
  name: string;
  styles: string[];
  rating: number;
  instrumental: boolean;
  total_duration_ms: number;
  slot_count: number;
  legacy_source_id: string | null;
  legacy_source_path: string | null;
  track_slots: (string | null)[];
    tracks: {
      id: string;
      title: string;
      artist: string;
      artist_summary: string;
      singer: string;
      album: string;
      genre: string;
      year: string;
      notes: string;
    full_path: string;
    instrumental: boolean | null;
    duration_ms: number;
    start_offset_ms: number;
    end_trim_ms: number;
    loudness_db: number | null;
    gain_db: number | null;
    energy_score: number | null;
    kinetic_energy_score: number | null;
    expressive_energy_score: number | null;
  }[];
};

export type TandaSearchRow = {
  id: string;
  name: string;
  styles: string[];
  rating: number;
  instrumental: boolean;
  total_duration_ms: number;
  slot_count: number;
  track_count: number;
};

export const buildTandaSearchWhere = (params: TandaSearchParams) => {
  const structured = parseTandaStructuredQuery(params.query ?? "");
  const scoped = parseScopedSearchQuery(structured.textQuery);
  const query = scoped.query.trim();
  const queryTokens = query
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
  const where: string[] = [];
  const values: unknown[] = [];
  const hasTrackCandidates = params.trackCandidateIds !== undefined;
  const tandaMetadataOnly = params.tandaMetadataOnly === true;

  if (hasTrackCandidates) {
    if (params.trackCandidateIds!.length === 0) {
      where.push("0 = 1");
    } else {
      where.push(`exists (
        select 1 from tanda_tracks matching_tt
        where matching_tt.tanda_id = tandas.id
          and matching_tt.track_id in (select value from json_each(?))
      )`);
      values.push(JSON.stringify(params.trackCandidateIds));
    }
  }

  if (tandaMetadataOnly && scoped.scope !== "all") {
    where.push("0 = 1");
  } else if (!hasTrackCandidates && scoped.scope === "album") {
    if (query) {
      where.push(`exists (
        select 1 from tanda_tracks tt
        join tracks t on t.id = tt.track_id
        where tt.tanda_id = tandas.id and lower(trim(t.album)) = lower(?)
      )`);
      values.push(query);
    } else {
      where.push("0 = 1");
    }
  } else if (!hasTrackCandidates && query) {
    const artistCandidates = resolveArtistScopedCandidates(query);
    const recognizedArtist = artistCandidates.some((candidate) =>
      /\b(?:orquesta|orchestra)\b/i.test(candidate)
    );
    const indexedTextMatch = params.candidateIds !== null
      && params.candidateIds !== undefined
      && scoped.scope === "all"
      && !recognizedArtist;
    if (scoped.scope === "artist" || recognizedArtist) {
      const candidates = artistCandidates;
      if (candidates.length > 0) {
        const artistConditions = candidates
          .map(() => "(lower(coalesce(t.artist_summary, '')) like ? or lower(coalesce(t.artist, '')) like ?)")
          .join(" or ");
        where.push(
          `exists (
            select 1 from tanda_tracks tt
            join tracks t on t.id = tt.track_id
            where tt.tanda_id = tandas.id
              and (${artistConditions})
          )`,
        );
        candidates.forEach((candidate) => {
          const like = `%${candidate.toLowerCase()}%`;
          values.push(like, like);
        });
      }
    } else if (!indexedTextMatch) {
      const tokenPredicates = queryTokens.map(
        () => tandaMetadataOnly
          ? `lower(coalesce(tandas.name, '')) like ?`
          : `(lower(coalesce(tandas.name, '')) like ? or exists (
            select 1 from tanda_tracks tt
            join tracks t on t.id = tt.track_id
            where tt.tanda_id = tandas.id
              and (
                lower(coalesce(t.title, '')) like ?
                or lower(coalesce(t.artist_summary, '')) like ?
                or lower(coalesce(t.artist, '')) like ?
                or lower(coalesce(t.singer, '')) like ?
                or lower(coalesce(t.album, '')) like ?
                or lower(coalesce(t.year, '')) like ?
                or lower(coalesce(t.genre, '')) like ?
                or lower(coalesce(t.notes, '')) like ?
                or cast(round(t.bpm) as text) like ?
              )
          ))`,
      );
      where.push(tokenPredicates.join(" and "));
      queryTokens.forEach((token) => {
        const like = `%${token.toLowerCase()}%`;
        values.push(...(tandaMetadataOnly
          ? [like]
          : [like, like, like, like, like, like, like, like, like, like]));
      });
    }
  }

  if (!hasTrackCandidates && structured.instrumental !== null) {
    if (tandaMetadataOnly) {
      where.push("coalesce(tandas.instrumental, 0) = ?");
    } else {
      where.push(`exists (
      select 1 from tanda_tracks instrumental_tt
      join tracks instrumental_t on instrumental_t.id = instrumental_tt.track_id
      where instrumental_tt.tanda_id = tandas.id
        and coalesce(instrumental_t.instrumental, 0) = ?
      )`);
    }
    values.push(structured.instrumental ? 1 : 0);
  }

  const energy = buildEnergySearchWhere(params, "energy_t");
  if (!hasTrackCandidates && energy.sql) {
    where.push(`exists (
      select 1 from tanda_tracks energy_tt
      join tracks energy_t on energy_t.id = energy_tt.track_id
      where energy_tt.tanda_id = tandas.id${energy.sql}
    )`);
    values.push(...energy.values);
  }

  if (params.candidateIds) {
    if (params.candidateIds.length === 0) {
      where.push("0 = 1");
    } else {
      where.push("tandas.id in (select value from json_each(?))");
      values.push(JSON.stringify(params.candidateIds));
    }
  }

  if (!hasTrackCandidates && params.styles.length > 0) {
    const placeholders = params.styles.map(() => "?").join(", ");
    where.push(
      `exists (
        select 1 from tanda_styles ts
        where ts.tanda_id = tandas.id and ts.style_name in (${placeholders})
      )`,
    );
    values.push(...params.styles);
  }

  const ratingCondition = buildRatingWhere("coalesce(tandas.rating, 0)", params.rating);
  if (!hasTrackCandidates && ratingCondition.sql) {
    where.push(ratingCondition.sql);
    values.push(...ratingCondition.values);
  }

  where.push("coalesce(tandas.invalid, 0) = 0");
  where.push(`not exists (
    select 1 from tanda_tracks deleted_tt
    join tracks deleted_t on deleted_t.id = deleted_tt.track_id
    where deleted_tt.tanda_id = tandas.id and deleted_t.deleted_at is not null
  )`);
  where.push(`not exists (
    select 1 from tanda_tracks hidden_tt
    join hidden_tracks hidden_t on hidden_t.track_id = hidden_tt.track_id
    where hidden_tt.tanda_id = tandas.id
  )`);

  if (params.size && Number.isFinite(params.size) && params.size >= 1) {
    where.push(`(
      select count(*) from tanda_tracks tt
      join tracks t on t.id = tt.track_id
      where tt.tanda_id = tandas.id
    ) = ?`);
    values.push(params.size);
  }

  return {
    whereSql: where.length ? `where ${where.join(" and ")}` : "",
    values,
  };
};

export const listTandas = (db: Database.Database): TandaDetail[] => {
  const rows = db
    .prepare(
      `select id, name, rating, instrumental, total_duration_ms, slot_count,
              legacy_source_id, legacy_source_path
       from tandas
       where coalesce(invalid, 0) = 0
       order by updated_at desc`,
    )
    .all() as {
    id: string;
    name: string;
    rating: number | null;
    instrumental: number | null;
    total_duration_ms: number | null;
    slot_count: number | null;
    legacy_source_id: string | null;
    legacy_source_path: string | null;
  }[];
  return getTandasByIds(db, rows.map((row) => row.id));
};

export const listRecentTandaIds = (
  db: Database.Database,
  limit: number,
): string[] => {
  const rows = db
    .prepare(
      `select id
       from tandas
       where coalesce(invalid, 0) = 0
       order by updated_at desc
       limit ?`,
    )
    .all(limit) as { id: string }[];
  return rows.map((row) => row.id);
};

export const getTandasByIds = (
  db: Database.Database,
  ids: string[],
): TandaDetail[] => {
  const filteredIds = Array.from(new Set(ids.filter(
    (id): id is string => typeof id === "string" && id.trim().length > 0,
  )));
  if (filteredIds.length === 0) {
    return [];
  }
  const idsJson = JSON.stringify(filteredIds);
  const rows = db.prepare(
    `select id, name, rating, instrumental, total_duration_ms, slot_count,
            legacy_source_id, legacy_source_path
     from tandas
     where id in (select value from json_each(?))
       and coalesce(invalid, 0) = 0
       and not exists (
         select 1 from tanda_tracks deleted_tt
         join tracks deleted_t on deleted_t.id = deleted_tt.track_id
         where deleted_tt.tanda_id = tandas.id and deleted_t.deleted_at is not null
       )`,
  ).all(idsJson) as Array<{
    id: string;
    name: string;
    rating: number | null;
    instrumental: number | null;
    total_duration_ms: number | null;
    slot_count: number | null;
    legacy_source_id: string | null;
    legacy_source_path: string | null;
  }>;
  const stylesByTanda = new Map<string, string[]>();
  (db.prepare(
    `select tanda_id, style_name from tanda_styles
     where tanda_id in (select value from json_each(?))
     order by tanda_id, style_name`,
  ).all(idsJson) as Array<{ tanda_id: string; style_name: string }>).forEach((style) => {
    const values = stylesByTanda.get(style.tanda_id) ?? [];
    values.push(style.style_name);
    stylesByTanda.set(style.tanda_id, values);
  });
  const tracksByTanda = new Map<string, Array<{
    track_id: string;
    position: number;
    title: string;
    artist: string;
    artist_summary: string;
    album: string;
    singer: string;
    genre: string;
    year: string;
    bpm: number | null;
    notes: string;
    full_path: string;
    relative_path: string;
    instrumental: number | null;
    duration_ms: number;
    start_offset_ms: number;
    end_trim_ms: number;
    loudness_db: number | null;
    gain_db: number | null;
    energy_score: number | null;
    kinetic_energy_score: number | null;
    expressive_energy_score: number | null;
  }>>();
  (db.prepare(
    `select tt.tanda_id, tt.track_id, tt.position, t.title, t.artist, t.artist_summary,
            t.album, t.genre, t.year, t.bpm, t.notes, t.full_path, t.relative_path,
            t.singer, t.instrumental, t.duration_ms, t.start_offset_ms, t.end_trim_ms,
            t.loudness_db, t.gain_db,
            (select score from energy_scores where track_id=t.id) as energy_score,
            (select kinetic_score from energy_scores where track_id=t.id) as kinetic_energy_score,
            (select expressive_score from energy_scores where track_id=t.id) as expressive_energy_score
     from tanda_tracks tt
     join tracks t on t.id = tt.track_id
     where tt.tanda_id in (select value from json_each(?)) and t.deleted_at is null
     order by tt.tanda_id, tt.position`,
  ).all(idsJson) as Array<{
    tanda_id: string;
    track_id: string;
    position: number;
    title: string;
    artist: string;
    artist_summary: string;
    album: string;
    singer: string;
    genre: string;
    year: string;
    bpm: number | null;
    notes: string;
    full_path: string;
    relative_path: string;
    instrumental: number | null;
    duration_ms: number;
    start_offset_ms: number;
    end_trim_ms: number;
    loudness_db: number | null;
    gain_db: number | null;
    energy_score: number | null;
    kinetic_energy_score: number | null;
    expressive_energy_score: number | null;
  }>).forEach((track) => {
    const values = tracksByTanda.get(track.tanda_id) ?? [];
    values.push(track);
    tracksByTanda.set(track.tanda_id, values);
  });
  const details = new Map(rows.map((row) => {
    const trackRows = tracksByTanda.get(row.id) ?? [];
    const slotCount = Math.max(
      row.slot_count ?? 0,
      trackRows.length > 0 ? Math.max(...trackRows.map((track) => track.position)) + 1 : 0,
    );
    const slots = Array.from({ length: slotCount }, () => null as string | null);
    trackRows.forEach((track) => { slots[track.position] = track.track_id; });
    const detail: TandaDetail = {
      id: row.id,
      name: row.name,
      styles: stylesByTanda.get(row.id) ?? [],
      rating: row.rating ?? 0,
      instrumental: Boolean(row.instrumental),
      total_duration_ms: row.total_duration_ms ?? 0,
      slot_count: slotCount,
      legacy_source_id: row.legacy_source_id,
      legacy_source_path: row.legacy_source_path,
      track_slots: slots,
      tracks: trackRows.map((track) => ({
        id: track.track_id,
        title: track.title,
        artist: track.artist,
        artist_summary: track.artist_summary,
        album: track.album,
        singer: track.singer,
        genre: track.genre,
        year: track.year,
        bpm: track.bpm,
        notes: track.notes,
        full_path: track.full_path,
        relative_path: track.relative_path,
        instrumental: track.instrumental === null ? null : Boolean(track.instrumental),
        duration_ms: track.duration_ms,
        start_offset_ms: track.start_offset_ms,
        end_trim_ms: track.end_trim_ms,
        loudness_db: track.loudness_db,
        gain_db: track.gain_db,
        energy_score: track.energy_score,
        kinetic_energy_score: track.kinetic_energy_score,
        expressive_energy_score: track.expressive_energy_score,
      })),
    };
    return [row.id, detail] as const;
  }));
  return filteredIds.flatMap((id) => {
    const detail = details.get(id);
    return detail ? [detail] : [];
  });
};

export const getTrackTandaUsage = (
  db: Database.Database,
  requestedTrackIds: string[],
): TrackTandaUsage[] => {
  const trackIds = Array.from(new Set(requestedTrackIds
    .filter((id): id is string => typeof id === "string" && id.trim().length > 0)))
    .slice(0, 250);
  if (trackIds.length === 0) return [];
  const seeds = trackIds.map(() => "(?, ?)").join(", ");
  const seedValues = trackIds.flatMap((trackId) => [trackId, trackId]);
  const rows = db.prepare(`
    with recursive
    seed(requested_id, track_id) as (values ${seeds}),
    connected(requested_id, track_id) as (
      select requested_id, track_id from seed
      union
      select connected.requested_id, related.track_id
      from connected
      join audio_similarity_confirmed_members member
        on member.track_id = connected.track_id
      join audio_similarity_confirmed_groups similarity_group
        on similarity_group.id = member.group_id
       and similarity_group.relationship_type in ('identical', 'same-recording')
      join audio_similarity_confirmed_members related
        on related.group_id = similarity_group.id
    )
    select connected.requested_id as requestedId,
           connected.track_id as recordingTrackId,
           tandas.id as tandaId
    from connected
    left join tanda_tracks on tanda_tracks.track_id = connected.track_id
    left join tandas on tandas.id = tanda_tracks.tanda_id
    where tanda_tracks.tanda_id is null or coalesce(tandas.invalid, 0) = 0
    order by connected.requested_id, connected.track_id, tandas.id
  `).all(...seedValues) as Array<{
    requestedId: string;
    recordingTrackId: string;
    tandaId: string | null;
  }>;
  const usage = new Map(trackIds.map((trackId) => [trackId, {
    trackId,
    recordingTrackIds: new Set<string>(),
    tandaIds: new Set<string>(),
  }]));
  rows.forEach((row) => {
    const item = usage.get(row.requestedId);
    if (!item) return;
    item.recordingTrackIds.add(row.recordingTrackId);
    if (row.tandaId) item.tandaIds.add(row.tandaId);
  });
  return trackIds.map((trackId) => {
    const item = usage.get(trackId)!;
    return {
      trackId,
      recordingTrackIds: [...item.recordingTrackIds],
      tandaIds: [...item.tandaIds],
    };
  });
};

const resolveTandaSearchIds = (
  db: Database.Database,
  params: TandaSearchParams,
): string[] => {
  const trackCandidateIds = getScoredSearchTracks(db, {
    ...params,
    query: params.query,
    styles: params.styles,
    rating: params.rating,
    minScore: params.minScore ?? 0.19,
    bpmRange: params.bpmRange ?? 5,
  }).map((entry) => entry.track.id);
  const structured = parseTandaStructuredQuery(params.query);
  const scoped = parseScopedSearchQuery(structured.textQuery);
  const searches = [buildTandaSearchWhere({
    ...params,
    trackCandidateIds,
    candidateIds: undefined,
  })];
  if (scoped.scope === "all" && !buildEnergySearchWhere(params).sql) {
    searches.push(buildTandaSearchWhere({
      ...params,
      trackCandidateIds: undefined,
      candidateIds: undefined,
      tandaMetadataOnly: true,
    }));
  }
  const ids = new Set<string>();
  searches.forEach(({ whereSql, values }) => {
    (db.prepare(`select tandas.id from tandas ${whereSql}`).all(...values) as Array<{ id: string }>)
      .forEach(({ id }) => ids.add(id));
  });
  return [...ids];
};

export const searchTandas = (
  db: Database.Database,
  params: TandaSearchParams,
): TandaSearchRow[] => {
  const ids = resolveTandaSearchIds(db, params);
  if (ids.length === 0) return [];
  const rows = db
    .prepare(
      `select tandas.id, tandas.name, tandas.rating, tandas.instrumental,
              tandas.total_duration_ms, tandas.slot_count,
              coalesce((
                select group_concat(style_name, char(31)) from (
                  select style_name from tanda_styles
                  where tanda_id = tandas.id order by style_name
                )
              ), '') as styles_text,
              (select count(*) from tanda_tracks tt
                join tracks t on t.id = tt.track_id
                where tt.tanda_id = tandas.id) as track_count
       from tandas
       where tandas.id in (select value from json_each(?))
       order by tandas.updated_at desc`,
    )
    .all(JSON.stringify(ids)) as {
    id: string;
    name: string;
    rating: number | null;
    instrumental: number | null;
    total_duration_ms: number | null;
    slot_count: number | null;
    styles_text: string;
    track_count: number;
  }[];
  return rows.map((row) => ({
      id: row.id,
      name: row.name,
      styles: row.styles_text ? row.styles_text.split(String.fromCharCode(31)) : [],
      rating: row.rating ?? 0,
      instrumental: Boolean(row.instrumental),
      total_duration_ms: row.total_duration_ms ?? 0,
      slot_count: row.slot_count ?? row.track_count,
      track_count: row.track_count,
    }));
};

export const searchTandaCount = (
  db: Database.Database,
  params: TandaSearchParams,
): number => {
  return resolveTandaSearchIds(db, params).length;
};

export const saveTanda = (
  db: Database.Database,
  payload: TandaSavePayload,
): TandaDetail => {
  const now = new Date().toISOString();
  const slotCount = payload.track_slots.length;
  const trackIds = payload.track_slots.filter(Boolean) as string[];
  const trackRows = trackIds.length
    ? (db
        .prepare(
      `select id, title, artist, artist_summary, album, genre, year, notes, full_path,
            singer, instrumental, duration_ms, start_offset_ms, end_trim_ms, loudness_db, gain_db
           from tracks where deleted_at is null and id in (${trackIds.map(() => "?").join(", ")})`,
        )
        .all(...trackIds) as TandaDetail["tracks"])
    : [];
  const trackMap = new Map(trackRows.map((track) => [track.id, track]));
  const computedDuration = payload.track_slots.reduce((sum, trackId) => {
    if (!trackId) {
      return sum;
    }
    const track = trackMap.get(trackId);
    return sum + effectiveDurationMs(track ?? null);
  }, 0);

  const transactional = db.transaction(() => {
    db.prepare(
      `insert into tandas (id, name, rating, instrumental, total_duration_ms, slot_count, invalid, updated_at)
       values (?, ?, ?, ?, ?, ?, 0, ?)
       on conflict(id) do update set
         name = excluded.name,
         rating = excluded.rating,
         instrumental = excluded.instrumental,
         total_duration_ms = excluded.total_duration_ms,
         slot_count = excluded.slot_count,
         updated_at = excluded.updated_at`,
    ).run(
      payload.id,
      payload.name,
      payload.rating,
      payload.instrumental ? 1 : 0,
      computedDuration,
      slotCount,
      now,
    );

    db.prepare("delete from tanda_tracks where tanda_id = ?").run(payload.id);
    db.prepare("delete from tanda_styles where tanda_id = ?").run(payload.id);

    payload.track_slots.forEach((trackId, index) => {
      if (!trackId) {
        return;
      }
      db.prepare(
        "insert into tanda_tracks (tanda_id, track_id, position) values (?, ?, ?)",
      ).run(payload.id, trackId, index);
    });

    payload.styles.forEach((style) => {
      db.prepare(
        "insert into tanda_styles (tanda_id, style_name) values (?, ?)",
      ).run(payload.id, style);
    });
  });

  transactional();
  const result = loadTandaDetail(db, payload.id);
  if (!result) {
    throw new Error(`Failed to load tanda ${payload.id} after save.`);
  }
  return result;
};

export const deleteTanda = (db: Database.Database, id: string) => {
  const transactional = db.transaction(() => {
    db.prepare("delete from tanda_tracks where tanda_id = ?").run(id);
    db.prepare("delete from tanda_styles where tanda_id = ?").run(id);
    db.prepare("delete from tandas where id = ?").run(id);
  });
  transactional();
};

const loadTandaDetail = (
  db: Database.Database,
  tandaId: string,
): TandaDetail | null => {
  const row = db
    .prepare(
      `select id, name, rating, instrumental, total_duration_ms, slot_count,
              legacy_source_id, legacy_source_path
       from tandas
       where id = ? and coalesce(invalid, 0) = 0
         and not exists (
           select 1 from tanda_tracks deleted_tt
           join tracks deleted_t on deleted_t.id = deleted_tt.track_id
           where deleted_tt.tanda_id = tandas.id and deleted_t.deleted_at is not null
         )`,
    )
    .get(tandaId) as {
    id: string;
    name: string;
    rating: number | null;
    instrumental: number | null;
    total_duration_ms: number | null;
    slot_count: number | null;
    legacy_source_id: string | null;
    legacy_source_path: string | null;
  } | undefined;
  if (!row) {
    return null;
  }

  const styles = db
    .prepare(
      "select style_name from tanda_styles where tanda_id = ? order by style_name",
    )
    .all(tandaId)
    .map((style) => (style as { style_name: string }).style_name);

  const trackRows = db
    .prepare(
      `select tt.track_id, tt.position, t.title, t.artist, t.artist_summary, t.album,
              t.genre, t.year, t.bpm, t.notes, t.full_path, t.relative_path, t.singer, t.instrumental, t.duration_ms, t.start_offset_ms,
              t.end_trim_ms, t.loudness_db, t.gain_db,
              (select score from energy_scores where track_id=t.id) as energy_score,
              (select kinetic_score from energy_scores where track_id=t.id) as kinetic_energy_score,
              (select expressive_score from energy_scores where track_id=t.id) as expressive_energy_score
       from tanda_tracks tt
       join tracks t on t.id = tt.track_id
       where tt.tanda_id = ? and t.deleted_at is null
       order by tt.position`,
    )
    .all(tandaId) as {
    track_id: string;
    position: number;
    title: string;
    artist: string;
    artist_summary: string;
    album: string;
    singer: string;
    genre: string;
    year: string;
    bpm: number | null;
    notes: string;
    full_path: string;
    relative_path: string;
    instrumental: number | null;
    duration_ms: number;
    start_offset_ms: number;
    end_trim_ms: number;
    loudness_db: number | null;
    gain_db: number | null;
    energy_score: number | null;
    kinetic_energy_score: number | null;
    expressive_energy_score: number | null;
  }[];

  const slotCount = Math.max(
    row.slot_count ?? 0,
    trackRows.length > 0
      ? Math.max(...trackRows.map((track) => track.position)) + 1
      : 0,
  );
  const slots = Array.from({ length: slotCount }, () => null as string | null);
  trackRows.forEach((track) => {
    slots[track.position] = track.track_id;
  });

  const tracks = trackRows.map((track) => ({
    id: track.track_id,
    title: track.title,
    artist: track.artist,
    artist_summary: track.artist_summary,
    album: track.album,
    singer: track.singer,
    genre: track.genre,
    year: track.year,
    bpm: track.bpm,
    notes: track.notes,
    full_path: track.full_path,
    relative_path: track.relative_path,
    instrumental: track.instrumental === null ? null : Boolean(track.instrumental),
    duration_ms: track.duration_ms,
    start_offset_ms: track.start_offset_ms,
    end_trim_ms: track.end_trim_ms,
    loudness_db: track.loudness_db,
    gain_db: track.gain_db,
    energy_score: track.energy_score,
    kinetic_energy_score: track.kinetic_energy_score,
    expressive_energy_score: track.expressive_energy_score,
  }));

  return {
    id: row.id,
    name: row.name,
    styles,
    rating: row.rating ?? 0,
    instrumental: Boolean(row.instrumental),
    total_duration_ms: row.total_duration_ms ?? 0,
    slot_count: slotCount,
    legacy_source_id: row.legacy_source_id,
    legacy_source_path: row.legacy_source_path,
    track_slots: slots,
    tracks,
  };
};
