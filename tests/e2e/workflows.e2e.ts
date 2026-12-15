import fs from "fs";
import { execFileSync } from "child_process";
import path from "path";
import { test, expect, type Locator, type Page } from "@playwright/test";
import {
  dismissAnalysisRefreshReminder,
  launchSeededApp,
  relaunchSeededApp,
} from "./support/electron-app";

type LibraryWorkflowStepKey =
  | "roots"
  | "legacy-styles"
  | "legacy-import"
  | "analysis"
  | "verify";

const runSearch = async (page: Page, query: string) => {
  const searchTracks = page.locator("#search-tracks");
  const beforeReadyToken = await searchTracks.getAttribute("data-ready-token");
  await page.locator("#search-input").fill(query);
  await page.locator("#search-button").click();
  if (beforeReadyToken !== null) {
    await expect.poll(async () => {
      const token = await searchTracks.getAttribute("data-ready-token");
      return token === null ? -1 : Number.parseInt(token, 10);
    }).toBeGreaterThan(Number.parseInt(beforeReadyToken, 10));
  }
  await expect(searchTracks).toHaveAttribute("data-state", "idle");
  const afterReadyToken = await searchTracks.getAttribute("data-ready-token");
  if (beforeReadyToken !== null && afterReadyToken !== null) {
    expect(Number.parseInt(afterReadyToken, 10)).toBeGreaterThan(
      Number.parseInt(beforeReadyToken, 10),
    );
  }
};

const addTrackToTandaDesigner = async (page: Page, trackText: string) => {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await page.locator('button[data-tab="tanda-designer-tab"]').click();
      const hasEditorTracks = (await page.locator("#tanda-list .tanda-track-row").count()) > 0;
      if (!hasEditorTracks) {
        await page.locator("#add-tanda").click();
      }
      await page.locator('button[data-tab="search-tracks"]').click();
      const allStylesButton = page.locator("#style-options button").first();
      await expect(allStylesButton).toBeVisible();
      await allStylesButton.click();
      await runSearch(page, trackText);
      const row = searchTrackRow(page, trackText);
      await expect(row).toBeVisible();
      await clickRowAction(row, "add-tanda");
      const similarityChoice = page.locator(".audio-similarity-lazy-modal").last();
      if (await similarityChoice.isVisible({ timeout: 500 }).catch(() => false)) {
        await similarityChoice.getByRole("radio", { name: `Use ${trackText}` }).check();
        await similarityChoice.getByRole("button", { name: "Apply" }).click();
      }
      await confirmIfPrompted(page);
      await expect
        .poll(
          async () =>
            page
              .locator("#tanda-list .tanda-track-row", { hasText: trackText })
              .count(),
          { timeout: 3_000 },
        )
        .toBeGreaterThan(0);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) {
    throw lastError;
  }
};

const confirmIfPrompted = async (page: Page) => {
  const okButton = page.locator(".confirm-modal:not(.hidden) .confirm-ok").first();
  try {
    await okButton.waitFor({ state: "visible", timeout: 750 });
    await okButton.click();
  } catch {
    // No confirmation shown for this path.
  }
};

const searchTrackRow = (page: Page, text: string) =>
  page.locator("#search-tracks .track-row", { hasText: text }).first();

const searchTandaRow = (page: Page, text: string) =>
  page.locator("#search-tandas .tanda-row", { hasText: text }).first();

const clipboardTrackRow = (page: Page, text: string) =>
  page.locator("#clip-tracks .track-row", { hasText: text }).first();

const clipboardTandaRow = (page: Page, text: string) =>
  page.locator("#clip-tandas .tanda-row", { hasText: text }).first();

const playlistTrackRow = (page: Page, text: string) =>
  page.locator("#playlist-list .track-row", { hasText: text }).first();

const playlistTandaRow = (page: Page, text: string) =>
  page.locator("#playlist-list .tanda-row", { hasText: text }).first();

const expectNonGreyEnergy = async (root: Locator, expectedSegments: number) => {
  const segments = root.locator(".playlist-energy-segment");
  await expect(segments).toHaveCount(expectedSegments);
  await expect.poll(async () => segments.evaluateAll((items) => items.every((item) =>
    getComputedStyle(item).backgroundColor !== "rgb(119, 119, 119)",
  ))).toBe(true);
  const titles = await segments.evaluateAll((items) => items.map((item) => item.getAttribute("title") ?? ""));
  expect(titles.every((title) => !title.includes("unavailable"))).toBe(true);
};

const waitForEditorRows = async (editor: Locator, minRows: number, timeout = 10_000) => {
  await expect
    .poll(
      async () => {
        return editor.locator(".tanda-track-row").count();
      },
      { timeout },
    )
    .toBeGreaterThanOrEqual(minRows);
};

const waitForAnyEditorRows = async (page: Page, minRows: number, timeout = 10_000) => {
  const playlistEditor = page.locator("#playlist-tanda-editor");
  const designerEditor = page.locator("#tanda-list");
  await expect
    .poll(
      async () => {
        const playlistVisible = await playlistEditor
          .locator(".tanda-track-row")
          .nth(minRows - 1)
          .isVisible()
          .catch(() => false);
        if (playlistVisible) {
          return minRows;
        }
        const designerVisible = await designerEditor
          .locator(".tanda-track-row")
          .nth(minRows - 1)
          .isVisible()
          .catch(() => false);
        return designerVisible ? minRows : 0;
      },
      { timeout },
    )
    .toBeGreaterThanOrEqual(minRows);
  const playlistVisible = await playlistEditor
    .locator(".tanda-track-row")
    .nth(minRows - 1)
    .isVisible()
    .catch(() => false);
  return playlistVisible ? playlistEditor : designerEditor;
};

const waitForPlaylistEditorRows = async (page: Page, minRows: number, timeout = 10_000) => {
  const editor = page.locator('#playlist-tanda-editor[data-state="visible"]');
  await expect(editor).toBeVisible({ timeout });
  await waitForEditorRows(editor, minRows, timeout);
  return editor;
};

const clickEditorTrackAction = async (
  editor: Locator,
  rowIndex: number,
  action:
    | "tanda-up"
    | "tanda-down"
    | "tanda-edit-track"
    | "tanda-search-track"
    | "tanda-find-track-tandas"
    | "tanda-remove"
    | "tanda-discard-track",
) => {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      await waitForEditorRows(editor, rowIndex + 1, 5_000);
      const row = editor.locator(".tanda-track-row").nth(rowIndex);
      await expect(row).toBeVisible({ timeout: 5_000 });
      if (action !== "tanda-up" && action !== "tanda-down") {
        await row.locator('button[data-action="tanda-track-menu"]').click();
      }
      await expect(row.locator(`button[data-action="${action}"]`)).toBeVisible();
      await row.locator(`button[data-action="${action}"]`).click({ timeout: 5_000 });
      return;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) {
    throw lastError;
  }
};

const selectClipboardCollection = async (page: Page, collectionId: string) => {
  await page
    .locator(`#clipboard-collections-tabs button[data-collection-id="${collectionId}"]`)
    .click();
};

const createClipboardCollection = async (page: Page, name: string) => {
  await page.locator("#clipboard-collection-name").fill(name);
  await page.locator("#clipboard-collection-add").click();
  const created = page
    .locator("#clipboard-collections-tabs button")
    .filter({ hasText: name })
    .last();
  await expect(created).toBeVisible();
  const collectionId = await created.getAttribute("data-collection-id");
  expect(collectionId).toBeTruthy();
  return collectionId!;
};

const clipboardCollectionTandaIds = async (page: Page, collectionId: string) => {
  return await page.evaluate(async (targetId) => {
    const parsed = await window.tanda?.getLibrarySetting("clipboard.collections.v1") as Array<{
        id?: string;
        tandaIds?: string[];
      }> | null;
    if (!Array.isArray(parsed)) {
      return [] as string[];
    }
    const collection = parsed.find((item) => item.id === targetId);
    return Array.isArray(collection?.tandaIds) ? collection.tandaIds : [];
  }, collectionId);
};

const clipboardCollectionTrackIds = async (page: Page, collectionId: string) => {
  return await page.evaluate(async (targetId) => {
    const parsed = await window.tanda?.getLibrarySetting("clipboard.collections.v1") as Array<{
      id?: string;
      trackIds?: string[];
    }> | null;
    if (!Array.isArray(parsed)) {
      return [] as string[];
    }
    const collection = parsed.find((item) => item.id === targetId);
    return Array.isArray(collection?.trackIds) ? collection.trackIds : [];
  }, collectionId);
};

const ensurePlaylistTab = async (page: Page) => {
  await closeTrackEditorIfOpen(page);
  await page.locator('button[data-tab="playlist-tab"]').click();
  await expect(page.locator('button[data-tab="playlist-tab"]')).toHaveClass(/active/);
};

const getNormalizedStoredPlaylistState = async (page: Page) => {
  return await page.evaluate(() => {
    const raw = localStorage.getItem("tanda-playlist-items");
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as {
      items?: Array<
        | { kind: "track"; id: string }
        | {
            kind: "tanda";
            mismatch?: "style" | "count";
            snapshot?: {
              name: string;
              styles: string[];
              rating: number;
              trackSlots: (string | null)[];
              totalDurationMs?: number;
            };
          }
        | null
      >;
      cortinaSet?: string;
      cortinaAssignments?: Array<{ index: number; trackId: string }>;
    };
    return {
      cortinaSet: parsed.cortinaSet ?? null,
      cortinaAssignments: Array.isArray(parsed.cortinaAssignments)
        ? parsed.cortinaAssignments.map((entry) => ({ index: entry.index, trackId: entry.trackId }))
        : [],
      items: Array.isArray(parsed.items)
        ? parsed.items
            .filter((item) => item !== null)
            .map((item) => {
              if (!item) {
                return null;
              }
              if (item.kind === "track") {
                return { kind: "track", id: item.id };
              }
              return {
                kind: "tanda",
                mismatch: item.mismatch ?? null,
                snapshot: item.snapshot
                  ? {
                      name: item.snapshot.name,
                      styles: [...item.snapshot.styles],
                      rating: item.snapshot.rating,
                      trackSlots: [...item.snapshot.trackSlots],
                      totalDurationMs: item.snapshot.totalDurationMs ?? 0,
                    }
                  : null,
              };
            })
        : [],
    };
  });
};

const configureE2eDialogResponses = async (
  page: Page,
  payload: { saveFilePaths?: string[]; openFilePaths?: string[] },
) => {
  await page.evaluate(async (dialogPayload) => {
    await window.tanda?.setE2eDialogResponses(dialogPayload);
  }, payload);
};

const clearPlaylistViaUi = async (page: Page) => {
  await ensurePlaylistTab(page);
  const clearButton = page.locator("#playlist-clear");
  if (!(await clearButton.isEnabled())) {
    await expect(page.locator("#playlist-list .track-row")).toHaveCount(0);
    await expect(page.locator('#playlist-list .tanda-row')).toHaveClass(/playlist-empty-row/);
    return;
  }
  await clearButton.click();
  const modal = page.locator(".playlist-clear-modal");
  if ((await modal.count()) > 0) {
    await expect(modal).not.toHaveClass(/hidden/);
    await modal.locator('.confirm-ok[data-option="clear"]').click();
  }
  await expect(page.locator("#playlist-list .track-row")).toHaveCount(0);
  await expect(page.locator('#playlist-list .tanda-row')).toHaveClass(/playlist-empty-row/);
};

const configureFastLivePlayback = async (page: Page) => {
  await page.locator("#mode-select").selectOption("live");
  await openSettings(page);
  await page.locator('button[data-tab="playlist"]').click();
  await page.locator("#gap-between-tracks").fill("0");
  await page.locator("#gap-before-tanda").fill("0");
  await page.locator("#gap-before-cortina").fill("0");
  await page.locator("#playlist-cortina-set").selectOption("");
  await closeSettings(page);
};

const waitForFirstNamedCortinaSetValue = async (page: Page, timeout = 10_000) => {
  const resolveValue = async () =>
    await page.evaluate(() => {
      const select = document.querySelector<HTMLSelectElement>("#playlist-cortina-set");
      if (!select) {
        return "";
      }
      const option = Array.from(select.options).find(
        (opt) => (opt.value ?? "").trim().length > 0,
      );
      return option?.value ?? "";
    });
  await expect.poll(resolveValue, { timeout }).not.toBe("");
  return await resolveValue();
};

const openRowMenu = async (row: Locator) => {
  await row.locator('button[data-action="row-menu"]').first().click({ force: true });
};

const clickRowAction = async (row: Locator, action: string) => {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const currentRow = row.first();
    await expect(currentRow).toBeVisible();
    try {
      await currentRow.scrollIntoViewIfNeeded();
      await openRowMenu(currentRow);
      const rowMenuAction = currentRow.locator(`.row-menu button[data-action="${action}"]`).first();
      if ((await rowMenuAction.count()) > 0) {
        await rowMenuAction.click({ timeout: 5000, force: true });
        return;
      }
      const globalRowMenuAction = currentRow
        .page()
        .locator(`.row-menu button[data-action="${action}"]:visible`)
        .first();
      if ((await globalRowMenuAction.count()) > 0) {
        await globalRowMenuAction.click({ timeout: 5000, force: true });
        return;
      }
      const directAction = currentRow.locator(`button[data-action="${action}"]`).first();
      if ((await directAction.count()) > 0) {
        await directAction.click({ timeout: 5000, force: true });
        return;
      }
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) {
    throw lastError;
  }
  await row.locator(`button[data-action="${action}"]`).first().click({ force: true });
};

const openTrackEditorFromRow = async (page: Page, row: Locator) => {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      await expect(row.first()).toBeVisible();
      await page.waitForTimeout(50);
      await clickRowAction(row.first(), "edit-track");
      await expect(page.locator("#track-editor")).toHaveAttribute("aria-hidden", "false");
      return;
    } catch (error) {
      lastError = error;
      await closeTrackEditorIfOpen(page);
      await page.waitForTimeout(100);
    }
  }
  if (lastError) {
    throw lastError;
  }
};

const openSettings = async (page: Page) => {
  const panel = page.locator("#settings-panel");
  if ((await panel.getAttribute("aria-hidden")) === "false") {
    return;
  }
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await page.locator("#open-settings").click();
    try {
      await expect(panel).toHaveAttribute("aria-hidden", "false", { timeout: 3000 });
      return;
    } catch (error) {
      if (attempt === 3) {
        throw error;
      }
      await page.waitForTimeout(150);
    }
  }
};

const closeSettings = async (page: Page) => {
  await page.locator("#close-settings").click();
  await expect(page.locator("#settings-panel")).toHaveAttribute("aria-hidden", "true");
};

const closeTrackEditorIfOpen = async (page: Page) => {
  const editor = page.locator("#track-editor");
  const isOpen = (await editor.getAttribute("aria-hidden")) !== "true";
  if (!isOpen) {
    return;
  }
  const closeButton = page.locator("#track-editor-close");
  if (await closeButton.isVisible()) {
    await closeButton.click();
    await confirmIfPrompted(page);
  }
  await expect(editor).toHaveAttribute("aria-hidden", "true");
};

const ensureDir = (dirPath: string) => {
  fs.mkdirSync(dirPath, { recursive: true });
};

const resolveBundledFfmpegPath = () => {
  const platformDir =
    process.platform === "darwin"
      ? "darwin"
      : process.platform === "win32"
        ? "win32"
        : "linux";
  const binaryName = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  return path.join(process.cwd(), "app", "resources", "ffmpeg", platformDir, binaryName);
};

const writeTaggedFlac = (
  filePath: string,
  metadata: {
    title: string;
    artist: string;
    album: string;
    year: string;
    genre: string;
    singer?: string;
    notes?: string;
    seconds?: number;
    frequency?: number;
  },
) => {
  ensureDir(path.dirname(filePath));
  const ffmpegPath = resolveBundledFfmpegPath();
  execFileSync(
    ffmpegPath,
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `sine=frequency=${Math.max(120, metadata.frequency ?? 440)}:duration=${Math.max(0.4, metadata.seconds ?? 0.8)}`,
      "-c:a",
      "flac",
      "-metadata",
      `title=${metadata.title}`,
      "-metadata",
      `artist=${metadata.artist}`,
      "-metadata",
      `album=${metadata.album}`,
      "-metadata",
      `date=${metadata.year}`,
      "-metadata",
      `genre=${metadata.genre}`,
      "-metadata",
      `comment=${metadata.notes ?? ""}`,
      "-metadata",
      `composer=${metadata.singer ?? ""}`,
      filePath,
    ],
    { stdio: "ignore" },
  );
};

type RescanFixtureTrack = {
  fileName: string;
  title: string;
  artist: string;
  album: string;
  year: string;
  genre: string;
  bpmEdited: number;
  singerEdited: string;
  notesEdited: string;
  editedTitle: string;
  editedArtist: string;
  editedAlbum: string;
  editedYear: string;
  editedGenre: string;
  editedVocal: "sung" | "instrumental";
};

const createRescanFixtureTracks = (): RescanFixtureTrack[] =>
  Array.from({ length: 10 }, (_value, index) => {
    const number = index + 1;
    return {
      fileName: `rescan-track-${String(number).padStart(2, "0")}.flac`,
      title: `Imported Title ${number}`,
      artist: `Imported Artist ${number}`,
      album: `Imported Album ${number}`,
      year: String(1930 + number),
      genre: number % 2 === 0 ? "Tango" : "Milonga",
      bpmEdited: 80 + number,
      singerEdited: `Edited Singer ${number}`,
      notesEdited: `Edited notes ${number}`,
      editedTitle: `Edited Title ${number}`,
      editedArtist: `Edited Artist ${number}`,
      editedAlbum: `Edited Album ${number}`,
      editedYear: String(1950 + number),
      editedGenre: number % 2 === 0 ? "Waltz" : "Other",
      editedVocal: number % 2 === 0 ? "instrumental" : "sung",
    };
  });

const writeLegacyRescanFixture = (
  musicRoot: string,
  tracks: RescanFixtureTrack[],
  tandaGroups: Array<{ name: string; style: string; tracks: string[] }>,
) => {
  fs.writeFileSync(path.join(musicRoot, "config.js"), "module.exports = {};\n", "utf-8");
  const libraryEntries = Object.fromEntries(
    tracks.map((track, index) => [
      `music/${track.fileName}`,
      {
        track: {
          title: track.title,
          artist: track.artist,
          album: track.album,
          date: `${track.year}-01-01`,
        },
        analysis: {
          duration: 0.65 + index * 0.01,
          start: 0,
          silence: 0.64 + index * 0.01,
          meanGain: -18 - index * 0.1,
        },
        classifiers: {
          style: track.genre,
          notes: `legacy ${track.fileName}`,
          bpm: 60 + index,
          instrumental: index % 2 === 0,
        },
      },
    ]),
  );
  fs.writeFileSync(
    path.join(musicRoot, "library.dat"),
    JSON.stringify(libraryEntries, null, 2),
    "utf-8",
  );
  fs.writeFileSync(
    path.join(musicRoot, "tandas.dat"),
    JSON.stringify(
      tandaGroups.map((group) => ({
        label: group.name,
        style: group.style,
        instrumental: false,
        tracks: group.tracks.map((fileName) => `music/${fileName}`),
      })),
      null,
      2,
    ),
    "utf-8",
  );
};

const getTracksViaApi = async (page: Page) =>
  await page.evaluate(async () => {
    return (await window.tanda?.listTracks()) ?? [];
  });

const getTandasViaApi = async (page: Page) =>
  await page.evaluate(async () => {
    return (await window.tanda?.listTandas()) ?? [];
  });

const getRootsViaApi = async (page: Page) =>
  await page.evaluate(async () => {
    return (await window.tanda?.listRoots()) ?? [];
  });

const getCapturedScanSummaries = async (page: Page) =>
  await page.evaluate(() => {
    return window.tanda?.getE2eScanSummaries() ?? [];
  });

const waitForTrackCount = async (page: Page, expected: number) => {
  await expect
    .poll(async () => {
      const tracks = await getTracksViaApi(page);
      return tracks.length;
    })
    .toBe(expected);
};

const setOpenDialogResponses = async (page: Page, paths: string[]) => {
  await page.evaluate(async (openFilePaths) => {
    await window.tanda?.setE2eDialogResponses({ openFilePaths });
  }, paths);
};

const expandLibraryWorkflowStep = async (page: Page, step: LibraryWorkflowStepKey) => {
  const stepLocator = page.locator(`#library-workflow .library-workflow-step[data-step="${step}"]`);
  const panel = page.locator(`#library-workflow-panel-${step}`);
  await expect(stepLocator).toBeVisible();
  if (!(await panel.isVisible())) {
    await stepLocator.locator(`.library-workflow-step-marker[data-step-expand="${step}"]`).click();
  }
  await expect(stepLocator).toHaveClass(/expanded/);
  await expect(panel).toBeVisible();
};

const addMusicRootViaSettings = async (page: Page, musicRoot: string) => {
  await openSettings(page);
  await page.locator('button[data-tab="library"]').click();
  await expandLibraryWorkflowStep(page, "roots");
  await setOpenDialogResponses(page, [musicRoot]);
  await page.locator("#add-music").click();
  await expect
    .poll(async () => {
      const roots = await getRootsViaApi(page);
      return roots.some((root) => root.kind === "music" && root.path === musicRoot);
    })
    .toBe(true);
};

const importLegacyTandasViaSettings = async (page: Page) => {
  await openSettings(page);
  await page.locator('button[data-tab="library"]').click();
  await expandLibraryWorkflowStep(page, "legacy-import");
  await expect(page.locator("#legacy-import")).toBeVisible();
  await page.locator("#legacy-import-button").click();
  await confirmIfPrompted(page);
};

const runMusicScan = async (page: Page) => {
  const before = await getCapturedScanSummaries(page);
  await expandLibraryWorkflowStep(page, "analysis");
  const scanButton = page.locator("#scan-music");
  await scanButton.click();
  await expect(scanButton).toBeDisabled();
  await expect(scanButton).toBeEnabled();
  await expect
    .poll(async () => {
      const summaries = await getCapturedScanSummaries(page);
      return summaries.length;
    })
    .toBe(before.length + 1);
  const after = await getCapturedScanSummaries(page);
  const entry = after.at(-1);
  expect(entry?.kind).toBe("music");
  return entry?.summary ?? null;
};

const applyEditedTrackValues = async (page: Page, track: RescanFixtureTrack) => {
  const allStylesButton = page.locator("#style-options button").first();
  await expect(allStylesButton).toBeVisible();
  await allStylesButton.click();
  await runSearch(page, track.title);
  const row = searchTrackRow(page, track.title);
  await expect(row).toBeVisible();
  await openTrackEditorFromRow(page, row);
  await page.locator("#track-editor-title").fill(track.editedTitle);
  await page.locator("#track-editor-artist").fill(track.editedArtist);
  await page.locator("#track-editor-singer").fill(track.singerEdited);
  await page.locator("#track-editor-vocal").selectOption(track.editedVocal);
  await page.locator("#track-editor-album").fill(track.editedAlbum);
  await page.locator("#track-editor-year").fill(track.editedYear);
  await page.locator("#track-editor-genre").selectOption({ label: track.editedGenre });
  await page.locator("#track-editor-notes").fill(track.notesEdited);
  await page.locator("#track-editor-bpm").fill(String(track.bpmEdited));
  await page.locator("#track-editor-save").click();
  await expect
    .poll(async () => {
      const rows = await getTracksViaApi(page);
      const row = rows.find((candidate) => candidate.relative_path?.endsWith(track.fileName));
      return row
        ? {
            title: row.title,
            artist: row.artist,
            singer: row.singer,
            album: row.album,
            year: row.year,
            genre: row.genre,
            notes: row.notes,
            bpm: Math.round(Number(row.bpm ?? 0)),
            instrumental: Boolean(row.instrumental),
          }
        : null;
    })
    .toEqual({
      title: track.editedTitle,
      artist: track.editedArtist,
      singer: track.singerEdited,
      album: track.editedAlbum,
      year: track.editedYear,
      genre: track.editedGenre,
      notes: track.notesEdited,
      bpm: track.bpmEdited,
      instrumental: track.editedVocal === "instrumental",
    });
  await closeTrackEditorIfOpen(page);
};

const expectEditedTracksPersisted = async (
  page: Page,
  tracks: RescanFixtureTrack[],
  options?: { expectedTotal?: number },
) => {
  const rows = await getTracksViaApi(page);
  if (options?.expectedTotal !== undefined) {
    expect(rows).toHaveLength(options.expectedTotal);
  } else {
    expect(rows.length).toBeGreaterThanOrEqual(tracks.length);
  }
  for (const track of tracks) {
    const row = rows.find((candidate) => candidate.relative_path?.endsWith(track.fileName));
    expect(row, track.fileName).toBeTruthy();
    expect(row?.title).toBe(track.editedTitle);
    expect(row?.artist).toBe(track.editedArtist);
    expect(row?.singer).toBe(track.singerEdited);
    expect(row?.album).toBe(track.editedAlbum);
    expect(row?.year).toBe(track.editedYear);
    expect(row?.genre).toBe(track.editedGenre);
    expect(row?.notes).toBe(track.notesEdited);
    expect(Math.round(Number(row?.bpm ?? 0))).toBe(track.bpmEdited);
    expect(Boolean(row?.instrumental)).toBe(track.editedVocal === "instrumental");
  }
};

const createSavedTandaFromTracks = async (
  page: Page,
  params: { name: string; style?: string; trackTexts: string[] },
) => {
  await page.locator('button[data-tab="tanda-designer-tab"]').click();
  if ((await page.locator("#tanda-list .tanda-card").count()) === 0) {
    await page.locator("#add-tanda").click();
  }
  for (const trackText of params.trackTexts) {
    await addTrackToTandaDesigner(page, trackText);
  }
  const selectedCard = page.locator("#tanda-list .tanda-card.selected").first();
  await expect(selectedCard).toBeVisible();
  await selectedCard.locator("input.tanda-name").fill(params.name);
  if (params.style) {
    await selectedCard
      .locator(".tanda-style-options button", { hasText: params.style })
      .first()
      .click();
  }
  await selectedCard.locator('button[data-action="tanda-save"]').click();
  await expect
    .poll(async () => {
      const tandas = await getTandasViaApi(page);
      return tandas.some((tanda) => tanda.name === params.name);
    })
    .toBe(true);
};

const snapshotTandasByName = async (page: Page, names: string[]) => {
  const tandas = await getTandasViaApi(page);
  return Object.fromEntries(
    names.map((name) => {
      const tanda = tandas.find((candidate) => candidate.name === name);
      expect(tanda, name).toBeTruthy();
      return [
        name,
        {
          id: tanda!.id,
          name: tanda!.name,
          styles: [...tanda!.styles],
          rating: tanda!.rating,
          instrumental: tanda!.instrumental,
          total_duration_ms: tanda!.total_duration_ms,
          slot_count: tanda!.slot_count,
          track_slots: [...tanda!.track_slots],
          tracks: tanda!.tracks.map((track) => ({
            id: track.id,
            relative_path: track.relative_path,
            title: track.title,
            artist: track.artist,
          })),
        },
      ];
    }),
  );
};

const expectTandaSnapshotsMatch = async (
  page: Page,
  expectedSnapshots: Record<string, Record<string, unknown>>,
) => {
  const tandas = await getTandasViaApi(page);
  for (const [name, expectedSnapshot] of Object.entries(expectedSnapshots)) {
    const tanda = tandas.find((candidate) => candidate.name === name);
    expect(tanda, name).toBeTruthy();
    expect({
      id: tanda!.id,
      name: tanda!.name,
      styles: [...tanda!.styles],
      rating: tanda!.rating,
      instrumental: tanda!.instrumental,
      total_duration_ms: tanda!.total_duration_ms,
      slot_count: tanda!.slot_count,
      track_slots: [...tanda!.track_slots],
      tracks: tanda!.tracks.map((track) => ({
        id: track.id,
        relative_path: track.relative_path,
        title: track.title,
        artist: track.artist,
      })),
    }).toEqual(expectedSnapshot);
  }
};

const snapshotTracksByFileName = async (page: Page, tracks: RescanFixtureTrack[]) => {
  const rows = await getTracksViaApi(page);
  return Object.fromEntries(
    tracks.map((track) => {
      const row = rows.find((candidate) => candidate.relative_path?.endsWith(track.fileName));
      expect(row, track.fileName).toBeTruthy();
      return [
        track.fileName,
        {
          id: row!.id,
          full_path: row!.full_path,
          relative_path: row!.relative_path,
          title: row!.title,
          artist: row!.artist,
          artist_summary: row!.artist_summary,
          singer: row!.singer,
          album: row!.album,
          year: row!.year,
          genre: row!.genre,
          bpm: row!.bpm,
          notes: row!.notes,
          instrumental: row!.instrumental,
          duration_ms: row!.duration_ms,
          start_offset_ms: row!.start_offset_ms,
          end_trim_ms: row!.end_trim_ms,
          analysis_json: row!.analysis_json,
          loudness_db: row!.loudness_db,
          gain_db: row!.gain_db,
          tag_error: row!.tag_error,
          analysis_error: row!.analysis_error,
        },
      ];
    }),
  );
};

const expectTrackSnapshotsMatch = async (
  page: Page,
  expectedSnapshots: Record<string, Record<string, unknown>>,
) => {
  const rows = await getTracksViaApi(page);
  for (const [fileName, expectedSnapshot] of Object.entries(expectedSnapshots)) {
    const row = rows.find((candidate) => candidate.relative_path?.endsWith(fileName));
    expect(row, fileName).toBeTruthy();
    expect({
      id: row!.id,
      full_path: row!.full_path,
      relative_path: row!.relative_path,
      title: row!.title,
      artist: row!.artist,
      artist_summary: row!.artist_summary,
      singer: row!.singer,
      album: row!.album,
      year: row!.year,
      genre: row!.genre,
      bpm: row!.bpm,
      notes: row!.notes,
      instrumental: row!.instrumental,
      duration_ms: row!.duration_ms,
      start_offset_ms: row!.start_offset_ms,
      end_trim_ms: row!.end_trim_ms,
      analysis_json: row!.analysis_json,
      loudness_db: row!.loudness_db,
      gain_db: row!.gain_db,
      tag_error: row!.tag_error,
      analysis_error: row!.analysis_error,
    }).toEqual(expectedSnapshot);
  }
};

const writeTestWav = (filePath: string, options?: { seconds?: number; frequency?: number }) => {
  const seconds = Math.max(0.25, options?.seconds ?? 0.6);
  const sampleRate = 44_100;
  const channelCount = 1;
  const bitsPerSample = 16;
  const blockAlign = (channelCount * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const sampleCount = Math.max(1, Math.floor(sampleRate * seconds));
  const dataSize = sampleCount * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);
  let offset = 0;
  buffer.write("RIFF", offset); offset += 4;
  buffer.writeUInt32LE(36 + dataSize, offset); offset += 4;
  buffer.write("WAVE", offset); offset += 4;
  buffer.write("fmt ", offset); offset += 4;
  buffer.writeUInt32LE(16, offset); offset += 4;
  buffer.writeUInt16LE(1, offset); offset += 2;
  buffer.writeUInt16LE(channelCount, offset); offset += 2;
  buffer.writeUInt32LE(sampleRate, offset); offset += 4;
  buffer.writeUInt32LE(byteRate, offset); offset += 4;
  buffer.writeUInt16LE(blockAlign, offset); offset += 2;
  buffer.writeUInt16LE(bitsPerSample, offset); offset += 2;
  buffer.write("data", offset); offset += 4;
  buffer.writeUInt32LE(dataSize, offset); offset += 4;
  const frequency = options?.frequency ?? 220;
  for (let index = 0; index < sampleCount; index += 1) {
    const amplitude = Math.round(
      Math.sin((2 * Math.PI * frequency * index) / sampleRate) * 8_000,
    );
    buffer.writeInt16LE(amplitude, offset);
    offset += 2;
  }
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, buffer);
};

