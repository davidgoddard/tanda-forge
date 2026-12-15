# Tanda Forge

<img src="images/user-guide/tandaforge_icon_1024.png" width="300px">

Tanda Forge is a purpose-built DJ tool for Argentine Tango—designed around tandas, real workflows, and live decision-making.

Fast when you need it. Safe when it matters. Flexible when the floor changes.


## Download

Available for all major platforms:

* **macOS**
* **Windows**
* **Linux**

👉 [Pre-built binaries for Tanda Forge on GitHub](https://github.com/davidgoddard/tanda-forge/releases/)

## User Guide

See [User Guide](docs/user-guide.md)


## Background

Tanda Forge is a desktop app for Argentine Tango DJs who want a fast, safe, and flexible tanda preparation and live playback app.

It evolved from the original Raspberry Pi Tanda Player and focuses on practical live DJ workflows: building tandas, managing playlists, cueing audio, and adapting quickly during a milonga.

This project is a collaboration between David Goddard (design and requirements) and ChatGPT Codex (implementation, tests, and documentation).

![Main screen layout](images/user-guide/01-workspace.png)
![Display screen layout](images/user-guide/02-display-board.png)

---

## Free & Open Source

Tanda Forge is completely free and open source.

* No subscriptions, no lock-in
* Built by tango DJs, for tango DJs
* Open for contributions and community-driven improvement

---

## Built for Tango DJing

Most DJ software uses individual tracks. Tanda Forge doesn’t - it works with tandas.

Tanda Forge is built around:

* Tandas as the core unit
* Flow across the whole night
* Real-time adaptation to the room - switching whole tandas or just tracks or cortinas

---

## Features

### 🎼 Build Tandas Quickly

Create, refine, and reuse tandas without friction.

* Build your tandas over time and without live performance stress
* Keep musical consistency across, automatic style context for tracks and warnings when mixing styles
* Start with a dancer's request—or any track you want to rediscover—and use
  **Complete Tanda** to surround it with cohesive suggestions
* Keep the tracks you chose while cycling through different generated
  combinations, making it quick to answer a request or explore overlooked
  connections in your own collection
* Keep in a clipboard or named collection tracks as you stumble upon them so you can find them easily later.
* Save partial tandas to a collection or clipboard to come back to later.

---

### ⚡ Designed for Live DJing

No surprises when you're in front of a room.

* Instant playback and fast transitions
* Safe “Live Mode” to prevent mistakes - no accidental starts or stops
* Cue and prepare without interrupting flow - separate audio for speakers and headphones
* Single-click pause after the current tanda for demos, announcements, or organiser interruptions, then single-click resume when ready
  - Create a "Performance" collection and fill with the special performance tracks
  - Safe start during a performance and stops after that track - no overrun.
  - Marker added to playlist where you left off
  - Clicking first song of a tanda to resume will automatically play the cortina first
* Single-click mark the current tanda as the last tanda, so playback and display handling finish cleanly without trimming the playlist by hand and you can work one tanda at a time, i.e. just because there is no next tanda yet does not cause the display board to say 'last tanda'.

All movements of tandas and tracks is done through keyboard and menus, safer than drag/drop

---

### 🎧 Headphone Cueing & Dual Audio

Preview privately, play confidently.

* Separate headphone and main outputs
* Cue upcoming tracks before committing
* Stay in control during transitions

---

### 🎚 Consistent Sound, Automatically

Fix common audio issues before they reach the floor.

* Playback level normalization
* Automatic silence trimming
* Smooth, predictable transitions - automatic fixed spacings between tracks or fade and mix end of cortina into first track of the tanda

---

### ⏱️ Optional automatic BPM measurement

Enable **Automatic BPM analysis** in **Settings → System** to measure BPM for
existing music and newly imported tracks. The analyser was developed against
tango music and runs locally in the background.

Choose whether to prefer your entered BPM or use derived values. You can override
a derived figure with a confirmed tap-tempo correction in the track editor;
your original entered data is retained. Disabling the feature returns the app
to entered BPM only.

BPM is an estimate, not a guarantee: human performances vary in tempo, and
half/double-time interpretations can differ. See the
[enable, disable and override instructions](docs/user-guide.md#automatic-bpm-measurement)
and [illustrated explanation for technically interested DJs](docs/bpm-measurement.md).

---

### 🏷️ Optional automatic style detection

Have thousands of tracks but no easy way to find the valses or milongas?
The optional **Tango Audio Engine** was designed around traditional tango
music. It can scan your whole collection, or focus on tracks with missing
styles. When it’s confident, Tanda Forge can use its Tango, Vals or Milonga
prediction as the track’s style. When it’s unsure, the track goes into
**Needs review** for you to listen and decide.

Depending on your collection, that can turn thousands of tagging decisions
into a review list of fewer than a hundred tracks. You could be building your
first tandas within an hour or so of getting started. Filter the tracks already
classified by style, pick a recording you like, and use **Search Similar** to
find companions with the same style and a similar tempo.

Use those first classifications as a starting point. You can refine any
track’s style later with a subtype such as Traditional, Contemporary or
Alternative, or change its style entirely in the track editor.

Enable it in **Settings → System → Style**. See
[Automatic style analysis](docs/user-guide.md#automatic-style-analysis) in the
user guide.

---

### 🌈 Optional track energy

See the musical shape of a playlist at a glance or search for a track with more dynamic energy - A Pugliese perhaps. When enabled, Tanda Forge uses the optional
Tango Audio Engine to derive two complementary dimensions: **kinetic energy**, which reflects the
music’s invitation to keep moving, and **expressive intensity**, which reflects contrast and change.

Two colour bars appear consistently on tracks and tandas in Search, Clipboard and Playlist. The
playlist statistics timeline shows the same colours across the whole event. Energy-aware search
helps find nearby alternatives, while tanda completion and playlist auto-fill can prefer tracks
with a coherent energy profile.

The feature is experimental, default-off and completely optional. If disabled, energy is hidden
and plays no part in searching or playlist construction. Read [Understanding track
energy](docs/track-energy-guide.md) for the colour scale, dancer-oriented explanation and examples.

![Track energy across Search, Clipboard and Playlist](images/user-guide/track-energy-three-columns.png)

![Track energy in playlist statistics](images/user-guide/track-energy-playlist-statistics.png)

---

### 🎶 Smart Cortina Control

Handle cortinas without breaking flow.  Cortinas are optional.

* Global or per-slot cortina settings
* Built-in auto-fade-out behaviour
* Manual override when needed to play entire track with option to fade out anyway later
* Add multiple cortina tracks in one break
* Remove a cortina between tandas to seemlessly run one tanda into the next

An optional companion [DMX Lighting controller](https://github.com/davidgoddard/lighting)
is also available. When it is running locally, Tanda Forge automatically raises
the DMX connected room and/or ESP-NOW table lights for cortinas, then fades them back to normal
wandering colours during tandas.  This aids cabacceo and helps build mood lighting without making venues feel too dark.

---

### 🗂 Playlist & Set Building

Shape the night, not just the next tanda.

* Pre-define the style sequence and tanda track size
* Be warned when violating rules but override as necessary (i.e. Put a tanda together of different styles or add a Vals tanda when a Milonga is expected but do so deliberately, not by accident!)
* Build full playlists from pre saved tandas manually or ask for auto-generation using your tandas or generated tandas to get started
* Add single tracks to a playlist to start a new or append an in-progress tanda appending it to the playlist when done
* Swap tanda track order or remove or replace tracks in a tanda
* Reorder and adapt during play
* See unsaved tanda changes - i.e. modified in playlist but not replacing the original, saving tandas is not necessary for playlist only use
* Clear visual indicators of tanda style
* See **start times for every tanda** at a glance
* Detect the same recording or composition even when title, orchestra, file
  format, or transfer metadata differs
* Carry DJ-confirmed similarity into duplicate icons and playlist auto-fill, so
  accidental repeats are visible during preparation and live adaptation
* Audition confirmed alternatives before adding to a tanda, or replace a track (Similar recordings identified during similarity and duplicate song workflow allowing the best match to the sound of the other tracks in the tanda) 
* Pick cortinas to go with tandas or simply remove all cortinas or replace all with another set
* Save and import native Tanda Forge JSON playlists or grouped M3U/M3U8 files
* Optionally include cortinas in M3U/M3U8 exports; paths are written relative
  to the saved playlist so separate sibling music and cortina folders resolve
  correctly in compatible players

---

### 🗂 Traditional and Alternative Milongas

Supports differnt types of events, define the sizes and sequence of styles to play per tanda.  Define the start and end times and then see each tanda with an estimate of when it will play.

* Use sub-styles in music classifications to distinguish traditional, contemporary, alternative or electronic versions of each style
* Use searches on a sub-style to see only relevant options
* Define the playlist style sequence broadly such as "4T" or if you have tagged traditional versus contemporary or alternative etc. then use "4T[Traditional]" so you only see relevant tandas and tracks.

#### For traditional Milonga

* Set the sequence to "4T 4T 3V 4T 4T 3M" or "3T 3T 3V 3T 3M" or any combination of size and style and sub-styles.
* Set cortina use to "none" or any named set you have, cortinas are automatically added between every tanda if enabled.
* Playlist shows empty slots and existing tandas, click on them to set the search scope to that style and size of tanda automatically, then find the tanda you want and use 'P' menu to send to playlist.  Use 'M' to mark the tanda you wish to replace and the next 'P' will replace it - no drag/drop.

#### For Alternative Milonga

* Set the sequence to `1*` for one track of any style in each tanda. 
* Set cortina use to "none" in the playlist
* Set default tanda size to 1
* Add individual tracks to the playlist

---

### 📋 Clipboard & Collections Workflow

Work fast without committing too early.

* Use the clipboard to quickly gather candidate tracks or tandas
* Build and compare ideas in collections
* Integrated search for **similar tracks and tandas** to accelerate selection
* Filter Search and Clipboard collections by **star rating**: at least, exactly, at most, or unrated. Tracks use their highest tanda rating, and the filter is easy to clear
* Move seamlessly from exploration → staging → playlist
* Ideal for real-time adaptation during a milonga
* Keep ideas handy in the clipboard (alternate tandas, Cumparsita options etc.)
* Use pre-defined collections of:
  - your top (by usage) tandas, 
  - the least used and 
  - available tandas i.e. tandas you have that are by orchestras not currently in the playlist.

---

### 📊 Diversity Insights

Make better programming decisions across the whole night.

* View diversity reports for playlists and collections
* Understand balance across orchestras, singers, rhythms, and styles
* Avoid repetition and maintain musical variety

---

### 🎯 Style Guidance & Validation

Stay consistent with tango DJ best practices.

* Tanda sequence checks to catch mismatches
* Clear style indicators across the playlist
* Supports confident, coherent programming

---

### 🔍 Fast Search & Staging Workflow

Find, test, and assemble music quickly.

* Search tracks or existing tandas
* See when a track—or a confirmed identical/alternate recording—is already in
  saved tandas, with a true database-backed tanda count beside the track
* See which of the search results are already in the playlist
* Use **Find tandas** to show every matching recording version under Tracks and
  every saved tanda containing one of those versions under Tandas
* Stage ideas in clipboard collections
* Iterate before committing to the playlist
* Searches for names uses normalised names improving matching ability
* Search results are scoped to current style, rating and tanda size of your current context.

---

### 🧠 Multiple Working Modes

Optimised for each stage of DJing.

* **Preparation Mode** — fast auditioning and building
* **Live Mode** — safe, focused performance
* **Edit Mode** — efficient metadata updates

---

### 💃 Support the dancers

Show dancers who they are dancing too via a display screen or projector.

* **Who's playing now** — current track's artist and title
* **What's next** — show style of next tanda
* **Re-affirm when it's the cortina** — Cortina shows what's coming

Also shows when it is the last tanda, about to be a special performance and when there is no more - "That's all folks!"

---

## How It Works

A typical workflow:

1. Configure separate folders for:
   - music
   - cortinas
   - display board images
2. Configure whether to use auto detection of BPM and Style (Vals, Milonga, Tango) when importing tracks
3. Run setup so Tanda Forge scans your music library, imports available metadata and prepares for playback
4. Review and enrich track metadata such as:
   - dates
   - notes
   - BPM (Can be auto-derived if enabled)
   - title, artist, singer, style, and other library fields
5. Use that metadata in different ways:
   - search directly by hand
   - use `find similar` from a track
   - move into tandas (new or old) directly from the metadata editor or drop into the playlist and let it handle tanda construction
6. Open a tanda in the designer to set the app's context to that tanda’s style and size, making it safer to edit and faster to see suitable alternatives
7. Use collections to keep longer-term working sets such as:
   - favourites
   - crowd-pleasers
   - possible last-tanda choices
   - Tracks for a dance performance
   - other reusable shortlist ideas
8. Add tandas to the playlist, swap them about, cue them, and play live
9. Built in summaries:
   - tandas are shown as summaries of artists, years, tempo, Sung/instrumental and DJ added descriptions
   - expand to see the tracks within and send to the editor to change order, add or remove etc.
   - collapse expanded tandas to see more tandas on the screen at once to get a feel for the up-coming tracks and predicted time they will play
10. Use the display board:
   - grab some background images and configure their location
   - Open the display board view or use another computer and open a web browser on the display page
   - Drag to a window, resize and share with the dancers
   - No manual management

Simple. Fast. Repeatable.

---

## Documentation

Full user guide:
https://github.com/davidgoddard/tanda-forge/blob/main/docs/user-guide.md

---

## Support & Feedback

If you run into a problem, want to request a feature, or have an idea to improve Tanda Forge, please use GitHub Issues.

* **Bug reports**: open an issue with clear steps, what you expected, and what happened instead
* **Feature requests**: open an issue describing the workflow problem you want to solve
* **General feedback**: open an issue and describe the use case or DJ context

This project does not currently maintain a separate private security reporting process. For normal project problems and feedback, GitHub Issues is the right place.

---

## Status

Active development. Built for real-world use, evolving with feedback.

---

## Get Started

```bash
git clone https://github.com/davidgoddard/tanda-forge.git
cd tanda-forge
npm run start
```

Or download a release build for your platform (see above).

---

## Contributing

Ideas, feedback, and pull requests are welcome.

## Development runtime

Use Node **22.22.2 or later in the 22.x line**, **24.15.0 or later in the 24.x
line**, or **26+**. CI uses Node 22.23.5. Older Node 22 releases do not satisfy the
native build toolchain requirements. This is a development/build requirement;
packaged users do not need to install Node.

The patched tar 8 dependency must be paired with node-gyp 13.2 or newer: older
node-gyp versions use the removed stream-returning extraction API and fail on a
fresh header download even when a cached local install appears to work.
