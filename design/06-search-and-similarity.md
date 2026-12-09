# Search and Similarity

Requirement identifiers: All requirement bullets in this document are
identified as `FR-<section>.R<n>` or `NFR-<section>.R<n>` in order under each
section. Sub-bullets use `.<letter>` suffixes.

This document defines how search, sorting, navigation, and similarity work in
Tanda Forge. Search is a primary interaction model and must remain fast,
fault-tolerant, and consistent across devices.

## FR-089 — Search Fundamentals

- FR-089.R1: Tracks and tandas are first-class results.
- FR-089.R2: Search must support very large libraries (tens of thousands of tracks).
- FR-089.R3: Search must include user-defined metadata fields.
- FR-089.R4: Search must support context-specific actions (e.g. build tanda vs live DJ).
- FR-089.R5: Search must provide predictable ordering and navigation.

---

## NFR-020 — UTF-8 and Filename Integrity

The system must correctly handle UTF-8 throughout the pipeline:

- NFR-020.R1: USB mount configuration must preserve:
  - NFR-020.R1.a: UTF-8 characters in filenames.
  - NFR-020.R1.b: Long filenames.
- NFR-020.R2: The backend must treat file paths and metadata as UTF-8 end-to-end.
- NFR-020.R3: The UI must render UTF-8 characters without loss or replacement.

This includes:
- NFR-020.R4: Track titles, artist/orchestra, notes, and any user-entered fields.
- NFR-020.R5: File paths displayed in diagnostics.

NFR-020.R6: No lossy fallback encodings are permitted.

NFR-020.R7: UI language selection must not limit storage or display of multilingual text.
NFR-020.R8: All UI labels are sourced from a language map; user data and tags are not
translated.

---

## FR-090 — Search Scope and Types

### FR-090.1 Search Targets
Search must support:
- FR-090.1.R1: Track search.
- FR-090.1.R2: Tanda search.
- FR-090.1.R4: Track-search candidate corpora include only tracks from library
  roots of kind `music`; tracks under cortina roots are excluded from search
  results and tanda-building flows.

UI presentation:
- FR-090.1.R3: Results are presented in separate tabs (or equivalent grouping) for Tracks and Tandas.

Current implementation note: Track search is paged with bidirectional loading,
and tanda search returns full matching rows without pagination.

### FR-090.2 Field Coverage
Search applies to all searchable fields including:
- FR-090.2.R1: Standard fields (title, artist/orchestra, singer, year, BPM, notes, etc.).
- FR-090.2.R2: User-defined text fields (e.g. Notes, Sound, Tags, Comments).
- FR-090.2.R3: Aliases and nicknames (see FR-094).

Tanda search applies to:
- FR-090.2.R4: Tanda name.
- FR-090.2.R5: Style(s).
- FR-090.2.R6: Rating.
- FR-090.2.R7: Instrumental flag.
- FR-090.2.R8: Any track metadata for tracks within the tanda.

Current implementation note: Tanda search matches name, styles, and track metadata
via SQL `LIKE`. Rating/instrumental filtering is not yet implemented.

Numeric fields (e.g. BPM, year) may be searchable both:
- FR-090.2.R9: As text (simple).
- FR-090.2.R10: As ranges (advanced feature; define later).
- FR-090.2.R11: Invoking "Search similar" from a track should set style via the
  style-pill filter (not as query text), preserving the track's exact style
  variant when one is assigned, and include artist/summary, singer, year, BPM,
  and notes in the query text (excluding title and album).
- FR-090.2.R12: Machine-generated Search Similar metadata must use explicit
  field intent for singer and non-free-text values: `singer:"<name>"`,
  `instrumental:true`, `bpm:<value>` and `year:<value>`. These terms score only
  their corresponding metadata fields and must not match the same characters
  in titles, notes, artists or albums. An
  ordinary user-entered word such as `instrumental` remains free text. Quoted
  field values must remain syntactically complete during query de-duplication,
  including when their words also occur in artist or summary text.
- FR-090.2.R13: For a machine-generated Search Similar query containing explicit
  field intent, the combined weighted similarity score must determine relevance
  before generic lexical tie-breakers. An exact seed metadata match must not be
  displaced by a looser text match with less-similar BPM, year, singer, or
  instrumental metadata.
