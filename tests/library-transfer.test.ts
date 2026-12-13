import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildPlaylistExportFileName,
  buildPortableTrackRef,
  buildTandasExportFileName,
  importPlaylistFile,
  serializePlaylistExportAsM3u,
} from "../app/src/main/library-transfer";
import {
  isValidPlaylistExportManifest,
  isValidTandasExportManifest,
  parseM3uRecords,
  parseM3uEntries,
  PLAYLIST_EXPORT_VERSION,
  TANDAS_EXPORT_VERSION,
  type PlaylistExportManifest,
} from "../app/src/shared/library-transfer";

describe("library transfer helpers", () => {
  it("does not expose artist parser escapes in portable exports", () => {
    expect(buildPortableTrackRef({
      full_path: "/music/simon.flac",
      relative_path: "simon.flac",
      title: "The Sound of Silence",
      artist: "Simon *& Garfunkel",
    }).artist).toBe("Simon & Garfunkel");
  });

  it("parses m3u entries and ignores bom, comments, and blank lines", () => {
    expect(parseM3uEntries("\uFEFF#EXTM3U\n#EXTINF:123,Track\nmusic/song.mp3\n\nsecond.flac\n")).toEqual([
      "music/song.mp3",
      "second.flac",
    ]);
  });

  it("parses grouped m3u records with EXTINF and EXTGRP metadata", () => {
    expect(
      parseM3uRecords(
        '#EXTM3U\n#EXTGRP:Tanda One\n#EXTINF:-1 group-title="Tanda One",Track A\nmusic/a.mp3\n#EXTINF:-1,Loose Track\nmusic/b.mp3\n',
      ),
    ).toEqual([
      { location: "music/a.mp3", groupTitle: "Tanda One", displayTitle: "Track A" },
      { location: "music/b.mp3", groupTitle: "Tanda One", displayTitle: "Loose Track" },
    ]);
  });

  it("validates playlist export manifests", () => {
    expect(
      isValidPlaylistExportManifest({
        format: "tanda-forge-playlist",
        version: PLAYLIST_EXPORT_VERSION,
        createdAt: "2026-03-23T10:11:12.345Z",
        appVersion: "0.1.1",
        items: [
          {
            kind: "track",
            track: {
              fullPath: "/music/song.mp3",
              relativePath: "set/song.mp3",
              title: "Song",
              artist: "Artist",
            },
          },
        ],
      }),
    ).toBe(true);

    expect(
      isValidPlaylistExportManifest({
        format: "tanda-forge-playlist",
        version: PLAYLIST_EXPORT_VERSION,
        createdAt: "2026-03-23T10:11:12.345Z",
        appVersion: "0.1.1",
        items: [{ kind: "track", track: { relativePath: "missing.mp3" } }],
      }),
    ).toBe(false);
  });

  it("validates tandas export manifests", () => {
    expect(
      isValidTandasExportManifest({
        format: "tanda-forge-tandas",
        version: TANDAS_EXPORT_VERSION,
        createdAt: "2026-03-23T10:11:12.345Z",
        appVersion: "0.1.1",
        tandas: [
          {
            name: "Late Night",
            styles: ["Tango"],
            rating: 4,
            instrumental: false,
            trackRefs: [
              {
                fullPath: "/music/song.mp3",
                relativePath: "set/song.mp3",
                title: "Song",
                artist: "Artist",
              },
            ],
          },
        ],
      }),
    ).toBe(true);

    expect(
      isValidTandasExportManifest({
        format: "tanda-forge-tandas",
        version: TANDAS_EXPORT_VERSION,
        createdAt: "2026-03-23T10:11:12.345Z",
        appVersion: "0.1.1",
        tandas: [
          {
            name: "Broken",
            styles: ["Tango"],
            rating: "4",
            instrumental: false,
            trackRefs: [],
          },
        ],
      }),
    ).toBe(false);
  });

  it("builds stable export file names from timestamps", () => {
    expect(buildTandasExportFileName("2026-03-23T10:11:12.345Z")).toBe(
      "tanda-forge-tandas-2026-03-23t10-11-12-345z.json",
    );
    expect(buildPlaylistExportFileName("2026-03-23T10:11:12.345Z")).toBe(
      "tanda-forge-playlist-2026-03-23t10-11-12-345z.json",
    );
  });
});

