# Tanda Forge code map

Use the row matching the reported behavior, then search the listed files for the
relevant identifier. Paths are relative to `app/src/renderer/` unless stated.

Startup order is in `controllers/renderer-startup.ts`. Controller assembly
is split between `startup-library.ts`, `settings/startup-settings.ts`,
`startup-interactions.ts` and `startup-shell.ts`. Workspace loading and view
restoration are in `startup-hydration.ts`.
Diagnostics data loads when Settings opens through
`controllers/settings/diagnostics-hydration.ts`.
The orchestra registry controller owns its draft, alias index and persistence.
Search debounce timers and stale-response revisions belong to
`controllers/search-request-lifecycle.ts`.
Library setup owns panel mounting and step expansion in
`controllers/library-setup-controller.ts`.
Mode, tabs, filter text and track search results read directly from
`app/src/renderer/state/renderer-ui-store.ts` through the renderer wiring.
`commitClipboardCollections` persists collection replacements and refreshes
both clipboard views. `resetPlaylistForLibraryChange` coordinates playlist,
playback, cortina and storage resets for data-location changes and system imports.
Interactive waveform file access and render deduplication live in
`app/src/main/library/waveform-cache.ts`.

For playlist slot insertion or replacement, start with
`controllers/playlist-track-edits.ts` or `controllers/playlist-tanda-edits.ts`.
Playlist filter and clear controls are in `playlist-interactions-controller.ts`.

For extracted features, start in the controller. The factories in
`renderer.ts` wire dependencies. Getters expose current cross-feature state
and let a controller refer to actions wired later in the module.

For track editor save or stale results after a save, start at the
`trackEditorSaveBtn` click handler in `controllers/track-editor-actions.ts` and
`updateTrackCaches` in `renderer.ts`.
Save stays disabled through the dependent view refreshes. The focused regression
is `29 - track editor style search` in `tests/e2e/workflows.e2e.ts`.