- FR-090.2.R14: Track-editor vocal field searches serialize to explicit
  `instrumental:true` or `instrumental:false` metadata intent. SQLite integer
  values `1` and `0` must compare as booleans rather than failing strict-type
  equality during scoring.

---

## FR-091 — Fuzzy, Fault-Tolerant Search

### FR-091.1 Matching
Search must tolerate:
- FR-091.1.R1: Partial terms.
- FR-091.1.R2: Word order differences.
- FR-091.1.R3: Minor spelling errors.

FR-091.1.R4: The search algorithm must produce a relevance score and rank results by score.

FR-091.1.R5: For text queries, field scoring is primarily token-based: query tokens
are matched against field tokens using fuzzy token similarity, and ranking must
consider both query coverage and candidate-field purity so that partial
multi-token matches (for example `1/2`) stay materially below exact full-field
coverage (for example `2/2`).
FR-091.1.R6: A configurable minimum score determines which matches are returned.
The default minimum score is `0.19`; users can override it in Search settings.
FR-091.1.R7: Fuzzy token similarity uses normalized trigram overlap and token-level
edit-distance similarity to prefer close word matches (e.g., `francico` → `Francisco`).
FR-091.1.R8: Weak fuzzy token pairs below a minimum similarity threshold must not
contribute to ranking, so unrelated tokens do not inflate results.
FR-091.1.R9: Text ranking must reward cleaner full-query coverage and penalize
noisier partial matches with extra unmatched field tokens.
FR-091.1.R10: Very short query tokens (for example `a` or `la`) must match whole
normalized tokens rather than arbitrary substrings, so common article words do
not swamp ranking for unrelated titles.
FR-091.1.R11: For non-empty text queries sorted by relevance, ordering must first
prefer results that match more of the query terms, then prefer stronger weighted
field relevance, and only then prefer candidates with fewer unmatched field tokens.
FR-091.1.R12: Short query tokens must not use loose edit-distance matches against
longer unrelated tokens. They may match exact tokens, contained tokens, or
collapsed-token forms such as `decaro` against `De Caro`, but `caro` must not
match `Carlos` merely because the edit distance is small.
FR-091.1.R13: Lookup-profile final relevance must be scaled by whole-query token
coverage across all searchable text fields, so one matched word in a multi-word
query cannot pass the default threshold as if the full query matched.
FR-091.1.R14: Text relevance ordering, including the text portion of a mixed
text/year/tempo query, must apply deterministic lexical
tiers before the weighted fuzzy score: exact normalized field, exact whole-token
match, prefix/substring token match, then fuzzy-only match. This tiering does not
replace the configurable minimum score; year/tempo similarity remains the
primary fallback among results with otherwise equal lexical evidence.
FR-091.1.R15: Within a lexical tier, ordering must prefer greater query-token
coverage, more exact tokens, greater candidate-field purity, higher-priority
fields, closer token similarity, and then shorter matching field text. Exact
tokens may occur in any order; thus `Victoria Hotel` fully matches `Hotel
Victoria`, while a one-token result represents only half of that two-token query.

### FR-091.4 Implicit Query Parsing and Profiles

- FR-091.4.R1: The single query box must be token-aware and parse implicit intents
  without requiring field prefixes.
- FR-091.4.R2: Four-digit numeric tokens in a configured year range are treated
  as year intent.
- FR-091.4.R3: Two- or three-digit numeric tokens that are not valid years are
  treated as tempo intent.
- FR-091.4.R4: Style words typed into the query box remain normal text terms for
  ranking and matching; they are not converted into implicit style intent.
- FR-091.4.R5: Remaining tokens are treated as text intent.
- FR-091.4.R6: If year or tempo intent exists, use a similarity ranking
  profile; otherwise use a lookup ranking profile.
- FR-091.4.R7: Only requested intent dimensions are weighted; weights are
  renormalized per-query.
- FR-091.4.R8: Year and tempo intent use proximity scoring curves and configurable
  missing-metadata fallback scores.
- FR-091.4.R8a: For relevance queries whose only metadata intent is recording
  year, compare year proximity after text match strength and before secondary
  lexical tie-breakers such as field length. This applies to bare and scoped
  year tokens.
