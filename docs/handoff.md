# Tanda Forge — current handoff

Updated 2026-12-15. Read this briefing first, then only the feature files needed
for the request. It replaces the accumulated chronological handoff; its exact
previous contents are preserved in [the handoff archive](archive/handoff-through-2026-11-26.md).
Search that archive only when historical context is needed; do not read it in full.

## Current state

- Electron/TypeScript desktop application for library preparation, tanda design,
  playlists and live Argentine tango events. Package version is 0.6.0.
- Main owns SQLite, local files, scanning, analysis, caches and diagnostics.
  Preload exposes the typed API; renderer owns UI and live sequencing/playback.
- `app/src/main/main.ts`, `app/src/preload/preload.ts` and
  `app/src/shared/types.ts` connect the processes. Renderer startup/composition
  remains in `app/src/renderer/renderer.ts`.
- Main includes multiple ordered cortinas per playlist position, compatibility
  with old single-cortina data, and the physical-end marked-last farewell fix.
- In 0.5.10, Playlist Diversity plots BPM by scheduled playlist time and links
  chart points to their tracks. Tap tempo fills the main BPM field. A marked
  last tanda uses the displayed closing cortina when only empty slots remain.
- Recent behavior includes exact-track/recording-alias Find Tandas, saved tanda
  style labels, BPM analysis with playback-safe permission, ALAC playable-WAV
  fallback, and transactional library maintenance/root operations.
- Tango Audio Engine analysis can optionally derive track style, track energy,
  or both in one scan. Track energy is default-off and exposes kinetic and
  expressive colours, similarity search, statistics lanes, and cohesion hints
  for tanda completion and playlist auto-fill. Manual energy edits remain
  authoritative; disabling the feature removes energy from app behaviour. Engine 0.53 adds
  amplitude-normalized pulse-attack diagnostics and an accented-drive route to kinetic energy;
  the existing continuous-propulsion route remains intact. Engine 0.52 remains compatible for
  style analysis and original energy scoring, so the optional energy revision is not a forced upgrade.
- `feature/remote-display-boards` integrates current main and adds authenticated
  LAN display support, desktop image mirroring and bounded device-sized JPEGs.
  The Pi Zero W setup was exercised on real hardware; see
  `docs/remote-display-guide.md` and `docs/decisions/2026-12-09-remote-display-boards.md`.
- Pi Wi-Fi selection prefers saved profiles, then joins or creates the display
  hotspot. Never replace an already-established connection to test fallback.

- CI install compatibility follow-up: tar 8 requires node-gyp 13.2. Development
  Node must be ^22.22.2, ^24.15.0 or >=26; CI uses 22.23.5. Clean installation
  under Node 22.23.5 and an uncached header download both passed locally.
  The quality job rebuilds SQLite for host Node after Electron postinstall;
  packaging jobs retain their Electron-native dependencies.

## Working constraints

- Preserve live playback, audio routing, source files and stored track/tanda IDs.
  Keep existing guards against playback during library maintenance.
- Use locale maps for UI strings: `app/src/renderer/locales/` and `i18n.ts`.
- Preserve unrelated working-tree changes. Do not commit/push without a request.
- Incremental fixes use focused tests/builds; documentation reconciliation and
  full preflight belong at a commit/push/release checkpoint (see `AGENTS.md`).
- Electron E2E works in this environment. Ordinary `npm run test:e2e` excludes
  LAN-listening integration checks; run `npm run test:e2e:network` explicitly
  when prepared to accept operating-system incoming-connection prompts.
- Do not change FFmpeg pins or perform unrelated release verification.

## Find the code for a fix

The maintained navigation table now lives in `docs/code-map.md`. Paths below are
relative to `app/src/renderer/` unless stated otherwise.
Start with the listed feature module and its unit tests. Use a narrow symbol
search in `renderer.ts` only for its wiring or remaining shared playback state.
Do not load the whole renderer, stylesheet, handoff archive or dialogue history.

