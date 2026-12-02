import { ensureBpmSchema, setBpmConfig } from "../app/src/main/bpm/store";
import { ensureStyleAnalysisSchema, setStyleConfig } from "../app/src/main/style/store";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { describe, expect, it } from "vitest";
import {
  approveCandidateSubset,
  buildConfirmedAudioSimilarityLookup,
  confirmAudioSimilarityGroup,
  detachTrackFromConfirmedAudioSimilarityGroup,
  ensureAudioSimilaritySchema,
  getAudioSimilarityReport,
  getAudioSimilarityIntegrity,
  listConfirmedAudioSimilarityGroups,
  reconsiderAudioSimilarityPair,
  rejectAudioSimilarityPair,
  replicateAudioSimilarityMetadata,
  replaceAudioSimilarityTandaTrack,
  replaceAudioSimilarityTandaReferences,
  recoverInterruptedAudioSimilarityRuns,
  setTrackHidden,
  undoAudioSimilarityMetadata,
  withdrawConfirmedAudioSimilarityGroup,
} from "../app/src/main/audio-similarity/store";
import { getAudioSimilarityStatus } from "../app/src/main/audio-similarity/service";
import { AUDIO_SIMILARITY_ALGORITHM_VERSION } from "../app/src/shared/audio-similarity";

const sqlValue = (value: unknown) => {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
};

const bindSql = (sql: string, values: unknown[]) => {
  let index = 0;
  return sql.replace(/\?/g, () => sqlValue(values[index++]));
};

type CliDatabase = ReturnType<typeof createDatabase>;

const createDatabase = () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "tanda-similarity-test-"));
  const file = path.join(directory, "test.db");
  const execute = (sql: string) => execFileSync("sqlite3", ["-json", file, sql], {
    encoding: "utf8",
  }).trim();
  const database = {
    exec: (sql: string) => { execute(sql); },
    prepare: (sql: string) => ({
      all: (...values: unknown[]) => {
        const output = execute(bindSql(sql, values));
        return output ? JSON.parse(output) : [];
      },
      get: (...values: unknown[]) => {
        const output = execute(bindSql(sql, values));
        return output ? JSON.parse(output)[0] : undefined;
      },
      run: (...values: unknown[]) => {
        const output = execute(`${bindSql(sql, values)}; select changes() as changes;`);
        return output ? JSON.parse(output).at(-1) : { changes: 0 };
      },
    }),
    transaction: <T>(operation: () => T) => () => operation(),
    close: () => fs.rmSync(directory, { recursive: true, force: true }),
  };
  database.exec(`
    create table library_roots (id text primary key, kind text not null);
    create table tracks (
      id text primary key, root_id text not null, full_path text not null,
      relative_path text, file_hash text not null, file_size integer,
      file_mtime_ms integer, title text, artist text, artist_summary text,
      singer text, album text, year text, genre text, bpm real, notes text,
      instrumental integer, duration_ms integer, start_offset_ms integer,
      end_trim_ms integer, loudness_db real, gain_db real,
      deleted_at text, updated_at text
    );
    create table tandas (
      id text primary key, name text not null, slot_count integer default 0,
      total_duration_ms integer default 0, invalid integer default 0,
      updated_at text
    );
    create table tanda_tracks (tanda_id text, track_id text, position integer);
    create table playlists (id text primary key, name text, updated_at text);
    create table playlist_items (playlist_id text, tanda_id text);
    insert into library_roots values ('root', 'music');
  `);
  ensureAudioSimilaritySchema(database as never);
  return database;
};

const addTrack = (
  database: CliDatabase,
  id: string,
  overrides: Record<string, unknown> = {},
) => {
  const row = {
    id,
    fullPath: `/music/${id}.flac`,
    fileHash: `hash-${id}`,
    title: `Title ${id}`,
    artist: `Artist ${id}`,
    durationMs: 180_000,
    startOffsetMs: 1_000,
    endTrimMs: 2_000,
    ...overrides,
  };
  database.prepare(`insert into tracks
    (id, root_id, full_path, relative_path, file_hash, file_size, file_mtime_ms,
     title, artist, duration_ms, start_offset_ms, end_trim_ms, updated_at)
    values (?, 'root', ?, ?, ?, 100, 200, ?, ?, ?, ?, ?, 'now')`).run(
      row.id, row.fullPath, `${id}.flac`, row.fileHash, row.title, row.artist,
      row.durationMs, row.startOffsetMs, row.endTrimMs,
    );
};