const writeLegacyStartupFixture = (tempRoot: string) => {
  const musicRoot = path.join(tempRoot, "music");
  const cortinaRoot = path.join(tempRoot, "cortinas");
  ensureDir(musicRoot);
  ensureDir(cortinaRoot);

  writeTestWav(path.join(musicRoot, "legacy-alpha.wav"), { seconds: 3.2, frequency: 220 });
  writeTestWav(path.join(musicRoot, "legacy-beta.wav"), { seconds: 3.1, frequency: 330 });
  writeTestWav(path.join(cortinaRoot, "cortina-a.wav"), { seconds: 1.2, frequency: 440 });

  fs.writeFileSync(path.join(musicRoot, "config.js"), "module.exports = {};\n", "utf-8");
  fs.writeFileSync(
    path.join(musicRoot, "library.dat"),
    JSON.stringify(
      {
        "music/legacy-alpha.wav": {
          track: {
            title: "Legacy Alpha",
            artist: "Legacy Orchestra",
            album: "Legacy Album",
            date: "1941-01-01",
          },
          analysis: {
            duration: 3.2,
            start: 0.02,
            silence: 3.05,
            meanGain: -18,
          },
          classifiers: {
            style: "Tango",
            notes: "legacy note alpha",
            bpm: 64,
            instrumental: false,
          },
        },
        "music/legacy-beta.wav": {
          track: {
            title: "Legacy Beta",
            artist: "Legacy Orchestra",
            album: "Legacy Album",
            date: "1942-01-01",
          },
          analysis: {
            duration: 3.1,
            start: 0.02,
            silence: 2.96,
            meanGain: -17.5,
          },
          classifiers: {
            style: "Tango",
            notes: "legacy note beta",
            bpm: 65,
            instrumental: false,
          },
        },
      },
      null,
      2,
    ),
    "utf-8",
  );
  fs.writeFileSync(
    path.join(musicRoot, "cortinas.dat"),
    JSON.stringify(
      {
        "cortinas/cortina-a.wav": {
          track: {
            title: "Legacy Cortina",
            artist: "DJ Test",
            album: "Legacy Cortinas",
            date: "1940-01-01",
          },
          analysis: {
            duration: 1.2,
            meanGain: -19,
          },
          classifiers: {
            style: "Other",
            bpm: 120,
            instrumental: true,
          },
        },
      },
      null,
      2,
    ),
    "utf-8",
  );
  fs.writeFileSync(
    path.join(musicRoot, "tandas.dat"),
    JSON.stringify(
      [
        {
          label: "Legacy Tango Pair",
          style: "Tango",
          instrumental: false,
          tracks: ["music/legacy-alpha.wav", "music/legacy-beta.wav"],
        },
      ],
      null,
      2,
    ),
    "utf-8",
  );

  return { musicRoot, cortinaRoot };
};

const installDeterministicMediaStub = async (page: Page) => {
  await page.evaluate(() => {
    const scope = window as unknown as { __e2eMediaPatched?: boolean };
    if (scope.__e2eMediaPatched) {
      return;
    }
    const proto = HTMLMediaElement.prototype as HTMLMediaElement & {
      play: () => Promise<void>;
      pause: () => void;
      __e2eOriginalPlay?: () => Promise<void>;
      __e2eOriginalPause?: () => void;
    };
    proto.__e2eOriginalPlay = proto.play.bind(proto);
    proto.__e2eOriginalPause = proto.pause.bind(proto);
    proto.play = function playStub() {
      try {
        Object.defineProperty(this, "paused", {
          configurable: true,
          get: () => false,
        });
      } catch {
        // Ignore if the runtime blocks descriptor overrides.
      }
      this.dispatchEvent(new Event("play"));
      return Promise.resolve();
    };
    proto.pause = function pauseStub() {
      try {
        Object.defineProperty(this, "paused", {
          configurable: true,
          get: () => true,
        });
      } catch {
        // Ignore if the runtime blocks descriptor overrides.
      }
      this.dispatchEvent(new Event("pause"));
    };
    scope.__e2eMediaPatched = true;
  });
};

const installAutoEndingMediaStub = async (page: Page, endedDelayMs = 250) => {
  await page.evaluate((delayMs) => {
    const scope = window as unknown as { __e2eAutoEndingMediaPatched?: boolean };
    if (scope.__e2eAutoEndingMediaPatched) {
      return;
    }
    const proto = HTMLMediaElement.prototype as HTMLMediaElement & {
      play: () => Promise<void>;
      pause: () => void;
      __e2eOriginalPlay?: () => Promise<void>;
      __e2eOriginalPause?: () => void;
      __e2eEndTimer?: number;
      __e2ePlaybackEnded?: boolean;
    };
    proto.__e2eOriginalPlay = proto.play.bind(proto);
    proto.__e2eOriginalPause = proto.pause.bind(proto);
    proto.play = function playStub() {
      const media = this as HTMLMediaElement & {
        __e2eEndTimer?: number;
        __e2ePlaybackEnded?: boolean;
      };
      if (media.__e2eEndTimer) {
        window.clearTimeout(media.__e2eEndTimer);
      }
      media.__e2ePlaybackEnded = false;
      try {
        Object.defineProperty(media, "paused", {
          configurable: true,
          get: () => false,
        });
        Object.defineProperty(media, "ended", {
          configurable: true,
          get: () => Boolean(media.__e2ePlaybackEnded),
        });
      } catch {
        // Ignore if runtime blocks descriptor overrides.
      }
      media.dispatchEvent(new Event("play"));
      media.__e2eEndTimer = window.setTimeout(() => {
        media.__e2ePlaybackEnded = true;
        try {
          Object.defineProperty(media, "paused", {
            configurable: true,
            get: () => true,
          });
        } catch {
          // Ignore if runtime blocks descriptor overrides.
        }
        media.dispatchEvent(new Event("pause"));
        media.dispatchEvent(new Event("ended"));
      }, Math.max(50, delayMs));
      return Promise.resolve();
    };
    proto.pause = function pauseStub() {
      const media = this as HTMLMediaElement & {
        __e2eEndTimer?: number;
        __e2ePlaybackEnded?: boolean;
      };
      if (media.__e2eEndTimer) {
        window.clearTimeout(media.__e2eEndTimer);
        media.__e2eEndTimer = undefined;
      }
      media.__e2ePlaybackEnded = true;
      try {
        Object.defineProperty(media, "paused", {
          configurable: true,
          get: () => true,
        });
        Object.defineProperty(media, "ended", {
          configurable: true,
          get: () => Boolean(media.__e2ePlaybackEnded),
        });
      } catch {
        // Ignore if runtime blocks descriptor overrides.
      }
      media.dispatchEvent(new Event("pause"));
    };
    scope.__e2eAutoEndingMediaPatched = true;
  }, endedDelayMs);
};

const installVariableEndingMediaStub = async (
  page: Page,
  musicDelayMs = 600,
  cortinaDelayMs = 4_000,
) => {
  await page.evaluate(
    ({ musicDelay, cortinaDelay }) => {
      const scope = window as unknown as { __e2eVariableEndingMediaPatched?: boolean };
      if (scope.__e2eVariableEndingMediaPatched) {
        return;
      }
      const proto = HTMLMediaElement.prototype as HTMLMediaElement & {
        play: () => Promise<void>;
        pause: () => void;
        __e2eOriginalPlay?: () => Promise<void>;
        __e2eOriginalPause?: () => void;
        __e2eEndTimer?: number;
        __e2ePlaybackEnded?: boolean;
      };
      proto.__e2eOriginalPlay = proto.play.bind(proto);
      proto.__e2eOriginalPause = proto.pause.bind(proto);
      proto.play = function playStub() {
        const media = this as HTMLMediaElement & {
          __e2eEndTimer?: number;
          __e2ePlaybackEnded?: boolean;
          currentSrc?: string;
          src?: string;
        };
        if (media.__e2eEndTimer) {
          window.clearTimeout(media.__e2eEndTimer);
        }
        media.__e2ePlaybackEnded = false;
        const source = `${media.currentSrc ?? media.src ?? ""}`.toLowerCase();
        const delay = source.includes("cortina")
          ? Math.max(100, cortinaDelay)
          : Math.max(100, musicDelay);
        try {
          Object.defineProperty(media, "paused", {
            configurable: true,
            get: () => false,
          });
          Object.defineProperty(media, "ended", {
            configurable: true,
            get: () => Boolean(media.__e2ePlaybackEnded),
          });
        } catch {
          // Ignore if runtime blocks descriptor overrides.
        }
        media.dispatchEvent(new Event("play"));
        media.__e2eEndTimer = window.setTimeout(() => {
          media.__e2ePlaybackEnded = true;
          try {
            Object.defineProperty(media, "paused", {
              configurable: true,
              get: () => true,
            });
          } catch {
            // Ignore if runtime blocks descriptor overrides.
          }
          media.dispatchEvent(new Event("pause"));
          media.dispatchEvent(new Event("ended"));
        }, delay);
        return Promise.resolve();
      };
      proto.pause = function pauseStub() {
        const media = this as HTMLMediaElement & {
          __e2eEndTimer?: number;
          __e2ePlaybackEnded?: boolean;
        };
        if (media.__e2eEndTimer) {
          window.clearTimeout(media.__e2eEndTimer);
          media.__e2eEndTimer = undefined;
        }
        media.__e2ePlaybackEnded = true;
        try {
          Object.defineProperty(media, "paused", {
            configurable: true,
            get: () => true,
          });
          Object.defineProperty(media, "ended", {
            configurable: true,
            get: () => Boolean(media.__e2ePlaybackEnded),
          });
        } catch {
          // Ignore if runtime blocks descriptor overrides.
        }
        media.dispatchEvent(new Event("pause"));
      };
      scope.__e2eVariableEndingMediaPatched = true;
    },
    { musicDelay: musicDelayMs, cortinaDelay: cortinaDelayMs },
  );
};

const installAdvancingMediaStub = async (
  page: Page,
  musicDurationMs = 6_000,
  cortinaDurationMs = 4_000,
  tickMs = 100,
) => {
  await page.evaluate(
    ({ musicDuration, cortinaDuration, tick }) => {
      const scope = window as unknown as {
        __e2eAdvancingMediaPatched?: boolean;
        __e2eAdvancingMediaState?: {
          activeSource: string;
          paused: boolean;
          ended: boolean;
          currentTime: number;
          duration: number;
          volume: number;
        };
      };
      if (scope.__e2eAdvancingMediaPatched) {
        return;
      }
      const proto = HTMLMediaElement.prototype as HTMLMediaElement & {
        play: () => Promise<void>;
        pause: () => void;
        __e2eOriginalPlay?: () => Promise<void>;
        __e2eOriginalPause?: () => void;
        __e2eOriginalCurrentTimeDescriptor?: PropertyDescriptor;
        __e2eOriginalDurationDescriptor?: PropertyDescriptor;
        __e2eOriginalPausedDescriptor?: PropertyDescriptor;
        __e2eOriginalEndedDescriptor?: PropertyDescriptor;
      };
      const currentTimes = new WeakMap<HTMLMediaElement, number>();
      const durations = new WeakMap<HTMLMediaElement, number>();
      const pausedStates = new WeakMap<HTMLMediaElement, boolean>();
      const endedStates = new WeakMap<HTMLMediaElement, boolean>();
      type StubMedia = HTMLMediaElement & {
        __e2eCurrentTime?: number;
        __e2eDuration?: number;
        __e2ePaused?: boolean;
        __e2eEnded?: boolean;
        __e2eTickTimer?: number;
        __e2eLastTickAt?: number;
      };
      proto.__e2eOriginalCurrentTimeDescriptor = Object.getOwnPropertyDescriptor(proto, "currentTime");
      proto.__e2eOriginalDurationDescriptor = Object.getOwnPropertyDescriptor(proto, "duration");
      proto.__e2eOriginalPausedDescriptor = Object.getOwnPropertyDescriptor(proto, "paused");
      proto.__e2eOriginalEndedDescriptor = Object.getOwnPropertyDescriptor(proto, "ended");
      Object.defineProperty(proto, "currentTime", {
        configurable: true,
        get() {
          return currentTimes.get(this as HTMLMediaElement) ?? 0;
        },
        set(value) {
          currentTimes.set(this as HTMLMediaElement, Number.isFinite(value) ? Number(value) : 0);
          (this as HTMLMediaElement).dispatchEvent(new Event("timeupdate"));
        },
      });
      Object.defineProperty(proto, "duration", {
        configurable: true,
        get() {
          return durations.get(this as HTMLMediaElement) ?? 0;
        },
      });
      Object.defineProperty(proto, "paused", {
        configurable: true,
        get() {
          return pausedStates.get(this as HTMLMediaElement) ?? true;
        },
      });
      Object.defineProperty(proto, "ended", {
        configurable: true,
        get() {
          return endedStates.get(this as HTMLMediaElement) ?? false;
        },
      });
      const finishPlayback = (media: StubMedia) => {
        if (media.__e2eTickTimer) {
          window.clearInterval(media.__e2eTickTimer);
          media.__e2eTickTimer = undefined;
        }
        media.__e2ePaused = true;
        media.__e2eEnded = true;
        media.__e2eCurrentTime = media.__e2eDuration ?? media.__e2eCurrentTime ?? 0;
        currentTimes.set(media, media.__e2eCurrentTime);
        durations.set(media, media.__e2eDuration ?? 0);
        pausedStates.set(media, true);
        endedStates.set(media, true);
        scope.__e2eAdvancingMediaState = {
          activeSource: `${media.currentSrc || media.src || ""}`,
          paused: true,
          ended: true,
          currentTime: media.__e2eCurrentTime,
          duration: media.__e2eDuration ?? 0,
          volume: media.volume,
        };
        media.dispatchEvent(new Event("timeupdate"));
        media.dispatchEvent(new Event("pause"));
        media.dispatchEvent(new Event("ended"));
      };
      const stopPlayback = (media: StubMedia, ended: boolean) => {
        if (media.__e2eTickTimer) {
          window.clearInterval(media.__e2eTickTimer);
          media.__e2eTickTimer = undefined;
        }
        media.__e2ePaused = true;
        media.__e2eEnded = ended;
        currentTimes.set(media, media.__e2eCurrentTime ?? 0);
        durations.set(media, media.__e2eDuration ?? 0);
        pausedStates.set(media, true);
        endedStates.set(media, ended);
        scope.__e2eAdvancingMediaState = {
          activeSource: `${(media as StubMedia & { currentSrc?: string; src?: string }).currentSrc ?? (media as StubMedia & { src?: string }).src ?? ""}`,
          paused: true,
          ended,
          currentTime: media.__e2eCurrentTime ?? 0,
          duration: media.__e2eDuration ?? 0,
          volume: media.volume,
        };
        media.dispatchEvent(new Event("pause"));
        if (ended) {
          media.dispatchEvent(new Event("ended"));
        }
      };
      proto.__e2eOriginalPlay = proto.play.bind(proto);
      proto.__e2eOriginalPause = proto.pause.bind(proto);
      proto.play = function playStub() {
        const media = this as StubMedia & {
          currentSrc?: string;
          src?: string;
        };
        stopPlayback(media, false);
        const source = `${media.currentSrc || media.src || ""}`.toLowerCase();
        const durationSeconds = (source.includes("cortina")
          ? Math.max(100, cortinaDuration)
          : Math.max(100, musicDuration)) / 1000;
        media.__e2eDuration = durationSeconds;
        media.__e2eCurrentTime = media.__e2eCurrentTime ?? 0;
        media.__e2ePaused = false;
        media.__e2eEnded = false;
        media.__e2eLastTickAt = performance.now();
        currentTimes.set(media, media.__e2eCurrentTime);
        durations.set(media, media.__e2eDuration);
        pausedStates.set(media, false);
        endedStates.set(media, false);
        media.dispatchEvent(new Event("loadedmetadata"));
        media.dispatchEvent(new Event("durationchange"));
        media.dispatchEvent(new Event("play"));
        media.dispatchEvent(new Event("timeupdate"));
        scope.__e2eAdvancingMediaState = {
          activeSource: `${media.currentSrc || media.src || ""}`,
          paused: false,
          ended: false,
          currentTime: media.__e2eCurrentTime ?? 0,
          duration: media.__e2eDuration ?? 0,
          volume: media.volume,
        };
        media.__e2eTickTimer = window.setInterval(() => {
          if (media.__e2ePaused) {
            return;
          }
          const now = performance.now();
          const elapsedSeconds = Math.max(
            0.02,
            ((now - (media.__e2eLastTickAt ?? now)) || 0) / 1000,
          );
          media.__e2eLastTickAt = now;
          media.__e2eCurrentTime = Math.min(
            media.__e2eDuration ?? 0,
            (media.__e2eCurrentTime ?? 0) + elapsedSeconds,
          );
          currentTimes.set(media, media.__e2eCurrentTime);
          durations.set(media, media.__e2eDuration ?? 0);
          pausedStates.set(media, false);
          endedStates.set(media, false);
          scope.__e2eAdvancingMediaState = {
            activeSource: `${media.currentSrc || media.src || ""}`,
            paused: false,
            ended: false,
            currentTime: media.__e2eCurrentTime ?? 0,
            duration: media.__e2eDuration ?? 0,
            volume: media.volume,
          };
          media.dispatchEvent(new Event("timeupdate"));
          if ((media.__e2eCurrentTime ?? 0) >= (media.__e2eDuration ?? 0)) {
            finishPlayback(media);
          }
        }, Math.max(20, tick));
        return Promise.resolve();
      };
      proto.pause = function pauseStub() {
        const media = this as StubMedia;
        stopPlayback(media, false);
      };
      scope.__e2eAdvancingMediaPatched = true;
    },
    { musicDuration: musicDurationMs, cortinaDuration: cortinaDurationMs, tick: tickMs },
  );
};

const installSlowCompressionRenderStub = async (page: Page, delayMs = 2_000) => {
  await page.evaluate((delay) => {
    const api = window.tanda as
      | (typeof window.tanda & {
          __e2eSlowCompressionPatched?: boolean;
          __e2eOriginalRenderCompressedTrack?: typeof window.tanda.renderCompressedTrack;
        })
      | undefined;
    if (!api || api.__e2eSlowCompressionPatched) {
      return;
    }
    api.__e2eOriginalRenderCompressedTrack = api.renderCompressedTrack;
    api.renderCompressedTrack = async () => {
      await new Promise((resolve) => window.setTimeout(resolve, Math.max(50, delay)));
      return { ok: false, error: "e2e slow compression stub" };
    };
    api.__e2eSlowCompressionPatched = true;
  }, delayMs);
};

const configureImmediateClickPlaybackHarness = async (page: Page) => {
  await installDeterministicMediaStub(page);
  await installSlowCompressionRenderStub(page, 2_000);
  await page.evaluate(() => {
    localStorage.setItem("tanda-main-output", "default");
    localStorage.setItem("tanda-main-output-label", "Default");
    localStorage.removeItem("tanda-main-output-group");
    localStorage.removeItem("tanda-headphone-output");
    localStorage.removeItem("tanda-headphone-output-label");
    localStorage.removeItem("tanda-headphone-output-group");
    localStorage.setItem("tanda-audio-dynamics-enabled", "1");
    localStorage.setItem("tanda-audio-dynamics-depth", "60");
  });
};

const expectNowPlayingContainsSoon = async (
  page: Page,
  expectedToken: string,
  timeout = 500,
) => {
  await expect
    .poll(
      async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
      { timeout },
    )
    .toContain(expectedToken.toLowerCase());
};

const startPlaylistAndExpectTrackSoon = async (
  page: Page,
  expectedToken: string,
  timeout = 15_000,
) => {
  await page.locator("#playlist-start").click({ force: true });
  await expect(page.locator("#playlist-stop")).toBeEnabled({ timeout: 5_000 });
  await expect(page.locator("#playlist-start")).toBeDisabled({ timeout: 5_000 });
  await expect
    .poll(
      async () =>
        await page.evaluate(() => {
          return (
            (window as Window & {
              __e2eRuntimeSnapshot?: {
                playlistStatus?: "idle" | "paused" | "playing";
                nowPlayingTrack?: string;
              };
            }).__e2eRuntimeSnapshot ?? null
          );
        }),
      { timeout },
    )
    .toMatchObject({
      playlistStatus: "playing",
    });
  await expectNowPlayingContainsSoon(page, expectedToken, timeout);
};

const dispatchExactClick = async (target: Locator) => {
  await target.evaluate((element) => {
    const node = element as HTMLElement;
    const view = node.ownerDocument.defaultView;
    if (!view) {
      node.click();
      return;
    }
    const eventInit: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view,
    };
    node.dispatchEvent(new view.MouseEvent("mousedown", eventInit));
    node.dispatchEvent(new view.MouseEvent("mouseup", eventInit));
    node.dispatchEvent(new view.MouseEvent("click", eventInit));
  });
};

const expectClickStartsTrackSoon = async (
  page: Page,
  clickTarget: Locator,
  expectedToken: string,
  timeout = 500,
) => {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await expect(clickTarget).toBeAttached();
      await page.waitForTimeout(50);
      await clickTarget.scrollIntoViewIfNeeded();
      await dispatchExactClick(clickTarget);
      await expectNowPlayingContainsSoon(page, expectedToken, timeout);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) {
    throw lastError;
  }
};

const expectClickIgnoredWhileLiveActive = async (
  page: Page,
  clickTarget: Locator,
  expectedToken: string,
  timeout = 500,
) => {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await expect(clickTarget).toBeAttached();
      await page.waitForTimeout(50);
      await clickTarget.scrollIntoViewIfNeeded();
      await dispatchExactClick(clickTarget);
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) {
    throw lastError;
  }
  await page.waitForTimeout(timeout);
  await expectNowPlayingContainsSoon(page, expectedToken, 50);
};

const expectLiveStandaloneTrackPromptAndPlaySoon = async (
  page: Page,
  clickTarget: Locator,
  expectedToken: string,
  timeout = 500,
) => {
  let lastError: unknown = null;
  const confirmOk = page.locator(".confirm-modal:not(.hidden) .confirm-ok");
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      await expect(clickTarget).toBeAttached();
      await page.waitForTimeout(50);
      await clickTarget.scrollIntoViewIfNeeded();
      await dispatchExactClick(clickTarget);
      try {
        await expect(confirmOk).toBeVisible({ timeout: 750 });
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
        await page.waitForTimeout(200);
      }
    } catch (error) {
      lastError = error;
      await page.waitForTimeout(100);
    }
  }
  if (lastError) {
    throw lastError;
  }
  await expect(confirmOk).toBeVisible();
  await confirmIfPrompted(page);
  await expect(page.locator(".performance-cue-dialog")).toBeVisible();
  await page.keyboard.press("Enter");
  await expectNowPlayingContainsSoon(page, expectedToken, timeout);
  await page.keyboard.press("Escape");
};

const ensureTandaRowExpanded = async (row: Locator) => {
  await expect(row).toBeVisible();
  await expect
    .poll(async () => {
      const expanded = await row.getAttribute("aria-expanded");
      if (expanded === "true") {
        return true;
      }
      const summary = row.locator(".tanda-summary").first();
      await expect(summary).toBeVisible();
      await dispatchExactClick(summary);
      return (await row.getAttribute("aria-expanded")) === "true";
    })
    .toBe(true);
};

const getExpandedTandaDetailLine = async (
  row: Locator,
  text: string,
) => {
  await ensureTandaRowExpanded(row);
  const detailLine = row.locator(".tanda-detail-line", { hasText: text }).first();
  await expect(detailLine).toBeAttached();
  return detailLine;
};

const clickDetailMenuUntilOpen = async (detailLine: Locator) => {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      await expect(detailLine).toBeAttached();
      const detailMenuButton = detailLine.locator('button[data-action="detail-menu"]').first();
      await expect(detailMenuButton).toBeAttached();
      await dispatchExactClick(detailMenuButton);
      await expect(detailLine).toHaveClass(/detail-menu-open/);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) {
    throw lastError;
  }
};

const prepareClickPlaybackFixtures = async (page: Page) => {
  await clearPlaylistViaUi(page);

  await page.locator('button[data-tab="clip-tracks"]').click();
  await selectClipboardCollection(page, "general");
  await page.locator('button[data-tab="search-tracks"]').click();
  await runSearch(page, "Alberto Gomez");
  await expect(searchTrackRow(page, "Alberto Gomez Tango Uno")).toBeVisible();
  await clickRowAction(searchTrackRow(page, "Alberto Gomez Tango Uno"), "add-playlist-track");
  await confirmIfPrompted(page);
  await ensurePlaylistTab(page);
  const singleTrackEditor = await waitForPlaylistEditorRows(page, 1);
  await singleTrackEditor.locator('button[data-action="tanda-done"]').click();
  await clickRowAction(searchTrackRow(page, "Alberto Gomez Tango Uno"), "add-clip");

  const customCollectionId = await createClipboardCollection(page, "Speed Test");
  await selectClipboardCollection(page, customCollectionId);
  await page.locator('button[data-tab="search-tracks"]').click();
  await runSearch(page, "Alberto Gomez");
  await expect(searchTrackRow(page, "Alberto Gomez Tango Dos")).toBeVisible();
  await clickRowAction(searchTrackRow(page, "Alberto Gomez Tango Dos"), "add-clip");

  await page.locator('button[data-tab="search-tandas"]').click();
  await runSearch(page, "Tango Trio");
  await expect(searchTandaRow(page, "Tango Trio")).toBeVisible();
  await selectClipboardCollection(page, "general");
  await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-clip-tanda");
  await selectClipboardCollection(page, "general");
  await page.locator('button[data-tab="search-tandas"]').click();
  await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
  await confirmIfPrompted(page);

  await ensurePlaylistTab(page);
  const playlistSingleTrackRow = page.locator("#playlist-list .tanda-row").first();
  await expect(playlistSingleTrackRow).toBeVisible();
  if (!(await playlistSingleTrackRow.locator(".tanda-details").isVisible())) {
    await playlistSingleTrackRow.locator(".tanda-summary").first().click();
  }
  const playlistSingleTrackDetail = playlistSingleTrackRow
    .locator(".tanda-detail-line", { hasText: "Alberto Gomez Tango Uno" })
    .first();
  await expect(playlistSingleTrackDetail).toBeVisible();
  const playlistTanda = playlistTandaRow(page, "Tango Trio");
  await expect(playlistTanda).toBeVisible();
  await playlistTanda.locator(".tanda-summary").first().click();
  const playlistTandaDetail = playlistTanda
    .locator(".tanda-detail-line", { hasText: "Alberto Gomez Tango Dos" })
    .first();
  await expect(playlistTandaDetail).toBeVisible();

  await selectClipboardCollection(page, "general");
  await page.locator('button[data-tab="clip-tandas"]').click();
  const clipboardTanda = clipboardTandaRow(page, "Tango Trio");
  await expect(clipboardTanda).toBeVisible();

  return {
    customCollectionId,
    locators: {
      clipboardGeneralTrack: clipboardTrackRow(page, "Alberto Gomez Tango Uno"),
      playlistTrack: playlistSingleTrackDetail,
    },
  };
};

const clickPlaylistTrackUntilNowPlaying = async (page: Page, track: Locator, expectedToken: string) => {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      await expect(track).toBeVisible();
      await track.scrollIntoViewIfNeeded();
      await track.click({ timeout: 5_000 });
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 8_000 },
        )
        .toContain(expectedToken.toLowerCase());
      return;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) {
    throw lastError;
  }
};