| Request area | First source files | Focused tests under `tests/` |
| --- | --- | --- |
| Confirmation, save/delete choices, clear dialogs | `modules/confirmation-dialog.ts`, `choice-dialogs.ts`, `clear-dialogs.ts` | `renderer-dialogs.test.ts`, `tanda-deletion.test.ts` |
| Shell element IDs | `modules/renderer-elements.ts`, `index.html` | affected feature tests; renderer type check |
| Similarity report, metadata/relationships, audition | `controllers/audio-similarity-controller.ts` | `audio-similarity-controller.test.ts`, `audio-similarity-ui.test.ts` |
| Confirmed/hidden similarity lookups | `state/audio-similarity-index.ts` | `audio-similarity-index.test.ts` |
| Similarity analysis/storage | `app/src/main/audio-similarity/`, `app/src/shared/audio-similarity.ts` | `audio-similarity-algorithm.test.ts`, `audio-similarity-service.test.ts` |
| Playlist statistics and library diversity | `controllers/statistics-controller.ts`, `modules/statistics-charts.ts` | `statistics-controller.test.ts`, `playlist-diversity.test.ts`, `chart-scale.test.ts` |
| Style families and legacy style mapping UI | `controllers/style-settings-controller.ts`, `modules/style-family-view.ts`; SQLite ownership in `app/src/main/style/families-store.ts` | `style-family-store.test.ts`, `style-settings-controller.test.ts`, `style-families.test.ts`, restart workflow E2E |
| Diagnostic track review/audition/deletion | `controllers/diagnostics-track-review-controller.ts` | `settings-diagnostics-controller.test.ts`, affected review checks |
| Other diagnostics settings | `controllers/settings/settings-diagnostics-controller.ts`, `app/src/main/diagnostics.ts` | `settings-diagnostics-controller.test.ts`, `main-diagnostics.test.ts` |
| Search/query/tab behavior | `controllers/search-controller.ts`, `modules/search-view.ts`, `app/src/main/library/search.ts` | search controller and search tests |
| Playlist interactions/rendering | `controllers/playlist-interactions-controller.ts`, `playlist-runtime-controller.ts`, `modules/playlist-view.ts` | corresponding controller tests, `playlist-view.test.ts` |
| Clipboard/list interactions | `controllers/library-list-interactions-controller.ts`, `modules/clipboard-view.ts` | corresponding controller tests, clipboard tests |
| Track editor | `controllers/track-editor-actions.ts`, `track-editor-draft-controller.ts`, `modules/track-editor-view.ts` | track-editor tests |
| Tanda rows/designer | `controllers/tanda-designer-view.ts`, `tanda-edit-actions.ts`, `modules/tanda-track-view.ts` | `tanda-track-menu.test.ts`, `tanda-designer-playlist-action.test.ts` |
| Cortina picker | `controllers/cortina-picker-controller.ts`, `cortina-plan-controller.ts`, `playlist-playback-sequence.ts` | `cortina-picker.test.ts`, `cortina-picker-style.test.ts` |
| BPM | `controllers/bpm-controller.ts`, `app/src/main/bpm/`, `app/src/shared/bpm.ts` | BPM tests; `docs/bpm-measurement.md` |
| Display board | `modules/display-view.ts`, `display.js`, `display.css` | display/now-playing tests |
| Compression/output routing | `controllers/playback-compression-controller.ts`, `channel-playback-controller.ts`, `audio-output-routing.ts`, `modules/web-audio-runtime.ts` | compression/output/normalization tests |
| General/library/playlist settings | `controllers/settings/settings-*-controller.ts` | corresponding settings controller tests |
| Library maintenance, imports, root moves | `app/src/main/library/`, `app/src/main/legacy-import.ts`, `modules/library-workflow.ts` | matching library/legacy tests |
| UI state and domain types | `state/feature-store.ts`, `domain.ts`, `app/src/renderer/state/renderer-ui-store.ts` | `renderer-ui-store.test.ts`, feature-store tests |

## Refactoring boundaries