describe("audio similarity persistence", () => {
  it("keeps equivalence inactive when no relationships have been confirmed", () => {
    expect(buildConfirmedAudioSimilarityLookup([])).toEqual(new Map());
  });
  it("defines every persistent lifecycle and decision table", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "app/src/main/audio-similarity/store.ts"),
      "utf8",
    );
    for (const table of [
      "audio_similarity_runs",
      "audio_similarity_features",
      "audio_similarity_failures",
      "audio_similarity_candidate_groups",
      "audio_similarity_candidate_members",
      "audio_similarity_candidate_edges",
      "audio_similarity_confirmed_groups",
      "audio_similarity_confirmed_members",
      "audio_similarity_rejections",
      "hidden_tracks",
    ]) {
      expect(source).toContain(`create table if not exists ${table}`);
    }
  });

  it("wires the full-page report and excludes hidden tracks from selection queries", () => {
    const html = fs.readFileSync(
      path.join(process.cwd(), "app/src/renderer/index.html"), "utf8",
    );
    const search = fs.readFileSync(
      path.join(process.cwd(), "app/src/main/library/search.ts"), "utf8",
    );
    const searchConfig = fs.readFileSync(
      path.join(process.cwd(), "app/src/main/search-config.ts"), "utf8",
    );
    const tandas = fs.readFileSync(
      path.join(process.cwd(), "app/src/main/library/tandas.ts"), "utf8",
    );
    expect(html).toContain('id="open-audio-similarity"');
    expect(html).toContain('id="audio-similarity-page"');
    expect(search).toContain("buildSearchVisibilityWhere()");
    expect(searchConfig).toContain("not exists (select 1 from hidden_tracks");
    expect(searchConfig).toContain("search_group.relationship_type in ('identical', 'same-recording')");
    expect(tandas).toContain("join hidden_tracks");
  });

  it("includes normalization metadata for affected-tanda context auditions", () => {
    const database = createDatabase();
    addTrack(database, "candidate");
    addTrack(database, "context");
    database.prepare("update tracks set loudness_db = ?, gain_db = ? where id = ?")
      .run(-19.5, 3.5, "context");
    database.prepare("insert into tandas (id, name) values (?, ?)").run("tanda", "Test tanda");
    database.prepare("insert into tanda_tracks values (?, ?, ?)").run("tanda", "candidate", 0);
    database.prepare("insert into tanda_tracks values (?, ?, ?)").run("tanda", "context", 1);
    database.prepare(`insert into audio_similarity_candidate_groups
      (id, run_id, confidence, created_at, updated_at) values (?, ?, ?, 'now', 'now')`)
      .run("group", "run", 0.9);
    database.prepare("insert into audio_similarity_candidate_members values (?, ?)")
      .run("group", "candidate");
    database.prepare("insert into audio_similarity_candidate_members values (?, ?)")
      .run("group", "context");

    const report = getAudioSimilarityReport(database as never);
    expect(report.candidateGroups[0].members[0].usages[0].contextTracks[1])
      .toMatchObject({ trackId: "context", loudnessDb: -19.5, gainDb: 3.5 });
    database.close();
  });

  it("builds symmetric, group-wide equivalence without linking other groups", () => {
    const lookup = buildConfirmedAudioSimilarityLookup([
      {
        id: "group-one",
        relationshipType: "same-composition",
        preferredTrackId: null,
        trackIds: ["a", "b", "c"],
        updatedAt: "one",
      },
      {
        id: "group-two",
        relationshipType: "same-recording",
        preferredTrackId: "d",
        trackIds: ["d", "e"],
        updatedAt: "two",
      },
      {
        id: "group-three",
        relationshipType: "same-orchestra",
        preferredTrackId: null,
        trackIds: ["f", "g"],
        updatedAt: "three",
      },
    ]);

    expect([...lookup.get("a")!]).toEqual(["a", "b", "c"]);
    expect([...lookup.get("c")!]).toEqual(["a", "b", "c"]);
    expect(lookup.get("a")!.has("d")).toBe(false);
    expect([...lookup.get("e")!]).toEqual(["d", "e"]);
    expect([...lookup.get("g")!]).toEqual(["f", "g"]);
  });

  it("runs schema migration repeatedly and creates the required indexes", () => {
    const database = createDatabase();
    expect(() => ensureAudioSimilaritySchema(database as never)).not.toThrow();
    const indexes = database.prepare(
      "select name from sqlite_master where type = 'index' and name like 'idx_audio_%'",
    ).all() as Array<{ name: string }>;
    expect(indexes.map((row) => row.name).sort()).toEqual(expect.arrayContaining([
      "idx_audio_candidate_groups_run",
      "idx_audio_candidate_members_track",
      "idx_audio_confirmed_members_group",
      "idx_audio_failures_run",
      "idx_audio_features_version",
    ]));
    database.close();
  });

  it("migrates released single-group membership without losing confirmations", () => {
    const database = createDatabase();
    database.exec(`
      drop table audio_similarity_confirmed_members;
      create table audio_similarity_confirmed_members (
        group_id text not null, track_id text not null unique,
        primary key (group_id, track_id)
      );
      insert into audio_similarity_confirmed_groups values
        ('legacy', 'identical', 'a', 'now', 'now');
      insert into audio_similarity_confirmed_members values ('legacy', 'a'), ('legacy', 'b');
    `);
    ensureAudioSimilaritySchema(database as never);
    database.prepare("insert into audio_similarity_confirmed_members values (?, ?)")
      .run("nested", "a");
    expect(database.prepare(`select group_id as groupId, track_id as trackId
      from audio_similarity_confirmed_members order by group_id, track_id`).all()).toEqual([
      { groupId: "legacy", trackId: "a" },
      { groupId: "legacy", trackId: "b" },
      { groupId: "nested", trackId: "a" },
    ]);
    database.close();
  });

  it("supports hierarchical approval, explicit rejection, detachment, reconsideration, and withdrawal", () => {
    const database = createDatabase();
    ["a", "b", "c", "d"].forEach((id) => addTrack(database, id));

    const firstGroup = approveCandidateSubset(
      database as never, ["a", "b", "c"], ["a", "b"], "same-composition",
    );
    expect(listConfirmedAudioSimilarityGroups(database as never)).toEqual([
      { id: firstGroup, relationshipType: "same-composition", preferredTrackId: null,
        trackIds: ["a", "b"], updatedAt: expect.any(String) },
    ]);
    expect(database.prepare("select left_track_id, right_track_id from audio_similarity_rejections order by 1, 2").all())
      .toEqual([]);

    rejectAudioSimilarityPair(database as never, "a", "c");
    reconsiderAudioSimilarityPair(database as never, "c", "a");
    expect(database.prepare("select count(*) as count from audio_similarity_rejections").get())
      .toEqual({ count: 0 });

    const secondGroup = confirmAudioSimilarityGroup(
      database as never, ["a", "b", "c"], "identical", "b",
    );
    detachTrackFromConfirmedAudioSimilarityGroup(database as never, secondGroup, "c", true);
    expect(listConfirmedAudioSimilarityGroups(database as never)
      .find((group) => group.id === secondGroup)).toMatchObject({
      relationshipType: "identical", preferredTrackId: "b", trackIds: ["a", "b"],
    });
    expect(database.prepare("select count(*) as count from audio_similarity_rejections").get())
      .toEqual({ count: 2 });

    rejectAudioSimilarityPair(database as never, "a", "d");
    expect(database.prepare("select count(*) as count from audio_similarity_rejections").get())
      .toEqual({ count: 3 });
    withdrawConfirmedAudioSimilarityGroup(database as never, secondGroup);
    expect(listConfirmedAudioSimilarityGroups(database as never)).toEqual([
      { id: firstGroup, relationshipType: "same-composition", preferredTrackId: null,
        trackIds: ["a", "b"], updatedAt: expect.any(String) },
    ]);
    database.close();
  });

  it("preserves an identical subset inside a same-recording group of three or more tracks", () => {
    const database = createDatabase();
    ["a", "b", "c", "d"].forEach((id) => addTrack(database, id));
    const identical = confirmAudioSimilarityGroup(database as never, ["a", "b"], "identical", "b");
    const recording = confirmAudioSimilarityGroup(
      database as never, ["a", "b", "c", "d"], "same-recording",
    );

    expect(listConfirmedAudioSimilarityGroups(database as never)).toEqual([
      { id: recording, relationshipType: "same-recording", preferredTrackId: "b",
        trackIds: ["a", "b", "c", "d"], updatedAt: expect.any(String) },
      { id: identical, relationshipType: "identical", preferredTrackId: "b",
        trackIds: ["a", "b"], updatedAt: expect.any(String) },
    ]);
    expect([...buildConfirmedAudioSimilarityLookup(
      listConfirmedAudioSimilarityGroups(database as never),
    ).get("a")!]).toEqual(["a", "b", "c", "d"]);
    database.close();
  });

  it("lists the most recently processed confirmed group first", () => {
    const database = createDatabase();
    ["a", "b", "c", "d"].forEach((id) => addTrack(database, id));
    const older = confirmAudioSimilarityGroup(
      database as never, ["a", "b"], "identical", "a",
    );
    const newer = confirmAudioSimilarityGroup(
      database as never, ["c", "d"], "identical", "c",
    );
    database.prepare(`update audio_similarity_confirmed_groups
      set updated_at = '2026-01-01T00:00:00.000Z' where id = ?`).run(older);
    database.prepare(`update audio_similarity_confirmed_groups
      set updated_at = '2026-01-02T00:00:00.000Z' where id = ?`).run(newer);

    expect(listConfirmedAudioSimilarityGroups(database as never).map((group) => group.id))
      .toEqual([newer, older]);
    database.close();
  });

  it("hides reversibly and protects non-replicable metadata fields", () => {
    const database = createDatabase();
    addTrack(database, "source", { title: "Canonical title" });
    addTrack(database, "target", { title: "Old title" });

    setTrackHidden(database as never, "target", true);
    expect(database.prepare("select track_id from hidden_tracks").all())
      .toEqual([{ track_id: "target" }]);
    setTrackHidden(database as never, "target", false);
    expect(database.prepare("select track_id from hidden_tracks").all()).toEqual([]);

    const mutation = replicateAudioSimilarityMetadata(
      database as never, "source", ["target"], "title",
    );
    expect(mutation).toMatchObject({
      updated: 1,
      conflicts: [],
      changes: [{ trackId: "target", field: "title", oldValue: "Old title", newValue: "Canonical title" }],
    });
    expect(database.prepare("select title from tracks where id = 'target'").get())
      .toEqual({ title: "Canonical title" });
    expect(undoAudioSimilarityMetadata(database as never, mutation.changes)).toMatchObject({
      updated: 1,
      conflicts: [],
    });
    expect(database.prepare("select title from tracks where id = 'target'").get())
      .toEqual({ title: "Old title" });
    expect(() => replicateAudioSimilarityMetadata(
      database as never, "source", ["target"], "full_path" as never,
    )).toThrow("cannot be replicated");
    expect(() => replicateAudioSimilarityMetadata(
      database as never, "source", ["target"], "album" as never,
    )).toThrow("cannot be replicated");
    database.close();
  });

  it("removes hidden members and their edges from outstanding candidates", () => {
    const database = createDatabase();
    ["a", "b", "c"].forEach((id) => addTrack(database, id));
    database.prepare(`insert into audio_similarity_candidate_groups
      (id, run_id, confidence, created_at, updated_at)
      values ('group', 'run', 1, 'now', 'now')`).run();
    ["a", "b", "c"].forEach((id) => database.prepare(
      "insert into audio_similarity_candidate_members values ('group', ?)",
    ).run(id));
    for (const [left, right] of [["a", "b"], ["a", "c"], ["b", "c"]]) {
      database.prepare(`insert into audio_similarity_candidate_edges
        (group_id, left_track_id, right_track_id, score, envelope_score,
         chroma_score, transition_score, coarse_score, pitch_shift, decision, updated_at)
        values ('group', ?, ?, 1, 1, 1, 1, 1, 0, 'pending', 'now')`).run(left, right);
    }

    setTrackHidden(database as never, "b", true);
    setTrackHidden(database as never, "c", true);
    expect(getAudioSimilarityReport(database as never).candidateGroups).toEqual([]);

    setTrackHidden(database as never, "b", false);
    const restored = getAudioSimilarityReport(database as never).candidateGroups[0];
    expect(restored.members.map((member) => member.trackId)).toEqual(["a", "b"]);
    expect(restored.edges).toHaveLength(1);
    expect(restored.edges[0]).toMatchObject({ leftTrackId: "a", rightTrackId: "b" });
    database.close();
  });

  it("restores boolean and null instrumental metadata with SQLite-safe values", () => {
    const database = createDatabase();
    addTrack(database, "instrumental-source");
    addTrack(database, "instrumental-target");
    addTrack(database, "unknown-target");
    database.prepare("update tracks set instrumental = 0 where id = ?")
      .run("instrumental-source");
    database.prepare("update tracks set instrumental = 1 where id = ?")
      .run("instrumental-target");
    database.prepare("update tracks set instrumental = null where id = ?")
      .run("unknown-target");

    const mutation = replicateAudioSimilarityMetadata(
      database as never,
      "instrumental-source",
      ["instrumental-target", "unknown-target"],
      "instrumental",
    );
    expect(mutation.changes).toEqual([
      {
        trackId: "instrumental-target",
        field: "instrumental",
        oldValue: true,
        newValue: false,
      },
      {
        trackId: "unknown-target",
        field: "instrumental",
        oldValue: null,
        newValue: false,
      },
    ]);

    expect(undoAudioSimilarityMetadata(database as never, mutation.changes))
      .toMatchObject({ updated: 2, conflicts: [] });
    expect(database.prepare(
      "select id, instrumental from tracks where id in (?, ?) order by id",
    ).all("instrumental-target", "unknown-target")).toEqual([
      { id: "instrumental-target", instrumental: 1 },
      { id: "unknown-target", instrumental: null },
    ]);
    database.close();
  });

  it("replaces one tanda position and recomputes its dependent summary", () => {
    const database = createDatabase();
    addTrack(database, "old", { durationMs: 100_000, startOffsetMs: 1_000, endTrimMs: 1_000 });
    addTrack(database, "other", { durationMs: 120_000, startOffsetMs: 0, endTrimMs: 2_000 });
    addTrack(database, "replacement", { durationMs: 150_000, startOffsetMs: 5_000, endTrimMs: 5_000 });
    database.exec(`
      insert into tandas values ('tanda', 'Tanda', 2, 0, 1, 'old');
      insert into tanda_tracks values ('tanda', 'old', 0), ('tanda', 'other', 1);
    `);

    replaceAudioSimilarityTandaTrack(database as never, "tanda", 0, "replacement");
    expect(database.prepare("select track_id from tanda_tracks where tanda_id = 'tanda' order by position").all())
      .toEqual([{ track_id: "replacement" }, { track_id: "other" }]);
    expect(database.prepare("select slot_count, total_duration_ms, invalid from tandas where id = 'tanda'").get())
      .toEqual({ slot_count: 2, total_duration_ms: 258_000, invalid: 0 });
    database.close();
  });

  it("validates every selected tanda use before applying a bulk replacement", () => {
    const database = createDatabase();
    addTrack(database, "old");
    addTrack(database, "replacement");
    database.exec(`
      insert into tandas values ('one', 'One', 1, 0, 0, 'old');
      insert into tandas values ('two', 'Two', 1, 0, 0, 'old');
      insert into tanda_tracks values ('one', 'old', 0), ('two', 'old', 0);
    `);
    expect(() => replaceAudioSimilarityTandaReferences(database as never, [
      { tandaId: "one", position: 0 },
      { tandaId: "missing", position: 0 },
    ], "replacement")).toThrow("no longer available");
    expect(database.prepare("select track_id from tanda_tracks order by tanda_id").all())
      .toEqual([{ track_id: "old" }, { track_id: "old" }]);

    expect(replaceAudioSimilarityTandaReferences(database as never, [
      { tandaId: "one", position: 0 },
      { tandaId: "two", position: 0 },
    ], "replacement")).toEqual({ updated: 2 });
    expect(database.prepare("select track_id from tanda_tracks order by tanda_id").all())
      .toEqual([{ track_id: "replacement" }, { track_id: "replacement" }]);
    database.close();
  });

  it("counts missing, changed, and algorithm-version-stale features", () => {
    const database = createDatabase();
    ["missing", "changed", "old-version", "fresh"].forEach((id) => addTrack(database, id));
    const insert = database.prepare(`insert into audio_similarity_features
      (track_id, algorithm_version, file_hash, file_size, file_mtime_ms,
       effective_duration_ms, envelope_json, chroma_json, transition_json,
       coarse_json, updated_at) values (?, ?, ?, 100, 200, 1, '[]', '[]', '[]', '[]', 'now')`);
    insert.run("changed", AUDIO_SIMILARITY_ALGORITHM_VERSION, "wrong-hash");
    insert.run("old-version", AUDIO_SIMILARITY_ALGORITHM_VERSION - 1, "hash-old-version");
    insert.run("fresh", AUDIO_SIMILARITY_ALGORITHM_VERSION, "hash-fresh");

    expect(getAudioSimilarityStatus(database as never).staleTracks).toBe(3);
    expect(getAudioSimilarityIntegrity(database as never)).toMatchObject({
      algorithmVersion: AUDIO_SIMILARITY_ALGORITHM_VERSION,
      activeTracks: 4,
      readyTracks: 1,
      staleTracks: 3,
      orphanedFeatures: 0,
      orphanedConfirmedMembers: 0,
      healthy: false,
    });
    database.prepare(`insert into audio_similarity_features
      (track_id, algorithm_version, file_hash, effective_duration_ms,
       envelope_json, chroma_json, transition_json, coarse_json, updated_at)
      values ('removed', ?, 'removed', 1, '[]', '[]', '[]', '[]', 'now')`)
      .run(AUDIO_SIMILARITY_ALGORITHM_VERSION);
    database.prepare(`insert into audio_similarity_confirmed_groups
      (id, relationship_type, created_at, updated_at)
      values ('orphan-group', 'same-recording', 'now', 'now')`).run();
    database.prepare(`insert into audio_similarity_confirmed_members
      (group_id, track_id) values ('orphan-group', 'removed')`).run();
    expect(getAudioSimilarityIntegrity(database as never)).toMatchObject({
      orphanedFeatures: 1,
      orphanedConfirmedMembers: 1,
      healthy: false,
    });
    database.close();
  });

  it("recovers an interrupted run instead of leaving report generation disabled", () => {
    const database = createDatabase();
    database.prepare(`insert into audio_similarity_runs
      (id, algorithm_version, status, started_at, total_tracks, processed_tracks)
      values ('interrupted', ?, 'running', '2026-10-26T07:59:20.383Z', 3658, 3658)`)
      .run(AUDIO_SIMILARITY_ALGORITHM_VERSION);

    recoverInterruptedAudioSimilarityRuns(database as never);
    expect(getAudioSimilarityStatus(database as never)).toMatchObject({
      runId: "interrupted",
      state: "failed",
      totalTracks: 3658,
      processedTracks: 3658,
      error: "Analysis was interrupted before it completed. Generate the report again.",
    });
    database.close();
  });
});