- FR-091.4.R9: Style chip selection remains the only hard style filter gate; style
  words typed into the query box still participate in normal text ranking.
- FR-091.4.R10: Quoted phrases in the query are treated as explicit phrase intent
  and boost lookup ranking for matching title/artist text.
- FR-091.4.R11: Text-only queries default to lookup profile; similarity profile
  is triggered by numeric intent (year and/or tempo).
- FR-091.4.R12: Score ties in relevance ordering are broken with deterministic
  component ordering: artist score, tempo proximity, year proximity, then title score.
- FR-091.4.R13: Artist/orchestra matching must expand canonical names with alias
  and variant metadata during scoring so canonical and alias queries rank
  equivalently (e.g. canonical↔nickname matching in both directions).
- FR-091.4.R14: In lookup profile, token-coverage scoring applies across artist,
  title, and supporting metadata groups rather than only a single field, so
  multi-token whole-field matches rise above sparse cross-field partial matches.
- FR-091.4.R15: A small whole-field fuzzy backstop may assist single-token typo
  recovery, but it must not dominate multi-token ranking over the normalized
  per-token field score.
- FR-091.4.R16: Lookup queries use the combined artist/title/singer/album/genre/year/notes
  token corpus as a final coverage gate after field weighting. Similarity
  queries with numeric intent still use weighted partial signals for related-track
  discovery.
- FR-091.4.R17: When all lookup query tokens are found across different fields
  such as singer plus title, the combined-token match may provide a modest
  relevance floor so the result survives the default threshold without flattening
  stronger exact field rankings.
- FR-091.4.R18: User-authored notes are first-class lookup text and should rank
  near title/artist/singer matches. Imported album and album-artist metadata are
  searchable but lower-weight supporting metadata because they are often generic
  or less intentional.
- FR-091.4.R19: A query that resolves to a registered orchestra name or alias is
  treated as an exact artist lookup. It must return every visible recording by
  that orchestra and must not admit remotely similar artist, title or metadata
  matches. This applies consistently to track and tanda search.

### FR-091.5 Large-library responsiveness

- FR-091.5.R1: A search refresh must score a given track candidate set at most
  once for page, count and navigation operations while the database and search
  parameters remain unchanged.
- FR-091.5.R2: Search must load and hydrate results only for the active Tracks or
  Tandas tab. Switching tabs starts a refresh for the newly active result type.
- FR-091.5.R2.a: A refresh obtains lightweight counts for both result domains so
  inactive-tab and startup badges remain current without hydrating inactive rows.
- FR-091.5.R3: Search and metadata editing work must not unnecessarily occupy the
  main process while live playback is preparing its next item.
- FR-091.5.R4: Non-empty track queries use persistent token/prefix and normalized
  boundary-aware bigram/trigram indexes to select candidates before applying
  the established field-aware relevance scorer. Exact-token candidates are
  complete; fuzzy-only expansion is bounded independently of library size.
- FR-091.5.R5: Numeric-only BPM search uses an indexed range candidate query so
  the configured tolerance remains exact without scanning unrelated tracks.
- FR-091.5.R6: Tanda search uses a persistent denormalized index containing the
  tanda name, styles and current child-track metadata. Full tanda details are
  loaded only after indexed filtering.
- FR-091.5.R7: Tanda result summaries and detail hydration use bounded batch
  queries rather than issuing style, count and track queries once per tanda.
- FR-091.5.R8: Indexed candidate retrieval must preserve one-character
  substitution, omission and transposition recall for ordinary search tokens.
  After shared query/index normalization, N=2 grams use one leading/trailing
  boundary marker and N=3 grams use two; normalized trigram coverage is weighted
  twice as strongly as bigram coverage. Low-coverage coincidences are rejected
  before the bounded candidate set reaches the detailed track scorer. Tanda
  names and child-track lookup use the same boundary-aware evidence.
- FR-091.5.R9: Candidate recall and displayed-result acceptance are separate
  thresholds. Boundary n-gram candidates require at least `0.75` normalized
  weighted evidence. For single-token lookup results, close fuzzy tokens require
  at least `0.72` token similarity; typed prefixes may use the established
  partial tier, but a much shorter metadata token must not make a longer query
  pass. Exact tokens, normalized collapsed forms and registered artist aliases
  retain their stronger tiers.
