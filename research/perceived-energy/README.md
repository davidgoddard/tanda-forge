# Perceived dance energy pilot

This standalone local experiment tests whether Tango Audio Engine diagnostics
contain useful information about perceived dance energy. It does not change
Tanda Forge, its database, or audio files.

## Start

The commands use Electron's Node runtime because that is the runtime for the
repository's SQLite dependency.

```sh
npm run energy:research -- init \
  --source "$HOME/Library/Application Support/tanda-forge/tanda-player.db" \
  --engine /absolute/path/to/tango-audio-engine \
  --models /absolute/path/to/models.json \
  --ffmpeg /absolute/path/to/ffmpeg
npm run energy:research -- scan --concurrency 2
npm run energy:research -- serve
```

Use `scan --all` for the one-off full-library, whole-recording analysis. This
passes every complete source recording directly to Tango Audio Engine and leaves
the listening collection unchanged:

```sh
npm run energy:research -- scan --all --concurrency 8
```

Open `http://127.0.0.1:4317`. The initial collection is a deterministic sample
of up to 100 tracks whose style is exactly `Tango - Traditional`. Use **Previous**
and **Current** to switch quickly, seek anywhere in either track, then record
whether the current track has lower, similar, higher, or uncertain energy.
Annotations save immediately.

The experiment measures passage energy rather than whole-track energy. For each
recording, the scanner creates an ignored mono WAV excerpt covering source time
15–45 seconds and runs Tango Audio Engine diagnostics on that excerpt. Listening
starts at source time 25 seconds and stops at 35 seconds, so the ten seconds being
judged sit in the centre of the exact audio supplied to the engine. The wider
30-second context is necessary because the current engine cannot extract its
rhythmic diagnostics from a ten-second input.

Change the collection without deleting annotations or cached analysis using an
exact Tanda Forge style name:

```sh
npm run energy:research -- select --style "Tango - Traditional" --limit 100
npm run energy:research -- scan --concurrency 2
```

`init` uses SQLite's online backup API. All mutable data lives under the ignored
`runtime/` directory. Re-running `init` requires `--replace`; it never opens the
source database for writing. `scan` is incremental: unchanged successful feature
records are reused, failures remain unknown, and source size/mtime changes cause
re-analysis. Stop it with Ctrl-C and run it again to resume.

## Method and limitations

The UI shows the provisional score as an ordered blue-yellow-red colour bar;
unknown or failed analyses are grey. The scanner
caches the engine's complete diagnostic fusion vector and the named power vector,
along with BPM, observability, acoustic validity, engine/model versions, file
identity and errors. This preserves the evidence needed to try scoring methods
later without decoding audio again.

The `pilot-dual-v2-propulsion` score is deliberately provisional. Its left-hand
dimension represents rhythmic propulsion: on-beat pulse is weighted most,
followed by repetition, anticipation and bass pulse, with only a small tempo
contribution. Activity spread and general pulse modulation are excluded from
this dimension so expressive contrast remains distinct on the right. Both are
robustly scaled across the analysed library. The scores are not claimed to be
validated measures of perceived energy. The engine's `energyTango`
style-classification evidence is not used.

Run `npm run energy:research -- rescore` to apply the current formula to cached
whole-track diagnostics without decoding the audio again.

The pilot is one listener, adjacent comparisons, and a modest sample. It cannot
establish generalisation, a global ranking, transfer invariance, or causality.
Recording/mastering differences may affect the physical-power features. Failed
or acoustically invalid analysis is represented as unknown, never low energy.