test.describe("Electron app end-to-end workflows", () => {
  test("01 - shows empty-library banner on first run setup", async () => {
    const launched = await launchSeededApp("empty");
    const { page } = launched;
    try {
      await openSettings(page);
      await expect(page.locator("#root-list .root-row")).toHaveCount(0);
      await closeSettings(page);
    } finally {
      await launched.close();
    }
  });

  test("02 - shows seeded library roots in settings", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await openSettings(page);
      await expect(page.locator("#root-list .root-row")).toHaveCount(3);
      await expect(page.locator("#root-list")).toContainText("music");
      await expect(page.locator("#root-list")).toContainText("cortinas");
      await closeSettings(page);
    } finally {
      await launched.close();
    }
  });

  test("02b - shows both search-domain counts on startup", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await expect(page.locator('button[data-tab="search-tracks"]')).not.toContainText("(0)");
      await expect(page.locator('button[data-tab="search-tandas"]')).not.toContainText("(0)");
    } finally {
      await launched.close();
    }
  });

  test("03 - track search excludes cortina-root tracks", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await runSearch(page, "CORTINA ONLY TRACK");
      await expect(searchTrackRow(page, "CORTINA ONLY TRACK")).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("04 - text search finds artist matches", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await runSearch(page, "Alberto Gomez");
      await expect(searchTrackRow(page, "Alberto Gomez Tango Uno")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("05 - year search finds matching tracks", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await runSearch(page, "1943");
      await expect(searchTrackRow(page, "Year 1943 Test")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("06 - bpm search range setting affects results", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('button[data-tab="system"]').click();
      await page.locator("#search-bpm-range").fill("1");
      await closeSettings(page);
      await runSearch(page, "72");
      await expect(searchTrackRow(page, "Tempo 72 Test")).toBeVisible();
      await expect(page.locator("#search-tracks .track-row", { hasText: "Alberto Gomez Tango Uno" })).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("07 - style pill filters track search", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await runSearch(page, "");
      await page.locator("#style-options button", { hasText: "Milonga" }).click();
      await expect(searchTrackRow(page, "Milonga de Prueba")).toBeVisible();
      await expect(page.locator("#search-tracks .track-row", { hasText: "Alberto Gomez Tango Uno" })).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("08 - tanda search tab returns tanda rows", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Trio");
      await expect(searchTandaRow(page, "Tango Trio")).toBeVisible();
      await expect(searchTandaRow(page, "Milonga Trio")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("09 - search-track menu action opens track editor", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await runSearch(page, "Alberto Gomez Tango Uno");
      const row = searchTrackRow(page, "Alberto Gomez Tango Uno");
      await openTrackEditorFromRow(page, row);
      await page.locator("#track-editor-close").click();
      await confirmIfPrompted(page);
      await expect(page.locator("#track-editor")).toHaveAttribute("aria-hidden", "true");
    } finally {
      await launched.close();
    }
  });

  test("10 - search-track menu action builds similarity query", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await runSearch(page, "Busqueda Artistica");
      const row = searchTrackRow(page, "Busqueda Artistica");
      await clickRowAction(row, "search-track");
      const searchValue = (await page.locator("#search-input").inputValue()).toLowerCase();
      expect(
        searchValue.includes("arienzo") ||
          searchValue.includes("1941") ||
          searchValue.includes("64") ||
          searchValue.includes("busqueda artistica") ||
          searchValue.includes("search similar"),
      ).toBe(true);
    } finally {
      await launched.close();
    }
  });

  test("11 - search-track menu action adds track to clipboard", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="clip-tracks"]').click();
      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Busqueda Artistica");
      const row = searchTrackRow(page, "Busqueda Artistica");
      await selectClipboardCollection(page, "general");
      await clickRowAction(row, "add-clip");
      await page.locator('button[data-tab="clip-tracks"]').click();
      await selectClipboardCollection(page, "general");
      await expect(clipboardTrackRow(page, "Busqueda Artistica")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("12 - consecutive search P actions open and fill the playlist editing tanda", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await runSearch(page, "Alberto Gomez Tango");
      await clickRowAction(
        searchTrackRow(page, "Alberto Gomez Tango Uno"),
        "add-playlist-track",
      );
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);
      let editor = await waitForPlaylistEditorRows(page, 1);
      await expect(editor).toContainText("Alberto Gomez Tango Uno");

      await clickRowAction(
        searchTrackRow(page, "Alberto Gomez Tango Dos"),
        "add-playlist-track",
      );
      editor = await waitForPlaylistEditorRows(page, 2);
      await expect(editor).toContainText("Alberto Gomez Tango Uno");
      await expect(editor).toContainText("Alberto Gomez Tango Dos");
      await expect(page.locator("#playlist-list .tanda-row:not(.playlist-empty-row)"))
        .toHaveCount(1);

      await editor.locator('button[data-action="tanda-done"]').click();
      const playlistRow = page.locator("#playlist-list .tanda-row").first();
      await clickRowAction(playlistRow, "tanda-edit");
      editor = await waitForPlaylistEditorRows(page, 2);
      await editor.locator('button[data-action="tanda-delete"]').click();
      const deleteDialog = page.locator(".playlist-tanda-delete-dialog");
      await expect(deleteDialog).toBeVisible();
      await expect(deleteDialog.getByRole("button", { name: "Delete from database" }))
        .toHaveCount(0);
      await deleteDialog.getByRole("button", { name: "Remove from playlist" }).click();
      await expect(page.locator("#playlist-list .tanda-row:not(.playlist-empty-row)"))
        .toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("12b - search T appends to an open playlist-hosted tanda", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);
      await clickRowAction(playlistTandaRow(page, "Tango Trio"), "tanda-edit");

      let editor = await waitForPlaylistEditorRows(page, 3);
      await expect(editor).not.toContainText("Tempo 72 Test");
      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Tempo 72 Test");
      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "add-tanda");

      editor = await waitForPlaylistEditorRows(page, 4);
      await expect(editor).toContainText("Tempo 72 Test");
      await expect(page.locator('button[data-tab="playlist-tab"]')).toHaveClass(/active/);
      await expect(editor).toBeVisible();
      await expect(page.locator("#tanda-list .tanda-card.selected")).not.toContainText(
        "Tempo 72 Test",
      );
      await expect(page.locator("#playlist-list .playlist-unsaved-indicator")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("13 - consecutive search T actions open and fill the same tanda designer draft", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Alberto Gomez Tango");

      await clickRowAction(
        searchTrackRow(page, "Alberto Gomez Tango Uno"),
        "add-tanda",
      );
      await expect(page.locator('#tanda-designer-tab')).toHaveClass(/active/);
      const selectedTanda = page.locator("#tanda-list .tanda-card.selected");
      await expect(selectedTanda).toHaveCount(1);
      await expect(selectedTanda).toContainText("Alberto Gomez Tango Uno");

      const secondTrack = searchTrackRow(page, "Alberto Gomez Tango Dos");
      await expect(secondTrack).toBeVisible();
      await clickRowAction(secondTrack, "add-tanda");

      await expect(selectedTanda.locator(".tanda-track-row").nth(0)).toContainText(
        "Alberto Gomez Tango Uno",
      );
      await expect(selectedTanda.locator(".tanda-track-row").nth(1)).toContainText(
        "Alberto Gomez Tango Dos",
      );
      await expect(page.locator("#tanda-list .tanda-card.selected")).toHaveCount(1);
    } finally {
      await launched.close();
    }
  });

  test("14 - search-tanda edit action opens tanda in designer", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      const row = searchTandaRow(page, "Tango Trio");
      await expect(row).toBeVisible();
      await clickRowAction(row, "tanda-edit");
      await expect.poll(async () => await page.locator("#tanda-designer-tab").getAttribute("class")).toMatch(
        /active/,
      );
      await expect(page.locator("#tanda-list")).toContainText("Alberto Gomez Tango Uno");
    } finally {
      await launched.close();
    }
  });

  test("15 - search-tanda menu action adds tanda to clipboard", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Milonga Trio");
      const row = searchTandaRow(page, "Milonga Trio");
      await clickRowAction(row, "add-clip-tanda");
      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expect(clipboardTandaRow(page, "Milonga Trio")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("16 - search-tanda menu action adds tanda to playlist", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Waltz Trio");
      let row = searchTandaRow(page, "Waltz Trio");
      if ((await row.count()) === 0) {
        await runSearch(page, "Waltz");
        row = searchTandaRow(page, "Waltz Trio");
      }
      await expect(row).toBeVisible();
      await clickRowAction(row, "add-playlist-tanda");
      await confirmIfPrompted(page);
      await expect(playlistTandaRow(page, "Waltz Trio")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("17 - clipboard-track menu remove action removes track", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await runSearch(page, "Tempo 72 Test");
      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "add-clip");
      await page.locator('button[data-tab="clip-tracks"]').click();
      await selectClipboardCollection(page, "general");
      const clipRow = clipboardTrackRow(page, "Tempo 72 Test");
      await expect(clipRow).toBeVisible();
      await clickRowAction(clipRow, "remove-clip");
      await expect(clipboardTrackRow(page, "Tempo 72 Test")).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("18 - clipboard-tanda menu edit action opens tanda designer", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-clip-tanda");
      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await page.locator("#clipboard-filter").fill("");
      const clipTanda = clipboardTandaRow(page, "Tango Trio");
      await clickRowAction(clipTanda, "tanda-edit");
      const editor = await waitForAnyEditorRows(page, 3);
      await expect(editor).toContainText("Alberto Gomez Tango Uno");
    } finally {
      await launched.close();
    }
  });

  test("19 - playlist clear shows modal in playlist tab", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await runSearch(page, "Tempo 72 Test");
      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "add-playlist-track");
      await page.locator('button[data-tab="playlist-tab"]').click();
      await page.locator("#playlist-clear").click();
      const clearModal = page.locator(".playlist-clear-modal");
      await expect(clearModal).not.toHaveClass(/hidden/);
      await expect(clearModal.getByRole("button", { name: "Clear and auto-generate" }))
        .toBeVisible();
      await expect(clearModal.locator(".playlist-clear-help"))
        .toContainText("ignores them and builds traditional tandas");
      await page.locator('.playlist-clear-modal .confirm-ok[data-option="clear"]').click();
      await expect(playlistTrackRow(page, "Tempo 72 Test")).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("19b - clear and auto-generate fills tandas from style-family variants", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.evaluate(async () => {
        const tracks = await window.tanda!.listTracks();
        for (const track of tracks) {
          await window.tanda!.updateTrack({
            ...track,
            genre: `${track.genre} - Traditional`,
          });
        }
        localStorage.setItem("tanda-playlist-sequence", "3t");
        localStorage.setItem("tanda-playlist-start-time", "20:00");
        localStorage.setItem("tanda-playlist-end-time", "20:10");
        localStorage.setItem("tanda-playlist-artist-repeat-gap-min", "0");
      });
      await page.reload();
      await page.waitForSelector("#search-input");
      await ensurePlaylistTab(page);
      await page.locator("#playlist-clear").click();
      await page.locator('.playlist-clear-modal button[data-option="generate"]').click();
      const firstTanda = page.locator("#playlist-list .tanda-row").first();
      await expect(firstTanda).toBeVisible();
      await ensureTandaRowExpanded(firstTanda);
      await expect(firstTanda.locator('.tanda-detail-line[data-track-id]')).toHaveCount(3);
    } finally {
      await launched.close();
    }
  });

  test("incomplete auto-generation keeps one exhausted cycle of typed placeholders", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.evaluate(() => {
        localStorage.setItem("tanda-playlist-sequence", "10T[Alternative]");
        localStorage.setItem("tanda-playlist-start-time", "20:00");
        localStorage.setItem("tanda-playlist-end-time", "20:10");
        localStorage.setItem("tanda-playlist-artist-repeat-gap-min", "0");
      });
      await page.reload();
      await page.waitForSelector("#search-input");
      await ensurePlaylistTab(page);
      await page.locator("#playlist-clear").click();
      await page.locator('.playlist-clear-modal button[data-option="generate"]').click();

      const warning = page.locator(".confirm-modal:not(.hidden)");
      await expect(warning).toContainText("Playlist auto-fill stopped after 0 tanda(s)");
      await expect(warning.locator(".confirm-cancel")).toBeHidden();
      const placeholder = page.locator("#playlist-list .tanda-row").first();
      await expect(placeholder).toHaveAttribute("data-index", "0");
      await expect(placeholder.locator(".tanda-style-badge")).toContainText("T");
      await ensureTandaRowExpanded(placeholder);
      await expect(placeholder.locator('.tanda-detail-line[data-track-id]')).toHaveCount(0);
      await warning.getByRole("button", { name: "OK", exact: true }).click();
      await expect(warning).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("auto-generation skips an impossible style while later sequence styles remain viable", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.evaluate(() => {
        localStorage.setItem("tanda-playlist-sequence", "10T 1W");
        localStorage.setItem("tanda-playlist-start-time", "20:00");
        localStorage.setItem("tanda-playlist-end-time", "20:10");
        localStorage.setItem("tanda-playlist-artist-repeat-gap-min", "0");
      });
      await page.reload();
      await page.waitForSelector("#search-input");
      await ensurePlaylistTab(page);
      await page.locator("#playlist-clear").click();
      await page.locator('.playlist-clear-modal button[data-option="generate"]').click();

      const warning = page.locator(".confirm-modal:not(.hidden)");
      await expect(warning).toContainText("Playlist auto-fill stopped after");
      const rows = page.locator("#playlist-list .tanda-row");
      const placeholder = rows.nth(0);
      await expect(placeholder).toHaveAttribute("data-index", "0");
      await expect(placeholder.locator(".tanda-style-badge")).toContainText("T");
      const generated = rows.nth(1);
      await expect(generated).toHaveAttribute("data-index", "1");
      await ensureTandaRowExpanded(generated);
      await expect(generated.locator('.tanda-detail-line[data-track-id]')).toHaveCount(1);
      await warning.getByRole("button", { name: "OK", exact: true }).click();
    } finally {
      await launched.close();
    }
  });

  test("playlist clear applies and remembers a saved pattern", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      const cortinaSet = await waitForFirstNamedCortinaSetValue(page);
      await page.locator("#playlist-start-time").fill("20:00");
      await page.locator("#playlist-end-time").fill("20:15");
      await page.locator("#playlist-sequence").fill("3W");
      await page.locator("#playlist-cortina-set").selectOption(cortinaSet);
      await page.locator("#tanda-size-input").fill("2");
      for (const name of ["Vals night", "Weekend vals"]) {
        await page.locator("#playlist-pattern-name").fill(name);
        await page.locator("#playlist-pattern-save").click();
      }
      await page.getByRole("radio", { name: "Use Existing settings" }).click();
      await closeSettings(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await expect(playlistTandaRow(page, "Tango Trio")).toBeVisible();

      const clear = page.locator("#playlist-clear");
      const modal = page.locator(".playlist-clear-modal");
      const pattern = modal.getByRole("combobox", { name: "Pattern" });
      const original = pattern.locator("option", { hasText: /^Existing settings/ });
      const weekend = pattern.locator("option", { hasText: "Weekend vals — 3W" });
      await clear.click();
      await expect(original).toHaveJSProperty("selected", true);
      await pattern.selectOption({ label: "Weekend vals — 3W" });
      await modal.getByRole("button", { name: "Cancel" }).click();
      await expect(playlistTandaRow(page, "Tango Trio")).toBeVisible();

      await clear.click();
      await expect(original).toHaveJSProperty("selected", true);
      await pattern.selectOption({ label: "Weekend vals — 3W" });
      await modal.getByRole("button", { name: "Clear and auto-fill" }).click();
      await expect(playlistTandaRow(page, "Waltz Trio")).toBeVisible();
      await expect(playlistTandaRow(page, "Tango Trio")).toHaveCount(0);
      await expect(page.locator("#playlist-cortina-set")).toHaveValue(cortinaSet);
      await expect(page.locator("#tanda-size-input")).toHaveValue("2");

      await page.reload();
      await expect(playlistTandaRow(page, "Waltz Trio")).toBeVisible();
      await clear.click();
      await expect(weekend).toHaveJSProperty("selected", true);
      await pattern.selectOption({ value: await original.getAttribute("value") ?? "" });
      await modal.getByRole("button", { name: "Clear playlist", exact: true }).click();
      await expect(playlistTandaRow(page, "Waltz Trio")).toHaveCount(0);
      await expect(page.locator("#playlist-list .playlist-empty-row .tanda-style-badge")).toHaveText("T");
      await clear.click();
      await expect(original).toHaveJSProperty("selected", true);
    } finally {
      await launched.close();
    }
  });

  test("20 - playlist clear in designer tab resets drafts without modal", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="tanda-designer-tab"]').click();
      await expect(page.locator("#tanda-designer-tab")).toHaveClass(/active/);
      await addTrackToTandaDesigner(page, "Tempo 72 Test");
      await expect(page.locator("#tanda-list")).toContainText("Tempo 72 Test");
      await page.locator("#playlist-clear").click();
      await expect(page.locator(".playlist-clear-modal")).toHaveCount(0);
      await expect(page.locator("#tanda-list")).not.toContainText("Tempo 72 Test");
    } finally {
      await launched.close();
    }
  });

  test("21 - playlist-hosted tanda editor move buttons reorder without closing editor", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      // Neutralize any active clipboard track selection, otherwise detail-line clicks
      // can be interpreted as "replace tanda slot" instead of playback.
      await page.locator('button[data-tab="clip-tandas"]').click();
      const anyClipTanda = page.locator("#clip-tandas .tanda-row").first();
      if ((await anyClipTanda.count()) > 0) {
        await anyClipTanda.click({ force: true });
      }
      await ensurePlaylistTab(page);
      const playlistRow = playlistTandaRow(page, "Tango Trio");
      await clickRowAction(playlistRow, "tanda-edit");
      const editor = await waitForPlaylistEditorRows(page, 3);

      await clickEditorTrackAction(editor, 1, "tanda-up");
      await waitForPlaylistEditorRows(page, 3);

      await clickEditorTrackAction(editor, 0, "tanda-down");
      await waitForPlaylistEditorRows(page, 3);
    } finally {
      await launched.close();
    }
  });

  for (const anchorOrchestraAlreadyUsed of [false, true]) {
  test(`21a - playlist editor fills its slot (anchor orchestra elsewhere: ${anchorOrchestraAlreadyUsed})`, async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await page.evaluate(() => localStorage.setItem("tanda-playlist-sequence", "3m 3t"));
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Canaro Milonga Pack A");
      await clickRowAction(searchTandaRow(page, "Canaro Milonga Pack A"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      if (anchorOrchestraAlreadyUsed) {
        await runSearch(page, "Canaro Tango Pack");
        await clickRowAction(searchTandaRow(page, "Canaro Tango Pack"), "add-playlist-tanda");
        await confirmIfPrompted(page);
      }
      await ensurePlaylistTab(page);
      await clickRowAction(playlistTandaRow(page, "Canaro Milonga Pack A"), "tanda-edit");
      const editor = await waitForPlaylistEditorRows(page, 3);
      const fill = editor.locator('button[data-action="tanda-fill-playlist"]');
      const tracks = editor.locator(".tanda-track-row[data-track-id]");
      const draftId = await editor.locator(".tanda-card").getAttribute("data-tanda-id");
      const anchorId = await tracks.first().getAttribute("data-track-id");
      await expect(fill).toHaveCount(0);

      await clickEditorTrackAction(editor, 2, "tanda-discard-track");
      await expect(fill).toHaveText("Complete Tanda");
      await fill.click();
      await expect(tracks).toHaveCount(3);
      await expect(editor.locator(`.tanda-track-row[data-track-id="${anchorId}"]`)).toBeVisible();
      await expect.poll(() => tracks.evaluateAll((rows) =>
        rows.map((row) => (row as HTMLElement).dataset.trackId).sort(),
      )).toEqual(["t13", "t14", "t15"]);

      if (anchorOrchestraAlreadyUsed) return;
      for (const index of [2, 1, 0]) {
        await clickEditorTrackAction(editor, index, "tanda-discard-track");
      }
      await expect(fill).toHaveText("Generate Tanda");
      await fill.click();
      await expect(tracks).toHaveCount(3);
      await expect(editor.locator(".tanda-card")).toHaveAttribute("data-tanda-id", draftId!);
      await expect(fill).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });
  }

  test("21b - Designer track overflow actions search, find, edit, copy, and discard without closing", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Canaro Milonga Pack A");
      await clickRowAction(
        searchTandaRow(page, "Canaro Milonga Pack A"),
        "tanda-edit",
      );

      const designerTab = page.locator('button[data-tab="tanda-designer-tab"]');
      const designer = page.locator('#tanda-list[data-state="visible"]');
      await expect(designerTab).toHaveClass(/active/);
      await waitForEditorRows(designer, 3);

      let firstRow = designer.locator('.tanda-track-row[data-track-id="t13"]');
      await expect(firstRow.locator('button[data-action="tanda-up"]')).toBeVisible();
      await expect(firstRow.locator('button[data-action="tanda-down"]')).toBeVisible();
      await expect(firstRow.locator('button[data-action="tanda-edit-track"]')).toBeHidden();
      await firstRow.locator('button[data-action="tanda-track-menu"]').click();
      await expect(firstRow.locator('button[data-action="tanda-edit-track"]')).toBeVisible();
      await expect(firstRow.locator('button[data-action="tanda-search-track"]')).toBeVisible();
      await expect(firstRow.locator('button[data-action="tanda-find-track-tandas"]'))
        .toBeVisible();
      await expect(firstRow.locator('button[data-action="tanda-remove"]')).toBeVisible();
      await expect(firstRow.locator('button[data-action="tanda-discard-track"]')).toBeVisible();

      const onlyCurrentTandaRow = designer.locator('.tanda-track-row[data-track-id="t15"]');
      await onlyCurrentTandaRow.locator('button[data-action="tanda-track-menu"]').click();
      await expect(
        onlyCurrentTandaRow.locator('button[data-action="tanda-find-track-tandas"]'),
      ).toHaveCount(0);

      await clickEditorTrackAction(designer, 0, "tanda-edit-track");
      await expect(page.locator("#track-editor")).toHaveAttribute("aria-hidden", "false");
      await closeTrackEditorIfOpen(page);
      await expect(designerTab).toHaveClass(/active/);
      await expect(designer).toBeVisible();

      firstRow = designer.locator('.tanda-track-row[data-track-id="t13"]');
      await clickEditorTrackAction(designer, 0, "tanda-search-track");
      await expect(page.locator('button[data-tab="search-tracks"]')).toHaveClass(/active/);
      await expect(designerTab).toHaveClass(/active/);
      await expect(firstRow).toBeVisible();

      await clickEditorTrackAction(designer, 0, "tanda-find-track-tandas");
      await expect(page.locator('button[data-tab="search-tandas"]')).toHaveClass(/active/);
      await expect(searchTandaRow(page, "Canaro Milonga Pack B")).toBeVisible();
      await expect(designerTab).toHaveClass(/active/);
      await expect(firstRow).toBeVisible();

      await clickEditorTrackAction(designer, 0, "tanda-remove");
      await expect(designer.locator('.tanda-track-row[data-slot-index="0"]'))
        .toHaveClass(/placeholder/);
      await expect(designerTab).toHaveClass(/active/);

      await page.locator('button[data-tab="clip-tracks"]').click();
      await selectClipboardCollection(page, "general");
      await expect(clipboardTrackRow(page, "Canaro Milonga Uno")).toBeVisible();

      await clickEditorTrackAction(designer, 1, "tanda-discard-track");
      await expect(designer.locator('.tanda-track-row[data-slot-index="1"]'))
        .toHaveClass(/placeholder/);
      await expect(clipboardTrackRow(page, "Canaro Milonga Dos")).toHaveCount(0);
      await expect(designerTab).toHaveClass(/active/);
      await expect(designer).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("21c - playlist-hosted track overflow actions keep its editor open", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);
      await clickRowAction(playlistTandaRow(page, "Tango Trio"), "tanda-edit");

      const editor = await waitForPlaylistEditorRows(page, 3);
      let firstRow = editor.locator('.tanda-track-row[data-track-id="t1"]');
      await firstRow.locator('button[data-action="tanda-track-menu"]').click();
      await expect(firstRow.locator('button[data-action="tanda-search-track"]')).toBeVisible();
      await expect(firstRow.locator('button[data-action="tanda-find-track-tandas"]'))
        .toBeVisible();
      await expect(firstRow.locator('button[data-action="tanda-discard-track"]')).toBeVisible();

      await firstRow.locator('button[data-action="tanda-search-track"]').click();
      await expect(page.locator('button[data-tab="search-tracks"]')).toHaveClass(/active/);
      await expect(editor).toBeVisible();

      firstRow = editor.locator('.tanda-track-row[data-track-id="t1"]');
      await firstRow.locator('button[data-action="tanda-track-menu"]').click();
      await firstRow.locator('button[data-action="tanda-find-track-tandas"]').click();
      await expect(page.locator('button[data-tab="search-tandas"]')).toHaveClass(/active/);
      await expect(editor).toBeVisible();

      const secondRow = editor.locator('.tanda-track-row[data-track-id="t2"]');
      await secondRow.locator('button[data-action="tanda-track-menu"]').click();
      await secondRow.locator('button[data-action="tanda-discard-track"]').click();
      await expect(editor.locator('.tanda-track-row[data-slot-index="1"]'))
        .toHaveClass(/placeholder/);
      await expect(editor).toBeVisible();
      await expect(page.locator('button[data-tab="playlist-tab"]')).toHaveClass(/active/);
    } finally {
      await launched.close();
    }
  });

  test("21c2 - track Find Tandas retains exact membership instead of text results", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      for (const [size, expectedName] of [["3", "Tango Trio"], ["4", "Tango Four"]]) {
        await page.locator('button[data-tab="search-tandas"]').click();
        await page.locator("#search-tanda-size").fill(size);
        await page.locator('button[data-tab="search-tracks"]').click();
        await runSearch(page, "Alberto Gomez Tango Uno");
        await clickRowAction(searchTrackRow(page, "Alberto Gomez Tango Uno"), "find-track-tandas");
        await expect(page.locator('button[data-tab="search-tandas"]')).toHaveClass(/active/);
        await expect(page.locator("#search-tracks")).toHaveAttribute("data-state", "idle");
        await expect(page.locator("#search-tandas .tanda-row")).toHaveCount(1);
        await expect(searchTandaRow(page, expectedName)).toBeVisible();
      }
      // A new explicit search must still replace the exact lookup normally.
      await runSearch(page, "Milonga");
      await expect(searchTandaRow(page, "Tango Four")).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("21d - expanded playlist track Find Tandas does not start playback", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);

      const playlistRow = playlistTandaRow(page, "Tango Trio");
      const detailLine = await getExpandedTandaDetailLine(
        playlistRow,
        "Alberto Gomez Tango Uno",
      );
      await clickDetailMenuUntilOpen(detailLine);
      await detailLine
        .locator('.tanda-detail-menu button[data-action="find-track-tandas"]')
        .click();

      await expect(page.locator('button[data-tab="search-tandas"]')).toHaveClass(/active/);
      await expect(playlistRow).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator("#now-playing-track")).not.toContainText(
        "Alberto Gomez Tango Uno",
      );
    } finally {
      await launched.close();
    }
  });

  test("22 - playlist header keeps clear button inside bounds", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      const header = page.locator(".playlist-header");
      const clear = page.locator("#playlist-clear");
      await expect(header).toBeVisible();
      await expect(clear).toBeVisible();

      const headerBox = await header.boundingBox();
      const clearBox = await clear.boundingBox();
      expect(headerBox).not.toBeNull();
      expect(clearBox).not.toBeNull();
      if (!headerBox || !clearBox) {
        return;
      }

      const clearRight = clearBox.x + clearBox.width;
      const headerRight = headerBox.x + headerBox.width;
      expect(clearRight).toBeLessThanOrEqual(headerRight + 1);
    } finally {
      await launched.close();
    }
  });

  test("23 - edited first playlist tanda persists after app restart", async () => {
    const launched = await launchSeededApp("full");
    const tempRoot = launched.tempRoot;
    let relaunched: Awaited<ReturnType<typeof relaunchSeededApp>> | null = null;
    try {
      const { page } = launched;
      await clearPlaylistViaUi(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await ensurePlaylistTab(page);
      await expect(playlistTandaRow(page, "Tango Trio")).toBeVisible();
      const originalTanda = (await getTandasViaApi(page)).find(
        (tanda) => tanda.name === "Tango Trio",
      );
      expect(originalTanda).toBeTruthy();
      const originalTrackSlots = [...(originalTanda?.track_slots ?? [])];

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Tempo 72 Test");
      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "add-clip");

      const firstTanda = playlistTandaRow(page, "Tango Trio");
      await clickRowAction(firstTanda, "tanda-edit");
      const editor = await waitForAnyEditorRows(page, 2);

      await clickEditorTrackAction(editor, 1, "tanda-remove");
      await editor.locator('button[data-action="tanda-add-slot"]').click();
      const clipRow = clipboardTrackRow(page, "Tempo 72 Test");
      await expect(clipRow).toBeVisible();
      await clickRowAction(clipRow, "add-playlist-track");

      const editedFirstTanda = page.locator("#playlist-list .tanda-row").first();
      const unsavedIndicator = editedFirstTanda.locator(".playlist-unsaved-indicator");
      await expect(unsavedIndicator).toBeVisible();
      await expect(unsavedIndicator).toHaveAttribute(
        "aria-label",
        "This playlist tanda has unsaved changes.",
      );
      if (!(await editedFirstTanda.locator(".tanda-details").isVisible())) {
        await editedFirstTanda.locator(".tanda-summary").click();
      }
      await expect(editedFirstTanda).toContainText("Tempo 72 Test");
      const unchangedMaster = (await getTandasViaApi(page)).find(
        (tanda) => tanda.id === originalTanda?.id,
      );
      expect(unchangedMaster?.track_slots).toEqual(originalTrackSlots);

      await launched.close({ cleanup: false });
      relaunched = await relaunchSeededApp(tempRoot);
      const firstAfterRestart = relaunched.page.locator("#playlist-list .tanda-row").first();
      await expect(firstAfterRestart.locator(".playlist-unsaved-indicator")).toBeVisible();
      if (!(await firstAfterRestart.locator(".tanda-details").isVisible())) {
        await firstAfterRestart.locator(".tanda-summary").click();
      }
      await expect(firstAfterRestart).toContainText("Tempo 72 Test");

      await clickRowAction(firstAfterRestart, "tanda-edit");
      const relaunchedEditor = await waitForPlaylistEditorRows(relaunched.page, 3);
      await relaunchedEditor.locator('button[data-action="tanda-save"]').click();
      const saveChoice = relaunched.page.locator(".confirm-modal:not(.hidden)");
      await expect(saveChoice).toContainText("Save changed tanda");
      await saveChoice.getByRole("button", { name: "Replace existing" }).click();
      await expect(firstAfterRestart.locator(".playlist-unsaved-indicator")).toHaveCount(0);
      await expect
        .poll(async () => {
          const master = (await getTandasViaApi(relaunched!.page)).find(
            (tanda) => tanda.id === originalTanda?.id,
          );
          return JSON.stringify(master?.track_slots ?? []) !== JSON.stringify(originalTrackSlots);
        })
        .toBe(true);
      const savedMaster = (await getTandasViaApi(relaunched.page)).find(
        (tanda) => tanda.id === originalTanda?.id,
      );
      expect(savedMaster?.tracks.some((track) => track.title === "Tempo 72 Test")).toBe(true);
      const savedPlaylistTanda = relaunched.page.locator("#playlist-list .tanda-row").first();
      if (!(await savedPlaylistTanda.locator(".tanda-details").isVisible())) {
        await savedPlaylistTanda.locator(".tanda-summary").click();
      }
      await expect(savedPlaylistTanda).toContainText("Tempo 72 Test");
      await expect(savedPlaylistTanda.locator(".playlist-unsaved-indicator")).toHaveCount(0);
    } finally {
      if (relaunched) {
        await relaunched.close();
      } else {
        await launched.close();
      }
    }
  });

  test("alternative milonga adds Tango, Vals and Milonga as single-track tandas without cortinas", async () => {
    const launched = await launchSeededApp("full", (payload) => {
      const tango = payload.tracks.find((track) => track.id === "t1")!;
      tango.genre = "Tango - Experimental";
    });
    const { page } = launched;
    try {
      // The English default uses W for Waltz. Configure V in the database for this sequence.
      await page.evaluate(async () => {
        const result = await window.tanda?.replaceStyleFamilies([
          { code: "T", base: "Tango", variants: [] },
          { code: "V", base: "Waltz", variants: [] },
          { code: "M", base: "Milonga", variants: [] },
        ]);
        if (!result?.ok) throw new Error("Failed to configure test style families");
      });
      await page.reload();
      await clearPlaylistViaUi(page);
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#playlist-sequence").fill("(1T 1V 1M)");
      await page.locator("#playlist-sequence").blur();
      await page.locator("#playlist-cortina-set").selectOption("");
      await page.locator("#tanda-size-input").fill("1");
      await page.locator("#tanda-size-input").blur();
      await closeSettings(page);
      await ensurePlaylistTab(page);
      await page.locator('button[data-tab="search-tracks"]').click();

      const rows = page.locator("#playlist-list .tanda-row:not(.playlist-empty-row)");
      const expectedTracks = [
        ["t1", "Alberto Gomez Tango Uno"],
        ["t4", "Vals de Prueba"],
        ["t3", "Milonga de Prueba"],
      ];
      for (const [index, [, title]] of expectedTracks.entries()) {
        await page.locator("#style-options button").first().click();
        await runSearch(page, title);
        await clickRowAction(searchTrackRow(page, title), "add-playlist-track");
        await expect(page.locator(".confirm-modal:not(.hidden)")).toHaveCount(0);
        await expect(rows).toHaveCount(index + 1);
      }
      for (const [index, [id]] of expectedTracks.entries()) {
        await ensureTandaRowExpanded(rows.nth(index));
        const tracks = rows.nth(index).locator(".tanda-detail-line[data-track-id]");
        await expect(tracks).toHaveCount(1);
        await expect(tracks.first()).toHaveAttribute("data-track-id", id);
      }
      await expect(page.locator("#playlist-list .cortina-row")).toHaveCount(0);
      await clickRowAction(rows.first(), "mark-playlist-target");
      await expect(rows.first()).toHaveClass(/playlist-target/);
      await runSearch(page, "Alberto Gomez Tango Dos");
      await clickRowAction(searchTrackRow(page, "Alberto Gomez Tango Dos"), "add-playlist-track");
      await expect(rows).toHaveCount(3);
      await ensureTandaRowExpanded(rows.first());
      await expect(rows.first().locator(".tanda-detail-line[data-track-id]")).toHaveAttribute("data-track-id", "t2");
    } finally {
      await launched.close();
    }
  });

  test("clicking empty and filled playlist slots applies their sequence search filters", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#playlist-sequence").fill("4T 3W 3T");
      await page.locator("#playlist-sequence").blur();
      await page.locator("#tanda-size-input").fill("4");
      await page.locator("#tanda-size-input").blur();
      await closeSettings(page);
      await page.locator('button[data-tab="search-tandas"]').click();
      await page.locator("#search-tanda-size").fill("4");
      await runSearch(page, "Tango Four");
      await clickRowAction(searchTandaRow(page, "Tango Four"), "add-playlist-tanda");
      await ensurePlaylistTab(page);
      await runSearch(page, "");
      await page.locator('#playlist-list .playlist-empty-row[data-index="1"] .tanda-style-badge').click();
      await expect(page.locator("#search-tanda-size")).toHaveValue("3");
      await expect(page.locator("#style-options button.active", { hasText: "Waltz" })).toBeVisible();
      await expect(searchTandaRow(page, "Waltz Trio")).toBeVisible();
      await playlistTandaRow(page, "Tango Four").locator(".tanda-summary").click();
      await expect(page.locator("#search-tanda-size")).toHaveValue("4");
      await expect(page.locator("#style-options button.active", { hasText: "Tango" })).toBeVisible();
      await expect(searchTandaRow(page, "Tango Four")).toBeVisible();

      const emptySlot = (index: number) => page.locator(
        `#playlist-list .playlist-empty-row[data-index="${index}"]`,
      );
      await emptySlot(1).locator(".tanda-summary").click();
      await clickRowAction(searchTandaRow(page, "Waltz Trio"), "add-playlist-tanda");
      await expect(playlistTandaRow(page, "Waltz Trio")).toHaveAttribute("data-index", "1");
      await emptySlot(2).locator(".meta").click();
      await expect(emptySlot(2)).toBeVisible();
      await expect(page.locator('#playlist-tanda-editor[data-state="visible"]')).toHaveCount(0);
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await expect(playlistTandaRow(page, "Tango Trio")).toHaveAttribute("data-index", "2");
      await clearPlaylistViaUi(page);
      await expect(emptySlot(0).locator(".tanda-style-badge")).toHaveText("T");
      await emptySlot(0).locator(".meta").click();
      await expect(page.locator("#search-tanda-size")).toHaveValue("4");
      await expect(searchTandaRow(page, "Tango Four")).toBeVisible();
      await clickRowAction(searchTandaRow(page, "Tango Four"), "add-playlist-tanda");
      await expect(playlistTandaRow(page, "Tango Four")).toHaveAttribute("data-index", "0");
    } finally {
      await launched.close();
    }
  });

  test("system form text size scales inputs and labels and survives restart", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      const fontSize = (element: Locator) => element.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
      const examples = [
        "#playlist-sequence",
        'label[for="playlist-sequence"]',
        ".analysis-feature-panel h5",
        "#style-engine-status",
        'p[data-i18n="languageHelp"]',
        "#style-engine-browse",
      ].map((selector) => page.locator(selector).first());
      const defaults = await Promise.all(examples.map(fontSize));
      await openSettings(page);
      await page.locator('button[data-tab="system"]').click();
      const size = page.locator("#form-text-size");
      await expect(size).toHaveValue("100");
      await size.selectOption("130");
      for (const [index, element] of examples.entries()) {
        expect(await fontSize(element)).toBeCloseTo(defaults[index] * 1.3, 1);
      }
      await page.reload();
      await openSettings(page);
      await page.locator('button[data-tab="system"]').click();
      await expect(size).toHaveValue("130");
      expect(await fontSize(examples[3])).toBeCloseTo(defaults[3] * 1.3, 1);
    } finally {
      await launched.close();
    }
  });

  test("playlist patterns can be built, saved, selected and deleted", async () => {
    const launched = await launchSeededApp("full", ({ tracks }) => {
      tracks.find((track) => track.id === "t1")!.genre = "Tango - Alternative";
    });
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      const sequence = page.locator("#playlist-sequence");
      const size = page.locator("#tanda-size-input");
      const cortina = page.locator("#playlist-cortina-set");
      const name = page.locator("#playlist-pattern-name");
      const save = page.locator("#playlist-pattern-save");
      const cortinaSet = await waitForFirstNamedCortinaSetValue(page);
      await page.getByRole("button", { name: "Delete Existing settings" }).click();
      await cortina.selectOption(cortinaSet);
      await sequence.fill("4T 3W");
      await size.fill("4");
      await name.fill("Regular");
      await save.click();

      await sequence.fill("1*");
      await page.locator("#playlist-pattern-edit").click();
      const editor = page.locator("#playlist-pattern-editor");
      const slot = editor.getByRole("group", { name: "Slot 1" });
      const addAlternative = slot.getByRole("button", { name: "Add alternative" });
      await expect(addAlternative).toBeHidden();
      await slot.locator("summary").click();
      const actionRows = await slot.locator(".playlist-pattern-action-list button").evaluateAll((buttons) =>
        new Set(buttons.map((button) => button.getBoundingClientRect().top)).size);
      expect(actionRows).toBe(1);
      await addAlternative.click();
      await expect(slot.getByLabel("Style", { exact: true })).toHaveCount(2);
      await slot.getByRole("button", { name: "Remove alternative" }).last().click();
      await expect(editor.getByRole("button", { name: "Remove alternative" })).toHaveCount(0);
      await editor.getByLabel("Style", { exact: true }).selectOption("T");
      await editor.getByLabel("Sub-style", { exact: true }).selectOption("Alternative");
      await editor.getByRole("button", { name: "Done", exact: true }).click();
      await expect(sequence).toHaveValue("1T[Alternative]");
      await cortina.selectOption("");
      await size.fill("1");
      await name.fill("Alternative");
      await save.click();
      const table = page.locator("#playlist-pattern-table");
      await expect(table.locator("tbody tr")).toHaveCount(2);
      await expect(table.getByRole("cell").filter({
        has: page.getByRole("button", { name: "Regular", exact: true }),
      })).toContainText("4T 3W");
      await table.getByRole("radio", { name: "Use Regular" }).click();
      await expect(sequence).toHaveValue("4T 3W");
      await expect(cortina).toHaveValue(cortinaSet);
      await expect(size).toHaveValue("4");

      await table.getByRole("button", { name: "Regular", exact: true }).click();
      await expect(name).toHaveValue("Regular");
      await expect(sequence).toHaveValue("4T 3W");
      await expect(cortina).toHaveValue(cortinaSet);
      await expect(size).toHaveValue("4");
      await page.locator("#mode-select").selectOption("live");
      await page.locator("#playlist-pattern-edit").click();
      await expect(editor).toBeVisible();
      await editor.getByRole("button", { name: "Done", exact: true }).click();
      await expect(editor).toBeHidden();
      await page.locator("#mode-select").selectOption("prep");
      await size.fill("5");
      await expect(save).toHaveText("Save changes");
      await save.click();
      await expect(table.locator("tbody tr")).toHaveCount(2);
      expect(await page.evaluate(() => localStorage.getItem("tanda-default-size"))).toBe("4");
      await name.fill("Regular copy");
      await expect(save).toHaveText("Save new pattern");
      await save.click();
      await expect(table.locator("tbody tr")).toHaveCount(3);
      await table.getByRole("radio", { name: "Use Regular", exact: true }).check();
      await expect(size).toHaveValue("5");
      await table.getByRole("button", { name: "Delete Regular copy" }).click();

      await page.reload();
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await table.getByRole("radio", { name: "Use Alternative" }).check();
      await expect(sequence).toHaveValue("1T[Alternative]");
      await expect(cortina).toHaveValue("");
      await expect(size).toHaveValue("1");
      await table.getByRole("button", { name: "Delete Regular" }).click();
      await expect(table.locator("tbody tr")).toHaveCount(1);
      await closeSettings(page);
      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tracks"]').click();
      await page.locator("#style-options button").first().click();
      await runSearch(page, "Alberto Gomez Tango Dos");
      await clickRowAction(searchTrackRow(page, "Alberto Gomez Tango Dos"), "add-playlist-track");
      const warning = page.locator(".confirm-modal:not(.hidden)");
      await expect(warning).toContainText("1T[Alternative]");
      await warning.getByRole("button", { name: "Cancel", exact: true }).click();
      await runSearch(page, "Alberto Gomez Tango Uno");
      await clickRowAction(searchTrackRow(page, "Alberto Gomez Tango Uno"), "add-playlist-track");
      await expect(warning).toHaveCount(0);
      const filled = page.locator("#playlist-list .tanda-row:not(.playlist-empty-row)");
      await expect(filled).toHaveCount(1);
      await ensureTandaRowExpanded(filled);
      await expect(filled.locator(".tanda-detail-line[data-track-id]")).toHaveAttribute("data-track-id", "t1");
    } finally {
      await launched.close();
    }
  });

  test("playlist patterns upgrade preserves and selects the previous settings once", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      const cortinaSet = await waitForFirstNamedCortinaSetValue(page);
      await page.evaluate(async (set) => {
        await window.tanda?.setLibrarySetting("playlist.patterns.v1", null);
        localStorage.removeItem("tanda-playlist-patterns");
        localStorage.setItem("tanda-playlist-sequence", "4t 3w 2m");
        localStorage.setItem("tanda-cortina-set", set);
        localStorage.setItem("tanda-default-size", "4");
      }, cortinaSet);
      await page.reload();
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      const row = page.locator("#playlist-pattern-table tbody tr");
      await expect(row).toHaveCount(1);
      await expect(row.getByRole("radio", { name: "Use Existing settings" })).toBeChecked();
      await expect(row).toContainText("4T 3W 2M");
      await expect(page.locator("#playlist-sequence")).toHaveValue("4T 3W 2M");
      await expect(page.locator("#playlist-cortina-set")).toHaveValue(cortinaSet);
      await expect(page.locator("#tanda-size-input")).toHaveValue("4");
      await row.getByRole("button", { name: "Delete Existing settings" }).click();
      await page.reload();
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await expect(row).toHaveCount(0);
      await expect(page.locator("#playlist-sequence")).toHaveValue("4T 3W 2M");
      await expect(page.locator("#playlist-cortina-set")).toHaveValue(cortinaSet);
      await expect(page.locator("#tanda-size-input")).toHaveValue("4");
    } finally {
      await launched.close();
    }
  });

  test("database-owned clipboard collections and playlist patterns survive restart", async () => {
    let launched = await launchSeededApp("full");
    const tempRoot = launched.tempRoot;
    try {
      const collectionId = await createClipboardCollection(launched.page, "Persistent Picks");
      await selectClipboardCollection(launched.page, collectionId);
      await expect.poll(async () => launched.page.evaluate(() =>
        localStorage.getItem("tanda-clipboard-active"))).toBe(collectionId);
      await launched.page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(launched.page, "Alberto Gomez Tango Uno");
      await expect(searchTrackRow(launched.page, "Alberto Gomez Tango Uno")).toBeVisible();
      await clickRowAction(searchTrackRow(launched.page, "Alberto Gomez Tango Uno"), "add-clip");
      await expect.poll(async () => clipboardCollectionTrackIds(launched.page, collectionId))
        .toContain("t1");

      await openSettings(launched.page);
      await launched.page.locator('button[data-tab="playlist"]').click();
      await launched.page.locator("#playlist-pattern-name").fill("Persistent Pattern");
      await launched.page.locator("#playlist-pattern-save").click();
      await expect(launched.page.getByRole("button", { name: "Persistent Pattern", exact: true }))
        .toBeVisible();
      const patternRadio = launched.page.getByRole("radio", { name: "Use Persistent Pattern" });
      await patternRadio.click();
      await expect(patternRadio).toBeChecked();
      await expect.poll(async () => launched.page.evaluate(async () => ({
        collections: await window.tanda?.getLibrarySetting("clipboard.collections.v1"),
        patterns: await window.tanda?.getLibrarySetting("playlist.patterns.v1"),
        activeCollection: localStorage.getItem("tanda-clipboard-active"),
        activePattern: localStorage.getItem("tanda-playlist-active-pattern"),
      }))).toMatchObject({
        collections: expect.arrayContaining([expect.objectContaining({ id: collectionId })]),
        patterns: expect.arrayContaining([expect.objectContaining({ name: "Persistent Pattern" })]),
        activeCollection: collectionId,
        activePattern: expect.any(String),
      });
      await launched.page.evaluate(() => {
        localStorage.removeItem("tanda-clipboard-collections");
        localStorage.removeItem("tanda-playlist-patterns");
      });
      await launched.close({ cleanup: false });

      launched = await relaunchSeededApp(tempRoot);
      await expect.poll(async () => launched.page.evaluate(() =>
        localStorage.getItem("tanda-clipboard-active"))).toBe(collectionId);
      await selectClipboardCollection(launched.page, collectionId);
      await launched.page.locator('button[data-tab="clip-tracks"]').click();
      await expect(clipboardTrackRow(launched.page, "Alberto Gomez Tango Uno")).toBeVisible();
      await openSettings(launched.page);
      await launched.page.locator('button[data-tab="playlist"]').click();
      await expect(launched.page.getByRole("button", { name: "Persistent Pattern", exact: true }))
        .toBeVisible();
      await expect(launched.page.getByRole("radio", { name: "Use Persistent Pattern" }))
        .toBeChecked();
    } finally {
      await launched.close().catch(() => undefined);
    }
  });

  test("wildcard playlist slot accepts a two-track Tango and Milonga tanda", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#playlist-sequence").fill("2*");
      await page.locator("#playlist-sequence").blur();
      await closeSettings(page);
      await ensurePlaylistTab(page);
      await page.locator('button[data-tab="search-tracks"]').click();
      for (const title of ["Alberto Gomez Tango Uno", "Milonga de Prueba"]) {
        await page.locator("#style-options button").first().click();
        await runSearch(page, title);
        await clickRowAction(searchTrackRow(page, title), "add-playlist-track");
        await expect(page.locator(".confirm-modal:not(.hidden)")).toHaveCount(0);
      }
      const rows = page.locator("#playlist-list .tanda-row:not(.playlist-empty-row)");
      await expect(rows).toHaveCount(1);
      await ensureTandaRowExpanded(rows.first());
      const tracks = rows.first().locator(".tanda-detail-line[data-track-id]");
      await expect(tracks).toHaveCount(2);
      await expect(tracks.nth(0)).toHaveAttribute("data-track-id", "t1");
      await expect(tracks.nth(1)).toHaveAttribute("data-track-id", "t3");
    } finally {
      await launched.close();
    }
  });

  test("23b - saving a playlist-created tanda promotes it to a saved master", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Tempo 72 Test");
      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "add-playlist-track");
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);

      const playlistTanda = page.locator("#playlist-list .tanda-row").first();
      const indicator = playlistTanda.locator(".playlist-unsaved-indicator");
      await expect(indicator).toBeVisible();
      await expect(indicator).toHaveAttribute(
        "aria-label",
        "This tanda exists only in this playlist.",
      );

      const editor = await waitForPlaylistEditorRows(page, 1);
      await editor.locator("input.tanda-name").fill("Saved playlist improvisation");
      await editor.locator('button[data-action="tanda-save"]').click();
      await confirmIfPrompted(page);

      await expect(playlistTanda.locator(".playlist-unsaved-indicator")).toHaveCount(0);
      await expect
        .poll(async () =>
          (await getTandasViaApi(page)).some(
            (tanda) => tanda.name === "Saved playlist improvisation",
          ),
        )
        .toBe(true);
    } finally {
      await launched.close();
    }
  });

  test("23c - removing an added playlist track clears the unsaved indicator", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Tempo 72 Test");
      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "add-clip");

      await ensurePlaylistTab(page);
      const playlistTanda = playlistTandaRow(page, "Tango Trio");
      await clickRowAction(playlistTanda, "tanda-edit");
      let editor = await waitForPlaylistEditorRows(page, 3);
      await editor.locator('button[data-action="tanda-add-slot"]').click();
      await clickRowAction(clipboardTrackRow(page, "Tempo 72 Test"), "add-playlist-track");
      await expect(playlistTandaRow(page, "Tango Trio").locator(".playlist-unsaved-indicator"))
        .toBeVisible();

      await clickRowAction(playlistTandaRow(page, "Tango Trio"), "tanda-edit");
      editor = await waitForPlaylistEditorRows(page, 4);
      await clickEditorTrackAction(editor, 3, "tanda-remove");
      editor = await waitForPlaylistEditorRows(page, 4);
      await editor.locator('button[data-action="tanda-done"]').click();

      await expect(playlistTandaRow(page, "Tango Trio").locator(".playlist-unsaved-indicator"))
        .toHaveCount(0);
      const savedMaster = (await getTandasViaApi(page)).find(
        (tanda) => tanda.name === "Tango Trio",
      );
      expect(savedMaster?.tracks.some((track) => track.title === "Tempo 72 Test")).toBe(false);
    } finally {
      await launched.close();
    }
  });

  test("24 - playlist export/import round-trip preserves a 4-hour tanda playlist", async () => {
    const launched = await launchSeededApp("full");
    const { page, tempRoot } = launched;
    try {
      const customSeed = (() => {
        const dataRoot = path.join(tempRoot, "data");
        const musicRoot = path.join(dataRoot, "music");
        const cortinaRoot = path.join(dataRoot, "cortinas");
        const backgroundRoot = path.join(dataRoot, "backgrounds");
        fs.mkdirSync(musicRoot, { recursive: true });
        fs.mkdirSync(cortinaRoot, { recursive: true });
        fs.mkdirSync(backgroundRoot, { recursive: true });
        const tracks = Array.from({ length: 50 }, (_, index) => {
          const trackId = `rt-${index + 1}`;
          const relativePath = `roundtrip/set-${String(index + 1).padStart(2, "0")}.mp3`;
          const fullPath = path.join(musicRoot, relativePath);
          fs.mkdirSync(path.dirname(fullPath), { recursive: true });
          fs.writeFileSync(fullPath, "");
          const stat = fs.statSync(fullPath);
          return {
            id: trackId,
            root_id: "root-music",
            relative_path: relativePath,
            full_path: fullPath,
            file_hash: `hash-${trackId}`,
            file_size: stat.size,
            file_mtime_ms: stat.mtimeMs,
            title: `Roundtrip Track ${index + 1}`,
            artist: `Artist ${index + 1}`,
            artist_summary: `Artist ${index + 1}`,
            album: `Album ${Math.floor(index / 5) + 1}`,
            album_artist: `Artist ${index + 1}`,
            singer: "",
            year: `${1940 + (index % 10)}`,
            genre: index % 2 === 0 ? "Tango" : "Milonga",
            bpm: 60 + (index % 20),
            notes: `note ${index + 1}`,
            instrumental: index % 3 === 0 ? 1 : 0,
            duration_ms: 5 * 60 * 1000,
          } as const;
        });
        const tandas = tracks.map((track, index) => ({
          id: `td-rt-${index + 1}`,
          name: `Roundtrip Tanda ${String(index + 1).padStart(3, "0")}`,
          rating: (index % 5) + 1,
          instrumental: track.instrumental,
          tracks: [track.id],
          style: track.genre,
        }));
        return {
          roots: { musicRoot, cortinaRoot, backgroundRoot },
          styles: ["Tango", "Milonga"],
          tracks,
          tandas,
        };
      })();
      await page.evaluate(async (payload) => {
        await window.tanda?.seedE2eData(payload);
      }, customSeed);
      await page.reload();
      await page.waitForSelector("#search-input");
      const seededPlaylistState = {
        version: 2,
        items: customSeed.tandas.map((tanda) => ({
          kind: "tanda" as const,
          id: tanda.id,
          mismatch: "count",
        })),
        cortinaAssignments: [],
      };
      await page.evaluate((state) => {
        localStorage.setItem("tanda-playlist-items", JSON.stringify(state));
      }, seededPlaylistState);
      await page.reload();
      await page.waitForSelector("#search-input");
      await ensurePlaylistTab(page);

      const beforeState = await getNormalizedStoredPlaylistState(page);
      expect(beforeState).not.toBeNull();
      const populatedItemCount = beforeState?.items.filter((item) => item !== null).length ?? 0;
      expect(populatedItemCount).toBe(50);
      const totalDurationMs = populatedItemCount * 5 * 60 * 1000;
      expect(totalDurationMs).toBeGreaterThanOrEqual(4 * 60 * 60 * 1000);

      const exportPath = path.join(tempRoot, "playlist-roundtrip.json");
      await configureE2eDialogResponses(page, { saveFilePaths: [exportPath] });
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#playlist-save-button").click();
      await expect(page.locator("#playlist-transfer-result")).toContainText("playlist-roundtrip.json");
      await closeSettings(page);
      expect(fs.existsSync(exportPath)).toBe(true);
      const exported = JSON.parse(fs.readFileSync(exportPath, "utf-8")) as {
        items?: Array<
          | { kind: "track"; track?: { fullPath?: string; relativePath?: string } }
          | { kind: "tanda"; trackRefs?: Array<{ fullPath?: string; relativePath?: string } | null> }
          | null
        >;
      };
      expect(Array.isArray(exported.items)).toBe(true);
      expect(exported.items?.filter((item) => item !== null).length ?? 0).toBe(50);
      exported.items?.forEach((item) => {
        if (!item || item.kind !== "tanda") {
          return;
        }
        expect(item.trackRefs?.every((trackRef) => trackRef === null || (Boolean(trackRef.fullPath) && Boolean(trackRef.relativePath)))).toBe(true);
      });

      await clearPlaylistViaUi(page);
      await expect(page.locator("#playlist-list .tanda-row")).toHaveClass(/playlist-empty-row/);

      await configureE2eDialogResponses(page, { openFilePaths: [exportPath] });
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#playlist-import-button").click();
      await expect(page.locator("#settings-panel")).not.toHaveClass(/open/);
      await expect(page.locator('button[data-tab="playlist-tab"]')).toHaveClass(/active/);
      await expect(page.locator("#playlist-list .tanda-row:not(.playlist-empty-row)"))
        .toHaveCount(50);

      await expect
        .poll(async () => await getNormalizedStoredPlaylistState(page))
        .toEqual(beforeState);
    } finally {
      await launched.close();
    }
  });

  test("24 - available collection updates by artist+style and restores after playlist removal, with graph data", async () => {
    const launched = await launchSeededApp("full", (seed) => {
      seed.tracks.find((track) => track.id === "t16")!.genre = "Tango - Alternative";
      seed.tracks.find((track) => track.id === "t17")!.genre = "Tango - Contemporary";
    });
    const { page } = launched;
    try {
      await ensurePlaylistTab(page);
      await page.locator("#playlist-clear").click();
      await page.locator('.playlist-clear-modal .confirm-ok[data-option="clear"]').click();
      await expect(page.locator("#playlist-list .tanda-row")).toHaveClass(/playlist-empty-row/);

      await selectClipboardCollection(page, "available");
      await page.locator('button[data-tab="clip-tandas"]').click();

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Canaro");
      const canaroMilonga = searchTandaRow(page, "Canaro Milonga Pack A");
      const canaroMilongaVariant = searchTandaRow(page, "Canaro Milonga Pack B");
      const canaroTango = searchTandaRow(page, "Canaro Tango Pack");
      await expect(canaroMilonga).toBeVisible();
      await expect(canaroMilongaVariant).toBeVisible();
      await expect(canaroTango).toBeVisible();

      await clickRowAction(canaroMilonga, "add-playlist-tanda");
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);
      await expect(playlistTandaRow(page, "Canaro Milonga Pack A")).toBeVisible();

      await selectClipboardCollection(page, "available");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expect(clipboardTandaRow(page, "Canaro Milonga Pack B")).toHaveCount(0);
      await expect(clipboardTandaRow(page, "Canaro Tango Pack")).toBeVisible();

      await clickRowAction(searchTandaRow(page, "Canaro Tango Pack"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);
      await expect(playlistTandaRow(page, "Canaro Tango Pack")).toBeVisible();

      await page.locator("#playlist-stats").click();
      await expect(page.locator("#playlist-stats-modal")).toHaveAttribute("aria-hidden", "false");
      await expect(page.locator("#playlist-stats-orchestra")).toContainText("Canaro");
      const styleTimeline = page.locator("#playlist-stats-tempo-timeline #playlist-stats-style-timeline");
      await expect(styleTimeline.locator(".style-timeline-label")).toHaveText(["Milonga", "Tango - Alternative +2"]);
      await expect(styleTimeline.locator(".style-timeline-entry").last())
        .toHaveAttribute("title", /Tango - Alternative \/ Tango - Contemporary/);
      const mixedLabelHeight = await styleTimeline.locator(".style-timeline-label").last()
        .evaluate((label) => label.getBoundingClientRect().height);
      expect(mixedLabelHeight).toBeLessThanOrEqual(144);
      await expect(styleTimeline.locator(".style-timeline-label").first()).toHaveCSS("writing-mode", "vertical-rl");
      await expect(styleTimeline.locator(".style-timeline-label").first()).toHaveCSS("transform", "matrix(-1, 0, 0, -1, 0, 0)");
      expect(await styleTimeline.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      const styleStart = await styleTimeline.locator(".style-timeline-entry").first().boundingBox();
      const vocalStart = await page.locator(".vocal-mix-strip rect").first().boundingBox();
      expect(Math.abs(styleStart!.x - vocalStart!.x)).toBeLessThan(2);
      await expect(page.locator("#playlist-stats-year .mini-chart-item")).not.toHaveCount(0);
      await expect(page.locator("#playlist-stats-year")).toContainText("1937");
      await expect(page.locator("#playlist-stats-tempo .mini-chart-item")).not.toHaveCount(0);
      await expect(page.locator("#playlist-stats-tempo")).toContainText("72");
      const canaroBar = page
        .locator("#playlist-stats-orchestra .mini-chart-item.orchestra-item", { hasText: "Canaro" })
        .first();
      const timeline = page.locator("#playlist-stats-tempo-timeline");
      await expect(timeline.locator(".vocal-mix-summary")).toContainText("Playlist vocal mix");
      await expect(timeline.locator(".vocal-mix-strip rect")).toHaveCount(2);
      const styleBlock = styleTimeline.locator(".style-timeline-entry").first();
      await styleBlock.hover();
      await expect(styleBlock).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      const vocalBlock = timeline.locator(".vocal-mix-strip rect").first();
      const stroke = await vocalBlock.evaluate((block) => getComputedStyle(block).stroke);
      await vocalBlock.hover();
      await expect(vocalBlock).toHaveCSS("stroke", stroke);
      await canaroBar.hover();
      await expect(timeline.locator(".tempo-timeline-point.orchestra-match")).not.toHaveCount(0);
      await page.locator("#playlist-stats-close").hover();
      await expect(timeline.locator(".tempo-timeline-point.orchestra-match")).toHaveCount(0);
      await canaroBar.focus();
      await expect(timeline.locator(".tempo-timeline-point.orchestra-match")).not.toHaveCount(0);
      for (const [target, name] of [
        [styleTimeline.locator(".style-timeline-bar").first(), "Canaro Milonga Pack A"],
        [styleTimeline.locator(".style-timeline-label").last(), "Canaro Tango Pack"],
        [timeline.locator(".vocal-mix-strip rect").first(), "Canaro Milonga Pack A"],
      ] as const) {
        await target.click();
        await expect(page.locator("#playlist-stats-modal")).toHaveAttribute("aria-hidden", "true");
        await expect(playlistTandaRow(page, name)).toHaveClass(/jump-highlight/);
        await page.locator("#playlist-stats").click();
      }
      await canaroBar.click();
      await expect(page.locator("#playlist-stats-modal")).toHaveAttribute("aria-hidden", "true");
      await expect(page.locator('button[data-tab="playlist-tab"]')).toHaveClass(/active/);
      await expect(page.locator("#playlist-filter")).toHaveValue(/Canaro/i);
      await expect(page.locator("#playlist-list .playlist-filter-schedule-divider")).toHaveCount(2);
      await expect(
        page.locator("#playlist-list .playlist-filter-schedule-divider").first(),
      ).toContainText("Scheduled for");

      const milongaRow = playlistTandaRow(page, "Canaro Milonga Pack A");
      await clickRowAction(milongaRow, "send-playlist-tanda");
      await expect(playlistTandaRow(page, "Canaro Milonga Pack A")).toBeVisible();
      await clickRowAction(milongaRow, "remove-playlist-tanda");
      const removeModal = page.locator(".playlist-tanda-remove-modal");
      await expect(removeModal).toBeVisible();
      await expect(removeModal.locator(".playlist-tanda-remove-clipboard")).toBeVisible();
      await removeModal.locator(".confirm-cancel").click();
      await expect(playlistTandaRow(page, "Canaro Milonga Pack A")).toBeVisible();
      await clickRowAction(milongaRow, "remove-playlist-tanda");
      await removeModal.locator(".playlist-tanda-remove-only").click();
      await expect(playlistTandaRow(page, "Canaro Milonga Pack A")).toHaveCount(0);

      await selectClipboardCollection(page, "available");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expect(clipboardTandaRow(page, "Canaro Milonga Pack B")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("25 - prep mode playlist track click plays selected track directly", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installAdvancingMediaStub(page, 60_000, 60_000, 50);
      await page.evaluate(() => {
        localStorage.setItem("tanda-main-output", "default");
        localStorage.setItem("tanda-main-output-label", "Default");
        localStorage.removeItem("tanda-main-output-group");
        localStorage.removeItem("tanda-headphone-output");
        localStorage.removeItem("tanda-headphone-output-label");
        localStorage.removeItem("tanda-headphone-output-group");
      });
      await page.locator("#mode-select").selectOption("prep");
      await clearPlaylistViaUi(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await runSearch(page, "Canaro Milonga Pack A");
      await clickRowAction(searchTandaRow(page, "Canaro Milonga Pack A"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);
      const playlistRow = playlistTandaRow(page, "Tango Trio");
      await expect(playlistRow).toBeVisible();
      await playlistRow.locator(".tanda-summary").first().click();

      const detailLine = playlistRow
        .locator(".tanda-detail-line", { hasText: "Alberto Gomez Tango Dos" })
        .first();
      await expect
        .poll(async () => await detailLine.count(), { timeout: 10_000 })
        .toBeGreaterThan(0);
      await clickPlaylistTrackUntilNowPlaying(page, detailLine, "Tango Dos");
      await expect(detailLine).not.toHaveClass(/playlist-playback-position/);
      await expect(detailLine).not.toHaveAttribute("style", /playlist-playback-position/);

      const secondTandaRow = playlistTandaRow(page, "Canaro Milonga Pack A");
      await expect(secondTandaRow).toBeVisible();
      await secondTandaRow.locator(".tanda-summary").first().click();
      const secondTandaFirstTrack = secondTandaRow
        .locator(".tanda-detail-line")
        .filter({ hasText: "Canaro Milonga Uno" })
        .first();
      await expect
        .poll(async () => await secondTandaFirstTrack.count(), { timeout: 10_000 })
        .toBeGreaterThan(0);
      await clickPlaylistTrackUntilNowPlaying(page, secondTandaFirstTrack, "Milonga Uno");
    } finally {
      await launched.close();
    }
  });

  test("26 - smart collections new/top/least/available and top reflects tanda play counts", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      for (const collectionId of ["new", "top", "least", "available"]) {
        const tab = page.locator(
          `#clipboard-collections-tabs button[data-collection-id="${collectionId}"]`,
        );
        await expect(tab).toBeVisible();
        await tab.click();
        await expect(tab).toHaveClass(/active/);
      }

      await selectClipboardCollection(page, "available");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expect(page.locator("#clip-tandas .tanda-row")).not.toHaveCount(0);

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await ensurePlaylistTab(page);
      await expect(playlistTandaRow(page, "Tango Trio")).toBeVisible();

      await selectClipboardCollection(page, "top");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expect(page.locator("#clip-tandas .tanda-row")).not.toHaveCount(0);

      const playedTanda = await page.evaluate(async () => {
        const tandas = (await window.tanda?.listTandas?.()) ?? [];
        const target = tandas.find((row) => row.name === "Tango Trio") ?? tandas[0] ?? null;
        if (!target) {
          return null;
        }
        const key = "tanda-play-counts";
        const next = {
          tracks: {},
          tandas: { [target.id]: 999 },
        };
        localStorage.setItem(key, JSON.stringify(next));
        return { id: target.id, name: target.name };
      });
      expect(playedTanda).not.toBeNull();
      await page.reload();
      await page.waitForSelector("#search-input");
      await selectClipboardCollection(page, "top");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expect(clipboardTandaRow(page, playedTanda?.name ?? "Tango Trio")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("27 - search diversity modal opens and uses graph icon styling", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      const playlistIconPath = page.locator("#playlist-stats svg rect").first();
      const searchIconPath = page.locator("#search-diversity svg rect").first();
      await expect(playlistIconPath).toBeVisible();
      await expect(searchIconPath).toBeVisible();

      await page.locator("#search-diversity").click();
      await expect(page.locator("#search-diversity-modal")).toHaveAttribute("aria-hidden", "false");
      await expect(page.locator("#search-diversity-orchestra table")).toBeVisible();
      await page.locator("#search-diversity-close").click();
      await expect(page.locator("#search-diversity-modal")).toHaveAttribute("aria-hidden", "true");
    } finally {
      await launched.close();
    }
  });

  test("28 - style variants rename pill, apply exact filtering, and tanda multi-style badge", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      await expandLibraryWorkflowStep(page, "styles");
      await page.locator("#style-family-code-input").fill("T");
      await page.locator("#style-family-base-input").fill("Tango");
      await page.locator("#style-family-variants-input").fill("Modern,Nuevo");
      await page.locator("#style-family-add").click();
      await page.locator("#style-family-code-input").fill("M");
      await page.locator("#style-family-base-input").fill("Milonga");
      await page.locator("#style-family-variants-input").fill("");
      await page.locator("#style-family-add").click();
      await page.locator("#style-family-code-input").fill("O");
      await page.locator("#style-family-base-input").fill("Other");
      await page.locator("#style-family-variants-input").fill("");
      await page.locator("#style-family-add").click();
      await closeSettings(page);

      await runSearch(page, "Tempo 72 Test");
      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "edit-track");
      await expect(page.locator("#track-editor")).toHaveAttribute("aria-hidden", "false");
      await page.locator("#track-editor-genre").selectOption({ label: "Tango - Nuevo" });
      await page.locator("#track-editor-save").click();
      await closeTrackEditorIfOpen(page);

      await runSearch(page, "");
      const tangoPill = page.locator("#style-options button", { hasText: "Tango" }).first();
      await tangoPill.dispatchEvent("mousedown", { button: 0 });
      await page.waitForTimeout(1100);
      await tangoPill.dispatchEvent("mouseup", { button: 0 });
      await expect(page.locator(".style-variant-menu")).toBeVisible();
      await page.locator(".style-variant-menu-item", { hasText: "Nuevo" }).click();

      const variantPill = page.locator("#style-options button", { hasText: "T - Nuevo" }).first();
      await expect(variantPill).toBeVisible();
      await expect(variantPill).toHaveClass(/active/);
      await expect.poll(async () => await searchTrackRow(page, "Tempo 72 Test").count()).toBeGreaterThan(0);
      await expect.poll(async () => await searchTrackRow(page, "Alberto Gomez Tango Uno").count()).toBe(0);

      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "edit-track");
      await expect(page.locator("#track-editor-genre option", { hasText: "Tango - Nuevo" })).toHaveCount(1);
      await closeTrackEditorIfOpen(page);

      await expect(
        page.locator("#style-options button.active", { hasText: "T - Nuevo" }),
      ).toHaveCount(0);
      await expect.poll(async () => await searchTrackRow(page, "Tempo 72 Test").count()).toBeGreaterThan(0);
      await runSearch(page, "");
      await expect.poll(async () => await searchTrackRow(page, "Alberto Gomez Tango Uno").count()).toBeGreaterThan(0);

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "tanda-edit");
      const selectedCard = page.locator("#tanda-list .tanda-card.selected").first();
      await expect(selectedCard).toBeVisible();
      const tandaTangoPill = selectedCard
        .locator(".tanda-style-options button", { hasText: "Tango" })
        .first();
      await tandaTangoPill.dispatchEvent("mousedown", { button: 0 });
      await page.waitForTimeout(1100);
      await tandaTangoPill.dispatchEvent("mouseup", { button: 0 });
      await expect(page.locator(".style-variant-menu")).toBeVisible();
      await page.locator(".style-variant-menu-item", { hasText: "Nuevo" }).click();
      await expect(
        selectedCard.locator(".tanda-style-options button", { hasText: "T - Nuevo" }),
      ).toBeVisible();
      await expect(page.locator(".style-variant-menu")).toHaveCount(0);
      await expect(page.locator("#tanda-list .tanda-card.selected")).toBeVisible();
      let appliedSecondaryStyle = false;
      for (const label of ["Milonga", "Waltz", "Other"]) {
        const styleButton = selectedCard
          .locator(".tanda-style-options button", { hasText: label })
          .first();
        if ((await styleButton.count()) === 0) {
          continue;
        }
        await styleButton.click();
        appliedSecondaryStyle = true;
        break;
      }
      expect(appliedSecondaryStyle).toBe(true);
      await selectedCard.locator('button[data-action="tanda-clip"]').first().click();

      await page.locator('button[data-tab="clip-tandas"]').click();
      const clipboardRow = clipboardTandaRow(page, "Tango Trio");
      await expect(clipboardRow).toBeVisible();
      await expect(clipboardRow.locator(".tanda-style-badge")).toContainText("+");
    } finally {
      await launched.close();
    }
  });

  test("29 - track editor style search uses exact style pills and filters results", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      await expandLibraryWorkflowStep(page, "styles");
      await page.locator("#style-family-code-input").fill("T");
      await page.locator("#style-family-base-input").fill("Tango");
      await page.locator("#style-family-variants-input").fill("Traditional,Alternative,Nuevo");
      await page.locator("#style-family-add").click();
      await closeSettings(page);

      await runSearch(page, "Tempo 72 Test");
      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "edit-track");
      await expect(page.locator("#track-editor")).toHaveAttribute("aria-hidden", "false");
      await page.locator("#track-editor-genre").selectOption({ label: "Tango - Traditional" });
      await page.locator("#track-editor-save").click();
      await expect(page.locator("#track-editor-save")).toBeEnabled();
      await closeTrackEditorIfOpen(page);
      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "edit-track");
      await expect(page.locator("#track-editor")).toHaveAttribute("aria-hidden", "false");
      const editorTitle = page.locator("#track-editor-title");
      const editorArtist = page.locator("#track-editor-artist");
      const originalTitle = await editorTitle.inputValue();
      const originalArtist = await editorArtist.inputValue();
      await editorTitle.fill("Unsaved title");
      await editorArtist.fill("Unsaved artist");
      await page.locator(
        'button.track-editor-search-field[data-track-editor-search-field="genre"]',
      ).click();

      await expect(page.locator("#search-input")).toHaveValue("");
      const traditionalPill = page.locator("#style-options button", { hasText: "T - Traditional" }).first();
      await expect(traditionalPill).toBeVisible();
      await expect(traditionalPill).toHaveClass(/active/);
      await expect(editorTitle).toHaveValue("Unsaved title");
      await expect(editorArtist).toHaveValue("Unsaved artist");
      await editorTitle.fill(originalTitle);
      await editorArtist.fill(originalArtist);
      await expect.poll(async () => await searchTrackRow(page, "Tempo 72 Test").count()).toBeGreaterThan(0);
      await expect.poll(async () => await searchTrackRow(page, "Alberto Gomez Tango Uno").count()).toBe(0);

      await closeTrackEditorIfOpen(page);
      await clickRowAction(searchTrackRow(page, "Tempo 72 Test"), "search-track");
      await expect(traditionalPill).toHaveClass(/active/);
      await expect(page.locator("#search-input")).not.toHaveValue(/Tango - Traditional/i);
      await expect.poll(async () => await searchTrackRow(page, "Tempo 72 Test").count()).toBeGreaterThan(0);
      await expect.poll(async () => await searchTrackRow(page, "Alberto Gomez Tango Uno").count()).toBe(0);
    } finally {
      await launched.close();
    }
  });

  test("29b - database-owned style families survive restart and drive setup and search", async () => {
    let launched = await launchSeededApp("full");
    const tempRoot = launched.tempRoot;
    try {
      await openSettings(launched.page);
      await launched.page.locator('button[data-tab="library"]').click();
      await expandLibraryWorkflowStep(launched.page, "styles");
      await launched.page.locator("#style-family-code-input").fill("O");
      await launched.page.locator("#style-family-base-input").fill("Other");
      await launched.page.locator("#style-family-variants-input").fill("Tango");
      await launched.page.locator("#style-family-add").click();
      await expect(launched.page.locator(".style-family-row", { hasText: "Other" }))
        .toContainText("Tango");
      expect(await launched.page.evaluate(() => localStorage.getItem("tanda-style-families")))
        .toBeNull();
      await launched.close({ cleanup: false });

      launched = await relaunchSeededApp(tempRoot);
      await openSettings(launched.page);
      await launched.page.locator('button[data-tab="library"]').click();
      await expandLibraryWorkflowStep(launched.page, "styles");
      await expect(launched.page.locator(".style-family-row", { hasText: "Other" }))
        .toContainText("Tango");
      await closeSettings(launched.page);

      const otherPill = launched.page.locator("#style-options button", { hasText: "Other" }).first();
      await otherPill.dispatchEvent("mousedown", { button: 0 });
      await launched.page.waitForTimeout(1100);
      await otherPill.dispatchEvent("mouseup", { button: 0 });
      await expect(launched.page.locator(".style-variant-menu-item", { hasText: "Tango" }))
        .toBeVisible();
    } finally {
      await launched.close().catch(() => undefined);
    }
  });

  test("30 - search-tanda T action opens designer without changing current search", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await runSearch(page, "Tango Trio");
      await page.locator('button[data-tab="search-tandas"]').click();
      await expect(searchTandaRow(page, "Tango Trio")).toBeVisible();
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "tanda-edit");
      await expect(page.locator('button[data-tab="tanda-designer-tab"]')).toHaveClass(/active/);
      await expect(page.locator("#search-input")).toHaveValue("Tango Trio");
      await expect(searchTandaRow(page, "Tango Trio")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("31 - style search tanda routes correctly to designer, clipboard collections, and playlist", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      const customCollectionId = await createClipboardCollection(page, "User Picks");

      await page.locator("#style-options button", { hasText: "Milonga" }).first().click();
      await expect(searchTrackRow(page, "Milonga de Prueba")).toBeVisible();

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Milonga Trio");
      const tandaRow = searchTandaRow(page, "Milonga Trio");
      await expect(tandaRow).toBeVisible();

      await clickRowAction(tandaRow, "tanda-edit");
      await expect.poll(async () => await page.locator("#tanda-designer-tab").getAttribute("class")).toMatch(
        /active/,
      );
      await expect(page.locator("#tanda-list .tanda-card.selected").first()).toBeVisible();

      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Milonga Trio");
      await clickRowAction(searchTandaRow(page, "Milonga Trio"), "add-clip-tanda");
      await expect.poll(async () => await clipboardCollectionTandaIds(page, "general")).toContain("td2");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expect(clipboardTandaRow(page, "Milonga Trio")).toBeVisible();

      await selectClipboardCollection(page, customCollectionId);
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Canaro Milonga Pack A");
      await clickRowAction(searchTandaRow(page, "Canaro Milonga Pack A"), "add-clip-tanda");
      await expect.poll(async () => await clipboardCollectionTandaIds(page, customCollectionId)).toContain("td5");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expect(clipboardTandaRow(page, "Canaro Milonga Pack A")).toBeVisible();

      await selectClipboardCollection(page, "top");
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Canaro Milonga Pack B");
      await clickRowAction(searchTandaRow(page, "Canaro Milonga Pack B"), "add-clip-tanda");
      await expect.poll(async () => await clipboardCollectionTandaIds(page, "top")).not.toContain("td6");
      await expect.poll(async () => await clipboardCollectionTandaIds(page, "general")).toContain("td6");
      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expect(clipboardTandaRow(page, "Canaro Milonga Pack B")).toBeVisible();

      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#playlist-sequence").fill("3m 3t 3w 3t 3t 3m");
      await page.locator("#playlist-sequence").blur();
      await closeSettings(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Milonga Trio");
      await clickRowAction(searchTandaRow(page, "Milonga Trio"), "add-playlist-tanda");
      await page.locator('button[data-tab="playlist-tab"]').click();
      await expect(playlistTandaRow(page, "Milonga Trio")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("32 - clipboard move action moves tracks and tandas via direct and picker targets", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      const collectionName = `Favourites ${Date.now()}`;
      await selectClipboardCollection(page, "general");
      await page.locator("#clipboard-filter").fill("");
      await runSearch(page, "Busqueda Artistica");
      await clickRowAction(searchTrackRow(page, "Busqueda Artistica"), "add-clip");
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-clip-tanda");

      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tracks"]').click();
      await page.locator("#clipboard-filter").fill("");
      await expect(clipboardTrackRow(page, "Busqueda Artistica")).toBeVisible();
      await clickRowAction(clipboardTrackRow(page, "Busqueda Artistica"), "move-clip-track-collection");
      await expect(page.locator(".style-variant-menu")).toHaveCount(0);
      await expect(clipboardTrackRow(page, "Busqueda Artistica")).toBeVisible();

      await page.locator('button[data-tab="clip-tandas"]').click();
      await page.locator("#clipboard-filter").fill("");
      await expect(clipboardTandaRow(page, "Tango Trio")).toBeVisible();
      await clickRowAction(clipboardTandaRow(page, "Tango Trio"), "move-clip-tanda-collection");
      await expect(page.locator(".style-variant-menu")).toHaveCount(0);
      await expect(clipboardTandaRow(page, "Tango Trio")).toBeVisible();

      await page.locator("#clipboard-collection-name").fill(collectionName);
      await page.locator("#clipboard-collection-add").click();
      const createdCollectionTab = page
        .locator("#clipboard-collections-tabs button", { hasText: collectionName })
        .first();
      await expect(createdCollectionTab).toBeVisible();
      const createdCollectionId = await createdCollectionTab.getAttribute("data-collection-id");
      expect(createdCollectionId).toBeTruthy();
      const targetCollectionId = createdCollectionId ?? "";

      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tracks"]').click();
      await page.locator("#clipboard-filter").fill("");
      await clickRowAction(clipboardTrackRow(page, "Busqueda Artistica"), "move-clip-track-collection");
      const moveMenu = page.locator(".style-variant-menu");
      if ((await moveMenu.count()) > 0) {
        await expect(moveMenu).toBeVisible();
        await page.locator(".style-variant-menu-item", { hasText: collectionName }).click();
      }
      await selectClipboardCollection(page, targetCollectionId);
      await page.locator('button[data-tab="clip-tracks"]').click();
      await page.locator("#clipboard-filter").fill("");
      await expect(clipboardTrackRow(page, "Busqueda Artistica")).toBeVisible();
      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tracks"]').click();
      await page.locator("#clipboard-filter").fill("");
      await expect(clipboardTrackRow(page, "Busqueda Artistica")).toHaveCount(0);

      await page.locator('button[data-tab="clip-tandas"]').click();
      await page.locator("#clipboard-filter").fill("");
      await clickRowAction(clipboardTandaRow(page, "Tango Trio"), "move-clip-tanda-collection");
      const tandaMoveMenu = page.locator(".style-variant-menu");
      if ((await tandaMoveMenu.count()) > 0) {
        await expect(tandaMoveMenu).toBeVisible();
        await page.locator(".style-variant-menu-item", { hasText: collectionName }).click();
      }
      await selectClipboardCollection(page, targetCollectionId);
      await page.locator('button[data-tab="clip-tandas"]').click();
      await page.locator("#clipboard-filter").fill("");
      await expect(clipboardTandaRow(page, "Tango Trio")).toBeVisible();
      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await page.locator("#clipboard-filter").fill("");
      await expect(clipboardTandaRow(page, "Tango Trio")).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("33 - playlist continues across prep/live mode switch mid-playback", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installAutoEndingMediaStub(page, 1200);
      await page.locator("#mode-select").selectOption("prep");
      await clearPlaylistViaUi(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);
      const playlistRow = playlistTandaRow(page, "Tango Trio");
      await expect(playlistRow).toBeVisible();
      await playlistRow.locator(".tanda-summary").first().click();
      const firstDetailLine = playlistRow
        .locator(".tanda-detail-line", { hasText: "Alberto Gomez Tango Uno" })
        .first();
      await expect
        .poll(async () => await firstDetailLine.count(), { timeout: 10_000 })
        .toBeGreaterThan(0);
      await clickPlaylistTrackUntilNowPlaying(page, firstDetailLine, "tango uno");

      await page.locator("#mode-select").selectOption("live");
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 15_000 },
        )
        .toContain("tango dos");
    } finally {
      await launched.close();
    }
  });

  test("34 - display keeps farewell headline after final cortina completes", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installAutoEndingMediaStub(page, 250);

      await page.locator("#mode-select").selectOption("live");
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#gap-between-tracks").fill("0");
      await page.locator("#gap-before-tanda").fill("0");
      await page.locator("#gap-before-cortina").fill("0");
      await page.locator("#stop-fade-duration").fill("0");
      await page.locator("#playlist-cortina-duration").fill("1");
      const setValue = await waitForFirstNamedCortinaSetValue(page);
      await page.locator("#playlist-cortina-set").selectOption(setValue);
      await closeSettings(page);

      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await ensurePlaylistTab(page);
      await expect(playlistTandaRow(page, "Tango Trio")).toBeVisible();
      await page.locator("#playlist-last-tanda").check();
      await page.locator("#playlist-last-tanda-count").fill("0");
      await page.evaluate(() => {
        localStorage.setItem("tanda-playlist-current-last", "1");
        localStorage.setItem("tanda-playlist-current-last-count", "0");
      });
      await expect(page.locator("#playlist-last-tanda")).toBeChecked();
      await page.locator("#open-display").click();
      await expect
        .poll(
          async () =>
            await page.evaluate(async () => {
              if (!window.tanda?.getDisplayStatus) {
                return false;
              }
              const status = await window.tanda.getDisplayStatus();
              return status.open;
            }),
          { timeout: 10_000 },
        )
        .toBe(true);

      await page.locator("#playlist-start").click();
      await expect(page.locator("#playlist-stop")).toBeEnabled({ timeout: 10_000 });
      await expect(page.locator("#playlist-start")).toBeEnabled({ timeout: 20_000 });

      const farewellState = await page.evaluate(() => {
        const expected =
          (
            (window as unknown as {
              tanda?: { t?: (key: string, fallback?: string) => string };
            }).tanda?.t?.("displayNoMoreTandas", "That's all folks")
          ) ?? "That's all folks";
        const normalize = (value: string) =>
          value
            .toLowerCase()
            .replace(/[\u2018\u2019']/g, "")
            .replace(/\s+/g, " ")
            .trim();
        const snapshot = (
          window as Window & {
            __e2eDisplaySnapshot?: { title?: string };
          }
        ).__e2eDisplaySnapshot;
        const titleNorm = normalize(snapshot?.title ?? "");
        const expectedNorm = normalize(expected);
        const matched =
          titleNorm === expectedNorm ||
          titleNorm.includes("all folks") ||
          titleNorm.includes("todo, amigos") ||
          titleNorm.includes("tout, les amis");
        return { matched, title: snapshot?.title ?? "" };
      });
      expect(farewellState.matched).toBe(true);
      await expect
        .poll(
          async () =>
            await page.evaluate(async () => {
              const normalize = (value: string) =>
                value
                  .toLowerCase()
                  .replace(/[\u2018\u2019']/g, "")
                  .replace(/\s+/g, " ")
                  .trim();
              const expected =
                (
                  (window as unknown as {
                    tanda?: { t?: (key: string, fallback?: string) => string };
                  }).tanda?.t?.("displayNoMoreTandas", "That's all folks")
                ) ?? "That's all folks";
              if (!window.tanda?.getDisplayStatus) {
                return false;
              }
              const status = await window.tanda.getDisplayStatus();
              if (!status.open) {
                return false;
              }
              const titleNorm = normalize(status.lastPayload?.title ?? "");
              const expectedNorm = normalize(expected);
              return (
                titleNorm === expectedNorm ||
                titleNorm.includes("all folks") ||
                titleNorm.includes("todo, amigos") ||
                titleNorm.includes("tout, les amis")
              );
            }),
          { timeout: 10_000 },
        )
        .toBe(true);
    } finally {
      await launched.close();
    }
  });

  test("37 - lead-in cortina display shows the clicked tanda style, not the following tanda", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installAutoEndingMediaStub(page, 1200);

      await page.locator("#mode-select").selectOption("live");
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#gap-between-tracks").fill("0");
      await page.locator("#gap-before-tanda").fill("0");
      await page.locator("#gap-before-cortina").fill("0");
      await page.locator("#playlist-cortina-duration").fill("2");
      const setValue = await waitForFirstNamedCortinaSetValue(page);
      await page.locator("#playlist-cortina-set").selectOption(setValue);
      await closeSettings(page);

      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      await runSearch(page, "Milonga Trio");
      await clickRowAction(searchTandaRow(page, "Milonga Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      await runSearch(page, "Waltz Trio");
      await clickRowAction(searchTandaRow(page, "Waltz Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);

      await ensurePlaylistTab(page);
      const milongaRow = playlistTandaRow(page, "Milonga Trio");
      await expect(milongaRow).toBeVisible();
      await milongaRow.locator(".tanda-summary").first().click();

      await page.locator("#open-display").click();
      await expect
        .poll(
          async () =>
            await page.evaluate(async () => {
              if (!window.tanda?.getDisplayStatus) {
                return false;
              }
              const status = await window.tanda.getDisplayStatus();
              return status.open;
            }),
          { timeout: 10_000 },
        )
        .toBe(true);

      await expectClickStartsTrackSoon(
        page,
        await getExpandedTandaDetailLine(milongaRow, "Milonga de Prueba"),
        "milonga de prueba",
        5_000,
      );
      await expect
        .poll(
          async () =>
            await page.evaluate(async () => {
              if (!window.tanda?.getDisplayStatus) {
                return "";
              }
              const status = await window.tanda.getDisplayStatus();
              const title = (status.lastPayload?.title ?? "").toLowerCase();
              const artist = (status.lastPayload?.artist ?? "").toLowerCase();
              return `${title} | ${artist}`;
            }),
          { timeout: 10_000 },
        )
        .toContain("milonga");
      await expect
        .poll(
          async () =>
            await page.evaluate(async () => {
              if (!window.tanda?.getDisplayStatus) {
                return "";
              }
              const status = await window.tanda.getDisplayStatus();
              return (status.lastPayload?.artist ?? "").toLowerCase();
            }),
          { timeout: 10_000 },
        )
        .not.toContain("waltz");
    } finally {
      await launched.close();
    }
  });

  test("38 - track clicks start within half a second in prep across search, clipboard, and playlist surfaces", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await configureImmediateClickPlaybackHarness(page);
      await page.locator("#mode-select").selectOption("prep");
      const { customCollectionId, locators } = await prepareClickPlaybackFixtures(page);

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Alberto Gomez");
      await expectClickStartsTrackSoon(
        page,
        searchTrackRow(page, "Alberto Gomez Tango Uno"),
        "tango uno",
      );

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await expectClickStartsTrackSoon(
        page,
        await getExpandedTandaDetailLine(searchTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Dos"),
        "tango dos",
      );

      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tracks"]').click();
      await expectClickStartsTrackSoon(
        page,
        clipboardTrackRow(page, "Alberto Gomez Tango Uno"),
        "tango uno",
      );

      await selectClipboardCollection(page, customCollectionId);
      await page.locator('button[data-tab="clip-tracks"]').click();
      await expectClickStartsTrackSoon(
        page,
        clipboardTrackRow(page, "Alberto Gomez Tango Dos"),
        "tango dos",
      );

      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expectClickStartsTrackSoon(
        page,
        await getExpandedTandaDetailLine(clipboardTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Uno"),
        "tango uno",
      );

      await ensurePlaylistTab(page);
      await expectClickStartsTrackSoon(page, locators.playlistTrack, "tango uno");
      await expectClickStartsTrackSoon(
        page,
        await getExpandedTandaDetailLine(playlistTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Dos"),
        "tango dos",
      );
    } finally {
      await launched.close();
    }
  });

  test("39 - track clicks start within half a second in edit across search, clipboard, and playlist surfaces", async () => {
    // This workflow builds fixtures and opens/closes the editor after each of
    // seven independently timed clicks. Keep each 500 ms playback assertion
    // strict while allowing the complete cross-surface orchestration to finish.
    test.setTimeout(90_000);
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await configureImmediateClickPlaybackHarness(page);
      await page.locator("#mode-select").selectOption("edit");
      const { customCollectionId, locators } = await prepareClickPlaybackFixtures(page);

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Alberto Gomez");
      await expectClickStartsTrackSoon(
        page,
        searchTrackRow(page, "Alberto Gomez Tango Uno"),
        "tango uno",
      );
      await closeTrackEditorIfOpen(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await expectClickStartsTrackSoon(
        page,
        await getExpandedTandaDetailLine(searchTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Dos"),
        "tango dos",
      );
      await closeTrackEditorIfOpen(page);

      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tracks"]').click();
      await expectClickStartsTrackSoon(
        page,
        clipboardTrackRow(page, "Alberto Gomez Tango Uno"),
        "tango uno",
      );
      await closeTrackEditorIfOpen(page);

      await selectClipboardCollection(page, customCollectionId);
      await page.locator('button[data-tab="clip-tracks"]').click();
      await expectClickStartsTrackSoon(
        page,
        clipboardTrackRow(page, "Alberto Gomez Tango Dos"),
        "tango dos",
      );
      await closeTrackEditorIfOpen(page);

      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expectClickStartsTrackSoon(
        page,
        await getExpandedTandaDetailLine(clipboardTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Uno"),
        "tango uno",
      );
      await closeTrackEditorIfOpen(page);

      await ensurePlaylistTab(page);
      await expectClickStartsTrackSoon(
        page,
        await getExpandedTandaDetailLine(playlistTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Dos"),
        "tango dos",
      );
      await closeTrackEditorIfOpen(page);
      await expectClickStartsTrackSoon(page, locators.playlistTrack, "tango uno");
      await closeTrackEditorIfOpen(page);
    } finally {
      await launched.close();
    }
  });

  test("40 - live mode ignores clicks while active and allows restart once stopped", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await configureImmediateClickPlaybackHarness(page);
      await page.locator("#mode-select").selectOption("live");
      const { locators } = await prepareClickPlaybackFixtures(page);

      await ensurePlaylistTab(page);
      await expectClickStartsTrackSoon(
        page,
        await getExpandedTandaDetailLine(playlistTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Uno"),
        "tango uno",
        5_000,
      );
      await expectNowPlayingContainsSoon(page, "tango uno", 5_000);
      await expect(page.locator("#playlist-stop")).toBeEnabled({ timeout: 2_000 });

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Alberto Gomez");
      await expectClickIgnoredWhileLiveActive(
        page,
        searchTrackRow(page, "Alberto Gomez Tango Uno"),
        "tango uno",
      );

      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tracks"]').click();
      await expectClickIgnoredWhileLiveActive(page, locators.clipboardGeneralTrack, "tango uno");

      await ensurePlaylistTab(page);
      await expectClickIgnoredWhileLiveActive(
        page,
        await getExpandedTandaDetailLine(playlistTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Dos"),
        "tango uno",
      );

      await page.locator("#playlist-stop").click();
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 5_000 },
        )
        .toContain("idle");

      await expectClickStartsTrackSoon(
        page,
        await getExpandedTandaDetailLine(playlistTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Dos"),
        "tango dos",
      );
    } finally {
      await launched.close();
    }
  });

  test("fresh profile uses the Playlist and Display Board defaults", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      for (const [id, value] of Object.entries({
        "gap-between-tracks": "2.5",
        "gap-before-tanda": "-2",
        "gap-before-cortina": "2",
        "playlist-cortina-duration": "27",
        "cortina-fade-duration": "6",
        "playlist-start-time": "14:00",
        "playlist-end-time": "17:30",
        "playlist-cortina-set": "",
      })) {
        await expect(page.locator(`#${id}`)).toHaveValue(value);
      }
      await page.locator('button[data-tab="display-board"]').click();
      await expect(page.locator("#display-remote-enabled")).toBeVisible();
      await expect(page.locator("#display-remote-enabled")).not.toBeChecked();
      await expect(page.locator("#display-remote-connection")).toBeHidden();
      await expect(page.locator("#display-use-images")).not.toBeChecked();
      await expect(page.locator("#display-auto-fit-text")).toBeChecked();
      for (const [id, value] of Object.entries({
        "display-image-dim": "68",
        "display-base-font-size": "100",
        "display-cortina-font-size": "107",
        "display-edge-padding": "7",
      })) {
        await expect(page.locator(`#${id}`)).toHaveValue(value);
      }
    } finally {
      await launched.close();
    }
  });

  test("41 - cortina now-playing controls stop to continue and play to override duration", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installVariableEndingMediaStub(page, 6_000, 4_000);

      await page.locator("#mode-select").selectOption("live");
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#gap-between-tracks").fill("0");
      await page.locator("#gap-before-tanda").fill("0");
      await page.locator("#gap-before-cortina").fill("0");
      await page.locator("#cortina-fade-duration").fill("0.6");
      await page.locator("#playlist-cortina-duration").fill("1");
      const setValue = await waitForFirstNamedCortinaSetValue(page);
      await page.locator("#playlist-cortina-set").selectOption(setValue);
      await closeSettings(page);
      await clearPlaylistViaUi(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      for (const tandaName of ["Tango Trio", "Milonga Trio"]) {
        await runSearch(page, tandaName);
        await clickRowAction(searchTandaRow(page, tandaName), "add-playlist-tanda");
        await confirmIfPrompted(page);
      }

      await ensurePlaylistTab(page);
      await dispatchExactClick(
        await getExpandedTandaDetailLine(playlistTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Uno"),
      );
      await expect(page.locator("#cortina-controls")).toHaveClass(/visible/);

      await page.locator("#cortina-stop").click();
      await expect(page.locator("#cortina-controls")).not.toHaveClass(/visible/);
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 2_000 },
        )
        .toContain("tango uno");

      await expect(page.locator("#cortina-controls")).toHaveClass(/visible/, { timeout: 20_000 });
      await page.waitForTimeout(700);
      await page.locator("#cortina-play").click();
      await expect(page.locator("#cortina-play")).toBeDisabled();
      await page.waitForTimeout(800);
      await expect(page.locator("#cortina-controls")).toHaveClass(/visible/);
      await expect(
        ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
      ).not.toContain("milonga de prueba");

      await page.locator("#cortina-stop").click();
      await expect(page.locator("#cortina-controls")).not.toHaveClass(/visible/);
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 2_000 },
        )
        .toContain("milonga de prueba");
    } finally {
      await launched.close();
    }
  });

  const prepareMultipleCortinas = async () => {
    const launched = await launchSeededApp("full", (payload) => {
      const first = payload.tracks.find((track) => track.root_id === "root-cortina")!;
      const secondPath = path.join(path.dirname(first.full_path), "second-cortina.mp3");
      fs.writeFileSync(secondPath, "");
      payload.tracks.push({ ...first, id: "c2", title: "Second Cortina", file_hash: "hash-c2",
        full_path: secondPath, relative_path: path.join(path.dirname(first.relative_path), "second-cortina.mp3") });
    });
    const { page } = launched;
    await openSettings(page);
    await page.locator('button[data-tab="playlist"]').click();
    await page.locator("#gap-between-tracks").fill("0");
    await page.locator("#gap-before-tanda").fill("0");
    await page.locator("#gap-before-cortina").fill("0");
    await page.locator("#cortina-fade-duration").fill("0.2");
    await page.locator("#playlist-cortina-duration").fill("1");
    await page.locator("#playlist-cortina-set").selectOption(await waitForFirstNamedCortinaSetValue(page));
    await closeSettings(page);
    await clearPlaylistViaUi(page);
    await page.locator('button[data-tab="search-tandas"]').click();
    for (const name of ["Tango Trio", "Milonga Trio"]) {
      await runSearch(page, name);
      await clickRowAction(searchTandaRow(page, name), "add-playlist-tanda");
      await confirmIfPrompted(page);
    }
    await ensurePlaylistTab(page);
    await expect(page.locator('#playlist-list .cortina-row[data-cortina-index="0"][data-track-id]')).toHaveCount(1);
    return launched;
  };

  const chooseCortina = async (page: Page, title: string, action = "replace") => {
    await page.locator("#cortina-results .cortina-result", { hasText: title }).click();
    await expect(page.locator("#cortina-modal")).toHaveAttribute("aria-hidden", "false");
    await page.locator(`#cortina-modal-${action}`).click();
    await expect(page.locator("#cortina-modal")).toHaveAttribute("aria-hidden", "true");
  };

  test("multiple cortinas - add, swap, remove, persist empty lists and auto-fill again", async () => {
    const launched = await prepareMultipleCortinas();
    const { page } = launched;
    const rows = page.locator('#playlist-list .cortina-row[data-cortina-index="0"]');
    try {
      await rows.first().locator(".cortina-meta").click();
      await chooseCortina(page, "CORTINA ONLY TRACK");
      await rows.first().locator(".cortina-meta").click();
      await chooseCortina(page, "Second Cortina", "add");
      await rows.nth(1).locator(".cortina-meta").click();
      await chooseCortina(page, "CORTINA ONLY TRACK", "add");
      await expect(rows).toHaveCount(3);
      await expect(rows.nth(1)).toHaveAttribute("data-track-id", "c2");
      await page.evaluate(() => {
        Object.defineProperty(navigator.mediaDevices, "enumerateDevices", {
          configurable: true,
          value: async () => [
            { kind: "audiooutput", deviceId: "main-e2e", groupId: "main", label: "Main E2E" },
            { kind: "audiooutput", deviceId: "headphone-e2e", groupId: "headphone", label: "Headphone E2E" },
          ],
        });
        Object.defineProperty(HTMLMediaElement.prototype, "setSinkId", { configurable: true, value: async () => {} });
        navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
      });
      await installDeterministicMediaStub(page);
      await expect(rows.locator('button[data-action="headphone"]')).toHaveCount(3);
      await rows.nth(1).locator('button[data-action="headphone"]').click();
      await expect(rows.nth(1).locator('button[data-action="headphone"]')).toHaveClass(/active/);
      await rows.nth(1).locator('button[data-action="headphone"]').click();
      await expect(rows.nth(1).locator('button[data-action="headphone"]')).not.toHaveClass(/active/);

      await rows.nth(1).locator(".cortina-meta").click();
      await chooseCortina(page, "CORTINA ONLY TRACK");
      await expect(rows.nth(1)).not.toHaveAttribute("data-track-id", "c2");
      await page.reload();
      await ensurePlaylistTab(page);
      await expect(rows).toHaveCount(3);
      for (let count = 3; count > 0; count -= 1) {
        await rows.first().locator(".cortina-meta").click();
        await page.locator("#cortina-modal-remove").click();
      }
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).not.toHaveAttribute("data-track-id", /.+/);
      await page.reload();
      await ensurePlaylistTab(page);
      await expect(rows.first()).not.toHaveAttribute("data-track-id", /.+/);
      // Refill restores one cortina at every position without touching the tandas.
      await rows.first().locator(".cortina-meta").click();
      await page.locator("#cortina-modal-autofill").click();
      await expect(page.locator('#playlist-list .cortina-row[data-track-id]')).toHaveCount(3);
      await rows.first().locator(".cortina-meta").click();
      await page.locator("#cortina-modal-remove-all").click();
      await expect(page.locator("#playlist-list .cortina-row")).toHaveCount(3);
      await expect(page.locator('#playlist-list .cortina-row[data-track-id]')).toHaveCount(0);
      await page.reload();
      await ensurePlaylistTab(page);
      await expect(page.locator("#playlist-list .cortina-row")).toHaveCount(3);
      await expect(page.locator('#playlist-list .cortina-row[data-track-id]')).toHaveCount(0);
      await page.evaluate(() => localStorage.setItem("tanda-cortina-set", "Unavailable set"));
      await rows.first().locator(".cortina-meta").click();
      await page.locator("#cortina-modal-autofill").click();
      await expect(page.locator('#playlist-list .cortina-row[data-track-id]')).toHaveCount(3);
      await expect(playlistTandaRow(page, "Tango Trio")).toBeVisible();
      await expect(playlistTandaRow(page, "Milonga Trio")).toBeVisible();
    } finally { await launched.close(); }
  });

  test("multiple cortinas - play sequentially with independent auto-fade, extend and stop", async () => {
    const launched = await prepareMultipleCortinas();
    const { page } = launched;
    const rows = page.locator('#playlist-list .cortina-row[data-cortina-index="0"]');
    try {
      await rows.first().locator(".cortina-meta").click();
      await chooseCortina(page, "CORTINA ONLY TRACK");
      await rows.first().locator(".cortina-meta").click();
      await chooseCortina(page, "Second Cortina", "add");
      await rows.nth(1).locator(".cortina-meta").click();
      await chooseCortina(page, "CORTINA ONLY TRACK", "add");
      await installVariableEndingMediaStub(page, 4_000, 6_000);
      await page.locator("#mode-select").selectOption("live");
      await dispatchExactClick(await getExpandedTandaDetailLine(playlistTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Uno"));
      await expect(rows.nth(0)).toHaveClass(/active/);
      await expect(rows.nth(1)).toHaveClass(/active/, { timeout: 8_000 });
      await expectNowPlayingContainsSoon(page, "second cortina", 2_000);
      await page.locator("#cortina-play").click();
      await page.waitForTimeout(1_500);
      await expect(rows.nth(1)).toHaveClass(/active/);
      await page.locator("#cortina-stop").click();
      await expect(rows.nth(2)).toHaveClass(/active/, { timeout: 4_000 });
      await expect(page.locator("#cortina-play")).toBeEnabled();
      await expectNowPlayingContainsSoon(page, "tango uno", 8_000);
    } finally { await launched.close(); }
  });

  test("multiple cortinas - last tanda display, natural final ending and live refill", async () => {
    const launched = await prepareMultipleCortinas();
    const { page } = launched;
    try {
      await installAdvancingMediaStub(page, 700, 4_000);
      await page.locator("#mode-select").selectOption("live");
      await page.locator("#playlist-last-tanda").check();
      await page.evaluate(() => localStorage.setItem("tanda-playlist-current-last-count", "0"));
      await page.locator("#playlist-start").click();
      await expect.poll(() => page.evaluate(() => (window as any).__e2eDisplaySnapshot?.title)).toBe("Last Tanda");
      const finalRows = page.locator('#playlist-list .cortina-row[data-cortina-index="1"]');
      await finalRows.first().locator(".cortina-meta").click();
      await expect(page.locator("#cortina-modal-autofill")).toBeEnabled();
      await page.locator("#cortina-modal-autofill").click();
      await expect(page.locator("#cortina-modal")).toHaveAttribute("aria-hidden", "true");
      await expect.poll(() => page.evaluate(() => (window as any).__e2eDisplaySnapshot?.title), { timeout: 12_000 }).toBe("That's all folks");
      await page.waitForTimeout(1_800);
      await expect(page.locator("#playlist-stop")).toBeEnabled();
      await expect(page.locator("#playlist-start")).toBeEnabled({ timeout: 6_000 });
    } finally { await launched.close(); }
  });

  for (const remaining of [2, 4]) {
    test(`physical playlist end keeps farewell with last-tanda count ${remaining}`, async () => {
      const launched = await prepareMultipleCortinas();
      const { page } = launched;
      try {
        await installAdvancingMediaStub(page, 700, 4_000);
        await page.locator("#mode-select").selectOption("live");
        await page.locator("#playlist-last-tanda-count").fill(String(remaining));
        await page.locator("#playlist-last-tanda").check();
        await page.locator("#playlist-start").click();
        const finalRow = page.locator("#playlist-list .cortina-row").last();
        await expect(finalRow).toHaveClass(/active/, { timeout: 20_000 });
        await expect.poll(() => page.evaluate(() => (window as any).__e2eDisplaySnapshot?.title)).toBe("That's all folks");
        await expect(page.locator("#playlist-start")).toBeEnabled({ timeout: 10_000 });
        await expect.poll(() => page.evaluate(() => (window as any).__e2eDisplaySnapshot?.title)).toBe("That's all folks");
      } finally { await launched.close(); }
    });
  }

  test("marked last tanda plays the displayed closing cortina after removing the last tanda", async () => {
    const launched = await prepareMultipleCortinas();
    const { page } = launched;
    try {
      await clickRowAction(playlistTandaRow(page, "Milonga Trio"), "remove-playlist-tanda");
      await page.locator(".playlist-tanda-remove-only").click();
      await expect(playlistTandaRow(page, "Milonga Trio")).toHaveCount(0);
      const closingRow = page.locator("#playlist-list .cortina-row").last();
      await closingRow.locator(".cortina-meta").click();
      await chooseCortina(page, "Second Cortina");
      await expect(closingRow).toHaveAttribute("data-track-id", "c2");
      await installAdvancingMediaStub(page, 700, 4_000);
      await page.locator("#playlist-last-tanda-count").fill("0");
      await page.locator("#playlist-last-tanda").check();
      await page.locator("#playlist-start").click();
      await expect(closingRow).toHaveClass(/active/, { timeout: 15_000 });
      await expect(page.locator("#playlist-start")).toBeEnabled({ timeout: 10_000 });
    } finally { await launched.close(); }
  });

  test("marked-last countdown keeps farewell through multiple final cortinas with tandas queued", async () => {
    const launched = await prepareMultipleCortinas();
    const { page } = launched;
    try {
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);
      const finalRows = page.locator('#playlist-list .cortina-row[data-cortina-index="2"]');
      await finalRows.first().locator(".cortina-meta").click();
      await chooseCortina(page, "Second Cortina", "add");
      await installAdvancingMediaStub(page, 700, 4_000);
      await page.locator("#mode-select").selectOption("live");
      await page.locator("#playlist-last-tanda-count").fill("1");
      await page.locator("#playlist-last-tanda").check();
      await page.locator("#playlist-start").click();
      await expect.poll(() => page.evaluate(() => (window as any).__e2eDisplaySnapshot?.title), { timeout: 15_000 }).toBe("Last Tanda");
      await expect(finalRows.first()).toHaveClass(/active/, { timeout: 15_000 });
      await expect.poll(() => page.evaluate(() => (window as any).__e2eDisplaySnapshot?.title)).toBe("That's all folks");
      await expect(finalRows.nth(1)).toHaveClass(/active/, { timeout: 8_000 });
      await expect.poll(() => page.evaluate(() => (window as any).__e2eDisplaySnapshot?.title)).toBe("That's all folks");
      await expect(page.locator("#playlist-start")).toBeEnabled({ timeout: 10_000 });
      await expect.poll(() => page.evaluate(() => (window as any).__e2eDisplaySnapshot?.title)).toBe("That's all folks");
    } finally { await launched.close(); }
  });

  test("multiple cortinas - performance announcement and clearing stop on playlist resume", async () => {
    const launched = await prepareMultipleCortinas();
    const { page } = launched;
    try {
      await installVariableEndingMediaStub(page, 700, 4_000);
      await page.locator("#mode-select").selectOption("live");
      await page.locator("#playlist-performance-stop").check();
      await page.locator("#playlist-start").click();
      await expect.poll(() => page.evaluate(() => (window as any).__e2eDisplaySnapshot?.title), { timeout: 12_000 }).toBe("Time for a Special Performance");
      await expect(page.locator("#playlist-start")).toBeEnabled({ timeout: 8_000 });
      await expect(page.locator("#playlist-list .playlist-performance-marker")).toHaveText("Performance Here");
      await expect(page.locator(".playlist-performance-marker ~ .tanda-row").first()).toContainText("Milonga Trio");
      await dispatchExactClick(await getExpandedTandaDetailLine(playlistTandaRow(page, "Milonga Trio"), "Milonga de Prueba"));
      await expect(page.locator("#playlist-performance-stop")).not.toBeChecked();
      expect(await page.evaluate(() => localStorage.getItem("tanda-playlist-performance-stop"))).not.toBe("1");
    } finally { await launched.close(); }
  });

  test("multiple cortinas - empty lists move directly between tandas", async () => {
    const launched = await prepareMultipleCortinas();
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#gap-between-tracks").fill("0.4");
      await page.locator("#gap-before-tanda").fill("-2");
      await closeSettings(page);
      const indices = await page.locator("#playlist-list .cortina-row").evaluateAll((rows) =>
        rows.map((row) => (row as HTMLElement).dataset.cortinaIndex));
      for (const index of indices) {
        await page.locator(`#playlist-list .cortina-row[data-cortina-index="${index}"] .cortina-meta`).click();
        await page.locator("#cortina-modal-remove").click();
      }
      await installVariableEndingMediaStub(page, 700, 6_000);
      await page.evaluate(() => {
        const scope = window as unknown as { playedSources: Array<{ source: string; at: number }> };
        scope.playedSources = [];
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          scope.playedSources.push({ source: this.src, at: performance.now() });
          return play.call(this);
        };
      });
      await page.locator("#mode-select").selectOption("live");
      await dispatchExactClick(await getExpandedTandaDetailLine(playlistTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Uno"));
      await expect.poll(() => page.evaluate(() =>
        (window as unknown as { playedSources: Array<{ source: string }> }).playedSources.map(({ source }) => source)),
        { timeout: 8_000 },
      ).toEqual(expect.arrayContaining([expect.stringContaining("milonga-prueba")]));
      const plays = await page.evaluate(() =>
        (window as unknown as { playedSources: Array<{ source: string; at: number }> }).playedSources);
      expect(plays.some(({ source }) => source.toLowerCase().includes("cortina"))).toBe(false);
      const nextTandaStart = plays.findIndex(({ source }) => source.includes("milonga-prueba"));
      expect(nextTandaStart).toBeGreaterThan(0);
      expect(plays[nextTandaStart]!.at - plays[nextTandaStart - 1]!.at).toBeGreaterThanOrEqual(1050);
    } finally { await launched.close(); }
  });

  test("46 - cortina scenarios cover timer expiry, manual stop, and play-to-end override", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installVariableEndingMediaStub(page, 4_000, 4_000);

      await page.locator("#mode-select").selectOption("live");
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#gap-between-tracks").fill("0");
      await page.locator("#gap-before-tanda").fill("0");
      await page.locator("#gap-before-cortina").fill("0");
      await page.locator("#cortina-fade-duration").fill("0.6");
      await page.locator("#playlist-cortina-duration").fill("1");
      const setValue = await waitForFirstNamedCortinaSetValue(page);
      await page.locator("#playlist-cortina-set").selectOption(setValue);
      await closeSettings(page);
      await clearPlaylistViaUi(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      for (const tandaName of ["Tango Trio", "Milonga Trio"]) {
        await runSearch(page, tandaName);
        await clickRowAction(searchTandaRow(page, tandaName), "add-playlist-tanda");
        await confirmIfPrompted(page);
      }

      await ensurePlaylistTab(page);
      await dispatchExactClick(
        await getExpandedTandaDetailLine(playlistTandaRow(page, "Tango Trio"), "Alberto Gomez Tango Uno"),
      );

      await expect(page.locator("#cortina-controls")).toHaveClass(/visible/);
      await expect
        .poll(
          async () => page.locator("#cortina-controls").getAttribute("class"),
          { timeout: 8_000 },
        )
        .not.toMatch(/visible/);
      await expectNowPlayingContainsSoon(page, "tango uno", 8_000);

      await expect(page.locator("#cortina-controls")).toHaveClass(/visible/, { timeout: 20_000 });
      await page.waitForTimeout(700);
      await page.locator("#cortina-play").click();
      await expect(page.locator("#cortina-play")).toBeDisabled();
      await page.waitForTimeout(800);
      await expect(
        ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
      ).not.toContain("milonga de prueba");
      await expectNowPlayingContainsSoon(page, "milonga de prueba", 6_000);
      await expect(page.locator("#cortina-controls")).not.toHaveClass(/visible/);
    } finally {
      await launched.close();
    }
  });

  test("manual cortina stop overlaps the final second of its fade into the next tanda", async () => {
    const launched = await prepareMultipleCortinas();
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#gap-before-tanda").fill("-1");
      await page.locator("#cortina-fade-duration").fill("2");
      await page.locator("#playlist-cortina-duration").fill("15");
      await closeSettings(page);
      await installAdvancingMediaStub(page, 15_000, 30_000, 50);
      await page.evaluate(() => {
        const timing = { stoppedAt: 0, musicAt: 0, pausedAt: 0, cortinaWasPlaying: false };
        Object.assign(window, { manualCortinaTiming: timing });
        document.querySelector("#cortina-stop")!.addEventListener("click", () => {
          timing.stoppedAt = performance.now();
        }, { capture: true, once: true });
        let cortina: HTMLMediaElement | undefined;
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          if (this.src.toLowerCase().includes("cortina")) {
            cortina = this;
            const started = play.call(this);
            cortina.addEventListener("pause", () => { timing.pausedAt = performance.now(); }, { once: true });
            return started;
          } else if (cortina && !timing.musicAt) {
            timing.musicAt = performance.now();
            timing.cortinaWasPlaying = !cortina.paused;
          }
          return play.call(this);
        };
      });
      await page.locator("#mode-select").selectOption("live");
      await page.locator("#playlist-start").click();
      await expect(page.locator("#cortina-stop")).toBeEnabled();
      await expect(page.locator('#playlist-list .cortina-row[data-cortina-index="0"]')).toHaveClass(/active/);
      await page.locator("#cortina-stop").click();
      const readTiming = () => page.evaluate(() =>
        (window as unknown as { manualCortinaTiming: {
          stoppedAt: number; musicAt: number; pausedAt: number; cortinaWasPlaying: boolean;
        } }).manualCortinaTiming);
      await expect.poll(async () => (await readTiming()).pausedAt).toBeGreaterThan(0);
      const timing = await readTiming();
      expect(timing.cortinaWasPlaying).toBe(true);
      expect(timing.musicAt - timing.stoppedAt).toBeGreaterThanOrEqual(850);
      expect(timing.musicAt - timing.stoppedAt).toBeLessThan(1700);
      expect(timing.pausedAt - timing.musicAt).toBeGreaterThan(500);
    } finally { await launched.close(); }
  });

  test("47 - cortina play override keeps the cortina playing past the default fade cutoff", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installAdvancingMediaStub(page, 60_000, 60_000, 100);

      await page.locator("#mode-select").selectOption("live");
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.evaluate(() => {
        localStorage.setItem("tanda-gap-between-tracks", "0");
        localStorage.setItem("tanda-gap-before-tanda", "0");
        localStorage.setItem("tanda-gap-before-cortina", "0");
        localStorage.setItem("tanda-stop-fade", "20");
        localStorage.setItem("tanda-cortina-duration", "40");
      });
      const setValue = await waitForFirstNamedCortinaSetValue(page);
      await page.locator("#playlist-cortina-set").selectOption(setValue);
      await closeSettings(page);
      await clearPlaylistViaUi(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Milonga Trio");
      await clickRowAction(searchTandaRow(page, "Milonga Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);

      await ensurePlaylistTab(page);
      await dispatchExactClick(
        await getExpandedTandaDetailLine(playlistTandaRow(page, "Milonga Trio"), "Milonga de Prueba"),
      );

      await expect(page.locator("#cortina-controls")).toHaveClass(/visible/, { timeout: 5_000 });
      await expectNowPlayingContainsSoon(page, "cortina only track", 2_000);

      await page.waitForTimeout(25_000);
      const prePlayState = await page.evaluate(() =>
        (
          window as Window & {
            __e2eRuntimeSnapshot?: {
              mainSourcePath: string;
              mainCurrentTime: number;
              mainPaused: boolean;
              mainEnded: boolean;
              mainIsCortinaPlayback: boolean;
              mainVolume: number;
              nowPlayingTrack: string;
              configuredCortinaDuration: number;
              configuredStopFade: number;
              configuredCortinaFade: number;
            };
          }
        ).__e2eRuntimeSnapshot ?? null,
      );
      expect(prePlayState?.mainIsCortinaPlayback).toBe(true);
      expect((prePlayState?.mainSourcePath ?? "").toLowerCase()).toContain("cortina");
      expect((prePlayState?.nowPlayingTrack ?? "").toLowerCase()).toContain("cortina only track");
      expect(prePlayState?.mainPaused).toBe(false);
      expect(prePlayState?.mainEnded).toBe(false);
      expect(prePlayState?.configuredCortinaDuration).toBe(40);
      expect(prePlayState?.configuredStopFade).toBe(2);
      expect(prePlayState?.configuredCortinaFade).toBe(20);
      await page.locator("#cortina-play").click();
      await expect(page.locator("#cortina-play")).toBeDisabled();
      await page.waitForTimeout(21_000);

      const runtimeState = await page.evaluate(() =>
        (
          window as Window & {
            __e2eRuntimeSnapshot?: {
              mainSourcePath: string;
              mainPaused: boolean;
              mainEnded: boolean;
              mainCurrentTime: number;
              mainVolume: number;
              mainIsCortinaPlayback: boolean;
              cortinaAllowFull: boolean;
              cortinaPlaying: boolean;
              configuredCortinaDuration: number;
              configuredStopFade: number;
              configuredCortinaFade: number;
            };
          }
        ).__e2eRuntimeSnapshot ?? null,
      );
      const nowPlayingLabel = ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase();
      if (!nowPlayingLabel.includes("cortina only track") || nowPlayingLabel.includes("milonga de prueba")) {
        throw new Error(`late-state ${JSON.stringify({ nowPlayingLabel, runtimeState })}`);
      }
      await expect(page.locator("#cortina-controls")).toHaveClass(/visible/);
      expect(runtimeState).not.toBeNull();
      expect(runtimeState?.mainIsCortinaPlayback).toBe(true);
      expect((runtimeState?.mainSourcePath ?? "").toLowerCase()).toContain("cortina");
      expect(runtimeState?.mainPaused).toBe(false);
      expect(runtimeState?.mainEnded).toBe(false);
      expect(runtimeState?.mainVolume ?? 0).toBeGreaterThan(0.1);
    } finally {
      await launched.close();
    }
  });

  test("42 - live idle track clicks confirm one-off playback and stop without playlist continuation", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installAutoEndingMediaStub(page, 2_000);
      await page.locator("#mode-select").selectOption("live");
      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);
      await runSearch(page, "Milonga Trio");
      await clickRowAction(searchTandaRow(page, "Milonga Trio"), "add-playlist-tanda");
      await confirmIfPrompted(page);

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Alberto Gomez Tango Uno");
      await expectLiveStandaloneTrackPromptAndPlaySoon(
        page,
        searchTrackRow(page, "Alberto Gomez Tango Uno"),
        "tango uno",
      );
      await expect(page.locator("#playlist-stop")).toBeEnabled({ timeout: 2_000 });
      await page.locator("#playlist-stop").click();
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 5_000 },
        )
        .toContain("idle");
      await expect(
        ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
      ).not.toContain("milonga");
    } finally {
      await launched.close();
    }
  });

  test("45 - live one-off show collection playback disables play and keeps stop available", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installAutoEndingMediaStub(page, 2_000);
      await page.locator("#mode-select").selectOption("live");
      await clearPlaylistViaUi(page);

      await page.locator('button[data-tab="clip-tracks"]').click();
      const showCollectionId = await createClipboardCollection(page, "Show");
      await selectClipboardCollection(page, showCollectionId);

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Busqueda Artistica");
      await clickRowAction(searchTrackRow(page, "Busqueda Artistica"), "add-clip");

      await page.locator('button[data-tab="clip-tracks"]').click();
      await selectClipboardCollection(page, showCollectionId);
      const showTrack = clipboardTrackRow(page, "Busqueda Artistica");
      await expect(showTrack).toBeVisible();

      await expect(page.locator("#playlist-start")).toBeDisabled();
      await expect(page.locator("#playlist-stop")).toBeDisabled();

      await expectLiveStandaloneTrackPromptAndPlaySoon(page, showTrack, "busqueda artistica", 2_000);
      await expect(page.locator("#playlist-start")).toBeDisabled({ timeout: 2_000 });
      await expect(page.locator("#playlist-stop")).toBeEnabled({ timeout: 2_000 });

      await page.locator("#playlist-stop").click();
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 5_000 },
        )
        .toContain("idle");
      await expect(page.locator("#playlist-stop")).toBeDisabled({ timeout: 2_000 });

      await expectLiveStandaloneTrackPromptAndPlaySoon(page, showTrack, "busqueda artistica", 2_000);
      await expect(page.locator("#playlist-start")).toBeDisabled({ timeout: 2_000 });
      await expect(page.locator("#playlist-stop")).toBeEnabled({ timeout: 2_000 });

      await page.locator("#playlist-start").click({ force: true });
      await expect(
        ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
      ).toContain("busqueda artistica");
      await expect(page.locator("#playlist-start")).toBeDisabled();
      await expect(page.locator("#playlist-stop")).toBeEnabled();
    } finally {
      await launched.close();
    }
  });

  test("live performance cue starts and stops from the keyboard", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installVariableEndingMediaStub(page, 60000, 1200);
      await page.locator("#mode-select").selectOption("live");
      await runSearch(page, "Alberto Gomez Tango Uno");
      await searchTrackRow(page, "Alberto Gomez Tango Uno").click();
      await page.locator(".confirm-modal:not(.hidden) .confirm-ok").click();
      const cue = page.locator(".performance-cue-dialog");
      const play = cue.getByRole("button", { name: "Play now" });
      const stop = cue.getByRole("button", { name: "Stop", exact: true });
      await expect(play).toBeFocused();
      await expect(stop).toBeDisabled();
      await page.keyboard.press("Space");
      await expect(stop).toBeEnabled();
      await page.keyboard.press("s");
      await expect(play).toBeEnabled();
      await page.keyboard.press("Enter");
      await expect(stop).toBeEnabled();
      await page.keyboard.press("s");
      await expect(play).toBeEnabled();
      await page.keyboard.press("Escape");
      await expect(cue).toHaveCount(0);
      await expect(page.locator(".playlist-performance-marker")).toHaveText("Performance Here");
    } finally {
      await launched.close();
    }
  });

  test("43 - performance stop pauses after tanda, blanks display text, and resumes via the same cortina", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installVariableEndingMediaStub(page, 6000, 1200);
      await page.locator("#mode-select").selectOption("live");
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#gap-between-tracks").fill("0");
      await page.locator("#gap-before-tanda").fill("0");
      await page.locator("#gap-before-cortina").fill("0");
      await page.locator("#playlist-cortina-duration").fill("1");
      const setValue = await waitForFirstNamedCortinaSetValue(page);
      await page.locator("#playlist-cortina-set").selectOption(setValue);
      await closeSettings(page);
      await clearPlaylistViaUi(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      for (const tandaName of ["Tango Trio", "Milonga Trio", "Waltz Trio"]) {
        await runSearch(page, tandaName);
        await clickRowAction(searchTandaRow(page, tandaName), "add-playlist-tanda");
        await confirmIfPrompted(page);
      }

      await ensurePlaylistTab(page);
      await page.locator("#playlist-performance-stop").check();
      const displayOpened = launched.app.waitForEvent("window");
      await page.locator("#open-display").click();
      const display = await displayOpened;
      await startPlaylistAndExpectTrackSoon(page, "tango uno");

      await expect
        .poll(
          async () =>
            await page.evaluate(() => {
              const payload = (
                window as Window & {
                  __e2eDisplaySnapshot?: { nextTandaText?: string };
                }
              ).__e2eDisplaySnapshot;
              return payload?.nextTandaText ?? "";
            }),
          { timeout: 5_000 },
        )
        .toBe("");

      let finalCortinaLabel = "";
      await expect
        .poll(
          async () => {
            const payload = await page.evaluate(() => {
              return (
                window as Window & {
                  __e2eRuntimeSnapshot?: {
                    pausedForPerformanceStop?: boolean;
                    performanceStopCortinaLabel?: string;
                    playlistStartDisabled?: boolean;
                    playlistStopDisabled?: boolean;
                  };
                }
              ).__e2eRuntimeSnapshot ?? null;
            });
            if (
              payload?.pausedForPerformanceStop &&
              payload.performanceStopCortinaLabel &&
              payload.playlistStartDisabled === false &&
              payload.playlistStopDisabled === true
            ) {
              finalCortinaLabel = payload.performanceStopCortinaLabel;
            }
            return finalCortinaLabel;
          },
          { timeout: 30_000 },
        )
        .not.toBe("");

      await expect(
        ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
      ).not.toContain("milonga de prueba");

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Busqueda Artistica");
      await expectLiveStandaloneTrackPromptAndPlaySoon(
        page,
        searchTrackRow(page, "Busqueda Artistica"),
        "busqueda artistica",
        15_000,
      );
      await expect(page.locator("#playlist-start")).toBeDisabled({ timeout: 2_000 });
      await expect(page.locator("#playlist-stop")).toBeEnabled({ timeout: 2_000 });
      await expect
        .poll(
          async () =>
            await page.evaluate(() => {
              const payload = (
                window as Window & {
                  __e2eDisplaySnapshot?: { title?: string; artist?: string; mode?: string };
                }
              ).__e2eDisplaySnapshot;
              return {
                title: payload?.title ?? "",
                artist: payload?.artist ?? "",
                mode: payload?.mode ?? "",
              };
            }),
          { timeout: 5_000 },
        )
        .toMatchObject({
          title: "Busqueda Artistica",
          artist: "Juan D'Arienzo",
          mode: "normal",
        });
      await expect(display.locator("#display-title")).toHaveText("Busqueda Artistica");
      await expect(display.locator("#display-artist")).toHaveText("Juan D'Arienzo");
      await expect(page.locator("#playlist-stop")).toBeEnabled();
      await page.locator("#playlist-stop").click();
      await expect(page.locator("#playlist-start")).toBeEnabled({ timeout: 15_000 });
      await expect(page.locator("#playlist-stop")).toBeDisabled({ timeout: 15_000 });
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 5_000 },
        )
        .toContain("idle");
      await expect(display.locator("#display-title")).toBeEmpty();
      await expect(display.locator("#display-artist")).toBeEmpty();

      await page.locator("#playlist-start").click();
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 5_000 },
        )
        .toContain(finalCortinaLabel.toLowerCase());
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 8_000 },
        )
        .toContain("milonga de prueba");
    } finally {
      await launched.close();
    }
  });

  test("44 - enabling performance stop during a live tanda still pauses after its following cortina", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await installVariableEndingMediaStub(page, 1200, 1200);
      await page.locator("#mode-select").selectOption("live");
      await openSettings(page);
      await page.locator('button[data-tab="playlist"]').click();
      await page.locator("#gap-between-tracks").fill("0");
      await page.locator("#gap-before-tanda").fill("0");
      await page.locator("#gap-before-cortina").fill("0");
      await page.locator("#playlist-cortina-duration").fill("1");
      const setValue = await waitForFirstNamedCortinaSetValue(page);
      await page.locator("#playlist-cortina-set").selectOption(setValue);
      await closeSettings(page);
      await clearPlaylistViaUi(page);

      await page.locator('button[data-tab="search-tandas"]').click();
      for (const tandaName of ["Tango Trio", "Milonga Trio", "Waltz Trio"]) {
        await runSearch(page, tandaName);
        await clickRowAction(searchTandaRow(page, tandaName), "add-playlist-tanda");
        await confirmIfPrompted(page);
      }

      await ensurePlaylistTab(page);
      await page.locator("#open-display").click();
      await page.locator("#playlist-start").click();
      await expectNowPlayingContainsSoon(page, "tango uno", 8_000);

      await page.locator("#playlist-performance-stop").check();
      await expect
        .poll(
          async () =>
            await page.evaluate(() => {
              const payload = (
                window as Window & {
                  __e2eDisplaySnapshot?: { nextTandaText?: string };
                }
              ).__e2eDisplaySnapshot;
              return payload?.nextTandaText ?? "";
            }),
          { timeout: 5_000 },
        )
        .toBe("");

      let finalCortinaLabel = "";
      await expect
        .poll(
          async () => {
            const activeMeta = page.locator("#playlist-list .cortina-row.active .cortina-meta").first();
            const text = ((await activeMeta.textContent().catch(() => "")) ?? "").trim();
            if (text) {
              finalCortinaLabel = text;
            }
            return text;
          },
          { timeout: 8_000 },
        )
        .not.toBe("");

      await expect(page.locator("#playlist-start")).toBeEnabled({ timeout: 8_000 });
      await expect(page.locator("#playlist-stop")).toBeDisabled({ timeout: 4_000 });
      await expect(
        ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
      ).not.toContain("milonga de prueba");

      await page.locator("#playlist-start").click();
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 5_000 },
        )
        .toContain(finalCortinaLabel.toLowerCase());
      await expect
        .poll(
          async () => ((await page.locator("#now-playing-track").innerText()) ?? "").toLowerCase(),
          { timeout: 8_000 },
        )
        .toContain("milonga de prueba");
    } finally {
      await launched.close();
    }
  });

  test("35 - tanda search detail track menu can send track to clipboard", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await selectClipboardCollection(page, "general");
      const row = searchTandaRow(page, "Tango Trio");
      await expect(row).toBeVisible();
      const detailLine = await getExpandedTandaDetailLine(row, "Alberto Gomez Tango Uno");
      await clickDetailMenuUntilOpen(detailLine);
      const addClipButton = row
        .locator('.tanda-detail-line', { hasText: "Alberto Gomez Tango Uno" })
        .locator('.tanda-detail-menu button[data-action="add-clip-track-from-tanda"]')
        .first();
      await dispatchExactClick(addClipButton);
      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tracks"]').click();
      await expect(clipboardTrackRow(page, "Alberto Gomez Tango Uno")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("36 - clipboard T restores a track to the open playlist tanda", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await clearPlaylistViaUi(page);
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      const searchRow = searchTandaRow(page, "Tango Trio");
      await expect(searchRow).toBeVisible();
      await clickRowAction(searchRow, "add-playlist-tanda");
      await confirmIfPrompted(page);
      await ensurePlaylistTab(page);

      const playlistRow = playlistTandaRow(page, "Tango Trio");
      await expect(playlistRow).toBeVisible();
      await clickRowAction(playlistRow, "tanda-edit");
      const playlistEditor = page.locator('#playlist-tanda-editor[data-state="visible"]');
      await expect(playlistEditor).toBeVisible();
      const editorBox = await playlistEditor.boundingBox();
      const playlistBox = await page.locator("#playlist-list").boundingBox();
      const footerBox = await page.locator(".playlist-footer-controls").boundingBox();
      expect(editorBox).not.toBeNull();
      expect(playlistBox).not.toBeNull();
      expect(footerBox).not.toBeNull();
      expect(editorBox!.x).toBeCloseTo(playlistBox!.x, 0);
      expect(editorBox!.x + editorBox!.width).toBeLessThanOrEqual(
        playlistBox!.x + playlistBox!.width + 1,
      );
      expect(playlistBox!.width - editorBox!.width).toBeLessThanOrEqual(12);
      expect(editorBox!.y + editorBox!.height).toBeLessThanOrEqual(footerBox!.y + 1);
      await expect(playlistEditor).toHaveCSS("background-color", /^rgb\(/);

      await playlistRow.locator(".tanda-summary").click();
      const detailLine = playlistRow.locator('.tanda-detail-line[data-track-id="t1"]').first();
      await expect(detailLine).toBeVisible();
      await detailLine.locator('button[data-action="detail-menu"]').click();
      await detailLine
        .locator('.tanda-detail-menu button[data-action="send-playlist-tanda-track"]')
        .click();

      await page.locator('button[data-tab="clip-tracks"]').click();
      const clipRow = clipboardTrackRow(page, "Alberto Gomez Tango Uno");
      await expect(clipRow).toBeVisible();
      await clickRowAction(clipRow, "add-tanda");

      await expect(page.locator('button[data-tab="playlist-tab"]')).toHaveClass(/active/);
      await expect(page.locator('button[data-tab="tanda-designer-tab"]')).not.toHaveClass(/active/);
      const restoredEditor = page.locator('#playlist-tanda-editor[data-state="visible"]');
      await expect(restoredEditor).toBeVisible();
      await expect(restoredEditor.locator(".tanda-track-row", {
        hasText: "Alberto Gomez Tango Uno",
      }).first()).toBeVisible();
      await expect(clipboardTrackRow(page, "Alberto Gomez Tango Uno")).toBeVisible();
    } finally {
      await launched.close();
    }
  });

  test("37 - reset plus startup flow rebuilds legacy metadata, waveforms, and compressed cache", async () => {
    const launched = await launchSeededApp("empty");
    const { page, tempRoot } = launched;
    const { musicRoot, cortinaRoot } = writeLegacyStartupFixture(tempRoot);
    const dataRoot = path.join(tempRoot, "data");
    const waveformsDir = path.join(dataRoot, "waveforms");
    const compressedDir = path.join(dataRoot, "compressed-audio-cache");
    try {
      await page.evaluate(
        async ({ musicRoot: nextMusicRoot, cortinaRoot: nextCortinaRoot }) => {
          localStorage.setItem("tanda-audio-dynamics-enabled", "1");
          await window.tanda?.addRoot("music", nextMusicRoot);
          await window.tanda?.addRoot("cortina", nextCortinaRoot);
        },
        { musicRoot, cortinaRoot },
      );
      await page.reload();
      await page.waitForFunction(() => {
        const token = document.querySelector("#search-tracks")?.getAttribute("data-ready-token");
        return token !== null && Number.parseInt(token, 10) > 0;
      });
      // The reminder is scheduled shortly after workspace readiness. Settle it
      // before starting this unrelated workflow so it cannot cover later UI.
      await dismissAnalysisRefreshReminder(page);

      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      await expandLibraryWorkflowStep(page, "legacy-import");
      await expect(page.locator("#legacy-import")).toBeVisible();
      await page.locator("#legacy-import-button").click();
      await confirmIfPrompted(page);
      await expect
        .poll(async () => {
          const tandas = await page.evaluate(async () => await window.tanda?.listTandas());
          return tandas?.some((tanda) => tanda.name === "Legacy Tango Pair") ?? false;
        })
        .toBe(true);
      await expandLibraryWorkflowStep(page, "analysis");
      const setupButton = page.locator("#startup-flow-button");
      await setupButton.click();
      await expect(page.locator("#startup-flow-result")).toContainText("Setup complete", {
        timeout: 30_000,
      });

      await closeSettings(page);
      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Legacy Alpha");
      await expect(searchTrackRow(page, "Legacy Alpha")).toBeVisible();
      await expect
        .poll(async () => {
          const compressedPaths = await page.evaluate(async () => {
            const lookup = async (track: any) => {
              if (!track) {
                return null;
              }
              const result = await window.tanda?.getCompressedTrackPath({
                trackId: track.id,
                filePath: track.full_path,
                loudnessDb: track.loudness_db,
                depthPercent: 100,
                mode: "track-leveler",
                liftThresholdDb: -60,
                maxLiftDb: 15,
                ratio: 5,
                attackMs: 35,
                releaseMs: 3000,
                gateThresholdDb: -65,
                limiterCeilingDb: -1,
                limiterReleaseMs: 260,
              });
              return result?.ok ? result.filePath ?? null : null;
            };
            const listTrack = (await window.tanda?.listTracks())?.find(
              (entry: any) => entry.title === "Legacy Alpha",
            );
            const tandaTrack = (await window.tanda?.listTandas())
              ?.find((tanda: any) => tanda.name === "Legacy Tango Pair")
              ?.tracks.find((entry: any) => entry.title === "Legacy Alpha");
            return {
              listTrackPath: await lookup(listTrack),
              tandaTrackPath: await lookup(tandaTrack),
            };
          });
          return (
            Boolean(compressedPaths?.listTrackPath && fs.existsSync(compressedPaths.listTrackPath)) &&
            Boolean(compressedPaths?.tandaTrackPath && fs.existsSync(compressedPaths.tandaTrackPath))
          );
        })
        .toBe(true);
      await expect
        .poll(async () => {
          const tandas = await page.evaluate(async () => await window.tanda?.listTandas());
          return tandas?.some((tanda) => tanda.name === "Legacy Tango Pair") ?? false;
        })
        .toBe(true);

      await expect
        .poll(() =>
          fs.existsSync(waveformsDir)
            ? fs.readdirSync(waveformsDir).filter((entry) => entry.endsWith(".png")).length
            : 0,
        )
        .toBeGreaterThan(0);
      await expect
        .poll(() =>
          fs.existsSync(compressedDir)
            ? fs.readdirSync(compressedDir).filter((entry) => entry.endsWith(".wav")).length
            : 0,
        )
        .toBeGreaterThan(0);

      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      await page.locator("#clear-cached-files").click();
      await confirmIfPrompted(page);
      await expect
        .poll(() =>
          fs.existsSync(waveformsDir)
            ? fs.readdirSync(waveformsDir).filter((entry) => entry.endsWith(".png")).length
            : 0,
        )
        .toBe(0);
      await expect
        .poll(() =>
          fs.existsSync(compressedDir)
            ? fs.readdirSync(compressedDir).filter((entry) => entry.endsWith(".wav")).length
            : 0,
        )
        .toBe(0);

      await page.locator("#reset-db").click();
      await confirmIfPrompted(page);
      await closeSettings(page);

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Legacy Alpha");
      await expect(page.locator("#search-tracks .track-row")).toHaveCount(0);
      await expect
        .poll(async () => {
          const tandas = await page.evaluate(async () => await window.tanda?.listTandas());
          return tandas?.length ?? 0;
        })
        .toBe(0);

      await page.evaluate(
        async ({ musicRoot: nextMusicRoot, cortinaRoot: nextCortinaRoot }) => {
          localStorage.setItem("tanda-audio-dynamics-enabled", "1");
          await window.tanda?.addRoot("music", nextMusicRoot);
          await window.tanda?.addRoot("cortina", nextCortinaRoot);
        },
        { musicRoot, cortinaRoot },
      );

      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      await expandLibraryWorkflowStep(page, "legacy-import");
      await expect(page.locator("#legacy-import")).toBeVisible();
      await page.locator("#legacy-import-button").click();
      await confirmIfPrompted(page);
      await expect
        .poll(async () => {
          const tandas = await page.evaluate(async () => await window.tanda?.listTandas());
          return tandas?.some((tanda) => tanda.name === "Legacy Tango Pair") ?? false;
        })
        .toBe(true);
      await expandLibraryWorkflowStep(page, "analysis");
      await page.locator("#startup-flow-button").click();
      await expect(page.locator("#startup-flow-result")).toContainText("Setup complete", {
        timeout: 30_000,
      });
      await closeSettings(page);

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Legacy Alpha");
      await expect(searchTrackRow(page, "Legacy Alpha")).toBeVisible();
      await expect
        .poll(async () => {
          const compressedPaths = await page.evaluate(async () => {
            const lookup = async (track: any) => {
              if (!track) {
                return null;
              }
              const result = await window.tanda?.getCompressedTrackPath({
                trackId: track.id,
                filePath: track.full_path,
                loudnessDb: track.loudness_db,
                depthPercent: 100,
                mode: "track-leveler",
                liftThresholdDb: -60,
                maxLiftDb: 15,
                ratio: 5,
                attackMs: 35,
                releaseMs: 3000,
                gateThresholdDb: -65,
                limiterCeilingDb: -1,
                limiterReleaseMs: 260,
              });
              return result?.ok ? result.filePath ?? null : null;
            };
            const listTrack = (await window.tanda?.listTracks())?.find(
              (entry: any) => entry.title === "Legacy Alpha",
            );
            const tandaTrack = (await window.tanda?.listTandas())
              ?.find((tanda: any) => tanda.name === "Legacy Tango Pair")
              ?.tracks.find((entry: any) => entry.title === "Legacy Alpha");
            return {
              listTrackPath: await lookup(listTrack),
              tandaTrackPath: await lookup(tandaTrack),
            };
          });
          return (
            Boolean(compressedPaths?.listTrackPath && fs.existsSync(compressedPaths.listTrackPath)) &&
            Boolean(compressedPaths?.tandaTrackPath && fs.existsSync(compressedPaths.tandaTrackPath))
          );
        })
        .toBe(true);
      await expect
        .poll(async () => {
          const tandas = await page.evaluate(async () => await window.tanda?.listTandas());
          return tandas?.some((tanda) => tanda.name === "Legacy Tango Pair") ?? false;
        })
        .toBe(true);
      await expect
        .poll(() =>
          fs.existsSync(waveformsDir)
            ? fs.readdirSync(waveformsDir).filter((entry) => entry.endsWith(".png")).length
            : 0,
        )
        .toBeGreaterThan(0);
      await expect
        .poll(() =>
          fs.existsSync(compressedDir)
            ? fs.readdirSync(compressedDir).filter((entry) => entry.endsWith(".wav")).length
            : 0,
        )
        .toBeGreaterThan(0);
    } finally {
      await launched.close();
    }
  });

  test("39 - rescanning preserves edited metadata and only imports newly added files", async () => {
    const launched = await launchSeededApp("empty");
    const { page, tempRoot } = launched;
    const musicRoot = path.join(tempRoot, "music");
    const initialTracks = createRescanFixtureTracks();
    const legacyTandaNames = ["Legacy Rescan Pair A", "Legacy Rescan Trio B"];
    const appTandaNames = ["App Rescan Trio A", "App Rescan Trio B"];
    try {
      initialTracks.forEach((track, index) => {
        writeTaggedFlac(path.join(musicRoot, track.fileName), {
          title: track.title,
          artist: track.artist,
          album: track.album,
          year: track.year,
          genre: track.genre,
          notes: `Imported notes ${index + 1}`,
          seconds: 0.65 + index * 0.01,
          frequency: 330 + index * 17,
        });
      });
      writeLegacyRescanFixture(musicRoot, initialTracks, [
        {
          name: legacyTandaNames[0],
          style: "Tango",
          tracks: initialTracks.slice(0, 2).map((track) => track.fileName),
        },
        {
          name: legacyTandaNames[1],
          style: "Waltz",
          tracks: initialTracks.slice(2, 5).map((track) => track.fileName),
        },
      ]);

      await addMusicRootViaSettings(page, musicRoot);
      const firstSummary = await runMusicScan(page);
      expect(firstSummary).toMatchObject({
        scanned: 10,
        added: 10,
        updated: 0,
        removed: 0,
      });
      await waitForTrackCount(page, 10);
      await importLegacyTandasViaSettings(page);
      await expect
        .poll(async () => {
          const tandas = await getTandasViaApi(page);
          return legacyTandaNames.every((name) => tandas.some((tanda) => tanda.name === name));
        })
        .toBe(true);
      await closeSettings(page);
      await createSavedTandaFromTracks(page, {
        name: appTandaNames[0],
        style: "Tango",
        trackTexts: initialTracks.slice(5, 8).map((track) => track.title),
      });
      await createSavedTandaFromTracks(page, {
        name: appTandaNames[1],
        style: "Waltz",
        trackTexts: initialTracks.slice(7, 10).map((track) => track.title),
      });
      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      const legacySettlingSummary = await runMusicScan(page);
      expect(legacySettlingSummary).toMatchObject({
        scanned: 10,
        added: 0,
        updated: 0,
        removed: 0,
      });
      await closeSettings(page);

      for (const track of initialTracks) {
        await applyEditedTrackValues(page, track);
      }
      await expectEditedTracksPersisted(page, initialTracks, { expectedTotal: 10 });
      const editedSnapshots = await snapshotTracksByFileName(page, initialTracks);
      const tandaSnapshots = await snapshotTandasByName(page, [
        ...legacyTandaNames,
        ...appTandaNames,
      ]);

      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      const secondSummary = await runMusicScan(page);
      expect(secondSummary).toMatchObject({
        scanned: 10,
        added: 0,
        updated: 0,
        removed: 0,
      });
      await closeSettings(page);
      await expectEditedTracksPersisted(page, initialTracks, { expectedTotal: 10 });
      await expectTrackSnapshotsMatch(page, editedSnapshots);
      await expectTandaSnapshotsMatch(page, tandaSnapshots);

      const newTrack = {
        fileName: "rescan-track-11.flac",
        title: "Imported Title 11",
        artist: "Imported Artist 11",
        album: "Imported Album 11",
        year: "1947",
        genre: "Tango",
      };
      writeTaggedFlac(path.join(musicRoot, newTrack.fileName), {
        title: newTrack.title,
        artist: newTrack.artist,
        album: newTrack.album,
        year: newTrack.year,
        genre: newTrack.genre,
        notes: "Imported notes 11",
        seconds: 0.92,
        frequency: 612,
      });

      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      const thirdSummary = await runMusicScan(page);
      expect(thirdSummary).toMatchObject({
        scanned: 11,
        added: 1,
        updated: 0,
        removed: 0,
      });
      await waitForTrackCount(page, 11);
      await closeSettings(page);

      await expectEditedTracksPersisted(page, initialTracks, { expectedTotal: 11 });
      await expectTrackSnapshotsMatch(page, editedSnapshots);
      await expectTandaSnapshotsMatch(page, tandaSnapshots);
      const tracksAfterNewImport = await getTracksViaApi(page);
      const importedRow = tracksAfterNewImport.find((track) =>
        track.relative_path?.endsWith(newTrack.fileName),
      );
      expect(importedRow).toBeTruthy();
      expect(importedRow?.title).toBe(newTrack.title);
      expect(importedRow?.artist).toBe(newTrack.artist);
      expect(importedRow?.album).toBe(newTrack.album);
      expect(importedRow?.year).toBe(newTrack.year);
      expect(importedRow?.genre).toBe(newTrack.genre);
    } finally {
      await launched.close();
    }
  });

  test("40 - system export succeeds to a different folder on the same drive", async () => {
    const launched = await launchSeededApp("empty");
    const { page, tempRoot } = launched;
    const musicRoot = path.join(tempRoot, "music-same-drive");
    const exportParent = path.join(tempRoot, "backup-target");
    const trackFile = path.join(musicRoot, "same-drive-export.flac");
    try {
      writeTaggedFlac(trackFile, {
        title: "Same Drive Export",
        artist: "Export Test",
        album: "System Export",
        year: "1941",
        genre: "Tango",
        notes: "backup regression",
        seconds: 0.8,
        frequency: 440,
      });

      await addMusicRootViaSettings(page, musicRoot);
      const scanSummary = await runMusicScan(page);
      expect(scanSummary).toMatchObject({
        scanned: 1,
        added: 1,
        updated: 0,
        removed: 0,
      });
      await waitForTrackCount(page, 1);

      await fs.promises.mkdir(exportParent, { recursive: true });
      await configureE2eDialogResponses(page, { openFilePaths: [exportParent] });
      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      await page.locator("#export-system-data").click();

      await expect
        .poll(async () => {
          return await page.evaluate(async () => {
            return (await window.tanda?.getSystemBackupStatus())?.state ?? "idle";
          });
        })
        .toBe("succeeded");

      const exportStatus = await page.evaluate(async () => {
        return await window.tanda?.getSystemBackupStatus();
      });
      expect(exportStatus?.state).toBe("succeeded");
      expect(exportStatus?.path).toContain(path.join(tempRoot, "backup-target"));

      await expect(page.locator("#system-transfer-result")).toContainText("System export created");

      const backupRoot = exportStatus?.path ?? "";
      expect(backupRoot).toBeTruthy();
      expect(fs.existsSync(path.join(backupRoot, "tanda-forge-system-backup.json"))).toBe(true);
      expect(fs.existsSync(path.join(backupRoot, "tanda-player.db"))).toBe(true);
      expect(fs.existsSync(path.join(backupRoot, "waveforms"))).toBe(true);
    } finally {
      await launched.close();
    }
  });

  test("41 - confirmed audio similarity extends duplicate indicators across tracks and tandas", async () => {
    test.setTimeout(90_000);
    const launched = await launchSeededApp("empty");
    const { page, tempRoot } = launched;
    const musicRoot = path.join(tempRoot, "similarity-music");
    try {
      writeTaggedFlac(path.join(musicRoot, "original.flac"), {
        title: "Similarity Original",
        artist: "Orchestra Original",
        album: "Similarity E2E",
        year: "1938",
        genre: "Tango",
        notes: "original transfer",
        seconds: 4,
        frequency: 440,
      });
      writeTaggedFlac(path.join(musicRoot, "alternate.flac"), {
        title: "Completely Different Alternate Title",
        artist: "Different Orchestra Credit",
        album: "Different Transfer",
        year: "1942",
        genre: "Tango",
        notes: "same audio with unrelated metadata",
        seconds: 4,
        frequency: 440,
      });
      writeTaggedFlac(path.join(musicRoot, "third-transfer.flac"), {
        title: "Similarity Third Transfer",
        artist: "Orchestra Original",
        album: "Third Transfer",
        year: "1950",
        genre: "Tango",
        notes: "another transfer of the same performance",
        seconds: 4,
        frequency: 440,
      });
      writeTaggedFlac(path.join(musicRoot, "control.flac"), {
        title: "Similarity Control Track One",
        artist: "Control Orchestra",
        album: "Similarity E2E",
        year: "1940",
        genre: "Tango",
        notes: "unrelated short control",
        seconds: 0.7,
        frequency: 220,
      });
      writeTaggedFlac(path.join(musicRoot, "control-two.flac"), {
        title: "Similarity Control Track Two",
        artist: "Second Control Orchestra",
        album: "Similarity E2E",
        year: "1941",
        genre: "Tango",
        notes: "second unrelated control",
        seconds: 1.4,
        frequency: 330,
      });
      await addMusicRootViaSettings(page, musicRoot);
      expect(await runMusicScan(page)).toMatchObject({ scanned: 5, added: 5 });
      await waitForTrackCount(page, 5);

      await page.locator("#open-audio-similarity").click();
      await expect(page.locator("#audio-similarity-page")).toHaveClass(/open/);
      await page.locator("#generate-audio-similarity").click();
      await expect.poll(async () => {
        const report = await page.evaluate(async () => await window.tanda?.getAudioSimilarityReport());
        return report?.status.state;
      }, { timeout: 45_000 }).toBe("completed");

      const candidateCard = page.locator("#audio-similarity-groups .audio-similarity-card", {
        hasText: "Similarity Original",
      }).filter({ hasText: "Completely Different Alternate Title" }).first();
      await expect(candidateCard).toBeVisible();
      const comparisonWaveforms = candidateCard.locator(".audio-similarity-waveform");
      await expect(comparisonWaveforms).toHaveCount(3);
      await expect(candidateCard.getByRole("button", { name: "No match" })).toHaveCount(1);
      await expect(candidateCard.getByRole("button", { name: "No match" })).toBeDisabled();
      const waveformBounds = await comparisonWaveforms.first().boundingBox();
      expect(waveformBounds).not.toBeNull();
      await page.mouse.click(
        waveformBounds!.x + waveformBounds!.width / 2,
        waveformBounds!.y + waveformBounds!.height / 2,
      );
      await expect(candidateCard).toContainText("Shared audition position: 50%");
      await candidateCard.getByRole("checkbox", {
        name: /Include Similarity Third Transfer.*in the confirmed match/,
      }).uncheck();
      await expect(candidateCard.getByRole("button", { name: "No match" })).toBeEnabled();
      await candidateCard.getByRole("button", { name: "Confirm identical versions" }).click();
      const masterDialog = page.locator(".audio-similarity-lazy-modal");
      await expect(masterDialog).toContainText("Choose the master version");
      await expect(masterDialog.getByRole("button", { name: "Apply" })).toBeDisabled();
      await masterDialog.getByRole("radio", { name: /Similarity Original/ }).check();
      await masterDialog.getByRole("button", { name: "Apply" }).click();
      const identicalConfirmation = page.locator(".confirm-modal:not(.hidden)");
      await expect(identicalConfirmation).toContainText("identical, interchangeable versions");
      await identicalConfirmation.getByRole("button", { name: "Apply" }).click();
      await candidateCard.getByRole("checkbox", {
        name: /Include Similarity Third Transfer.*in the confirmed match/,
      }).check();
      await candidateCard.getByRole("button", {
        name: "Confirm same performance / alternate recording",
      }).click();
      const confirmation = page.locator(".confirm-modal:not(.hidden)");
      await expect(confirmation).toContainText("count as duplicates throughout the app");
      await confirmation.getByRole("button", { name: "Apply" }).click();
      await expect.poll(async () => {
        const report = await page.evaluate(async () => await window.tanda?.getAudioSimilarityReport());
        const groups = report?.confirmedGroups ?? [];
        return groups.some((group) => group.relationshipType === "identical"
          && group.trackIds.length === 2)
          && groups.some((group) => group.relationshipType === "same-recording"
            && group.trackIds.length === 3);
      }).toBe(true);
      await expect(candidateCard.locator(".audio-similarity-confirmed-tag")).toHaveText(
        "Confirmed Match",
      );
      const reviewedSection = page.locator(".audio-similarity-reviewed-section");
      await expect(reviewedSection).not.toHaveAttribute("open", "");
      await expect(reviewedSection.locator("summary")).toHaveText("Matched or reviewed (1)");
      await reviewedSection.locator("summary").click();
      await expect(candidateCard.locator("h3")).toHaveText("3 of 3 matched");
      await expect(candidateCard.locator(".audio-similarity-confirmed-relationships"))
        .toContainText("identical, interchangeable versions: 2");
      await expect(candidateCard.locator(".audio-similarity-confirmed-relationships"))
        .toContainText("the same performance in a different recording or transfer: 3");
      await candidateCard.locator(".audio-similarity-collapse").click();
      await expect(candidateCard.locator(".audio-similarity-group-body")).toBeHidden();
      await page.locator("#close-audio-similarity").click();
      await page.locator("#open-audio-similarity").click();
      await page.locator(".audio-similarity-reviewed-section > summary").click();
      await expect(candidateCard.locator(".audio-similarity-collapse"))
        .toHaveAttribute("aria-expanded", "false");
      await candidateCard.locator(".audio-similarity-collapse").click();

      await candidateCard.getByRole("button", { name: "Show metadata" }).click();
      let metadataOverlay = page.locator(".audio-similarity-lazy-modal");
      await metadataOverlay.getByRole("button", { name: "Edit Similarity Original" }).click();
      await expect(page.locator("#track-editor")).toHaveClass(/open/);
      await expect(metadataOverlay).toBeVisible();
      await page.locator("#track-editor-close").click();
      const artistRow = metadataOverlay.getByText("Artist", { exact: true }).locator("..");
      await artistRow.locator("td", { hasText: "Orchestra Original" }).first().click();
      metadataOverlay = page.locator(".audio-similarity-lazy-modal");
      const refreshedArtistCells = metadataOverlay
        .getByText("Artist", { exact: true })
        .locator("..")
        .locator("td");
      await expect(refreshedArtistCells).toHaveCount(3);
      await expect(refreshedArtistCells.nth(0)).toHaveText("Orchestra Original");
      await expect(refreshedArtistCells.nth(1)).toHaveText("Orchestra Original");
      const titleRow = metadataOverlay.getByText("Title", { exact: true }).locator("..");
      await titleRow.locator("td", { hasText: "Similarity Original" }).click();
      metadataOverlay = page.locator(".audio-similarity-lazy-modal");
      await expect(metadataOverlay.getByRole("button", { name: "Undo metadata copy" })).toBeEnabled();
      await metadataOverlay.getByRole("button", { name: "Undo metadata copy" }).click();
      metadataOverlay = page.locator(".audio-similarity-lazy-modal");
      await expect(metadataOverlay.getByText("Completely Different Alternate Title", { exact: true }))
        .toBeVisible();
      await expect(metadataOverlay.getByText("Similarity Third Transfer", { exact: true }))
        .toBeVisible();
      await metadataOverlay.getByRole("button", { name: "Close" }).click();

      await page.locator("#close-audio-similarity").click();
      await closeSettings(page);
      await createSavedTandaFromTracks(page, {
        name: "Similarity Linked Tanda",
        style: "Tango",
        trackTexts: [
          "Similarity Original",
          "Similarity Control Track One",
          "Similarity Control Track Two",
        ],
      });

      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      await page.locator("#open-audio-similarity").click();
      await page.locator(".audio-similarity-reviewed-section > summary").click();
      const reviewedCard = page.locator("#audio-similarity-groups .audio-similarity-card", {
        hasText: "Similarity Original",
      }).filter({ hasText: "Completely Different Alternate Title" }).first();
      await reviewedCard.getByRole("button", { name: "Show 1 affected tandas" }).click();
      const affected = page.locator(".audio-similarity-lazy-modal");
      await expect(affected.locator(".audio-similarity-tanda-track")).toHaveCount(3);
      await expect(affected.locator(".audio-similarity-compact-track")).toHaveCount(3);
      const firstComparisonPlay = affected.locator(".audio-similarity-compact-track").nth(0)
        .getByRole("button").first();
      const secondComparisonPlay = affected.locator(".audio-similarity-compact-track").nth(1)
        .getByRole("button").first();
      await firstComparisonPlay.click();
      await secondComparisonPlay.click();
      await expect(firstComparisonPlay).toHaveText("Play");
      expect(await affected.getByRole("button", { name: "Stop" }).count()).toBeLessThanOrEqual(1);
      await affected.getByRole("radio", { name: "Use Completely Different Alternate Title" }).check();
      await page.locator(".confirm-modal:not(.hidden)").getByRole("button", { name: "Apply" }).click();
      await expect.poll(async () => {
        const tandas = await getTandasViaApi(page);
        const tanda = tandas.find((candidate) => candidate.name === "Similarity Linked Tanda");
        return tanda?.tracks.some((track) => track.title === "Completely Different Alternate Title") ?? false;
      }).toBe(true);
      await affected.getByRole("button", { name: "Close" }).click();
      await page.locator("#close-audio-similarity").click();
      await closeSettings(page);

      const linkedState = await page.evaluate(async () => ({
        report: await window.tanda?.getAudioSimilarityReport(),
        tandas: await window.tanda?.listTandas(),
        searchResults: await window.tanda?.searchTandas({
          query: "Similarity Linked Tanda",
          styles: [],
          size: null,
        }),
      }));
      const confirmedTrackIds = linkedState.report?.confirmedGroups[0]?.trackIds ?? [];
      const savedTrackIds = linkedState.tandas
        ?.find((tanda) => tanda.name === "Similarity Linked Tanda")
        ?.track_slots.filter(Boolean) ?? [];
      expect(confirmedTrackIds).toHaveLength(3);
      expect(savedTrackIds.some((trackId) => confirmedTrackIds.includes(trackId!))).toBe(true);
      expect(linkedState.searchResults?.some((tanda) => tanda.name === "Similarity Linked Tanda"))
        .toBe(true);

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Similarity Original");
      await clickRowAction(searchTrackRow(page, "Similarity Original"), "add-tanda");
      const versionPicker = page.locator(".audio-similarity-lazy-modal");
      await expect(versionPicker.getByRole("radio")).toHaveCount(3);
      await versionPicker.getByRole("radio", { name: "Use Similarity Original" }).check();
      await versionPicker.getByRole("button", { name: "Apply" }).click();
      await clickRowAction(searchTrackRow(page, "Similarity Original"), "add-playlist-track");
      await confirmIfPrompted(page);

      await runSearch(page, "Completely Different Alternate Title");
      const alternateRow = searchTrackRow(page, "Completely Different Alternate Title");
      await expect(alternateRow).toHaveCount(0);
      await runSearch(page, "Similarity Original");
      await expect(searchTrackRow(page, "Similarity Original")).toBeVisible();

      await page.locator('button[data-tab="search-tandas"]').click();
      await page.locator("#style-options button").first().click();
      await page.locator("#search-tanda-size").fill("-");
      await runSearch(page, "Similarity Linked Tanda");
      const linkedTanda = searchTandaRow(page, "Similarity Linked Tanda");
      await expect(linkedTanda).toBeVisible();
      await expect(linkedTanda.locator(".tanda-detail-line")).toHaveCount(3);
      const candidateDuplicate = linkedTanda.locator("button.duplicate-menu");
      await expect(candidateDuplicate).toBeVisible();
      await expect(candidateDuplicate).toHaveClass(/partial/);
      await expect(candidateDuplicate.locator(".duplicate-icon.partial")).toBeVisible();
      await candidateDuplicate.locator(".duplicate-jump").click();
      await expect(page.locator("#playlist-list .list-row.jump-highlight")).toBeVisible();
      await clickRowAction(linkedTanda, "add-playlist-tanda");
      await confirmIfPrompted(page);

      await ensurePlaylistTab(page);
      const originalPlaylistTanda = playlistTandaRow(page, "Similarity Original");
      await expect(originalPlaylistTanda).toBeVisible();
      await expect(playlistTandaRow(page, "Similarity Linked Tanda")).toBeVisible();
      await expect(originalPlaylistTanda.locator("button.duplicate-menu.partial"))
        .toBeVisible();
      await expect(playlistTandaRow(page, "Similarity Linked Tanda").locator("button.duplicate-menu.partial"))
        .toBeVisible();

      await page.locator('button[data-tab="search-tandas"]').click();
      const persistentFocusTrigger = searchTandaRow(page, "Similarity Linked Tanda")
        .locator(".duplicate-jump");
      await persistentFocusTrigger.click();
      const linkedPlaylistDestination = playlistTandaRow(page, "Similarity Linked Tanda");
      await expect(linkedPlaylistDestination).toHaveClass(/expanded/);
      await expect(linkedPlaylistDestination.locator(".track-jump-highlight")).toHaveCount(3);
      await persistentFocusTrigger.dispatchEvent("pointerdown", { pointerType: "mouse" });
      await page.waitForTimeout(500);
      await persistentFocusTrigger.dispatchEvent("pointerup", { pointerType: "mouse" });
      await expect(page.locator("#playlist-duplicate-focus-status")).toBeVisible();
      await expect(page.locator("#playlist-list .list-row")).toHaveCount(2);
      await expect(page.locator("#playlist-list .playlist-filter-schedule-divider")).toHaveCount(2);
      await expect(page.locator("#playlist-list .playlist-filter-schedule-divider").first())
        .toContainText("Scheduled for");
      await expect(page.locator("#playlist-list .tanda-row.expanded")).toHaveCount(0);
      await page.waitForTimeout(100);
      await expect(page.locator("#playlist-duplicate-focus-status")).toBeVisible();
      await page.locator("#playlist-duplicate-focus-clear").click();
      await expect(page.locator("#playlist-duplicate-focus-status")).toBeHidden();
      await expect(page.locator("#playlist-list .playlist-filter-schedule-divider")).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("42 - legacy imports preserve multiple sources and reimport safely", async () => {
    const launched = await launchSeededApp("empty");
    const { page, tempRoot } = launched;
    const roots = [path.join(tempRoot, "legacy-a"), path.join(tempRoot, "legacy-b")];
    const fixtureTracks = createRescanFixtureTracks().slice(0, 3);
    try {
      for (const [rootIndex, musicRoot] of roots.entries()) {
        fixtureTracks.forEach((track, trackIndex) => writeTaggedFlac(
          path.join(musicRoot, track.fileName),
          {
            title: `${track.title} source ${rootIndex + 1}`,
            artist: track.artist,
            album: `Legacy source ${rootIndex + 1}`,
            year: track.year,
            genre: track.genre,
            notes: "multi-source import",
            seconds: 0.7 + trackIndex * 0.1,
            frequency: 300 + rootIndex * 100 + trackIndex * 20,
          },
        ));
        writeLegacyRescanFixture(musicRoot, fixtureTracks, [{
          name: "Overlapping Legacy Tanda",
          style: "Tango",
          tracks: fixtureTracks.map((track) => track.fileName),
        }]);
        await addMusicRootViaSettings(page, musicRoot);
      }
      expect(await runMusicScan(page)).toMatchObject({ scanned: 6, added: 6 });
      await expect.poll(async () => (await getTracksViaApi(page)).length).toBe(6);

      for (const source of roots) {
        const result = await page.evaluate(async (rootPath) =>
          await window.tanda?.importLegacy(rootPath), source);
        expect(result?.tandasImported).toBe(1);
      }
      let imported = (await getTandasViaApi(page))
        .filter((tanda) => tanda.name === "Overlapping Legacy Tanda");
      expect(imported).toHaveLength(2);
      expect(new Set(imported.map((tanda) => tanda.legacy_source_path))).toEqual(
        new Set(roots.map((root) => fs.realpathSync.native(root))),
      );

      await page.evaluate(async (rootPath) => await window.tanda?.importLegacy(rootPath), roots[0]);
      imported = (await getTandasViaApi(page))
        .filter((tanda) => tanda.name === "Overlapping Legacy Tanda");
      expect(imported).toHaveLength(2);
      expect(new Set(imported.map((tanda) => tanda.legacy_source_id)).size).toBe(2);

      // Maintenance locks playback/mode changes as soon as confirmation opens,
      // then releases the controls even when the user cancels.
      await openSettings(page);
      await page.locator('button[data-tab="library"]').click();
      await expandLibraryWorkflowStep(page, "legacy-import");
      await page.locator("#legacy-import-button").click();
      await expect(page.locator("#mode-select")).toBeDisabled();
      const previousMode = await page.locator("#mode-select").inputValue();
      await page.locator("#mode-select").evaluate((element: HTMLSelectElement) => {
        element.value = "live";
        element.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await expect(page.locator("#mode-select")).toHaveValue(previousMode);
      expect(await page.evaluate(() => localStorage.getItem("tanda-mode"))).toBe(previousMode);
      await page.locator(".confirm-modal:not(.hidden) .confirm-cancel").click();
      await expect(page.locator("#mode-select")).toBeEnabled();
      await expect(page.locator("#legacy-import-button")).toBeEnabled();

      await importLegacyTandasViaSettings(page);
      await expect(page.locator("#legacy-import-button")).toBeEnabled();
      await expect(page.locator("#legacy-import-button + .library-maintenance-progress")).toContainText("100%");

      const configuredRoots = await getRootsViaApi(page);
      const removedRoot = configuredRoots.find(root => root.path === roots[0]);
      expect(removedRoot).toBeTruthy();
      await page.evaluate(async id => { await window.tanda?.removeRoot(id); }, removedRoot!.id);
      await addMusicRootViaSettings(page, roots[0]);
      await importLegacyTandasViaSettings(page);
      await expect(page.locator("#legacy-import-button")).toBeEnabled();
      await expect(page.locator("#legacy-import-button + .library-maintenance-progress")).toContainText("100%");
      expect((await getTandasViaApi(page)).filter(tanda => tanda.name === "Overlapping Legacy Tanda")).toHaveLength(2);
    } finally {
      await launched.close();
    }
  });

  test("43 - settings header remains reachable after deep workflow scrolling", async () => {
    const launched = await launchSeededApp("empty");
    const { page } = launched;
    try {
      await openSettings(page);
      await page.locator('.settings-tabs button[data-tab="library"]').click();
      await page.locator(".settings-content").evaluate((content) => {
        content.scrollTop = content.scrollHeight;
      });
      await page.locator("#settings-panel .settings-section").last().evaluate((section) => {
        section.scrollIntoView({ block: "start" });
      });

      const panelBox = await page.locator("#settings-panel").boundingBox();
      const closeBox = await page.locator("#close-settings").boundingBox();
      expect(panelBox?.y).toBeGreaterThanOrEqual(0);
      expect(closeBox?.y).toBeGreaterThanOrEqual(panelBox?.y ?? 0);
      await expect(page.locator("#close-settings")).toBeInViewport();
      await closeSettings(page);
    } finally {
      await launched.close();
    }
  });

  test("44 - Complete preserves manual tracks and cycles generated combinations", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.evaluate(() => window.tanda!.setLibrarySetting("track-energy-enabled", true));
      await page.evaluate(() => localStorage.setItem("tanda-playlist-items", JSON.stringify({
        version: 2,
        items: [{
          kind: "tanda",
          id: "playlist-local-canaro",
          snapshot: {
            id: "playlist-local-canaro",
            unsaved: true,
            autoGenerated: true,
            name: "Unsaved playlist Canaro",
            styles: ["Tango"],
            rating: 0,
            trackSlots: ["t16"],
            totalDurationMs: 180000,
          },
        }],
        cortinaAssignments: [],
      })));
      await page.reload();
      await page.waitForSelector("#search-input");
      const restoredGeneratedTanda = playlistTandaRow(page, "Unsaved playlist Canaro");
      await expect(restoredGeneratedTanda).toBeVisible();
      await expect(restoredGeneratedTanda.locator(".playlist-auto-generated-indicator"))
        .toBeVisible();
      await expect(restoredGeneratedTanda.locator(".playlist-energy-bar")).toBeVisible();
      await expect(restoredGeneratedTanda.locator(".playlist-unsaved-indicator"))
        .toHaveCount(0);
      const [viewportBox, rowBox, indicatorBox, styleBadgeBox, energyBox] = await Promise.all([
        page.locator(".playlist-scroll-viewport").boundingBox(),
        restoredGeneratedTanda.boundingBox(),
        restoredGeneratedTanda.locator(".playlist-auto-generated-indicator").boundingBox(),
        restoredGeneratedTanda.locator(".tanda-style-badge").boundingBox(),
        restoredGeneratedTanda.locator(".playlist-energy-bar").boundingBox(),
      ]);
      expect(viewportBox).toBeTruthy();
      expect(rowBox).toBeTruthy();
      expect(indicatorBox).toBeTruthy();
      expect(styleBadgeBox).toBeTruthy();
      expect(energyBox).toBeTruthy();
      expect(indicatorBox!.x - viewportBox!.x).toBeGreaterThanOrEqual(5.5);
      expect(indicatorBox!.x - viewportBox!.x).toBeLessThanOrEqual(6.5);
      expect(indicatorBox!.x + indicatorBox!.width).toBeLessThan(styleBadgeBox!.x);
      expect(energyBox!.x + energyBox!.width)
        .toBeLessThanOrEqual(rowBox!.x + rowBox!.width);
      await page.evaluate(() => {
        Object.defineProperty(navigator.mediaDevices, "enumerateDevices", {
          configurable: true,
          value: async () => [
            { kind: "audiooutput", deviceId: "main-e2e", groupId: "main", label: "Main E2E" },
            { kind: "audiooutput", deviceId: "headphone-e2e", groupId: "headphone", label: "Headphone E2E" },
          ],
        });
        navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
      });
      await expect(page.locator("body")).not.toHaveClass(/no-headphones/);
      await installDeterministicMediaStub(page);
      await page.evaluate(() => {
        Object.defineProperty(HTMLMediaElement.prototype, "setSinkId", {
          configurable: true,
          value: async () => {},
        });
      });
      await addTrackToTandaDesigner(page, "Canaro Milonga Uno");
      const card = page.locator("#tanda-list .tanda-card.selected");
      await expect(card.locator(".tanda-style-options button", { hasText: "Milonga" }))
        .toHaveClass(/active/);
      const previewRow = card.locator('.tanda-track-row[data-track-id="t13"]');
      const headphonePreview = previewRow.locator(".headphone-button");
      await expect(headphonePreview).toBeVisible();
      await previewRow.locator('button[data-action="tanda-track-menu"]').click();
      await expect(headphonePreview).toBeVisible();
      await expect(previewRow.locator('button[data-action="tanda-up"]')).toBeVisible();
      await expect(previewRow.locator('button[data-action="tanda-down"]')).toBeVisible();
      await card.locator("input.tanda-name").click();
      await headphonePreview.click();
      await expect(headphonePreview).toHaveClass(/active/);
      await headphonePreview.click();
      await expect(headphonePreview).not.toHaveClass(/active/);
      await card.locator(".tanda-style-options button", { hasText: "Any" }).click();
      await expect(card.locator(".tanda-style-options button", { hasText: "Any" }))
        .toHaveClass(/active/);
      const button = page.locator("#generate-tanda");
      await expect(button).toHaveText("Complete Tanda");
      const addTandaBox = await page.locator("#add-tanda").boundingBox();
      const completeBox = await button.boundingBox();
      expect(addTandaBox).toBeTruthy();
      expect(completeBox).toBeTruthy();
      expect(completeBox!.x - (addTandaBox!.x + addTandaBox!.width))
        .toBeGreaterThanOrEqual(6);
      await expect(card.getByRole("button", { name: "Save", exact: true })).toBeVisible();
      await expect(card.getByRole("button", { name: "Delete", exact: true })).toBeVisible();

      await button.click();
      await expect(card.locator(".tanda-track-row")).toHaveCount(3);
      await expect(card).toContainText("Canaro Milonga Uno");
      await expect(card.locator(".tanda-track-row")).toContainText([
        "Canaro Milonga Uno",
        "Canaro",
        "Canaro",
      ]);
      const firstCombination = (await card.locator(".tanda-track-row").allTextContents())
        .filter((text) => !text.includes("Canaro Milonga Uno"))
        .map((text) => text.trim())
        .sort();
      expect(firstCombination).toHaveLength(2);

      await button.click();
      await expect(card).toContainText("Canaro Milonga Uno");
      const secondCombination = (await card.locator(".tanda-track-row").allTextContents())
        .filter((text) => !text.includes("Canaro Milonga Uno"))
        .map((text) => text.trim())
        .sort();
      expect(secondCombination).toHaveLength(2);
      expect(secondCombination).not.toEqual(firstCombination);
      await expect(button).toHaveText("Complete Tanda");

      await card.locator('button[data-action="tanda-clip"]').click();
      await page.locator('button[data-tab="clip-tandas"]').click();
      await selectClipboardCollection(page, "general");
      const clipboardTanda = page.locator("#clip-tandas .tanda-row", {
        hasText: "Canaro Milonga Uno",
      }).first();
      await expect(clipboardTanda.locator(".playlist-unsaved-indicator")).toBeVisible();
      await expect(clipboardTanda.locator(".playlist-unsaved-indicator"))
        .toHaveAttribute("aria-label", /Unsaved tanda/);
      const clipboardBox = await clipboardTanda.boundingBox();
      const unsavedBox = await clipboardTanda.locator(".playlist-unsaved-indicator").boundingBox();
      expect(clipboardBox).toBeTruthy();
      expect(unsavedBox).toBeTruthy();
      expect(unsavedBox!.x).toBeGreaterThanOrEqual(clipboardBox!.x);
      await expect(clipboardTanda.locator(".tanda-style-badge"))
        .toHaveCSS("transform", "matrix(1, 0, 0, 1, 8, 0)");

      await page.locator("#close-app").click();
      const closeWarning = page.locator(".confirm-modal:not(.hidden)");
      await expect(closeWarning).toContainText("1 unsaved tanda(s) in the clipboard");
      await expect(closeWarning).toContainText("Unsaved tandas in the playlist will be retained");
      await closeWarning.locator(".confirm-cancel").click();
      await expect(closeWarning).toBeHidden();
    } finally {
      await launched.close();
    }
  });

  test("45 - Complete reports when no similar completion exists", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.evaluate(() => localStorage.setItem("tanda-default-size", "10"));
      await addTrackToTandaDesigner(page, "Canaro Milonga Uno");
      await expect(page.locator("#generate-tanda")).toHaveText("Complete Tanda");
      await page.locator("#generate-tanda").click();
      await expect(page.locator("#alert-banner")).toContainText("No similar tracks found.");
      await expect(page.locator("#tanda-list .tanda-card.selected")).toContainText(
        "Canaro Milonga Uno",
      );
    } finally {
      await launched.close();
    }
  });

  test("46 - Generate from a saved tanda creates a new draft without changing the saved tanda", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Canaro Tango Pack");
      await clickRowAction(searchTandaRow(page, "Canaro Tango Pack"), "tanda-edit");
      const savedBefore = (await getTandasViaApi(page)).find(
        (tanda) => tanda.name === "Canaro Tango Pack",
      );
      expect(savedBefore).toBeTruthy();
      await expect(page.locator("#generate-tanda")).toHaveText("Generate Tanda");
      await page.locator("#generate-tanda").click();

      await expect(page.locator("#tanda-list .tanda-card")).toHaveCount(2);
      const savedAfter = (await getTandasViaApi(page)).find(
        (tanda) => tanda.name === "Canaro Tango Pack",
      );
      expect(savedAfter?.id).toBe(savedBefore?.id);
      expect(savedAfter?.track_slots).toEqual(savedBefore?.track_slots);
    } finally {
      await launched.close();
    }
  });

  test("47 - closing a newly added completed tanda stays in Designer with one empty template", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Tango Trio");
      await clickRowAction(searchTandaRow(page, "Tango Trio"), "tanda-edit");
      await page.locator("#add-tanda").click();
      await addTrackToTandaDesigner(page, "Canaro Milonga Uno");
      await page.locator("#generate-tanda").click();
      const completed = page.locator("#tanda-list .tanda-card.selected");
      await expect(completed.locator('.tanda-track-row[data-track-id]')).toHaveCount(3);
      await completed.locator('button[data-action="tanda-done"]').click();

      await expect(page.locator('button[data-tab="tanda-designer-tab"]')).toHaveClass(/active/);
      const selected = page.locator("#tanda-list .tanda-card.selected");
      await expect(selected.locator('.tanda-track-row[data-track-id]')).toHaveCount(0);
      await expect.poll(async () => page.locator("#tanda-list .tanda-card").evaluateAll((cards) =>
        cards.filter((card) => !card.querySelector('.tanda-track-row[data-track-id]')).length,
      )).toBe(1);

      await page.locator("#add-tanda").click();
      await expect.poll(async () => page.locator("#tanda-list .tanda-card").evaluateAll((cards) =>
        cards.filter((card) => !card.querySelector('.tanda-track-row[data-track-id]')).length,
      )).toBe(1);
    } finally {
      await launched.close();
    }
  });

  test("48 - completion compacts a retained fourth-slot anchor before refilling", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await addTrackToTandaDesigner(page, "Canaro Milonga Uno");
      await page.locator("#generate-tanda").click();
      let card = page.locator("#tanda-list .tanda-card.selected");
      await expect(card.locator('.tanda-track-row[data-track-id]')).toHaveCount(3);

      await addTrackToTandaDesigner(page, "Milonga de Prueba");
      card = page.locator("#tanda-list .tanda-card.selected");
      await expect(card.locator('.tanda-track-row[data-track-id]')).toHaveCount(4);
      await clickEditorTrackAction(card, 0, "tanda-remove");
      await clickEditorTrackAction(card, 1, "tanda-remove");
      await clickEditorTrackAction(card, 2, "tanda-remove");
      await expect(card).toContainText("Milonga de Prueba");
      await expect(card.locator('.tanda-track-row[data-track-id]')).toHaveCount(1);

      await page.locator("#generate-tanda").click();
      card = page.locator("#tanda-list .tanda-card.selected");
      await expect(card).toContainText("Milonga de Prueba");
      await expect(card.locator('.tanda-track-row[data-track-id]')).toHaveCount(3);
      await expect(card.locator(".tanda-track-row.placeholder")).toHaveCount(0);
    } finally {
      await launched.close();
    }
  });

  test("49a - disabled energy feature hides every display and editor surface", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      await page.evaluate(() => {
        localStorage.setItem("tanda-playlist-items", JSON.stringify({
          version: 2,
          items: [{ kind: "track", id: "t1" }, { kind: "tanda", id: "td1" }],
          cortinaAssignments: [],
        }));
      });
      await page.reload();
      await page.waitForSelector("#search-input");
      await expect(page.locator("#energy-enabled")).not.toBeChecked();

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Alberto Gomez Tango Uno");
      const searchTrack = searchTrackRow(page, "Alberto Gomez Tango Uno");
      await expect(searchTrack.locator(".playlist-energy-bar")).toHaveCount(0);
      await clickRowAction(searchTrack, "add-clip");

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Alberto Gomez Tango Uno");
      const searchTanda = searchTandaRow(page, "Tango Trio");
      await expect(searchTanda.locator(".playlist-energy-bar")).toHaveCount(0);
      await clickRowAction(searchTanda, "tanda-edit");
      await expect(page.locator("#tanda-list .tanda-card.selected .playlist-energy-bar")).toHaveCount(0);
      await clickRowAction(searchTanda, "add-clip-tanda");

      await selectClipboardCollection(page, "general");
      await expect(page.locator("#clip-tracks .playlist-energy-bar, #clip-tandas .playlist-energy-bar"))
        .toHaveCount(0);
      await ensurePlaylistTab(page);
      await expect(page.locator("#playlist-list .playlist-energy-bar")).toHaveCount(0);
      await page.locator("#playlist-stats").click();
      await expect(page.locator("#playlist-stats-tempo-timeline .energy-timeline-strip")).toHaveCount(0);
      await page.locator("#playlist-stats-close").click();

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Busqueda Artistica");
      await clickRowAction(searchTrackRow(page, "Busqueda Artistica"), "edit-track");
      await expect(page.locator("#track-editor-energy")).toBeHidden();
    } finally {
      await launched.close();
    }
  });

  test("49b - enabled energy feature renders every surface and supports editor search", async () => {
    const launched = await launchSeededApp("full", (seed) => {
      const higherTrack = seed.tracks.find((track) => track.id === "t5")!;
      higherTrack.artist = "Alberto Gomez";
      higherTrack.artist_summary = "Alberto Gomez";
    });
    const { page } = launched;
    try {
      await page.evaluate(async () => {
        await window.tanda!.setLibrarySetting("track-energy-enabled", true);
        localStorage.setItem("tanda-playlist-items", JSON.stringify({
          version: 2,
          items: [{ kind: "track", id: "t1" }, { kind: "tanda", id: "td1" }],
          cortinaAssignments: [],
        }));
      });
      await page.reload();
      await page.waitForSelector("#search-input");
      await expect(page.locator("#energy-enabled")).toBeChecked();
      await expect(page.locator(".analysis-engine #style-analyse")).toHaveCount(1);
      await expect(page.locator(".analysis-feature-panel #style-analyse")).toHaveCount(0);
      await expect(page.locator(".energy-colour-key")).toHaveCount(1);
      await expect(page.locator(".energy-colour-key")).toContainText("Lower");
      await expect(page.locator(".energy-colour-key")).toContainText("Higher");

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Alberto Gomez Tango Uno");
      const searchTrack = searchTrackRow(page, "Alberto Gomez Tango Uno");
      await expect(searchTrack).toBeVisible();
      await expectNonGreyEnergy(searchTrack, 2);
      await clickRowAction(searchTrack, "add-clip");

      await page.locator('button[data-tab="search-tandas"]').click();
      await runSearch(page, "Alberto Gomez Tango Uno");
      const searchTanda = searchTandaRow(page, "Tango Trio");
      await expect(searchTanda).toBeVisible();
      await expectNonGreyEnergy(searchTanda, 6);
      await clickRowAction(searchTanda, "tanda-edit");
      const designerEnergyBars = page.locator(
        "#tanda-list .tanda-card.selected .tanda-track-row[data-track-id] > .playlist-energy-bar",
      );
      await expect(designerEnergyBars).toHaveCount(3);
      expect(await designerEnergyBars.evaluateAll((bars) => bars.every((bar) =>
        Array.from(bar.querySelectorAll<HTMLElement>(".playlist-energy-segment")).every((segment) =>
          getComputedStyle(segment).backgroundColor !== "rgb(119, 119, 119)"
        ),
      ))).toBe(true);
      await clickRowAction(searchTanda, "add-clip-tanda");

      await selectClipboardCollection(page, "general");
      await page.locator('button[data-tab="clip-tracks"]').click();
      await expectNonGreyEnergy(clipboardTrackRow(page, "Alberto Gomez Tango Uno"), 2);
      await page.locator('button[data-tab="clip-tandas"]').click();
      await expectNonGreyEnergy(clipboardTandaRow(page, "Tango Trio"), 6);

      await ensurePlaylistTab(page);
      await expectNonGreyEnergy(playlistTrackRow(page, "Alberto Gomez Tango Uno"), 2);
      await expectNonGreyEnergy(playlistTandaRow(page, "Tango Trio"), 6);
      await page.locator("#playlist-stats").click();
      const energyRects = page.locator("#playlist-stats-tempo-timeline .energy-timeline-strip rect");
      await expect(energyRects).toHaveCount(8);
      const lowestTempoLabel = page.locator(
        "#playlist-stats-tempo-timeline .tempo-timeline-tick-label",
      ).first();
      const kineticLabel = page.locator(
        "#playlist-stats-tempo-timeline .energy-timeline-label",
      ).first();
      const [tempoBounds, kineticBounds] = await Promise.all([
        lowestTempoLabel.boundingBox(),
        kineticLabel.boundingBox(),
      ]);
      expect(tempoBounds).not.toBeNull();
      expect(kineticBounds).not.toBeNull();
      expect(tempoBounds!.y + tempoBounds!.height).toBeLessThanOrEqual(kineticBounds!.y);
      expect(await energyRects.evaluateAll((items) => items.every((item) =>
        getComputedStyle(item).fill !== "rgb(119, 119, 119)"
        && !(item.getAttribute("aria-label") ?? "").includes("unavailable"),
      ))).toBe(true);
      await page.locator("#playlist-stats-close").click();

      await page.locator('button[data-tab="search-tracks"]').click();
      await runSearch(page, "Busqueda Artistica");
      await clickRowAction(searchTrackRow(page, "Busqueda Artistica"), "edit-track");
      const energyPanel = page.locator("#track-editor-energy");
      await expect(energyPanel).toBeVisible();
      await expect(energyPanel.locator(".track-editor-energy-heading")).toHaveText("Search Similar");
      const sliderTops = await energyPanel.locator(".track-editor-energy-slider")
        .evaluateAll((sliders) => sliders.map((slider) => slider.getBoundingClientRect().top));
      expect(Math.abs(sliderTops[0]! - sliderTops[1]!)).toBeLessThan(2);
      await expect(energyPanel.locator(".track-editor-energy-slider")).toHaveCount(2);
      await expect(energyPanel.locator("#track-editor-energy-search")).toHaveText("S");
      expect(await energyPanel.locator(".track-editor-energy-slider").evaluateAll((sliders) =>
        sliders.every((slider) => getComputedStyle(slider).getPropertyValue("--energy-colour").trim() !== ""),
      )).toBe(true);
      const editorLayout = await page.locator("#track-editor .modal-card").evaluate((card) => {
        const bpm = document.querySelector<HTMLInputElement>("#track-editor-bpm")!;
        const derived = document.querySelector<HTMLElement>("#track-editor-derived-section")!;
        const box = card.getBoundingClientRect();
        return {
          bottom: box.bottom,
          viewportHeight: window.innerHeight,
          bpmWidth: bpm.getBoundingClientRect().width,
          bpmTop: bpm.getBoundingClientRect().top,
          derivedTop: derived.getBoundingClientRect().top,
          derivedHidden: derived.hidden,
        };
      });
      expect(editorLayout.bottom).toBeLessThanOrEqual(editorLayout.viewportHeight);
      expect(editorLayout.bpmWidth).toBeLessThanOrEqual(100);
      if (!editorLayout.derivedHidden) {
        expect(Math.abs(editorLayout.bpmTop - editorLayout.derivedTop)).toBeLessThan(12);
      }
      await page.locator('button[data-track-editor-search-field="vocal"]').click();
      await page.locator('button[data-track-editor-search-field="year"]').click();
      await page.locator('button[data-track-editor-search-field="bpm"]').click();
      await expect(page.locator("#search-input")).toHaveValue(/instrumental:false/);
      await expect(page.locator("#search-input")).toHaveValue(/1941/);
      await expect(page.locator("#search-input")).toHaveValue(/bpm:64/);
      await page.locator("#track-editor-bpm").fill("70");
      await page.locator('button[data-track-editor-search-field="bpm"]').click();
      await expect(page.locator("#search-input")).toHaveValue(/bpm:70/);
      await expect(page.locator("#search-input")).not.toHaveValue(/bpm:64/);
      await expect(page.locator("#track-editor")).toHaveClass(/open/);
      const resultsBeforeFirstReset = await page.locator("#search-tracks .track-primary-label").allTextContents();
      await page.locator("#track-editor-reset").click();
      await expect(page.locator("#search-input")).toHaveValue("");
      await expect(page.locator("#track-editor-bpm")).toHaveValue("64");
      expect(await page.locator("#search-tracks .track-primary-label").allTextContents())
        .toEqual(resultsBeforeFirstReset);
      const kineticSlider = energyPanel.locator("#track-editor-energy-kinetic");
      await kineticSlider.fill("55");
      expect(await kineticSlider.evaluate((slider) =>
        Number.parseFloat(getComputedStyle(slider).getPropertyValue("--energy-position")),
      )).toBeCloseTo(55);
      await energyPanel.locator("#track-editor-energy-search").click();
      await expect(page.locator("#track-editor")).toHaveClass(/open/);
      await expect(page.locator("#search-tracks")).toHaveAttribute("data-state", "idle");
      await page.locator('button[data-track-editor-search-field="bpm"]').click();
      await expect(page.locator("#search-tracks")).toHaveAttribute("data-state", "idle");
      const energyWithBpmResults = await page.locator("#search-tracks .track-primary-label").allTextContents();
      expect(energyWithBpmResults.length).toBeGreaterThan(0);
      await energyPanel.locator("#track-editor-energy-search").click();
      await expect(page.locator("#search-tracks")).toHaveAttribute("data-state", "idle");
      expect(await page.locator("#search-tracks .track-primary-label").allTextContents())
        .toEqual(energyWithBpmResults);
      const directOrder = await page.evaluate(async () => (await window.tanda!.searchTracks({
        query: "",
        styles: [],
        kineticEnergyMin: 61,
        kineticEnergyMax: 73,
        expressiveEnergyMin: 82,
        expressiveEnergyMax: 94,
        kineticEnergyTarget: 67,
        expressiveEnergyTarget: 88,
      })).map((track) => `${track.title}:${track.kinetic_energy_score}`));
      expect(directOrder[0]).toBe("Busqueda Artistica:67");
      const energyOnlyOrder = await page.evaluate(async () => (await window.tanda!.searchTracks({
        query: "",
        styles: [],
        kineticEnergyMin: 40,
        kineticEnergyMax: 100,
        expressiveEnergyMin: 60,
        expressiveEnergyMax: 100,
        kineticEnergyTarget: 76,
        expressiveEnergyTarget: 84,
        sortBy: "title",
        sortDir: "asc",
      })).map((track) => track.id));
      expect(energyOnlyOrder[0]).toBe("t18");

      const resultsBeforeSecondReset = await page.locator("#search-tracks .track-primary-label").allTextContents();
      await page.locator("#track-editor-reset").click();
      await expect(page.locator("#search-input")).toHaveValue("");
      await expect(kineticSlider).toHaveValue("67");
      expect(await page.locator("#search-tracks .track-primary-label").allTextContents())
        .toEqual(resultsBeforeSecondReset);

      await kineticSlider.fill("68");
      await page.locator("#track-editor-close").click();
      const discardModal = page.locator(".confirm-modal:not(.hidden)");
      await expect(discardModal).toContainText("Discard unsaved track edits?");
      await discardModal.locator(".confirm-cancel").click();
      await expect(page.locator("#track-editor")).toHaveClass(/open/);
      await page.locator("#track-editor-save").click();
      await expect.poll(async () => page.evaluate(async () =>
        (await window.tanda!.getTracksByIds(["t5"]))[0]?.kinetic_energy_score,
      )).toBe(68);

      await runSearch(page, "Busqueda Artistica");
      await clickRowAction(searchTrackRow(page, "Busqueda Artistica"), "edit-track");
      await page.locator('button[data-track-editor-search-field="vocal"]').click();
      await expect(page.locator("#search-input")).not.toHaveValue("");
      const visibleResults = await page.locator("#search-tracks .track-primary-label").allTextContents();
      await page.locator("#track-editor-close").click();
      await expect(page.locator("#track-editor")).not.toHaveClass(/open/);
      await expect(page.locator("#search-input")).toHaveValue("");
      expect(await page.locator("#search-tracks .track-primary-label").allTextContents()).toEqual(visibleResults);
    } finally {
      await launched.close();
    }
  });

  test("50 - tanda results correspond to matching constituent tracks for every structured search", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      const results = await page.evaluate(async () => {
        const searches = [
          { name: "artist", params: { query: 'artist: "Alberto Gomez"', styles: [] } },
          { name: "instrumental", params: { query: "instrumental:true", styles: [] } },
          { name: "sung", params: { query: "instrumental:false", styles: [] } },
          { name: "album", params: { query: 'album: "Tango Seeds"', styles: [] } },
          { name: "year", params: { query: "1938", styles: [] } },
          { name: "bpm", params: { query: "66", styles: [] } },
          { name: "style", params: { query: "", styles: ["Tango"] } },
          {
            name: "energy",
            params: {
              query: "",
              styles: [],
              kineticEnergyMin: 10,
              kineticEnergyMax: 35,
              expressiveEnergyMin: 15,
              expressiveEnergyMax: 60,
            },
          },
        ];
        const reports = [];
        for (const search of searches) {
          const tracks = await window.tanda!.searchTracks({ ...search.params, limit: 500 });
          const tandas = await window.tanda!.searchTandas({ ...search.params, size: null });
          const details = await window.tanda!.getTandasByIds(tandas.map((tanda) => tanda.id));
          const trackIds = new Set(tracks.map((track) => track.id));
          const unrelated = details
            .filter((tanda) => !tanda.tracks.some((track) => trackIds.has(track.id)))
            .map((tanda) => tanda.name);
          reports.push({
            name: search.name,
            trackCount: tracks.length,
            tandaCount: tandas.length,
            unrelated,
          });
        }
        return reports;
      });
      expect(results.filter((result) => result.trackCount === 0)).toEqual([]);
      expect(results.filter((result) => result.tandaCount === 0)).toEqual([]);
      expect(results.flatMap((result) => result.unrelated.map((name) => `${result.name}:${name}`)))
        .toEqual([]);
    } finally {
      await launched.close();
    }
  });

  test("50b - tanda search unions own metadata matches with matching-track membership", async () => {
    const launched = await launchSeededApp("full");
    const { page } = launched;
    try {
      const result = await page.evaluate(async () => {
        await window.tanda!.saveTanda({
          id: "metadata-only-tanda",
          name: "Busqueda Artistica",
          styles: ["Milonga"],
          rating: 5,
          instrumental: true,
          total_duration_ms: 0,
          track_slots: ["t3", "t6", "t7"],
        });
        const tracks = await window.tanda!.searchTracks({
          query: "Busqueda Artistica",
          styles: [],
          limit: 500,
        });
        const tandas = await window.tanda!.searchTandas({
          query: "Busqueda Artistica",
          styles: [],
          size: null,
        });
        return {
          trackIds: tracks.map((track) => track.id),
          tandaIds: tandas.map((tanda) => tanda.id),
        };
      });
      expect(result.trackIds).toContain("t5");
      expect(result.tandaIds).toContain("td1");
      expect(result.tandaIds).toContain("metadata-only-tanda");
    } finally {
      await launched.close();
    }
  });
});