- FR-091.5.R10: Fuzzy evidence is evaluated independently for each normalized
  query token against each normalized source token. N-grams from separate
  source words must not accumulate into a synthetic whole-field match. Each
  query token retains its best eligible source-token match, with source/query
  length coverage contributing to acceptance; final ranking then prefers more
  query tokens matched with stronger whole-token similarity.
- FR-091.5.R11: A title matching every query token, including an eligible fuzzy
  spelling such as `ciuidadano` or `cuidadano` for `ciudadano`, receives a
  bounded title-coverage floor so unrelated artist/supporting metadata cannot
  suppress it. Partial matches retain the established query and field coverage
  penalties, and complete and closer matches continue to rank first.

## FR-092 — Similarity Search Shortcuts

Quick-search actions should launch related-track searches from existing content.

- FR-092.R1: Track rows provide an S action that fills the search box with a related query.
- FR-092.R2: Tanda rows provide an S action that fills the search box based on its tracks.
- FR-092.R3: Similarity queries should favor artist and title signals over generic metadata.
- FR-092.R4: Similarity actions always target the track search tab (not tanda search).

### FR-091.2 Numeric Search
- FR-091.2.R1: A numeric-only query with 4 digits is treated as a year search.
- FR-091.2.R2: A numeric-only query with fewer than 4 digits is treated as a BPM search.
- FR-091.2.R3: BPM search matches within a configurable ± range (default 5 BPM).
- FR-091.2.R4: BPM matches within range are treated as full matches regardless of
  the global min-score threshold.
- FR-091.2.R5: Numeric matches are scored and ranked like text matches for year queries.

### FR-091.3 Accent Handling (Diacritics)
Search must support a configurable accent/diacritic strategy:

Default behavior:
- FR-091.3.R1: Accent-insensitive matching is enabled (e.g. accents ignored).
- FR-091.3.R2: Display remains accent-correct (no normalization of stored text).

Rationale:
- FR-091.3.R3: Many users type without accents on mobile keyboards.
- FR-091.3.R4: DJs need recall more than orthographic precision.

Optional behavior:
- FR-091.3.R5: Accent-sensitive matching can be enabled in configuration for users who prefer it.

---

## FR-095 — Tokenization and Ignored Phrases

The system must support token rules to improve search quality and ordering.

### FR-095.1 Ignored Phrase List
A configurable ignore list may remove non-informative suffixes/prefixes from
matching and/or ordering.

Example:
- FR-095.1.R1: “X and his orchestra” may ignore “and his orchestra” for ordering and scoring,
  so that results cluster naturally under the canonical artist name.

### FR-095.2 Nicknames and Common Name Variants
A small alias list must support known nicknames or leader-name variants,
so that searches for nicknames match the canonical orchestra/artist.

This alias list is separate from the general alias system in FR-094 and may be
hand-curated.

---

## FR-093 — Ranking and Ordering

### FR-093.1 Relevance Rank
FR-093.1.R1: Default ordering is by search score (descending).
When query text is present, the lexical tiers in FR-091.1.R14-R15 precede the
weighted score; score remains the first fallback inside otherwise equal lexical
ranks. Pure numeric queries continue to rank by numeric similarity.
FR-093.1.R2: When the search query is empty, default ordering is by title (ascending).
FR-093.1.R3: Changing the search query resets sorting to relevance unless the user
  explicitly selects a column sort.

### FR-093.2 Stable Secondary Ordering
When scores tie or are close, ordering must be stable and predictable using a
consistent secondary key order, for example:
1. canonical artist/orchestra
2. title
3. year (if present)
4. file path (as a last resort for determinism)

FR-093.2.R1: Ignored phrases (FR-095.1) must not distort ordering.
FR-093.2.R2: Jump index is available only when ordering is by a column (not by relevance).

### FR-093.3 Column Sorting (UI)
Track results are shown in a grid/table with sortable columns.

Column sort toggles in three states:
1. Ascending
2. Descending
3. None (revert to default ordering)

FR-093.3.R1: Sorting must define a stable total order suitable for cursor-based paging.

FR-093.3.R2: Sorting must apply to the entire result set, not only visible rows.