describe("playlist file import", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => fs.rmSync(dir, { recursive: true, force: true }));
  });

  const createFixture = () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "tanda-transfer-"));
    tempDirs.push(tempDir);
    const libraryRoot = path.join(tempDir, "library");
    fs.mkdirSync(path.join(libraryRoot, "Tango"), { recursive: true });
    const absoluteTrack = path.join(libraryRoot, "Tango", "song-a.mp3");
    const rows = [
      {
        id: "track-a",
        full_path: absoluteTrack,
        relative_path: "Tango/song-a.mp3",
        title: "Song A",
        artist: "Artist A",
      },
    ];
    const db = {
      prepare: (sql: string) => ({
        all: () => {
          if (sql.includes("from tandas ta")) {
            return [];
          }
          expect(sql).toContain("select id, full_path, relative_path, title, artist from tracks where deleted_at is null");
          return rows;
        },
      }),
    };
    return { db, tempDir, libraryRoot, absoluteTrack };
  };

  it("exports and imports ordered cortina lists, repeats, and explicit empty positions", () => {
    const { db, tempDir, absoluteTrack } = createFixture();
    const track = { fullPath: absoluteTrack, relativePath: "Tango/song-a.mp3", title: "Song A", artist: "Artist A" };
    const manifest: PlaylistExportManifest = {
      format: "tanda-forge-playlist", version: PLAYLIST_EXPORT_VERSION,
      createdAt: "2026-11-26T00:00:00Z", appVersion: "0.5.4", items: [null],
      cortinaAssignments: [{ index: 0, track }, { index: 1, track }],
      cortinaLists: [{ index: 0, tracks: [track, track] }, { index: 1, tracks: [] }],
    };
    const jsonPath = path.join(tempDir, "multiple-cortinas.json");
    fs.writeFileSync(jsonPath, JSON.stringify(manifest));
    expect(importPlaylistFile(db as never, jsonPath).state.cortinaLists).toEqual([
      { index: 0, trackIds: ["track-a", "track-a"] }, { index: 1, trackIds: [] },
    ]);
    const paths = serializePlaylistExportAsM3u(manifest).split("\n")
      .filter((line) => line && !line.startsWith("#"));
    expect(paths).toEqual(["Tango/song-a.mp3", "Tango/song-a.mp3"]);
    expect(isValidPlaylistExportManifest({ ...manifest, cortinaLists: [{ index: 0, tracks: [null] }] })).toBe(false);
  });

  it("imports tanda forge playlist json by matching absolute paths", () => {
    const { db, tempDir, absoluteTrack } = createFixture();
    const manifest: PlaylistExportManifest = {
      format: "tanda-forge-playlist",
      version: PLAYLIST_EXPORT_VERSION,
      createdAt: "2026-03-23T10:11:12.345Z",
      appVersion: "0.1.1",
      items: [
        {
          kind: "track",
          track: {
            fullPath: absoluteTrack,
            relativePath: "Tango/song-a.mp3",
            title: "Song A",
            artist: "Artist A",
          },
        },
      ],
    };
    const jsonPath = path.join(tempDir, "playlist.json");
    fs.writeFileSync(jsonPath, JSON.stringify(manifest, null, 2), "utf-8");

    expect(importPlaylistFile(db as never, jsonPath)).toEqual({
      format: "tanda-forge-playlist",
      state: {
        version: 2,
        cortinaSet: undefined,
        items: [{ kind: "track", id: "track-a" }],
        cortinaAssignments: [],
      },
      warnings: [],
    });
  });

  it("imports m3u playlists and warns about missing or remote entries", () => {
    const { db, tempDir } = createFixture();
    const m3uPath = path.join(tempDir, "setlist.m3u");
    fs.writeFileSync(
      m3uPath,
      "#EXTM3U\nTango/song-a.mp3\nmissing/song-b.mp3\nhttps://example.com/live.mp3\n",
      "utf-8",
    );

    expect(importPlaylistFile(db as never, m3uPath)).toEqual({
      format: "m3u",
      state: {
        version: 2,
        items: [{ kind: "track", id: "track-a" }, null, null],
        cortinaAssignments: [],
      },
      warnings: [
        "Missing track: missing/song-b.mp3",
        "Unsupported remote entry: https://example.com/live.mp3",
      ],
    });
  });


  it("assigns unique imported snapshot ids for tandas with the same name", () => {
    const { db, tempDir, absoluteTrack } = createFixture();
    const manifest: PlaylistExportManifest = {
      format: "tanda-forge-playlist",
      version: PLAYLIST_EXPORT_VERSION,
      createdAt: "2026-03-23T10:11:12.345Z",
      appVersion: "0.1.1",
      items: [
        {
          kind: "tanda",
          name: "Same Name",
          styles: ["Tango"],
          rating: 0,
          instrumental: false,
          trackRefs: [
            {
              fullPath: absoluteTrack,
              relativePath: "Tango/song-a.mp3",
              title: "Song A",
              artist: "Artist A",
            },
          ],
        },
        {
          kind: "tanda",
          name: "Same Name",
          styles: ["Tango"],
          rating: 0,
          instrumental: false,
          trackRefs: [
            {
              fullPath: absoluteTrack,
              relativePath: "Tango/song-a.mp3",
              title: "Song A",
              artist: "Artist A",
            },
          ],
        },
      ],
    };
    const jsonPath = path.join(tempDir, "playlist-same-name.json");
    fs.writeFileSync(jsonPath, JSON.stringify(manifest, null, 2), "utf-8");

    expect(importPlaylistFile(db as never, jsonPath)).toEqual({
      format: "tanda-forge-playlist",
      state: {
        version: 2,
        items: [
          {
            kind: "tanda",
            id: "imported-1-Same-Name",
            mismatch: undefined,
            snapshot: {
              id: "imported-1-Same-Name",
              name: "Same Name",
              styles: ["Tango"],
              rating: 0,
              trackSlots: ["track-a"],
              totalDurationMs: 0,
            },
          },
          {
            kind: "tanda",
            id: "imported-2-Same-Name",
            mismatch: undefined,
            snapshot: {
              id: "imported-2-Same-Name",
              name: "Same Name",
              styles: ["Tango"],
              rating: 0,
              trackSlots: ["track-a"],
              totalDurationMs: 0,
            },
          },
        ],
        cortinaAssignments: [],
      },
      warnings: [],
    });
  });

  it("relinks an old playlist tanda to its unique exact saved master", () => {
    const { db: fixtureDb, tempDir, absoluteTrack } = createFixture();
    const db = {
      prepare: (sql: string) => ({
        all: () => sql.includes("from tandas ta")
          ? [{
              id: "saved-tanda",
              name: "Original tanda",
              rating: 4,
              instrumental: 0,
              trackIds: "track-a",
              styles: "Tango",
            }]
          : fixtureDb.prepare(sql).all(),
      }),
    };
    const manifest: PlaylistExportManifest = {
      format: "tanda-forge-playlist",
      version: PLAYLIST_EXPORT_VERSION,
      createdAt: "2026-03-23T10:11:12.345Z",
      appVersion: "0.4.8",
      items: [{
        kind: "tanda",
        name: "Original tanda",
        styles: ["Tango"],
        rating: 4,
        instrumental: false,
        trackRefs: [{
          fullPath: absoluteTrack,
          relativePath: "Tango/song-a.mp3",
          title: "Song A",
          artist: "Artist A",
        }],
      }],
    };
    const jsonPath = path.join(tempDir, "playlist-relink.json");
    fs.writeFileSync(jsonPath, JSON.stringify(manifest), "utf-8");

    expect(importPlaylistFile(db as never, jsonPath).state.items).toEqual([
      { kind: "tanda", id: "saved-tanda", mismatch: undefined },
    ]);
  });

  it("keeps a changed playlist tanda as a variant of its saved master", () => {
    const { db: fixtureDb, tempDir, absoluteTrack } = createFixture();
    const db = {
      prepare: (sql: string) => ({
        all: () => sql.includes("from tandas ta")
          ? [{
              id: "saved-tanda",
              name: "Original tanda",
              rating: 4,
              instrumental: 0,
              trackIds: "track-a",
              styles: "Tango",
            }]
          : fixtureDb.prepare(sql).all(),
      }),
    };
    const manifest: PlaylistExportManifest = {
      format: "tanda-forge-playlist",
      version: PLAYLIST_EXPORT_VERSION,
      createdAt: "2026-03-23T10:11:12.345Z",
      appVersion: "0.4.8",
      items: [{
        kind: "tanda",
        savedTandaId: "saved-tanda",
        name: "Changed for this playlist",
        styles: ["Tango"],
        rating: 4,
        instrumental: false,
        trackRefs: [{
          fullPath: absoluteTrack,
          relativePath: "Tango/song-a.mp3",
          title: "Song A",
          artist: "Artist A",
        }],
      }],
    };
    const jsonPath = path.join(tempDir, "playlist-variant.json");
    fs.writeFileSync(jsonPath, JSON.stringify(manifest), "utf-8");

    expect(importPlaylistFile(db as never, jsonPath).state.items[0]).toMatchObject({
      kind: "tanda",
      snapshot: { masterTandaId: "saved-tanda", unsaved: true },
    });
  });
  it("imports grouped m3u entries as tanda snapshots", () => {
    const { tempDir, absoluteTrack } = createFixture();
    const rows = [
      {
        id: "track-a",
        full_path: absoluteTrack,
        relative_path: "Tango/song-a.mp3",
        title: "Song A",
        artist: "Artist A",
      },
      {
        id: "track-b",
        full_path: path.join(tempDir, "library", "Tango", "song-b.mp3"),
        relative_path: "Tango/song-b.mp3",
        title: "Song B",
        artist: "Artist B",
      },
    ];
    const db = {
      prepare: () => ({
        all: () => rows,
      }),
    };
    const m3uPath = path.join(tempDir, "grouped.m3u");
    fs.writeFileSync(
      m3uPath,
      '#EXTM3U\n#EXTINF:-1 group-title="Late Tango",Artist A - Song A\nTango/song-a.mp3\n#EXTINF:-1 group-title="Late Tango",Artist B - Song B\nTango/song-b.mp3\n',
      "utf-8",
    );

    expect(importPlaylistFile(db as never, m3uPath)).toEqual({
      format: "m3u",
      state: {
        version: 2,
        items: [
          {
            kind: "tanda",
            id: "m3u-1-Late Tango",
            snapshot: {
              id: "m3u-1-Late Tango",
              name: "Late Tango",
              styles: [],
              rating: 0,
              trackSlots: ["track-a", "track-b"],
            },
          },
        ],
        cortinaAssignments: [],
      },
      warnings: [],
    });
  });

  it("imports tanda forge playlist json by matching a unique relative-path suffix", () => {
    const { tempDir } = createFixture();
    const rows = [
      {
        id: "track-a",
        full_path: path.join(tempDir, "library", "2026", "Tango", "song-a.mp3"),
        relative_path: "2026/Tango/song-a.mp3",
        title: "Song A",
        artist: "Artist A",
      },
    ];
    const db = {
      prepare: () => ({
        all: () => rows,
      }),
    };
    const manifest: PlaylistExportManifest = {
      format: "tanda-forge-playlist",
      version: PLAYLIST_EXPORT_VERSION,
      createdAt: "2026-03-23T10:11:12.345Z",
      appVersion: "0.1.1",
      items: [
        {
          kind: "track",
          track: {
            fullPath: "G:\\music\\Tango\\song-a.mp3",
            relativePath: "Tango/song-a.mp3",
            title: "Song A",
            artist: "Artist A",
          },
        },
      ],
    };
    const jsonPath = path.join(tempDir, "playlist-suffix.json");
    fs.writeFileSync(jsonPath, JSON.stringify(manifest, null, 2), "utf-8");

    expect(importPlaylistFile(db as never, jsonPath)).toEqual({
      format: "tanda-forge-playlist",
      state: {
        version: 2,
        items: [{ kind: "track", id: "track-a" }],
        cortinaAssignments: [],
      },
      warnings: [],
    });
  });

  it("imports tanda forge playlist json by matching unique artist and title metadata", () => {
    const { tempDir } = createFixture();
    const rows = [
      {
        id: "track-a",
        full_path: path.join(tempDir, "library", "Elsewhere", "renamed-song-a.mp3"),
        relative_path: "Elsewhere/renamed-song-a.mp3",
        title: "Song A",
        artist: "Artist A",
      },
    ];
    const db = {
      prepare: () => ({
        all: () => rows,
      }),
    };
    const manifest: PlaylistExportManifest = {
      format: "tanda-forge-playlist",
      version: PLAYLIST_EXPORT_VERSION,
      createdAt: "2026-03-23T10:11:12.345Z",
      appVersion: "0.1.1",
      items: [
        {
          kind: "track",
          track: {
            fullPath: "G:\\music\\Tango\\song-a.mp3",
            relativePath: "Tango/song-a.mp3",
            title: "Song A",
            artist: "Artist A",
          },
        },
      ],
    };
    const jsonPath = path.join(tempDir, "playlist-metadata.json");
    fs.writeFileSync(jsonPath, JSON.stringify(manifest, null, 2), "utf-8");

    expect(importPlaylistFile(db as never, jsonPath)).toEqual({
      format: "tanda-forge-playlist",
      state: {
        version: 2,
        items: [{ kind: "track", id: "track-a" }],
        cortinaAssignments: [],
      },
      warnings: [],
    });
  });

  it("serializes tanda playlist items to grouped m3u output", () => {
    const manifest: PlaylistExportManifest = {
      format: "tanda-forge-playlist",
      version: PLAYLIST_EXPORT_VERSION,
      createdAt: "2026-03-23T10:11:12.345Z",
      appVersion: "0.1.1",
      items: [
        {
          kind: "tanda",
          name: "Late Tango",
          styles: ["Tango"],
          rating: 0,
          instrumental: false,
          trackRefs: [
            {
              fullPath: "/music/Tango/song-a.mp3",
              relativePath: "Tango/song-a.mp3",
              title: "Song A",
              artist: "Artist A",
            },
            {
              fullPath: "/music/Tango/song-b.mp3",
              relativePath: "Tango/song-b.mp3",
              title: "Song B",
              artist: "Artist B",
            },
          ],
        },
      ],
    };

    expect(serializePlaylistExportAsM3u(manifest)).toContain('#EXTGRP:Late Tango');
    expect(serializePlaylistExportAsM3u(manifest)).toContain(
      '#EXTINF:-1 group-title="Late Tango",Artist A - Song A',
    );
    expect(serializePlaylistExportAsM3u(manifest)).toContain("Tango/song-b.mp3");
  });

  it("interleaves included cortinas in m3u output", () => {
    const track = (relativePath: string, title: string) => ({
      fullPath: `/music/${relativePath}`,
      relativePath,
      title,
      artist: "",
    });
    const manifest: PlaylistExportManifest = {
      format: "tanda-forge-playlist",
      version: PLAYLIST_EXPORT_VERSION,
      createdAt: "2026-11-11T10:11:12.345Z",
      appVersion: "0.4.12",
      items: [{ kind: "track", track: track("music/tango.mp3", "Tango") }],
      cortinaAssignments: [
        { index: 0, track: track("cortinas/open.mp3", "Opening cortina") },
        { index: 1, track: track("cortinas/close.mp3", "Closing cortina") },
      ],
    };

    const output = serializePlaylistExportAsM3u(manifest);
    expect(output.indexOf("cortinas/open.mp3")).toBeLessThan(output.indexOf("music/tango.mp3"));
    expect(output.indexOf("cortinas/close.mp3")).toBeGreaterThan(output.indexOf("music/tango.mp3"));
  });

  it("writes music and cortina paths relative to the saved m3u location", () => {
    const manifest: PlaylistExportManifest = {
      format: "tanda-forge-playlist",
      version: PLAYLIST_EXPORT_VERSION,
      createdAt: "2026-11-13T10:11:12.345Z",
      appVersion: "0.4.14",
      items: [{
        kind: "track",
        track: {
          fullPath: "/library/music/Tango/song.mp3",
          relativePath: "Tango/song.mp3",
          title: "Song",
          artist: "Artist",
        },
      }],
      cortinaAssignments: [{
        index: 0,
        track: {
          fullPath: "/library/cortinas/open.mp3",
          relativePath: "open.mp3",
          title: "Opening cortina",
          artist: "",
        },
      }],
    };

    const output = serializePlaylistExportAsM3u(manifest, "/library/music");
    expect(output).toContain("Tango/song.mp3");
    expect(output).toContain("../cortinas/open.mp3");
  });
});
