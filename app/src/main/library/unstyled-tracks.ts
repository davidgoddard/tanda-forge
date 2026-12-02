import type Database from "better-sqlite3";

export const unstyledTrackSql = "coalesce(trim(t.genre), '') in ('', '?')";
const visibleTrackSql = "not exists (select 1 from hidden_tracks h where h.track_id = t.id)";
export const unstyledAnalysisScopeSql = `${unstyledTrackSql} and ${visibleTrackSql}`;

const musicTrackIds = (predicate: string) => `select t.id
     from tracks t
     join library_roots r on r.id = t.root_id
     where r.kind = 'music'
       and t.deleted_at is null
       and ${predicate}
       and ${visibleTrackSql}`;

const listMusicTrackIds = (db: Database.Database, predicate: string): string[] =>
  (db.prepare(`${musicTrackIds(predicate)}
    order by coalesce(t.artist, ''), coalesce(t.title, ''), t.id`).all() as Array<{ id: string }>)
    .map((row) => row.id);

export const listUnstyledTrackIds = (db: Database.Database) =>
  listMusicTrackIds(db, unstyledTrackSql);

export const replaceStyleQueueWithUnstyled = (db: Database.Database) => {
  db.transaction(() => {
    db.exec("update tracks set style_pending=0 where style_pending>0");
    db.exec(`update tracks set style_pending=1 where id in (${musicTrackIds(unstyledTrackSql)})`);
  })();
};

export const listStyleReviewTrackIds = (db: Database.Database) =>
  listMusicTrackIds(db, `json_extract(t.style_engine_result, '$.label') = 'review'
    and ((select preference from style_analysis_config where id=1) <> 'default-only' or ${unstyledTrackSql})
    and coalesce(trim(t.user_style), '') in ('', '?')`);