Current implementation note: Artist sorts use `artist_summary` as the primary key
and `artist` as secondary to avoid noisy orchestra suffixes.

---

## FR-094 — Alias Metadata Source

The system must support a metadata file or dataset of aliases for artist/orchestra
names.

Requirements:
- FR-094.R1: Canonical name ↔ alias mapping.
- FR-094.R2: Multiple aliases per canonical name.
- FR-094.R3: Aliases included in search matching and ranking.
- FR-094.R4: Canonical name displayed in UI by default (configurable).
- FR-094.R5: User-edited orchestra alias metadata may be stored as
  machine-local application preference data.

This improves spelling tolerance, variant naming across different sources/files,
and consistent clustering in results.

---

## FR-095 — Language Expectations

The system is not required to perform cross-language semantic translation
(e.g. searching English words should not automatically match Spanish words).

However:
- FR-095.R1: The system must not prevent users from entering multilingual notes.
- FR-095.R2: Search operates over the literal tokens and aliases available offline.

Future enhancements (optional):
- FR-095.R3: Local (on-device) language models may be added later for semantic expansion,
  but must be explicitly enabled and must not require internet connectivity.

---

## FR-096 — Large Result Sets, Incremental Loading, and Smooth Scrolling

Search must support very large libraries and large result sets.

Requirements:
- FR-096.R1: Results must be retrievable incrementally (paged, cursor-based, or streamed).
- FR-096.R2: The UI must render results using virtualization (windowing) to keep the DOM small.
- FR-096.R3: Scrolling must remain smooth on phones, tablets, and desktops.
  The renderer must lazily render rows and never mount the full list at once.
- FR-096.R4: Incremental loading must work in both directions when jumping.

FR-096.R5: The UI must not require loading all rows into memory at once.

Current implementation note (planned): Bidirectional paging with lazy loading is
implemented. DOM windowing/virtualization is still planned and not yet implemented.

### FR-096.1 Bidirectional Scrolling
The UI must allow users to scroll forward and backward through the result set,
regardless of how results are loaded.

Example:
- FR-096.1.R1: A user may jump to “Z” and then scroll upward back through “Y”, “X”, … to “A”
  without confusing discontinuities.

This implies the backend must support fetching results both:
- FR-096.1.R2: after a given position.
- FR-096.1.R3: before a given position.
(using a stable ordering key).

---

## FR-097 — Quick Navigation Index and Jumping

Track search results must provide a quick navigation index aligned to the
current sort column.

### FR-097.1 Index Coverage
FR-097.1.R1: The quick navigation index must represent the entire track-search
result set, not only the currently loaded/visible window. It must be
obtainable from the local data service (main process) even if the UI only has
a small subset of rows loaded.

### FR-097.2 Ordering of Index Keys
The index key ordering must be:
- FR-097.2.R1: Numbers first (0–9).
- FR-097.2.R2: Then letters (A–Z).
- FR-097.2.R3: Then any remaining characters (implementation-defined, but stable).

### FR-097.3 Jump Behavior
FR-097.3.R1: Clicking an index key jumps to the first result row whose normalized sort key
begins with that prefix.

FR-097.3.R2: The index is rendered as a horizontal bar above the result list.

After jumping:
- FR-097.3.R3: The UI must allow normal scrolling in both directions across adjacent prefixes.
- FR-097.3.R4: The UI must be able to load preceding/following pages as the user scrolls.

### FR-097.4 Index Updates
The index must update whenever:
- FR-097.4.R1: the query changes.
- FR-097.4.R2: the sort column changes.
- FR-097.4.R3: the sort direction changes.
- FR-097.4.R4: filters change.

FR-097.4.R5: The index must remain consistent with the data service’s authoritative ordering.

---

## FR-098 — Context-Specific Row Actions (Menus)

Search results are used in multiple contexts. Rows may expose a context menu
with actions appropriate to the calling page.

Example actions:
- FR-098.R1: “More like this”.
- FR-098.R2: “More by this artist/orchestra”.
- FR-098.R3: “More with this title”.
- FR-098.R4: “Add to current tanda” (build-tanda context).
- FR-098.R5: “Add tanda to playlist” (playlist-building context).
- FR-098.R6: “Replace at boundary” (cortina selection context).