| Area | Purpose and primary code | State / IPC / constraints | Focused tests |
| --- | --- | --- | --- |
| Tanda candidate selection | Saved-tanda scoring and generated candidates for playlist autofill and designer Generate/Complete in `controllers/tanda-candidate-selector.ts` | Renderer supplies slot rules, style filters, track caching and draft registration | `playlist-auto-generation.test.ts`, `tanda-designer-generation.test.ts` |
| Modal dragging | Header drag and position reset for the track editor and cortina picker in `modules/modal-drag.ts` | Renderer supplies live mode policy | `modal-drag.test.ts` |
| Renderer composition | Startup sequence/listeners: `controllers/renderer-startup.ts`; cross-feature wiring: `renderer.ts`; DOM bindings: `modules/renderer-elements.ts`; lifecycle: `controllers/app-runtime-controller.ts` | Preload contract in `app/src/preload/preload.ts`; keep initialization order | controller tests; renderer type check; affected E2E workflow |
| Application instance lifecycle | Same-host ownership and primary-window activation: `app/src/main/single-instance.ts`; shared data-root ownership: `app/src/main/data-root-lock.ts`; main-process startup: `app/src/main/main.ts` | Acquire both the Electron lock and the data-root lock before database initialization so only one process or computer owns persistent state | `single-instance.test.ts`, `data-root-lock.test.ts`; main-process type check |
| Search and filters | Query/tab coordination: `controllers/search-controller.ts`, `modules/search-view.ts`; rows: `controllers/track-results-view.ts`, `controllers/tanda-results-view.ts`; main search: `app/src/main/library/search.ts` | Renderer UI store and exact-tanda state | `search-controller.test.ts`, `library-search.test.ts`, `search-index.test.ts` |
| Playlist | `controllers/playlist-interactions-controller.ts`, `playlist-view-controller.ts`, `playlist-runtime-controller.ts`; sequencing: `playlist-playback-sequence.ts`; schedules: `playlist-timeline-controller.ts`; files/storage: `playlist-persistence-controller.ts`; duplicate focus: `playlist-duplicate-navigation.ts` | Persisted format: `app/src/shared/playlist-storage.ts`; live locks and timing are safety-critical | playlist controller/view/flow/storage tests; `tests/e2e/workflows.e2e.ts` |
| Playlist patterns | `controllers/settings/playlist-patterns-controller.ts`; SQLite settings store: `app/src/main/library/settings-store.ts`; Clear dialog: `modules/clear-dialogs.ts`; rule syntax and matching: `app/src/shared/playlist-sequence.ts` | Available pattern definitions persist in SQLite; the active choice remains browser-local. Existing Settings controls apply sequence, cortina set and default tanda size | `library-settings-store.test.ts`, `playlist-sequence.test.ts`; playlist pattern migration/restart and Clear workflows in `tests/e2e/workflows.e2e.ts` |
| Tanda designer | Generate/Complete: `controllers/tanda-designer-generation.ts`; editor rendering: `controllers/tanda-designer-view.ts`; rows: `modules/tanda-track-view.ts`; editor host and draft finalization: `modules/tanda-draft-ownership.ts`; save/delete and action dispatch: `controllers/tanda-edit-actions.ts`; shared row menus: `controllers/renderer-row-menus.ts` | Playlist-hosted drafts and saved masters must retain IDs | `tanda-designer-generation.test.ts`, `tanda-draft-ownership.test.ts`, designer/completion tests, workflow E2E |
| Tanda presentation | Summaries, artist sorting and expanded track details: `modules/tanda-presentation.ts` | Reads the current track cache and effective durations through callbacks | tanda utility tests and search, clipboard and playlist workflow E2E |
| Cortina picker | `controllers/cortina-picker-controller.ts`; planning: `controllers/cortina-plan-controller.ts`; sequencing: `controllers/playlist-playback-sequence.ts` | Reads cortinas through preload; selection state is controller-private; live edit locks remain renderer-owned | `cortina-picker.test.ts`, `cortina-picker-style.test.ts`; cortina workflow E2E |
| Track editor | Draft fields and tap tempo: `controllers/track-editor-draft-controller.ts`; field search rules: `modules/track-editor-view.ts`; search, save, delete and close listeners: `controllers/track-editor-actions.ts`; path lookups and dependent view refresh: `renderer.ts` | Saves via preload; preserve metadata and compressed-source hints | track-editor tests; BPM and workflow E2E |
| Clipboard | Collection policy, tabs, inclusion and drag/drop: `controllers/clipboard-collections-controller.ts`; SQLite settings store: `app/src/main/library/settings-store.ts`; row actions and collection form events: `controllers/library-list-interactions-controller.ts`; content rendering and smart collection selection: `controllers/clipboard-content-controller.ts`, `modules/clipboard-view.ts`; clearing and selection fallback: `app/src/shared/clipboard-clear.ts` | SQLite owns collection definitions and contents; active/included button state remains browser-local. Renderer composes collection state with smart-collection caches | `library-settings-store.test.ts`, `clipboard-collections-controller.test.ts`, `clipboard-clear.test.ts` and controller tests; restart persistence and workflow E2E including `32 - clipboard move action` |
| Similarity | `controllers/audio-similarity-controller.ts`, `state/audio-similarity-index.ts`; main service under `app/src/main/audio-similarity/`; feature records in `docs/features/audio-similarity/` | Controller owns report/poll/audition state; use live index getters | audio-similarity controller/index/service/UI tests |
| Playback and display | Web Audio graph, gain and metering: `modules/web-audio-runtime.ts`; channel start/stop: `controllers/channel-playback-controller.ts`; routing and calibration: `controllers/audio-output-routing.ts`; device discovery: `controllers/audio-device-settings.ts`; now playing and external display: `controllers/now-playing-display-controller.ts`; compression: `controllers/playback-compression-controller.ts`; playback/display/waveform modules | Safety-critical timing, routing and playlist progression; IPC display payload | audio, now-playing, display and playlist-flow tests; playback E2E |
| Remote display | `app/src/main/remote-display.ts`, `remote-display-pairing.ts`, `remote-display-mac-discovery.ts`, `remote-display-images.ts`; pairing UI in `controllers/remote-display-pairing-controller.ts`; browser viewer in `remote-board.js`; shared desktop and browser layout and fitting in `display-text.css` and `display-text.js`; Pi installer in `docs/remote-display-guide.md` | Authenticated LAN state, code-confirmed pairing, remembered hosts and guest sessions | remote-display tests, Python kiosk tests and `tests/e2e/remote-display.network.e2e.ts` (opt-in) |
| Settings and diagnostics | `controllers/settings/settings-*-controller.ts`, `diagnostics-track-review-controller.ts`; orchestra persistence/filter/edit UI: `controllers/orchestra-registry-controller.ts` | Settings persisted through preload/local storage; use live state accessors | corresponding settings/diagnostics and orchestra registry tests |
| Maintenance controls | Library scan, analysis, cache and system transfer buttons: `initializeActions` in `controllers/settings/settings-library-controller.ts`; diagnostics buttons: `initializeDiagnosticsActions` in `controllers/settings/settings-diagnostics-controller.ts`; root relocation progress: `controllers/library-setup-controller.ts` | Startup registers these actions in boot order | `settings-library-controller.test.ts`, `settings-diagnostics-controller.test.ts` |
| Playlist import/export | Transfer buttons and storage snapshot: `initializeTransferActions` in `controllers/playlist-persistence-controller.ts` | Import requires idle playlist playback; refresh and navigation use renderer actions | `playlist-transfer-actions.test.ts`, `playlist-storage.test.ts`, playlist round-trip workflow E2E |
| Statistics and styles | `controllers/statistics-controller.ts`, `style-settings-controller.ts`; style catalog/filtering: `controllers/styles-catalog-controller.ts`; SQLite family ownership: `app/src/main/style/families-store.ts`; family rename transaction: `app/src/main/style/rename-family.ts` | SQLite owns concrete styles, ordered families, subtype membership and playlist codes; renderer local storage is migration input only | statistics, diversity, `style-family-store.test.ts`, style-family and mapping tests; restart coverage in workflow E2E |
| Library and imports | `app/src/main/library/`, `app/src/main/legacy-import.ts`, `modules/library-workflow.ts`, renderer setup: `controllers/library-setup-controller.ts`; list drops: `controllers/library-drop-controller.ts` | SQLite/filesystem operations are high risk and transactional | library, root, transfer and legacy-import tests; workflow E2E |
| BPM and analysis | `controllers/bpm-controller.ts`, `app/src/main/bpm/`, `app/src/shared/bpm.ts` | Worker and playback permission; see `docs/bpm-measurement.md` | BPM unit tests and `tests/e2e/bpm.e2e.ts` |
| Library analysis refresh | `ANALYSIS_PIPELINE_VERSION`, `shouldReuseUnchangedAnalysis`, `library:getAnalysisRefreshVersion`, `maybeShowAnalysisRefreshPopup` | The scan refreshes old per-track analysis. The startup reminder dismissal is scoped to the library DB and pipeline version | `scan-reuse-analysis.test.ts`, `tests/e2e/analysis-refresh.e2e.ts` |
| Tango Audio Engine and review | `app/src/main/style/engine.ts`, `app/src/main/style/store.ts`, `BpmService`, `listStyleReviewTrackIds`, `CLIPBOARD_STYLE_REVIEW_ID` | Optional executable is selected in System settings. The BPM scheduler owns queueing and playback permission. Confirmed styles and engine results are separate. | `tests/style-analysis.test.ts`, `tests/analysis-service.test.ts`, `tests/e2e/bpm.e2e.ts` |
| IPC and shared contracts | `app/src/main/main.ts`, `app/src/preload/preload.ts`, `app/src/shared/types.ts` | Maintain context isolation and typed public interfaces | main/preload/domain tests; both type checks |
| Packaging and FFmpeg | `.github/workflows/release.yml`, `scripts/fetch-ffmpeg.sh`, `docs/release-packaging.md` | Immutable assets/digests; platform package integrity | `fetch-ffmpeg-script.test.ts`; build/package CI |