it("metadata copying writes manual sources and undo restores provenance",()=>{
  const db=createDatabase();
  try {
    ensureBpmSchema(db as never);ensureStyleAnalysisSchema(db as never);
    addTrack(db,"source");addTrack(db,"target");
    db.exec("update tracks set bpm=60,genre='Tango' where id='source'; update tracks set bpm=70,genre='Waltz' where id='target';");
    const config={enabled:true,preference:"prefer-user" as const,configured:true,paused:false};
    setBpmConfig(db as never,config);setStyleConfig(db as never,config);
    db.exec("update tracks set derived_bpm=65,derived_style='Milonga' where id='source'");
    const bpm=replicateAudioSimilarityMetadata(db as never,"source",["target"],"bpm");
    const style=replicateAudioSimilarityMetadata(db as never,"source",["target"],"genre");
    expect(db.prepare("select user_bpm,bpm_override,bpm,imported_style,user_style,genre from tracks where id='target'").get())
      .toEqual({user_bpm:70,bpm_override:65,bpm:65,imported_style:"Waltz",user_style:"Milonga",genre:"Milonga"});
    undoAudioSimilarityMetadata(db as never,[...bpm.changes,...style.changes]);
    expect(db.prepare("select user_bpm,bpm_override,bpm,imported_style,user_style,genre from tracks where id='target'").get())
      .toEqual({user_bpm:70,bpm_override:null,bpm:70,imported_style:"Waltz",user_style:null,genre:"Waltz"});
    db.exec("update tracks set bpm_override=65,user_style='Milonga' where id='target'");
    setBpmConfig(db as never,{...config,enabled:false});setStyleConfig(db as never,{...config,enabled:false});
    setBpmConfig(db as never,{...config,preference:"derived-only"});setStyleConfig(db as never,{...config,preference:"derived-only"});
    // Simulate a style confirmation deactivated by a previous app version.
    db.exec("update tracks set user_style_active=0 where id='target'");
    const sameBpm=replicateAudioSimilarityMetadata(db as never,"source",["target"],"bpm");
    const sameStyle=replicateAudioSimilarityMetadata(db as never,"source",["target"],"genre");
    expect(sameBpm.updated).toBe(1);expect(sameStyle.updated).toBe(1);
    undoAudioSimilarityMetadata(db as never,[...sameBpm.changes,...sameStyle.changes]);
    expect(db.prepare("select bpm,genre,bpm_override_active,user_style_active from tracks where id='target'").get())
      .toEqual({bpm:null,genre:null,bpm_override_active:0,user_style_active:0});
  } finally { db.close(); }
});