Rules:
- FR-098.R7: Actions must be consistent in naming and placement.
- FR-098.R8: Actions must not appear in Performance Mode if they can disrupt playback
  (UI-001, UI-002).

FR-098.R9: When a tanda is actively selected in the Tanda Designer, search results and the
clipboard are immediately filtered by the tanda's style(s) to prevent mismatches.

---

## FR-099 — Click Behavior by Mode and Context

Click/tap behavior must obey mode safety:

Preparation Mode:
- FR-099.R1: Clicking a track row may start preview playback (UI-010).
- FR-099.R2: Clicking a tanda row does not start live playback.

Performance Mode:
- FR-099.R3: Clicking rows must never start playback.
- FR-099.R4: Only dedicated playback controls may start/stop playlist playback (UI-013).

---

## FR-100 — Similarity Search

### FR-100.1 Similarity Inputs
Similarity may use:
- FR-100.1.R1: Standard metadata fields (artist/orchestra, singer, year, BPM, etc.).
- FR-100.1.R2: User-defined musical properties (manual vectors).
- FR-100.1.R3: Future derived vectors (ML-based), without changing the UI abstraction (UI-030).

### FR-100.2 Similarity Queries
The system must support:
- FR-100.2.R1: “Find more like this track”.
- FR-100.2.R2: “Find more like this tanda”.
- FR-100.2.R3: “Find compatible tracks for building a tanda of size N”.

### FR-100.3 Year as a First-Class Similarity Dimension
Year must be supported as a similarity dimension and may be weighted heavily
if configured.

This must be:
- FR-100.3.R1: configurable.
- FR-100.3.R2: visible in configuration.
- FR-100.3.R3: reflected in similarity ranking behavior.

---

## FR-101 — Result Annotation in Playlist Context

When viewing search results in the context of a current playlist, results must
show additional information to help avoid repetition and unintended bias.

Must support indicators such as:
- FR-101.R1: Track already used in this playlist.
- FR-101.R2: Track used in recent playlists (optional scope).
- FR-101.R3: Artist/orchestra density warnings (nudge, not enforcement).

FR-101.R4: These indicators must be informational and must not block selection unless
explicit rules are enabled.

---

## UI Component References

Search and similarity rely on these reusable UI components: UI-010 Track Row
Component, UI-011 Tanda Row Component, UI-030 Similarity Visualization Component,
UI-013 Playback Control Component, and UI-080 Scratch Pad Component (when search
feeds editing workflows).

---

## Notes on Implementation Strategy (Non-binding)

This document specifies behaviors, not technologies.
Implementation may use n-gram / token-based scoring, indexed full-text search,
or hybrid approaches.

However:
- FR-102.R1: Results must remain deterministic and stable under the same inputs.
- FR-102.R2: The system must not depend on the public internet or cloud services.
- FR-102.R3: All core features must work on a local network (Pi hotspot + connected clients).

## SEARCH-RATING-001 — Shared rating filter

- SEARCH-RATING-001.R1: A compact, expandable Rating control in Search filters both Search tabs and both Clipboard tabs, including smart and user collections. It must not filter or modify the Playlist.
- SEARCH-RATING-001.R2: Modes are Any rating (default), At least, Exactly, At most, and Unrated. Numeric comparisons use 1–5 stars; At most excludes unrated entries. Unrated replaces the numeric condition.
- SEARCH-RATING-001.R3: A saved tanda is evaluated by its own rating. A track uses the maximum rating across all saved tanda memberships, independent of the current collection, query, style, or tanda-size filter. No membership or only zero-rated memberships means unrated. The value is derived rather than stored on the track.
- SEARCH-RATING-001.R4: Clipboard ratings are fetched afresh on each filtered render. Search applies the same aggregation before pagination, counting, fuzzy scoring, and jump-index generation. Saving/deleting a tanda refreshes results through the existing refresh workflow.
- SEARCH-RATING-001.R5: The active condition remains visible in the collapsed control. Clear rating or Any rating removes only the rating filter. Ordinary collection changes preserve it. The condition is session-only and combines with existing text, style and size filters.
- SEARCH-RATING-001.R6: Filter controls are keyboard accessible and localized in all supported languages. Failed refreshes report that results may be outdated and suggest clearing or retrying. Older asynchronous responses must not replace newer filter results.