- Dialog state is private to dialog factories. Translation remains live through
  the supplied `t` function; callers supply current collections and library roots.
- Static DOM lookups are queried once through `queryRendererElements`; returned
  bindings retain nullable DOM types and existing renderer initialization order.
- Similarity owns its report, poll timer, audition and metadata-undo state.
  Index getters expose the latest maps after reload; never snapshot those maps
  in renderer wiring. The pure index builder preserves existing group precedence.
- Similarity and diagnostic auditions call the existing renderer stop/routing
  callbacks. Playback internals have not been moved into those feature modules.
- Statistics and style settings read mutable application state through explicit
  accessor properties. Replacing playlists/families must remain observable;
  do not destructure those properties into stale construction-time snapshots.
- SQLite is authoritative for concrete styles, ordered style families, subtype
  membership and playlist codes. Legacy `tanda-style-families` local storage is
  imported only when the database family tables are empty, then removed.
- Statistics charts are separated from report queries and playlist-filter actions.
- Feature factories are composed before `init()`; they do not start report loads
  or background polls just by being constructed.
- The cortina picker owns modal state and selection. Planning and sequencing are
  in `cortina-plan-controller.ts` and `playlist-playback-sequence.ts`.
- `renderer.ts` wires shared state to feature controllers. Startup order is in
  `renderer-startup.ts`; playlist track and tanda insertion use explicit slot
  commands. Use the code map to find each feature and its tests.

## Requirements and history

- Requirements/design: `design/02-functional-requirements.md`,
  `05-ui-principles-and-components.md`, `07-electron-architecture-and-structure.md`,
  and the domain-specific design files. Search relevant identifiers/headings.
- Feature status: `design/tracking-and-feature-matrix.md`.
- Audio behavior: `design/03-audio-playback-and-timing-model.md`,
  `design/10-audio-pipeline.md`.
- Data/settings/imports: `design/08-storage-and-data-model.md`,
  `design/13-legacy-data-reference.md`, `design/14-settings-and-configuration.md`.
- User guide: `docs/user-guide.md`; significant decision history:
  `docs/dialogue.md`. These are references, not mandatory full-file reads.
- Historical release notes and old verification results remain in the archive.
  They do not establish verification of the current uncommitted batch.

## Verification and remaining work

- 0.6.0 release candidate: local `main` merged into
  `feature/playlist-energy-bar`; preflight passed (163 unit files / 960 tests
  plus production build). Pinned FFmpeg 9.0.2 macOS source, Windows build and
  retained Linux month-end build all resolve; macOS archive bytes, GitHub’s
  Windows digest and BtbN’s published Linux checksum match the pins. Full
  Playwright E2E is pending the user’s run before release readiness.
- Merge checkpoint: current main integrated; preflight passed with Electron's
  Node runtime (152 unit files / 889 tests plus production build). Five focused
  Electron workflows passed, including service enable/disable, real resized JPEG
  dimensions/image mirroring, farewell, lead-in cortina and performance stop.
- Exact installer viewer: 10 Python checks passed on the Pi. Eight mocked network
  scenarios, installer Bash/Python syntax and whitespace checks passed. Network
  E2E cases were subsequently moved unchanged into the opt-in network suite.
- Real Pi Zero W: user confirmed visible display, layout and image behaviour.
  Viewer Python tests cover text/cortina/farewell fitting, ambient rendering,
  dimming and resolution requests. Network tests mock eight priority/failure
  cases; the enabled service preserved the live home connection. Physical
  away-from-home fallback has not been tested to avoid stranding the Pi.
- `npm test` and preflight run Vitest through Electron's Node runtime to match
  the installed SQLite module. Remote-display unit tests need loopback access.
- Dependency audit at this checkpoint reports ten moderate legacy-glob packaging flags;
  no high/critical or production dependency findings after the targeted fixes.
- Cross-platform packaging is not established by the Pi hardware checks. FFmpeg
  pins were not changed; release publishing still requires release integrity checks.
