# **Tanda Forge** User Guide

Use this guide to set up a music library, prepare a running order, and DJ an event.

- First installation or migration → [Initial Setup](#initial-setup).
- Prepare a set → [Music Styles](#music-styles), [Collections](#collections), [Working With Tandas](#working-with-tandas), and [Playlist](#playlist).
- Run an event → [Modes](#modes), [Controls](#controls), and [Now Playing](#now-playing).
- Move or recover your work → [Export and Backup](#export-and-backup).

## Screen font size (zoom)

The app supports normal browser-style zoom controls so you can change the on-screen font size and layout density:

- **macOS**:
  - Increase size: `Command` + `+`
  - Decrease size: `Command` + `-`
  - Reset to default: `Command` + `0`
- **Windows / Linux**:
  - Increase size: `Ctrl` + `+`
  - Decrease size: `Ctrl` + `-`
  - Reset to default: `Ctrl` + `0`

## Key Areas and Roles

The app is organized into three main columns plus a settings area:

- **Search (left column)**: Find tracks and tandas, filter by styles, and send results to a clipboard, an open tanda or a playlist.
- **Clipboard (middle column)**: A staging area with collections. Store tracks/tandas temporarily, build sets, and move items into the playlist.
- **Playlist (right column)**: Your running order. Add tandas/tracks, see predicted start times, and control playback.
- **Settings (top-right gear)**: Configure audio outputs, library folders, language, styles, playlists, and diagnostics.

![DJ workspace showing Search, Clipboard and Playlist](../images/user-guide/01-workspace.png)

## Overview

The application is in effect a single page application where the DJ can build and play a playlist.  A playlist in this context is a pre-defined
sequence of tandas optionally separated by cortinas.

<img src="../images/user-guide/03-main-buttons.png" width="200px">

The buttons are:
- Configuration/Setup
- Full screen toggle
- Open/close display window
- Open diversity viewer
- Toggle themes
- Close app.

When Tanda Forge starts, it also performs a lightweight version check against
the GitHub releases feed when the network is reachable. If a newer release/tag
is found, the app shows an in-app popup with the new version number.
**Open releases page** takes you to GitHub, **Later** dismisses the prompt for
this session, and **Skip this version** remembers that version across restarts.
A newer version can still prompt you. If GitHub cannot be reached, no popup is shown.

The playlist is configured in the "config" page by clicking the "Settings" button in the top right and then clicking on the playlist tab.  The main things
to set are the size and style of each tanda in the sequence required - typically this seems to be some variation of 3 or 4 tracks per tanda in the sequence of 
some tangos, then a break such as a Waltz followed by more tangos and a milonga and then the sequence repeats.  This sequence is set using the sequence of numbers
and letters; 3t or 4T etc.  So a simple playlist might be "4T 4T 3W 4T 4T 3M".  When adding tandas to the playlist the application will check the target position's size
and style and warn if the user is about to drop a mis-matching tanda into it.

In the same Playlist settings tab there is now a **Playlist Files** section.  This is for saving or moving the current working playlist without touching the rest of the system data.

#### Playlist Save / Import

For a backup laptop, save a JSON playlist, import it on the second machine, and review missing-file warnings before the event. Use **Include cortinas** to carry over your cortina choices.

![Playlist Files controls](../images/user-guide/playlist-files.png)

- **Save Playlist** opens a normal file-save dialog.
- The filename extension controls the format:
  - save as `.json` for the native Tanda Forge playlist format
  - save as `.m3u` or `.m3u8` for grouped M3U interchange
- **Include cortinas** controls whether assigned cortinas are interleaved in the
  saved playlist. It applies to M3U/M3U8 as well as the native export.
- **Import Playlist** opens a file picker and loads either format back into the current playlist.
- For safety, playlist import is only allowed while playlist playback is idle.

#### Native JSON Playlist Format

This is the recommended format when the destination machine is also running Tanda Forge.

What JSON preserves:

- playlist order
- individual track rows
- tanda rows as tanda snapshots
- tanda names
- tanda track membership
- mismatch markers
- selected cortina set name
- ordered cortina lists, including positions deliberately left empty

What JSON still depends on:

- the destination laptop having access to the same music files
- those files being matchable by full path or, preferably, by relative path inside the configured music roots
- if the root layout changed, import also tries a unique relative-path suffix match and then a unique artist-plus-title match before giving up

If a track cannot be matched locally during import, that item is skipped and the import result reports warnings.

#### Grouped M3U / M3U8 Playlist Format

This is the portability format.  It is useful when:

- you want to move a playlist to another laptop that has the same music folder layout
- you want a format that other playlist tools can still open
- you want a simpler text-based interchange file

How Tanda Forge writes grouped M3U:

- each tanda is written as a contiguous grouped block
- group information is written using `group-title` and `#EXTGRP`
- track entries are written using relative paths where possible
- plain standalone track rows are written as normal ungrouped entries
- when **Include cortinas** is selected, cortinas are interleaved at their
  playlist boundaries
- entry paths are calculated from the folder containing the saved M3U, allowing
  music and cortina roots to be separate sibling folders

How Tanda Forge reads grouped M3U:

- contiguous entries with the same `group-title` or `#EXTGRP` are treated as one tanda
- ungrouped entries are imported as standalone track rows
- tanda boundaries behave like normal tanda gaps after import
- ungrouped cortina entries are imported like other standalone tracks; M3U does
  not preserve their Tanda Forge cortina-slot identity

What grouped M3U does **not** fully preserve:

- full tanda metadata beyond basic grouping
- playlist sequence rules
- expected tanda sizes from the configured sequence
- saved cortina slot choices
- richer Tanda Forge-specific state

So grouped M3U should be treated as a best-effort interchange format, not as the canonical archive format.

#### Cross-Laptop Use

If you are sending a playlist to another laptop, the most reliable arrangement is:

- both machines have the same relative folder structure inside the music roots
- for example both contain something like `Tango/Di Sarli/...` and `Vals/...`
- the absolute root path can differ between laptops

This is why relative paths are preferred for grouped M3U import/export.
For a library with separate `music` and `cortinas` folders, saving the M3U in
their common parent folder produces entries such as `music/Tango/...` and
`cortinas/...`. Saving it inside the music folder also works: cortinas use a
path such as `../cortinas/...`. The playlist no longer has to reside inside the
music root.

Things that can still cause warnings or skipped items:

- files missing on the destination machine
- duplicate relative paths in different roots
- a playlist built from a library that is not organized the same way on the receiving machine

For a reliable backup and restore of a playlist between Tanda Forge systems, JSON remains the recommended format. Grouped M3U is useful when you want a more portable interchange file that other playlist tools can also open.

The playlist timing values affect how one item leads into the next:
- Positive value: silence/pause before the next track or cortina starts.
- Zero: immediate handover with no added silence.
- Negative value: overlap/crossfade.  The next item starts before the current one ends, and the absolute value of the number is used as the overlap duration.  For example `-2` means about a two-second mix.

Once cortinas have been assigned to playlist slots, those slot choices are
saved with the playlist and restored the next time the app opens, whether they
came from auto-planning or manual selection. Multiple cortinas keep their order,
and deliberately empty positions remain empty after reopening. If you later change the
selected cortina set in Playlist settings, those saved slot assignments are
cleared and the playlist reassigns cortinas from the newly selected set. If you
extend the playlist with more tandas, only the new cortina rows are filled from
the current set; already assigned cortina rows stay as they were.

<img src="../images/user-guide/04-tanda-sequence.png" width="200px">

The sequence also supports grouped alternatives with independent sizes, for example:
`3T 3T 3W 3T 3T (2C 3M)`.
This means that slot can accept either a 2-track Candombe tanda or a 3-track Milonga tanda.
The sequence field validates both syntax and style letters, so any unknown letter code is flagged until it matches a configured style-family code.

Use `*` in place of a style letter to accept any style in any app language.
`1*` accepts one track, and `2*` accepts exactly two tracks, including a mix
such as one Tango and one Milonga. You can also use the wildcard in a group.
`(3T 2*)` accepts either a three-track Tango tanda or two tracks of any styles.

The playlist can be pre-built prior to the event or built one tanda at a time as the evening progresses.  Currently the system only supports one playlist
and re-opening the application will re-open the playlist ready to go.

Across the top are:
- Button to open the diversity viewer for this playlist
- Play button
- Stop button
- Contents filter - to help see all tandas by one orchestra for example
- Clear button - clear only, clear and auto-fill, or clear and auto-generate

#### Playlist diversity

Click the graph button beside **Playlist** before going live. Start with
**Tandas to review** to find sets worth auditioning, then scan the **Playlist
timeline** for shifts in tempo, vocal mix, and style. Use **Orchestra seconds** for artists that dominate
the running order. The year and tempo distributions show the overall spread.

![Playlist diversity pop-up showing tandas to review and a shared timeline for tempo, vocal mix, and dance styles](../images/user-guide/playlist-diversity.png)

**Tandas to review** counts consistency
issues separately: a mix of instrumental and sung tracks, multiple orchestras,
multiple named singers, and multiple top-level dance styles (Tango, Milonga, or
Waltz). Substyles such as Tango - Traditional still count as Tango. A tanda can
appear in more than one count. Click a
count (or **Any consistency issue**) to close the viewer and show only those
tandas in the playlist. Clear or edit the playlist filter to show everything
again. Missing singer names are not treated as an additional singer.

**Playlist vocal mix** counts sung, instrumental, mixed and unknown tandas as
shares of all scheduled playlist tandas. The strip below the tempo plot shows
where each tanda falls, with gaps for cortinas and standalone tracks. Hover
over an **Orchestra seconds** bar, or focus it with the keyboard, to highlight
that orchestra's tracks in the tempo plot.

Below the clock axis of the **Playlist timeline**, the style strip shows each
tanda or standalone track on the same time scale as the tempo and vocal mix.
Sub-styles appear in the vertical labels, and cortinas are left as gaps. The full evening fits the
panel width. A `+N` beside a style indicates additional styles in that tanda.
Hover over a block for the full style list and time range, including when the
block is too narrow for a vertical label.
Click a style bar, style label, or vocal-mix block to jump to its tanda in the
playlist.

While the contents filter is active, a **Scheduled for** divider before each
matching tanda keeps its predicted start time visible. This makes it easy to see
whether repeated orchestras are consecutive or separated across the evening,
even though the intervening tandas and cortinas are hidden.

Pressing and holding a duplicate indicator uses this same scheduled summary
layout. It shows every playlist tanda affected by the selected track or
confirmed similarity group while preserving each tanda's planned time. Choose
**Show all** or press Escape to restore the complete playlist. A short click is
unchanged: it jumps to the first affected tanda and highlights the matching
track or tracks.

During main playback, a vertical line moves across the active playlist track
to show its position within the effective audio after saved start and end trims.

### Multiple cortinas and the cortina picker

![Cortina picker opened from a playlist boundary, with search, set selection and replacement controls](../images/user-guide/cortina-picker.png)

Enable cortinas by choosing a **Cortina set** in Playlist settings. The playlist
then provides cortina positions before its tandas and after the last tanda.
A new position normally receives one track from the selected set. Each position
can hold several cortinas, played in order, or be deliberately left empty.

An **Empty tanda — Drop a track here** row is an unfilled playlist slot, not a
populated tanda. These empty placeholders do not have cortina rows between them,
so several may appear together without cortina spacing. This does not by itself
mean that cortinas have been lost. Adding a tanda to a slot gives it a cortina
position. Also, the playlist contents filter hides cortina rows; clear the
filter to see the full playlist.
When cortinas are enabled, the playlist shows a cortina position before the
first tanda, between tandas, and after the last tanda. A new position initially
receives one track from the selected cortina set.

- **Add:** click on the cortina track and then choose
  a track in the picker. It is inserted immediately after that cortina. Repeat
  as often as needed; every added track has its own headphone and **+** controls.
- **Preview:** click a track's headphone button to audition it. Headphone buttons
  in the picker preview a result without selecting it or closing the picker.
  These controls appear when headphone output is available.
- **Replace:** click the cortina's title in the playlist and choose a different
  track. Use the picker's set selector and search to find tracks from other sets.
- **Remove:** click the cortina's title, then **Remove cortina** in the picker.
  Only that member is removed. Removing the last member leaves an empty row
  so you can add one later. Playback skips that empty position and
  continues to the next tanda using the normal configured transition.

Cortinas play in the displayed order. Each starts its own configured duration
and fade cycle. The normal **Play** override lets the current cortina continue
past its timed fade; **Stop** fades the current cortina and continues to the
next cortina, or to the tanda when the list is finished. Stopping the last
cortina before a tanda keeps the configured **Gap before tanda**, including
an overlap into the end of the fade when the gap is negative. These overrides do not
carry over to the following cortina. Active and already-played members cannot
be replaced or removed during their sequence; upcoming members remain editable.

To rebuild the cortina choices, open the picker, choose a set, and click
**Auto-fill playlist cortinas**. This replaces every cortina list—including
empty positions—with one automatic selection per position. It leaves all
tracks and tandas in the playlist unchanged. This whole-playlist action is
unavailable while playlist playback is running.

Tanda Forge JSON export/import preserves the lists and explicit empty
positions. With **Include cortinas** selected, M3U export writes every cortina
in order; M3U import still treats those entries as standalone tracks.

For an alternative milonga without cortinas, open the picker and click
**Remove all cortinas**. This leaves empty cortina placeholders so the playlist
can run without cortina audio. During live playback, the action clears only
upcoming editable positions. Use **Auto-fill playlist cortinas** to bring back
the cortinas from a chosen set.

Tandas show their overall style letter and then the name of the tanda if specified followed by a summary of the artist composition, whether sung, the years of the tracks in the tanda, the range of tempos in the tanda and the duration of the tanda.

TIP - If you want to slip a final track in at the end of the evening such as a cumprasita or a venue favourite, add an empty tanda at the end, add your track of choice, then remove the cortina between it and the previous tanda and the song will simply play immediately after the last song of the previous tanda!  No need to modify the tandas in the playlist!

<img src="../images/user-guide/05-playlist.png" width="400px">

Cortinas are optional and if used, the DJ can set up sets of tracks such as Salsa, Swing, Blues or whatever and then choose which set to use for the playlist.
Once chosen, each new tanda is automatically allocated a track from that set.  Individual cortinas can be changed for any track from any set and the DJ can listen
on headphones to help choose.

To build tandas, the DJ can pick ready made tandas from one of the built-in collections in the clipboard or start building a tanda, either straight into the playlist or using a tanda designer tab in the right hand column.  

In the top right the DJ can click the display board button and a pop-out window will appear which shows the current playing track information and tanda information from the main output only. Headphone preview is never shown on the audience-facing display board. Drag the wide strip along the top of this frameless window to another monitor, then double-click the strip to maximize or restore it. This makes it easy to fill a connected TV or projector without visible window controls. Background images for this can be configured using the background images folder set in the library tab.

See the [remote display guide](remote-display-guide.md) for networked TVs and Raspberry Pi kiosks.

If no images are set up then a simple set of coloured dots will come and go on
the screen in the background instead. The fallback uses a lighter dark overlay
so its colours remain visible while the display text stays readable. Images
work better.
Some amplifiers and DSP processors buffer audio before playing it, and network
outputs such as AirPlay/Shairport can add several more seconds. Without
compensation, the audience screen may announce the next track or cortina before
dancers hear the transition. Use the **Audio/video lag** slider at the top of
**Settings > Display Board** to delay track, tanda, and cortina display changes
by 0 to 4 seconds without changing audio playback. Select **Calibrate AV lag** to open the calibration popup. Start
the click track and move the slider until each red circle flash coincides with
the click heard through the selected main output; clicks occur every five
seconds and each adjustment is saved immediately.

![Audio/video lag calibration popup with slider and click-track control](../images/user-guide/display-calibration.png)

The audience sees the separate Display Board window. Open it using the monitor button in the main toolbar.

![Separate audience Display Board showing track and tanda information](../images/user-guide/02-display-board.png)

Display text normally uses the configured base and cortina sizes. The
default-on **Shrink long display text to fit** option measures each field at
its real window width and reduces only text that would wrap poorly or exceed
its line limit. It retains the configured size whenever the text already fits.

### Collection diversity

Click the graph button in the top-right toolbar when you want to expand your
repertoire. Use **Best opportunities** and **Style gaps with available tracks**
to find orchestras or styles with enough tracks for more saved tandas. The
orchestra-by-style table shows existing coverage, and the year, tempo and style
charts help you spot gaps. Use an orchestra’s search button to bring its music
into Search and start building a tanda.

![Collection diversity report showing orchestra and style coverage](../images/user-guide/diversity.png)

### Music Styles

See also the automatic detection of high level music styles, an optional way to get a large collection ready for use even when the tracks do not have suitable metadata embedded in the files.

If your next slot calls for a traditional vals, open the **Vals** style’s context menu and choose the subtype. Set **Tanda size** to the slot’s required length, then open **Tandas** to compare ready-made sets.

The system is given a number of single letter styles such as **T** or **V** or **M**.  Each one has a name such as "Tango". Then zero or more sub-styles can be added such as "Alternative", "Contemporary", "Traditional".  The system allows tandas that match any of the sub-styles or the
main style name as valid for a playlist position marked with the single letter such as "T".

<img src="../images/user-guide/06-styles.png" width="100%">

The style names are shown as search filter buttons and all matching tracks and tandas are then shown in the search results and the clipboard.

Text search is token-aware: all meaningful words you type contribute to the relevance score across title, artist, singer, DJ notes, album, style/genre, year, and BPM. DJ notes are treated as important search text because they are intentionally written for recall; imported album and album-artist metadata are searchable but rank lower. Short tokens are matched conservatively, so a search such as `Caro` targets an actual `Caro` token rather than flooding results with loosely similar words such as `Carlos`; both `de caro` and `decaro` can match `De Caro`.

For ordinary text searches, exact text is shown before whole-word matches,
followed by prefix/substring matches and then spelling-tolerant fuzzy matches.
All query words count regardless of order: a result matching two out of two
words ranks above one matching only one, and cleaner, shorter fields rank first
when coverage is otherwise equal. For example, `Domino` ranks above metadata
containing `Domingo`, while `Victoria Hotel` fully matches `Hotel Victoria`.
The same text priority applies when **S** adds year and BPM hints: exact artist,
singer and instrumental matches are grouped first, then year and tempo rank the
closest recordings within otherwise comparable text matches.
Generated metadata is shown explicitly, for example
`singer:"Francisco Fiorentino"`, `instrumental:true`, `bpm:59`, and
`year:1941`. These terms match only the corresponding metadata;
they do not accidentally match a title or note containing the same word or
number. Typing plain `instrumental` yourself remains an ordinary text search.

The **Tanda size** control in the Search column affects tanda results only. It
lets the DJ limit the tanda search to tandas of a specific size such as `3` or
`4`. Setting it to **Any** removes that size filter, so tandas of all lengths
can appear in the search results.

Right Clicking (or press and hold) a style pill button will show the sub-styles if available allowing specific searches for "alternative" tracks and tandas.
Long-pressing a style pill (about 1 second) opens the same sub-style menu.

<img src="../images/user-guide/07-search-styles.png" width="400px">

Note, that the sub-styles can be used not only for "Nuevo" or "Traditional" or "Contemporary" but could be "Stompy" and "Lyrical" and "Slow" or "Fast" or whatever might be useful.  The DJ just decides whether to use named collections to track say Lyrical tandas or whether to use styles and then use the search filters.  Whichever works for them.


### Modes

Use **Preparation** to audition candidates, **Edit** to correct several tracks in succession, and **Live** to run the event. Check the mode before clicking a track during the evening.

The system uses modes of operation to make the application easy to use or safe.

<img src="../images/user-guide/08-mode.png" width="200px">

- **Live** is for DJing on the night.  The only music that will play is what's next in the playlist.
- **Preparation** is for exploring your collection whilst building tandas or playlists.  Clicking on a song plays it immediately.
- **Edit** similar to "Preparation" mode but the editor window stays open allowing the DJ to click a song and quickly adjust the data or see the album it's from etc.

### Controls

See playlist image above.

In live mode, to start the playlist, the DJ can click the small "play" button at the top or click a tanda summary in the playlist.  If the chosen tanda starts with a
cortina, and if cortinas are in use, the system will play that cortina before the tanda begins.

If the DJ clicks an individual track in **Search** or **Clipboard** while
nothing is playing in **Live** mode, Tanda Forge asks for confirmation and
opens the performance cue. Press **Space** or **Enter** to start, or **S** to
stop and cue the track from the beginning again. The track plays on its own,
and **Performance Here** marks the resume point in the playlist. To blank the
audience board during the performance, use **Clear display text** at the
bottom-right of the playlist.

<img src="../images/user-guide/performance-cue.png" width="500px" alt="Performance cue for 9 De Julio with Close, Stop, and Play now controls">

If the DJ clicks an individual **playlist** track while nothing is playing in
**Live** mode, playlist playback starts from that track using the normal
playlist rules.  That means the track starts immediately unless it is the
first track of a tanda with a lead-in cortina, in which case the lead-in
cortina still plays first.

In **Preparation** mode, clicking any playlist track always starts that exact
track immediately, even if another playlist track is currently playing.  It
does **not** insert the lead-in cortina first when you do this.

The stop button will cause a fade out and stop of the playlist.  Pressing play again will resume the playlist.

While a cortina plays, **Stop** starts its fade and continues the playlist.
If the next item is a tanda and **Gap before tanda** is negative, its first
track mixes into the end of that fade. **Play** lets the cortina play to its
end. You can still press **Stop** after choosing **Play**.

Each track has a headphone icon shown next to the elipsis menu button if headphone output has been configured.  The system will try to ensure headphone output is not the live
output when setting up but some systems can present the same output under different names such as "Default" and "Main speakers" and the app has no way to spot this so it is 
still possible to set both to the same output but hopefully the DJ knows they have done this and manage the use of headphones appropriately!

The compression slider when available will mix the reduced "dynamic range" version of the song with the normal track allowing some or all of the compression to be used.  Under 
normal use the DJ should set this to 0%.

<img src="../images/user-guide/09-now-playing.png" width="500px">

When the DJ wants the evening to finish automatically they can set the
`Remaining Tandas` number first and then enable the control when ready. The
field stays editable even while the option is off, so the display board does
not briefly announce the wrong countdown while the DJ changes the value. The
field supports `0` to `4` and defaults to `1`.
The current tanda counts as `1`, so:
- `0` means stop after the current tanda;
- `1` means stop after the next tanda;
- higher values keep counting down one tanda at a time until the stop point is reached.

If cortinas are enabled, playback still includes the final cortina after the
stop-triggering tanda. Display behavior is:
- the final-tanda countdown line appears only when more than one tanda remains;
- once the actual final tanda starts, the board shows only the final warning, not
  both a countdown and a duplicate final-tanda message;
- the audience display uses the full style or sub-style label, then a slightly
  larger normalized artist line, and then an optional `Singer:` line when singer
  metadata exists;
- the progress line shows `Playing N/M`.
- lead-in cortinas before counted-down tandas stay normal ("Cortina" + "This tanda: {style}" with the artist on the next line);
- while tracks in the counted-down tandas are playing, the bottom-right area adds
  a localized countdown line such as "Last two tandas";
- while tracks in the actual final tanda are playing, that countdown line sits
  above the localized "This is the last tanda" message;
- the final cortina after that tanda shows only "That's all folks";
- after that final cortina ends and playback stops, the display remains on "That's all folks" until new playback/display state replaces it.

During normal playback, the bottom-right `Next tanda` line now includes the
next tanda style and artist summary, for example `Next tanda: Tango from Di
Sarli`. If the upcoming tanda has more than one distinct normalized artist, the
artist part becomes the localized equivalent of `Various artists`. The display
uses a smaller size and wider right-aligned line there so it is less likely to wrap.

<img src="../images/user-guide/10-last-tanda.png" width="500px">

To end the evening partway through a tanda, open the playing tanda in the
playlist editor and confirm the live edit. Remove the upcoming tracks you
want to skip, then click **Done** to close the editor and apply the changes to
this playlist. You can leave the saved library tanda as it is. The current
track and earlier tracks are locked. If a track affected by your edit starts
before you click **Done**, the app rejects the change.

Set **Remaining Tandas** to **0** and enable the last-tanda control. If you
shortened a three-track tanda while its second track was playing, the board
shows **This is the last tanda** with the revised **Playing 2/2** count.
Playback then plays the final cortina if one is assigned.

To finish with a different track, such as *La Cumparsita*, add it to the
current tanda as the final track. You can also put it in a new one-track tanda
immediately after the current one and remove the cortina between them in the
picker. In that case, set **Remaining Tandas** to **1** so playback reaches
the new tanda before ending.

For live performances, there is a second playlist checkbox: "Stop after this tanda for a live performance".  This behaves differently from the "last tanda" option:
- the tanda plays normally;
- the following cortina plays normally;
- during that tanda and cortina, the display board shows no bottom-right tanda text;
- after the cortina finishes, the playlist pauses instead of ending;
- the DJ can then click confirmed one-off tracks from Search or Clipboard for the performance itself;
- when the DJ later presses Playlist **Play**, Tanda Forge replays that same cortina and then continues into the next tanda/item in the playlist.

That checkbox can be turned on before the tanda starts or while that tanda is
already playing. If it is enabled during the tanda, the stop still applies
after that tanda's following cortina.

Tip: create a named clipboard collection such as `Show`, `Performance`, or the
name of the act, and put the required performance tracks into it ahead of time.
Then, when the moment comes, the DJ can switch straight to that collection and
the required one-off tracks are immediately available.

### Menus

When a track catches your ear, use **C** to keep it in the active collection, **T** to work it into a tanda, or **P** to place it in the running order. Check the tooltip for the action on that row.

The application uses compact letter menus on tracks and tandas as a safer
alternative to dragging and accidentally dropping items during live playback.

The available menu items are:

- **S — Search similar**: available for tracks and tandas outside the Playlist,
  and for tracks inside expanded tandas and the tanda editor. It fills the Search
  field with relevant metadata such as artist, year, tempo and notes, then starts
  the search. Results are scored and ranked, and can be navigated with the
  **Jump to** letters. These use the title by default, but the DJ can select the
  artist or year column instead.
- **FT — Find tandas**: available for a track when it is used in at least one
  saved tanda. It searches for the tandas containing that track, including
  tandas containing matching versions of the recording. In the tanda editor it
  is shown only when the track is also used in another tanda.
- **C — Add/send to clipboard**: sends a track or tanda to the current clipboard
  destination: **General** when a built-in collection is in focus, or the open
  writable user collection. In a tanda editor, **C** removes the track from the
  tanda and sends it to the clipboard. For Playlist items, **C** copies a tanda,
  but removes a standalone track or a track inside a tanda from its unlocked
  playlist position after sending it to the clipboard.
- **P — Add to playlist**: sends a track or tanda to the marked playlist target,
  or to the end of the playlist when there is no target. Style or size mismatch
  warnings may be shown, but do not block the action. A track is appended to the
  currently open playlist tanda when possible; otherwise Tanda Forge creates or
  uses the next suitable tanda slot. This allows a playlist to be built from a
  mixture of complete tandas and individual tracks.
- **T — Add/edit tanda**: for a track, sends it to the currently edited tanda. If
  a tanda editor is open inside the Playlist, the track is appended there and
  that editor stays open. Otherwise, Tanda Forge switches to the Tanda Designer
  and appends it to the open draft, creating one when needed. For a tanda in
  Search, Clipboard or Playlist, **T** opens that tanda for editing.
- **E — Edit track**: opens the track editor. The **S** buttons beside individual
  values add those fields to Search, allowing searches that combine values such
  as artist, year and tempo.
- **R — Remove**: removes a track or tanda from a writable collection or removes
  a tanda from the Playlist. In a tanda editor it removes the track, leaves an
  empty slot and does not send the track to the clipboard. Removing a tanda from
  a playlist leaves an empty placeholder so the playlist sequence is retained.
- **M — Move/mark**: in Clipboard, moves an item to another writable collection
  (or copies it when the source is a smart collection). In Playlist, it marks a
  tanda or track as the target for replacement or swapping. Marking may be
  unavailable while an item is locked by playback.
- **X — Cross-swap with marked**: shown on an unlocked playlist tanda when a
  different tanda is marked. It sends the current tanda to the marked position
  and brings the marked tanda to the current position. Style and size warnings
  may be shown, but do not block the swap.

In addition, the menu buttons - circles with the elipsis in it ("...") - can be coloured white which indicates either a full or partial overlap with the current playlist.  Clicking the button 
opens the menu as normal but also causes the playlist to scroll to the first instance of the track or tanda that overlaps.

Within Playlists:

<img src="../images/user-guide/13-menu-playlist-tanda.png" width="500px">

<img src="../images/user-guide/12-menu-playlist-track.png" width="500px">

Within Collections:

<img src="../images/user-guide/14-menu-collection-tanda.png" width="500px">


### Collections

Create a collection called **Late-night options** and send candidates there from Search. Reopen it during the event when you want a shortlist ready to audition.

**Needs review** is a temporary Clipboard collection for tracks that still need
a style decision after automatic style analysis. Select **Review** in
**Settings → System → Style** to open it in Edit mode. Click a track to listen,
choose its style and save. Each confirmed track leaves the collection. After the
last one, the Clipboard returns to **General**. See [Classify unstyled tracks
and review the results](#classify-unstyled-tracks-and-review-the-results).

<img src="../images/user-guide/11-collections.png" width="500px">

All collections can hold tracks and tandas.  The DJ can add any named collection in addition to the built-in ones and can view any combination of them at the same time. 
The music style such as Tango or Vals can be controlled through the "Search" column's style options and can be set to "Any" or any combination of styles.  The DJ can add
more styles into the configuration page and then classify songs or tandas using the new styles for use later.

The built-in collections are:

- **General**: A general purpose dumping ground for possible playlist tandas or tracks and where cleared out tandas from the playlist are sent.
- **New**: A collection of the last 100 tandas saved (edited or created) and the last 100 tracks added to the system
- **Top**: Each time a tanda or track is played all the way through it is counted and this collection shows the ones with the highest counts - i.e. your most commonly played
- **Lowest**: As for "Top" but of the lowest counts, i.e. the ones you seldom play - perhaps help the DJ to re-discover forgotten classics.
- **Available**: Working with the graph of the playlist's diversity, this collection contains tracks and tandas that are by artists and styles not yet included in the playlist.  I.e. if 
some "Di Sarli" Tango tandas are in the playlist, there will be no "Di Sarli" Tango tandas shown in the available list but his Waltzes and Milongas might be.  This helps offer quick options
that will increase the artist diversity within the playlist.
- **Unstyled**: A read-only list of visible music tracks whose current style is
  blank or `?`. It appears only while such tracks exist and is intended to make
  manual metadata cleanup easier; it does not analyse or predict musical style.

All are dynamic meaning they change their contents as the DJ works.

Ideas for named collections might be some tandas that you like to play at the end of an event, or crowd-pleasers etc.

All collections can be filtered by both the "search" style and any text such as song titles or artist names using the "filter" in the collections column.

All non built-in collections including **General** can be cleard with a single click of the **Clear** button.

Tandas and tracks can be moved from one collection to another and to General by default using the **M** menu option and if there are multiple possible targets, it will offer a picklist otherwise if there is only one writable (i.e. not build-in rule based collection) then it will not prompt and will just move.

### Filter by tanda rating

On short notice, use Rating to surface familiar favourites while keeping the running order intact.

![Search panel with Rating expanded](../images/user-guide/search-rating.png)

Open **Rating** beside **Tanda size**, below the search styles, choose **At least**, **Exactly**, or **At most**, and click a star position from 1 to 5. The filter applies to tracks and tandas in **Search and Clipboard**, including collections. The Playlist stays unchanged.

**At most 3** includes 1-, 2-, and 3-star ratings, excluding unrated entries. Choose **Unrated** to find those instead. A track inherits the highest rating of every saved tanda containing it: a track in both a 2-star and a 5-star tanda counts as 5 stars, even if only the 2-star tanda is in your current collection. Ratings are recalculated when a filtered collection is rendered.

Close the Rating disclosure to save space; its summary still shows the active condition. The **Clear** button beside the summary stars or **Any rating** removes it while preserving other filters. Changing collections preserves the rating filter. The rating filter resets when the app restarts.

### Library maintenance

Tanda Forge stores its library in a SQLite database named `tanda-player.db`.
An AI coding agent such as ChatGPT Codex can locate the active data folder and
follow natural-language instructions to inspect or update tandas and track details
in bulk. For example, it can find duplicate tandas, retain the preferred rated
version, report metadata disagreements, or apply a consistent correction across
many tracks.

Before making changes, ask the agent to confirm the active database and create
a backup. Ask it to preserve relationships between tables and verify database
integrity after the changes. Avoid bulk maintenance during live playback.
See [Export and Backup](#export-and-backup) for the built-in backup options.

Tanda Forge also handles some bulk edits directly. For example, use the built-in
style rename to change **Waltz** to **Vals** across tracks, tandas, playlists,
and the app’s screens. See [Manage Styles](#6-manage-styles-optional).

### Export and Backup

To share tonight’s running order, save a playlist. To share reusable sets, export tandas. For recovery after disk loss, use **System Export** and keep a separate backup of your source audio.

![System Export and Import controls](../images/user-guide/system-transfer.png)

There are three different import/export areas in the app and they serve different purposes:

- **Playlist Files** in **Settings > Playlist**
- **Export Tandas** in **Settings > Library**
- **System Export / Import** in **Settings > Library**

They are deliberately separate because they back up different levels of information.

#### 1) Playlist Files

Use this when you want to save or move the current playlist only.

- save as JSON for the highest-fidelity Tanda Forge playlist backup
- save as grouped M3U/M3U8 for broader interoperability
- optionally include assigned cortinas in M3U/M3U8; their paths and the music
  paths are resolved from the folder containing the saved playlist
- import either format back into the current playlist

After a successful import, Tanda Forge closes Settings and returns to the normal
workspace with the Playlist tab active, so the imported result is immediately
visible. A cancelled or failed import leaves Settings open for another attempt.

JSON playlist files retain saved-master tanda identity. When importing an older
JSON file that predates that identity field, Tanda Forge safely relinks a tanda
to the database only when its name, styles, rating, instrumental state, and
ordered tracks exactly match one unique saved tanda. Changed or ambiguous
tandas remain playlist-local snapshots instead of overwriting a saved master.

This does **not** back up your whole library database, saved tandas collection, waveform cache, compressed cache, or all app settings.

#### 2) Export Tandas

Use this when you want to preserve your curated saved tandas without exporting the whole application.

What **Export Tandas** includes:

- saved tanda definitions
- tanda names
- tanda styles
- tanda ratings
- tanda track membership
- portable track references for matching on another machine

What it does **not** include:

- the audio files themselves
- playlist state
- waveform images
- compressed playback files
- application settings
- logs

This is useful when:

- you have built up good tandas and want to archive them
- you want to move tanda curation separately from the rest of the app state
- you want a smaller export than a full system backup

#### 3) System Export / Import

Use this when you want a complete backup or a machine-to-machine restoration of the app state.

What **System Export** includes:

- database records
- saved tandas
- playlist persistence state
- waveform cache
- compressed cache
- playable AIFF/AIF compatibility cache
- logs
- persisted application settings
- only Tanda Forge-managed data files; Electron runtime cache folders such as `DawnCache` are excluded and recreated automatically

What it does **not** include:

- the external music files in your configured music folder
- the external cortina files in your configured cortina folder
- the external display-image files in your configured background-image folder

This is the right option when:

- you are backing up the working state of the application
- you are moving to another laptop and want the same database and caches
- you want the easiest restore path after corruption or accidental reset

System Export now runs in the background after you choose the destination
folder. You can keep using the app while the backup is written. If you try to
close the app before it finishes, Tanda Forge warns that the backup is still
running.

While the backup runs, the same card shows a live checklist of the managed app
data entries being copied. Each completed item receives a green circular tick,
so you can see which parts are done and which part is currently in progress.

#### Practical Recommendation

Choose the export/import path based on what you are trying to preserve:

- **Current playlist only**: use **Playlist Files**
- **Saved tandas only**: use **Export Tandas**
- **Everything about the app state**: use **System Export / Import**

If in doubt, use **System Export** for backup and **JSON playlist export** for sharing or transferring a currently prepared playlist.

### Working With Tandas

For a dancer’s request, send the recording to Designer with **T** and choose **Complete Tanda** to keep it as an anchor. Audition the suggested companions, then add the tanda to the intended playlist slot.

![Tanda Designer and its draft controls](../images/user-guide/designer.png)

There are several ways a tanda can be created or filled:

- **Use an existing tanda from Search**: click **P** to send it to the playlist, **C** to send it to the active clipboard collection, or **T** to open it in the Tanda Designer for editing first.
- **Use an existing tanda from a clipboard collection**: click **P** to place it in the playlist, or **T** to open it in the Tanda Designer.
- **Build a tanda from individual tracks**:
  - from **Search**, use **P** on a track to add it into the playlist. The app will create or continue a tanda there as needed.
  - from **Search**, use **T** on a track to append it to the tanda currently
    open in Playlist, or to the Tanda Designer when no playlist tanda is open.
  - from a **clipboard track**, use **P** to add it into the playlist or **T**
    to append it to the currently open playlist tanda, falling back to Tanda
    Designer when no playlist-hosted editor is open.
  - from a **playlist tanda**, use the per-track send actions to move a track out to the clipboard or into another tanda slot.
- **Auto-fill can create tandas automatically** when rebuilding a playlist and no saved tanda fits the required slot.
- **Generate Tanda** in the Tanda Designer builds a fresh draft from tracks and
  orchestras not already used in the playlist. A marked playlist tanda slot
  supplies the required style and size; otherwise the Search style selectors
  and default tanda size are used. On a saved tanda, Generate creates a separate
  draft and does not update the saved tanda.
- When a tanda has at least one track and is below the target size, the action
  becomes **Complete Tanda**. It preserves your tracks and fills the remaining
  preferred-size slots with cohesive candidates. Generate again on the completed
  tanda to cycle its suggested surround: an offered combination is not repeated,
  although one of its tracks may occur in a different combination. If none is
  available, your tracks remain and the app reports **No similar tracks found**.
  The action remains **Complete Tanda** after the slots are filled because the
  draft still combines your manual anchors with generated suggestions.
- Use **T** from Search or Clipboard to add to the tanda open in the
  playlist-hosted editor. If no playlist tanda is open, **T** adds to the open
  Tanda Designer draft, creating and opening one when needed. Use **P** as the
  explicit playlist destination; if no playlist tanda is open, Tanda Forge
  creates the next tanda in the trailing playlist slot and opens its editor.
- Generation keeps fine-grained styles together when possible: a Traditional
  seed is completed with Traditional tracks, and an Alternative seed with
  Alternative tracks. The broader family is used only when the exact style does
  not contain enough distinct tracks to fill the tanda.
- This is useful when a dancer requests a particular song or orchestra and you
  need a coherent tanda quickly: add the requested track first, check that its
  style is selected, then choose **Complete Tanda**. The requested track remains
  fixed while Tanda Forge looks first for compatible tracks from the same
  orchestra and style, then applies the normal vocal character, singer, year,
  and tempo cohesion rules. Playlist diversity exclusions do not remove the
  requested orchestra from this completion search.
- Completion is also a collection-exploration tool. Start with a recording you
  have not programmed recently and cycle **Complete Tanda** to hear it in
  different plausible contexts. Previously offered generated combinations are
  remembered for the current draft: an individual track may return in a new
  combination, but the same generated set is not offered twice.
- Tracks added manually at any stage become anchors. Generated tracks remain
  replaceable. If tracks are removed or an extended tanda is reduced to the
  preferred size, manual anchors are compacted and retained before new tracks
  fill every remaining slot. If no valid untried completion exists, the anchors
  remain untouched and **No similar tracks found** is shown.
- The completion history lasts only for the current draft. It resets when the
  manual anchors change, the draft is cleared, or the tanda is saved. Saving
  turns it into a normal database tanda; until then, clipboard-only drafts show
  an unsaved pencil and will be lost on exit, while playlist-local snapshots are
  retained with the playlist.
- **Add to Playlist** is available on every designer tanda. It uses a marked
  playlist target first, then the first empty slot, then the playlist end, and
  warns before allowing a style or size conflict. The added playlist tanda is
  independent of later edits or regeneration in Designer.
- If Designer is selected manually while a playlist target remains marked, its
  style context follows that slot. Opening Designer with `T` follows the source
  track/tanda style instead. Clicking another style explicitly overrides either.

Once a tanda is open in the **Tanda Designer** or the playlist-hosted tanda editor, it can be changed in several ways:

Each populated track row shows its BPM at the end when BPM metadata is available.

Unsaved tandas sent to a clipboard collection display a pencil warning. The
collection remembers its reference, but the unsaved tanda itself is not stored
in the database and will be lost when the app closes. The app asks for
confirmation before closing while any unsaved tanda remains.

- click tracks to audition them in Preparation or Edit mode
- open the per-track **…** menu to edit the track, search for similar tracks,
  or use **Find tandas** when the track also belongs to another saved tanda
- use the menu's clipboard action to send a track to the clipboard and leave an
  empty slot, or its remove action to leave an empty slot without changing the
  clipboard; compact action letters and tooltips follow the selected language
- use the track move buttons in the editor to re-order tracks inside the tanda
- use the headphone button beside a populated track to audition it through the
  configured secondary output without changing the tanda
- send more tracks into the open tanda from Search or Clipboard
- change the tanda name and other tanda-level details
- click **Save** to keep the tanda

During live playback, the tanda that is currently playing can be opened for
editing after a confirmation. The playing track and all tracks already played
remain locked, but upcoming tracks can be removed, replaced or reordered. When
the edit is saved (either by replacing the saved tanda or saving it as new), the
playlist keeps that edited tanda and playback uses its revised upcoming tracks.
For example, removing the third track while the second is playing makes the
tanda finish after the second track. Past playlist tandas remain locked.

Editing a tanda from inside the playlist does not immediately change its saved
master. Tanda Forge creates a playlist-local version as soon as that tanda is
changed:

- **Done** closes the editor and keeps the changed version only in the current
  playlist. It survives an application restart, but is discarded when that
  playlist is cleared or replaced.
- **Save** writes the current contents back to the tanda's original saved
  master. If that master already exists and the contents changed, Save asks
  whether to **Save as new** or **Replace existing**. Save as new preserves the
  original master and gives the variation its own database identity; Replace
  existing updates the original. Cancel returns to editing. If the tanda was
  constructed only in the playlist and has no master, Save promotes it directly
  into a new saved tanda. An unchanged existing tanda saves without prompting.
- Collections hold references to saved master tandas. Therefore saving changes
  to an existing master updates that tanda wherever the master is used, while
  independently modified playlist-local versions remain independent until
  they are saved.

An amber pencil badge on a playlist tanda means that it contains unsaved local
changes. Its tooltip says whether the tanda differs from a saved master or
exists only in the playlist. This is separate from the red **!** warning for a
wrong style or track count, so both badges can appear at once. If you undo the
playlist changes so that the tanda once again matches its saved master, clicking
**Done** clears the pencil automatically; you do not need to save it.

For example, near the end of an evening a DJ may discover there is time for one
more song and add **La Cumparsita**, or another traditional track, to the final
tanda. The result might deliberately have too many tracks, mixed styles, and an
unsaved pencil badge. Choosing **Done** is valid: the extra track remains in
that evening's playlist without altering the reusable saved tanda. Clearing or
replacing the playlist later discards that one-off version.

When no tanda draft is currently open, the first track sent with **T** opens a
new empty tanda at the configured default size and occupies its first slot.
Further tracks sent with **T** are added to the next slots of that same tanda in
the order sent. The **P** action remains the separate playlist-building path.

Deleting or removing a tanda depends on where you are looking at it:

In a playlist tanda's compact menu, **C** copies the tanda to the active
clipboard collection and leaves the playlist unchanged. The localized remove
letter (for example **R** in English) asks whether to send the tanda to the
active clipboard collection before removing it, remove it only from the
playlist, or cancel. Either removal choice leaves an empty playlist slot.

- **Delete a saved tanda itself**: open it in the Tanda Designer with **T**, then click **Delete**. This removes the tanda record, so it disappears from collections and can no longer be used in playlists.
- **Remove a tanda from a clipboard collection only**: use **R** on the tanda in that collection. This removes it from that collection view, but does not delete the tanda from the library if it still exists elsewhere.
- **Remove or delete from the playlist editor**: click **Delete tanda** to choose
  **Remove from playlist** or **Delete from database**. Removal clears only that
  playlist slot and keeps the saved tanda. Database deletion permanently removes
  the saved master from collections and every occurrence in the current
  playlist. For a tanda that exists only in the playlist, **Delete from
  database** is not shown because there is no saved record; the tanda does not
  need to be saved. The playlist keeps its sequence
  shape by leaving an empty placeholder slot. The tanda row's **R** action remains
  the quick remove-only path.
- **Delete a tanda seen in a collection**: as a safe rule, use **T** to send it to the Tanda Designer and then use **Delete** there.

Re-ordering can happen in more than one place:

- **Inside a tanda**: use the move controls in the Tanda Designer or playlist-hosted tanda editor.
- **Between playlist positions**: use the playlist tanda move/swap controls to reposition tandas in the running order.
- **Between clipboard collections**: use **M** to move a tanda from one collection to another.

### Now Playing

![Now Playing](../images/user-guide/15-now-playing-waveform.png)

The bar across the top of the app shows the song now playing.  As well as the artist and title etc. it also shows the "waveform" of the song's loudness over time.  In modes other than 
"Live" clicking somewhere on that waveform will skip the playback to that position either forwards or backwards.  This is useful to quickly assess if there is singing in a song when 
classifying or simply to hear how a track ends.

Waveform images are derived cache files stored beside the database, rather than
binary data inside it. Selecting a track normally loads its existing cache; if
one is genuinely missing or invalid, the app can regenerate it on demand.

Below the now playing text is a compression control.  "Compression" in this context is a dynamic-range compression in which the quieter parts of the track are made louder - almost as loud
as the loudest parts of the song.  This removes the dynamic effects the orchestra intended but is useful when there is a lot of chatter on the dance floor, perhaps at the start of a new
tanda or song as it makes the details otherwise lost stand out.  The DJ does not need to turn up the amplifier or mixer's volume control which might make the louder parts too loud and painful to hear.  This in turn allows those who wish to dance to hear the music's beat or details well enough to start dancing.  Once the chatter dies down
the DJ can return the dynamic range by reducing the compression level back to zero.

## Playlist

Review the running order from top to bottom before the event. Use the filter to check how far apart two appearances by the same orchestra are, then clear the filter to restore the full running order.

![Playlist panel showing the imported running order and playback controls](../images/user-guide/playlist.png)

### Playlist tanda badges

Read the badges before starting a tanda or replacing it. The example shows an
auto-generated tanda above a playlist-only variation that exceeds the slot size.

![Playlist rows with the blue A, amber pencil and red exclamation badges](../images/user-guide/playlist-badges.png)

| What you see | What it means and what to do |
|---|---|
| Blue **A** | Tanda Forge generated the tanda from library tracks. Audition it and use **Save** if you want to keep it as a reusable tanda. The badge letter follows the UI language. |
| Amber **✎** | The version differs from its saved master or exists only in this playlist. Hover over the pencil to see which. Use **Done** to keep a one-off change in the current playlist, or **Save** to keep it in the library. |
| Red **!** | The tanda’s style or track count differs from the configured slot. Hover over the row to compare the expected and actual values. Move or edit the tanda if the mismatch was accidental. A pencil and a mismatch can appear together. |
| Style letter or **?** | The large letter identifies the tanda’s style family. A question mark means there is no single style code to display. Check the track styles if you expected a single family. |
| Duplicate dot indicator | A solid dot marks a repeated whole tanda. A split dot indicates that some tracks are repeated. Click to jump to a match, or hold to review affected tandas with their scheduled times. |

The red **!** checks a tanda against its playlist slot. The [Playlist diversity](#playlist-diversity) report checks the tracks *within* each tanda for consistency.

A playlist can be built up as required and then cleared using the **Clear** button.  This button will offer to just clear or to clear and re-fill.

### Clear and Auto-Fill

Before replacing the running order, save it so you can return to it. Choose **Clear and auto-fill** to draw on established tandas, or **Clear and auto-generate** to build from individual tracks. Review the result before going live.

![Playlist Clear options and Cancel](../images/user-guide/clear-options.png)

- Click **Clear** in the playlist header to open playlist clear options.
- Choose **Clear playlist** to empty the list without changing configuration.
- Choose **Clear and auto-fill** to rebuild the playlist from your saved tandas
  and sequence rules until projected playback reaches the configured end time.
- Choose **Clear and auto-generate** to ignore all saved tandas and construct a
  fresh playlist entirely from library tracks. It follows the configured tanda
  sequence and sizes, strongly preferring tracks from the same orchestra with
  consistent instrumental/sung and singer metadata, then close years and tempos.
  Those preferences relax progressively only when the library cannot otherwise
  fill a slot.
- At the bottom of **Settings → Playlist**, the **Auto-generation** section sets
  the minimum time between tandas by the same orchestra. This is a firm rule for
  both auto-fill and auto-generation: at 60 minutes, another D'Arienzo tanda
  cannot be selected until its projected start is at least 60 minutes after the
  previous D'Arienzo tanda. Set it to 0 to disable the rule.
- If no suitable tanda is available for a slot, the app builds an ad-hoc tanda
  from similar tracks (same style first, then progressively relaxed matching).
- An auto-generated tanda has a localized letter badge at the left of its
  playlist row (for example **A** in English). Review its tracks and choose
  **Save** if you want to keep it as a reusable database tanda; saving removes
  the auto-generated badge.
- Generation still builds from tracks rather than choosing saved tandas. If the
  resulting tracks exactly match a saved tanda in the same order, the playlist
  links to that known tanda and shows neither the pencil nor auto-generated badge.
- Auto-generation aims for one tanda per orchestra before repeating orchestras
  and uses a single orchestra whenever enough suitable tracks exist. Collection
  popularity therefore does not by itself make prolific orchestras dominate.
- The same orchestra-diversity priority applies when auto-fill selects from
  saved tandas: unused orchestras and pure tandas take precedence over repeats.
- Auto-fill never reuses a track title already present in the generated playlist.

If the tanda sequence configured uses a grouped option such as "3t 3t 3w 3t 3t (3m 3c 3f)" (where 'c' might be Candombe and 'f' might be Foxtrot) then a tanda matching any of those styles will be picked or built if required.

## Track Meta data

If several recordings have inconsistent orchestra credits, open the editor with **E** and use the artist field’s **S** button to find related entries. Switch to **Edit** mode for a series of corrections.

Any track data can be modified by using the **E** menu option which opens the editor or alternatively if doing many, set the mode to **Editor** which will keep the editor window open allowing single clicks on tracks to load the data for editing.

Each field can be modified and can also be used to add to a search for similar items using the **S** button next to each field - the current field value is appended to the search

Field labels and supporting text use softer colours from the selected theme so
editable values stand out.

For entered BPM, automatic estimates and confirmed tap-tempo corrections, see
[BPM values in the track editor](#bpm-values-in-the-track-editor).

To remove an unwanted track, open it in the editor and choose **Delete track**.
After confirmation the track is logically removed: it no longer appears in
searches, restored collections, tanda building, playlist playback, or auto-fill,
even after later rescans. The confirmation includes an optional, unchecked choice
to also delete the audio file from disk. If the operating system does not grant
permission to remove the file, Tanda Forge reports that error but still keeps the
track removed from the app. Tandas and saved playlists that referenced the track
are marked invalid so they cannot be played accidentally.

To undo a logical deletion, open **Settings → Library** and scroll to the
**Un-delete** section at the bottom. Select tracks using the checkboxes beside
their title and artist, then choose **Restore selected tracks**. Referencing
tandas and playlists become usable again only when none of their tracks remain
deleted or missing. This cannot recover an audio file that was deleted from disk.

![Edit track popup for Taconeando, showing imported and derived style and BPM, the values in use, and the Derived BPM / correction field](../images/user-guide/track-editor-analysis.png)

In this example, the imported values are **Tango - Traditional** and **64 BPM**.
Analysis produced **Tango** and **63 BPM**. The **Using** text shows which
values Tanda Forge currently applies to searches and tanda suggestions.

## Automatic BPM measurement

Automatic BPM analysis is optional and off by default. It estimates a tempo for
music in your library and for tracks added by later imports or **Scan Music**.
It uses local audio processing; no separate plugin installation or cloud service
is needed. Cortinas are excluded from the automatic BPM queue.

### Enable and choose which BPM to use

If your imported tempos are already curated, choose **Default only** so analysis can supply missing values. Check an unexpected estimate against the music before correcting it.

![System BPM controls and analysis queue](../images/user-guide/bpm-settings.png)

Open **Settings → System**, find the **BPM** panel, and enable automatic
analysis for future imports. Use **Analyse all tracks** to process or reanalyse
music already in the library. Imported, manually entered and derived values
are stored separately. Choose the source policy in the same panel:

| Policy | Value used |
|---|---|
| **Default only** | Manual entry, then imported value, then derived result. |
| **User preferred** | Manual entry, then derived result, then imported value. |
| **Always** | Enabling resets to the derived result; subsequent manual edits take priority. |

Disabling analysis stops new processing and retains the selected values.
Re-enabling **Always** starts a new derived baseline; changing preference,
pausing/resuming or reanalysing does not discard subsequent manual choices.
Without a result or a subsequent manual value, **Always** can show no BPM.

### Where the selected BPM is used

The effective BPM is used for numbers beside tracks, the BPM ranges shown for
tandas, BPM searches and tempo matching, track-based **S — Search Similar**
hints, tempo summaries, and the tempo comparisons used in tanda/playlist
suggestions and ordering. Changing the preference or saving a correction updates
the value used throughout these workflows. BPM values are shown and used as whole numbers; the number is not a measure
of certainty.

BPM analysis does not change the recording, playback speed or pitch. It does not
create beat grids or synchronise two tracks. The editor's field-specific **S**
button searches the value in that field, which can differ from the effective BPM.

### Background progress, pause and retry

The System section shows analysed and unsuccessful track counts. New analyses
start in Preparation or Edit mode while main playback is stopped, and wait
during library scanning. An analysis already running may finish after playback
starts or you pause the queue.

Use **Pause analysis** to stop starting new analyses while continuing to use the
selected BPM values. **Resume analysis** continues the queue. Pending work is
picked up after restarting the app, provided analysis is enabled and not paused.
Use **Retry unsuccessful tracks** after resolving a missing or unreadable file,
or to try a track for which no usable tempo was found. New files must first be
added to the library through an import or scan.

### Disable automatic BPM analysis

Uncheck **Enable automatic BPM analysis** in **Settings → System** to stop
starting new analyses. Imported, derived and manual values are retained, and
the source policy remains in effect. An already running analysis may finish.
Use **Pause analysis** for a temporary pause without changing enablement.

### BPM values in the track editor

The **BPM** field accepts typed values or **Tap**. When analysis is enabled,
use **Derived BPM / correction** to enter and confirm a correction without
changing the entered BPM. Clear the correction to use the analyser result again.
Source details show the entered, corrected and derived values and identify the
value currently used. Reanalysis retains later manual edits. Re-enabling
**Always** resets their active priority to the derived baseline.

### Accuracy and listening checks

**Automatic BPM measurement is not 100% accurate.** Musicians are human and can
vary the tempo slightly across a song; a short tapped passage and a whole-track
estimate may reasonably differ. The analyser can also choose the wrong pulse
or subdivision. Half- and double-time ambiguity is a recognised issue across
current tempo-estimation and beat-tracking research, so compare counting levels
as well as numbers. Listen before relying on a surprising result, and use a
confirmed override when needed.

For the musical reasoning, relevant diagrams and research references, read
[How Tanda Forge measures BPM](bpm-measurement.md).

<a name="style-analysis-guide"></a>

## Automatic style analysis

Tanda Forge uses the optional standalone
[Tango Audio Engine rhythm classifier](https://github.com/davidgoddard/tango-audio-engine).
Obtain a compatible executable for your platform from the
[engine’s GitHub releases](https://github.com/davidgoddard/tango-audio-engine/releases)
when a build is available. This integration supports Tango Audio Engine 0.52.0.

If you’ve imported a large collection of tracks with missing embedded style tags, the engine can
give you a head start. The Tanda Audio Engine feature was designed around traditional tango music, and works well on alternative too but depending upon rhythmic complexity in those tracks it may make more mistakes or put more into review, and can
analyse the whole music library or focus on unstyled tracks. When it makes a
confident prediction, depending upon your selected policy, it can use it as the track’s 
style. When it’s unsure, the track goes into **Needs review** so you can listen
and decide.

Depending on your collection, this can bring thousands of classification
decisions down to fewer than a hundred tracks to review. You may be able to
start building tandas within about an hour of importing your entire un-styled collection. 

This style recognition marks the tracks as Tango, Vals or Milonga, you can then use **Search Similar** on a recording
you like to find candidates with the same style and tempo (and year and artist etc.). Keep the style filter on to
stay within that style.

### Set up the engine

For an imported folder of tracks with missing genre/styles, download the Tango Audio Engine executable, configure the engine for use in Tanda Forge, select **Default only**, and analyse unstyled tracks. Use **Review** to listen and confirm the dance style where a decision is still needed.

![System Style engine and review controls](../images/user-guide/style-analysis.png)

1. Download the compatible executable for your operating system from the separate
   [Tango Audio Engine releases](https://github.com/davidgoddard/tango-audio-engine/releases)
   page. The engine is a separate download. If it comes in an archive, extract it first.
2. In **Settings → System → Style**, select **Choose executable…** and pick the
   downloaded engine executable. Tanda Forge checks its version and the FFmpeg
   installation used by the app.
3. Wait for **Ready**, or select **Test configuration** to repeat the check and see
   the result. The app remembers the executable path across restarts.
4. Check **Enable automatic style analysis** and choose how to use the results.

**GitHub repository** opens the project, **Downloads** opens its releases page,
and **Check for releases** shows the latest public release GitHub reports and
whether this version of Tanda Forge supports it.

### Choose what to analyse

- **Default only** keeps confirmed and imported styles ahead of engine suggestions.
  Select **Analyse unstyled tracks** to replace the Style queue with visible music
  tracks that currently lack an effective style.
- **User preferred** uses a confirmed style first, then the engine suggestion,
  then the imported style. **Confirmed, then derived** uses a confirmed style
  first, followed by the engine suggestion. Both offer **Analyse all tracks**
  for the existing music library.

Automatic analysis applies the selected policy to newly imported music. If a
recording is queued for both BPM and style, one engine invocation supplies both estimates.
Up to eight engine jobs can run at once. New jobs wait for preparation mode
with main playback stopped and no library scan or maintenance in progress.
Tanda Forge's built-in BPM analyser handles BPM jobs when the engine is unavailable.

Style progress counts against the current queue. **Processed** includes tracks
that need review and unsuccessful attempts, with failures shown separately.
Use **Pause analysis** to suspend processing temporarily and **Retry unsuccessful
tracks** to queue failures again.

### Classify unstyled tracks and review the results

1. Switch to **Preparation** mode and stop main playback. In **Settings → System
   → Style**, confirm the engine is **Ready** and **Enable automatic style analysis**
   is checked.
2. Choose **Default only**, then select **Analyse unstyled tracks**. This queues
   the tracks currently missing a style and leaves existing styles in place.
3. Watch **Processed** and **Queued** to follow this run. You can select **Pause
   analysis** to review results partway through, or wait until the queue finishes.
4. Select **Review** once it becomes available. Settings closes, the app switches
   to **Edit** mode, and the **Needs review** collection opens in the Clipboard.
5. Click a track to hear it and open its editor. Listen, choose a **Style**, and
   select **Save**. The track leaves the review collection once its style is
   confirmed. Repeat for the remaining tracks.
6. After the last review, the collection disappears and the Clipboard returns to
   **General**. If you paused analysis, stop main playback, return to **Settings
   → System → Style**, and select **Resume analysis** to continue the queue.

#### Understand the results

The classifier suggests top-level Tango, Waltz/vals or Milonga, mapped to your
configured base styles. Imported tags, confirmed choices and suggestions are
stored separately. Blank and `?` tags count as missing.

**Needs review** means the engine completed analysis and left the style decision
to you. In **Default only**, the review collection contains tracks that still
have no effective style. **Retry unsuccessful tracks** is for analysis failures.
Confirmed styles are preserved during reanalysis.

**Unstyled** counts tracks without an effective style. The count drops as tracks
receive a usable suggestion or a confirmed style. A track waiting for review can
appear in both **Unstyled** and **Needs review**.

Treat the engine’s base style as a first pass. In the track editor, you can
refine any track’s style with a subtype such as Traditional, Contemporary or
Alternative, or replace its style entirely. Save your choice to confirm it.
You can manage the available style families and subtypes in **Library setup**.

## Initial Setup

Follow the Library setup flow from adding roots to checking readiness. If you are migrating an old Tanda Player collection, expand the optional legacy steps before scanning.

![Library setup flow with configuration, migration, analysis and readiness steps](../images/user-guide/library-setup.png)

### 1) Choose Library Root Folders

You need at least one music folder and, for a full DJ setup, a cortina folder.

1. Open **Settings** (gear icon).
2. In **System**, click **Add Music Folder** and choose a folder.
3. (Optional) Click **Add Cortina Folder** and choose a folder.
4. Follow the **Library setup flow** shown in **Settings > Library**.
5. If migrating from an older Tanda Player system, review style mappings and use **Legacy Import** first.
6. If you intend to use compression, first check **Enable live compression control** in **Settings > System**. Then run **Startup Flow** to scan music/cortinas and build waveforms. Compressed cache preparation runs only when compression is enabled.
7. Finish with **Verify library readiness**.
8. If you later want to unload a configured folder, use **Remove** beside that root in **Settings -> Library**.
   - Tanda Forge shows a confirmation with the affected track, tanda, and playlist counts first.
   - Confirming removal deletes that root's scanned tracks from the library database.
   - Any dependent tanda or playlist is marked invalid so the consequences remain visible and deliberate.

> **Copy library folders** and **Move library folders** consolidate the selected
> Music, Cortina, and Background roots beneath a new empty destination. Multiple
> roots of the same type are merged into `Music`, `Cortinas`, or `Images`; files
> with colliding names are preserved using numbered suffixes. Copy keeps the old
> files but switches Tanda Forge to the new merged location; Move also attempts
> to delete the old folders. Keep a verified backup. When
> the copy or move finishes, close and restart Tanda Forge before using playlists
> or tandas. Then rescan each relocated Music or Cortina library (or run
> **Startup Flow**) and finish with **Verify library readiness** before resuming
> normal use.

### 2) Importing Legacy Data

If you are migrating from the previous system:

1. Open **Settings > Library**.
2. Review **Style Families** and **Show legacy styles** if you need to remap old style names.
3. Use **Legacy Import**.
4. This imports legacy tandas and metadata into the database so titles, artists, years, BPM, trims, loudness, and tandas are immediately available.
5. Then run **Startup Flow** to scan the files properly and build the derived assets.
6. Finish with **Verify library readiness**.

This is intentionally separate from the resumable startup flow because legacy import replaces tanda data rather than simply repairing caches.

### 3) Restoring From a Full Backup

If you have a previous **System Export**:

1. Open **Settings > Library**.
2. Click **Import System**.
3. Confirm the replacement.
4. Restart or continue using the restored system state.

This restores the full application data root, not just a playlist or tanda file.

### 4) Rebuilding After Database Loss

If the database has been erased or corrupted and you do **not** have a full system backup:

1. Re-add the music and cortina roots if needed.
2. If you have old-system data, review style mappings and run **Legacy Import** first.
3. Run **Startup Flow**.
4. Wait for music scan, cortina scan, waveform generation, and (if compression is enabled) compressed cache preparation to finish.
5. Run **Verify library readiness**.

### 5) Importing a Playlist Onto Another Laptop

For a second laptop with access to the same music library layout:

1. Export the playlist from the first laptop:
   - use JSON for the most faithful Tanda Forge transfer
   - use grouped M3U/M3U8 for broader compatibility, selecting **Include
     cortinas** when the receiving player should play them
2. Copy the playlist file to the second laptop.
3. Ensure the second laptop has the same relative music and cortina folder
   layout. Keeping the M3U in the common parent of those folders is the clearest
   portable arrangement.
4. Open **Settings > Playlist** on the second laptop.
5. Use **Import Playlist**.
6. Review any warnings about missing or ambiguous files.

If your goal is to move the whole application state rather than just the playlist, use **System Export / Import** instead.


### 2) Select Audio Outputs

Before dancers arrive, verify the main speakers and headphones separately at a safe level. Two device labels can point to the same physical output.

![Main and headphones output controls](../images/user-guide/audio-routing.png)

1. In **System**, choose **Main Output** and **Headphones Output**.
2. Headphone output enables previewing tracks without sending them to the main speakers.

### 3) Set Language

1. In **System**, choose **Language**.
2. UI labels, menu shortcuts, and tooltips update based on the selected language.

### 4) Playlist Timing

In **Settings -> Playlist**, the gap/timing controls work as follows:

1. **Gap between tracks** controls transitions inside a tanda and between playlist items when there is no cortina.
2. **Gap before tanda** controls the handover from a cortina into the first track of the next tanda.
3. **Gap before cortina** controls the handover from the last track of a tanda into the cortina.

For all three controls:

- Positive values add silence.
- `0` means no added silence.
- Negative values create overlap/crossfade between the outgoing and incoming items.

Scheduled times use trimmed track lengths, the gaps or overlaps above, and each
planned cortina's playable length. A timed cortina's fade is part of its
play time. The estimated playlist finish includes the closing cortina, whose
last track normally plays to its trimmed end. Unassigned cortinas use the
configured duration until a track is chosen. Manual stops, pauses, and cortina
overrides during playback can change the actual finish.

### 4) Adjust Trim Padding (Optional)

1. In **System**, set **Trim padding (sec)** to extend auto-detected track trims.
2. Use this if song tails feel too short i.e. gets cut-off at the start or end.

### 5) Configure Playlist Defaults (Optional)

For a repeating programme, enter a sequence such as `4T 4T 3W 4T 4T 3M`. The sequence gives each playlist slot a target style and length, while the default size gives a new draft a starting point.

![Tanda sequence field and syntax hint](../images/user-guide/playlist-settings.png)

1. In **Settings → Playlist**, set **Default tanda size** beside **Tanda sequence**,
   and set your start time in **Schedule**.
2. Choose a **Cortina Set** and **Duration** if you use cortinas.

To reset playback counters, use **Settings → System → Collections → Clear play
counts**. This control is separate from playlist sequence and tanda size.

### 6) Manage Styles (Optional)

Use **Styles** in **Settings -> Library** to add or remove style labels used for filtering and sequence rules.

- You can define aliases in the style input using `;` or `/`.
- Example: `Waltz;Vals;Valse`.
- The first value (`Waltz`) is the canonical style pill.
- Other values are aliases used to map imported/scanned genres back to the canonical style.
- Click an existing style row to load it into the input for editing.

### 7) Automatic BPM Measurement (Optional)

Open **Settings → System → BPM** to enable it and choose
whether entered or derived BPM values should be used. See
[Automatic BPM measurement](#automatic-bpm-measurement) for disabling, progress
and track-editor overrides, or [how the measurement works](bpm-measurement.md)
for the illustrated explanation.

## Importing legacy data

Use the optional migration branch of the [Library setup flow](#initial-setup) to review old style aliases, import the legacy records and then scan the audio files.

If key files from an old Tanda Player are available in the location the user identifies as the music and cortina source, the system will provide a button to allow importing the legacy data so that the DJ does not have to re-create all their tandas and fix up track data.

Before importing, set up the mapping of the legacy style names to the style names the new app should use for filtering and playlist construction. This is done in **Settings -> Library** under **Style Families** / **legacy style review**.

In **Library -> Style Families**, click **Show legacy styles** to view distinct classifier-derived styles from `library.dat` (`classifiers.style` plus optional `classifiers.sub-style`), how often they appear, and whether they currently map to an existing canonical style. Values with no classifier style are shown as `?`.
For each legacy style row:

- choose an existing canonical style in the dropdown to map this legacy value as an alias, or
- fill **Code / Base style / Alias** and click **Add as new style** to create and map that legacy value immediately.
- mappings are remembered per legacy root and automatically reused on future imports.

When importing legacy tandas, legacy names equal to `Auto Generated Tanda` or `Saved Auto-Generated Tanda` are intentionally cleared so the app can show its richer dynamic artist-summary label instead (including simple quote/dash/spacing variants of those labels).

Although the old legacy data does include information about trims and loudness, Tanda Forge uses different analysis and audio-level handling from the older Tanda Player. Because of that, you should still run **Startup Flow** or at least the relevant **scan** step after a legacy import so Tanda Forge can analyze the real files using its own current pipeline.

In **Settings -> Library**, the controls are grouped by purpose and tied together by a **Library setup flow** guide:

- **Library setup flow** shows the normal path:
  - configure roots,
  - optionally review legacy styles and run **Legacy Import**,
  - rejoin the normal path at analysis,
  - finish with **Verify library readiness**.
  - Each step can be expanded from the left-hand flow. The right-hand panel then
    shows the real settings section(s) for that step. If no music root is
    configured yet, the roots step opens by default; otherwise the steps start
    collapsed.
  - The legacy-style review step includes a **Done reviewing styles** action so
    you can explicitly move on once you have checked or skipped the mappings.

- **Startup Flow** runs the recommended end-to-end setup in one action.
  - It scans music and cortinas, generates missing waveform PNGs, and precomputes compressed companion files.
  - The phase line ends with a ticked **Done** step when the workflow finishes successfully.
  - It is safe to run again after a shutdown or interruption; finished scans and cache work are reused where possible.
  - The one-stop setup card now mirrors scan and compression progress directly in that area and shows a rough time-remaining estimate for the current step once enough progress has been observed.
  - This is the recommended path after adding roots for the first time or after using **Erase Database**.
- **Legacy Import** is now a separate one-time migration step.
  - Use it only if you are bringing tandas and metadata across from the old system.
  - It is separate from **Startup Flow** because it replaces existing tanda data rather than behaving like a resumable rebuild step.
  - Import and root removal run in the background with percentage progress.
    Stop main playback and leave Live mode first. Main playback and Live mode
    remain unavailable until the operation (or its confirmation) finishes.
    Failed imports roll back database changes; errors are shown beside the action.
  - It uses `library.dat` / `cortinas.dat` metadata to prefill the database immediately, including legacy title, artist, singer, vocal/instrumental state, year, BPM, and style-related fields.
  - Re-running **Legacy Import** reloads those metadata values from the legacy files and overwrites the corresponding values already stored in Tanda Forge for matched tracks. In practice, this means edited title / artist / year / style / BPM / notes and related legacy-managed fields are replaced by the legacy values again.
  - Because of that overwrite behavior, **Legacy Import** is normally best treated as a one-time migration step.
  - It matches legacy file references against the configured roots defensively, so small path-format differences such as slash style, letter case, Unicode composition, or an extra parent prefix do not stop the metadata/tanda link-up.
  - It still expects the follow-up scan/setup step for final analysis consistency.
  - After legacy import, the follow-up scan uses the files on disk for Tanda Forge's own analysis, waveform generation, and cache building, but it does **not** overwrite the imported/stored editable metadata for already known tracks during a normal rescan.
- **Verify library readiness** is the final check.
  - It verifies the current database, not the unimported legacy files sitting on disk.
  - If the database is empty, it will now tell you to import legacy data or run a scan first.
  - A zero-trim result is informational: it means no qualifying leading or
    trailing silence was detected, and it does not prevent readiness.
  - Diagnostics lists unusually short or heavily trimmed tracks for review.
    Select a track to see its full waveform, audition the original or proposed
    trimmed playback, or preview its opening and ending. Drag the start/end
    controls and choose **Save trims** to override the measured points without
    modifying the audio file. **Reset to measured** restores the last scan result;
    **OK** hides only the current warning, while **Delete track** uses the normal
    recoverable track-removal workflow.
  - The result includes compressed-audio eligible, ready, and missing counts so
    a missing compressed companion cannot be hidden behind a generic failure.
  - If loudness or gain is incomplete for an otherwise unchanged track, the next
    scan retries that track instead of reusing the incomplete analysis.
- **Library Scan** refreshes the database, analysis, and waveform PNG cache from the music and cortina folders.
- Re-running **Scan Music** or **Scan Cortinas** imports newly discovered files, removes tracks whose files have disappeared, and skips overwriting stored editable metadata for already known tracks.
- If a library contains tracks analysed by an older version of the analysis
  pipeline, Tanda Forge shows a reminder at startup. Run **Scan Music** and
  **Scan Cortinas** outside a live session to refresh the affected tracks.
  **Remind me next time** brings the notice back on the next startup if any
  tracks still need refreshing. **Dismiss for this version** hides it for this
  library until a newer analysis version is available.
- Playback does not support audio filenames containing literal URL escapes such
  as `%20`. These files can appear in the library after a scan but fail to play.
  Before scanning, rename files such as `Lisboa%20-%20Final%20Edit.m4a` to
  `Lisboa - Final Edit.m4a`. If the file is already in the library, rescan the
  relevant folder after renaming it.
- In normal use, this means a rescan should skim quickly over existing known files and only do real work for genuinely new or changed files. If you add one CD's worth of tracks, the scan should mostly skim the existing collection and then spend its effort on that newly added material.
- A normal rescan can still fill in metadata for a track if the stored Tanda Forge field is blank and the rescan can now read a non-blank value from the file or imported metadata source.
- **Remove** beside a configured root unloads that folder from the library after an explicit warning about the tracks removed and dependent tandas/playlists invalidated.
- If you intentionally want to rebuild track text fields from stored tags after parser changes, use **Re-parse Stored Metadata** instead of a normal scan.
- **Re-parse Stored Metadata** rebuilds title, artist, artist summary, and singer from already stored tag data.
  - Use this after parser changes or metadata cleanup when you want to refresh credits without rerunning ffmpeg analysis, waveform PNG generation, or compressed-cache work.
- **Audio Similarity**, immediately after Re-parse Stored Metadata, is a
  post-setup maintenance panel for opening or generating the similarity report.
  It is separate from folder configuration because it operates on an already
  scanned library.
- **Derived Caches** manages the expensive on-disk cache files.
- **Library Maintenance** contains database-only cleanup.
- **System Export / Import** backs up or restores the complete application data folder (database, caches, logs, and persisted settings).
- **System Export** must be written outside the active Tanda Forge data folder. Exporting into a subfolder of the live data directory is blocked to prevent recursive self-copy and runaway disk usage.
- The startup update popup is informational only. It points you at the GitHub releases page but does not auto-update the app.

The legacy migration card is shown separately from the resumable startup flow, and the remaining scan/cache/maintenance/backup tools sit inside one shared manual-tools area so their optional/manual role is clear.

AIFF/AIF and Apple Lossless (ALAC) M4A files are supported even when
Electron/Chromium cannot play the source directly. Tanda Forge uses FFmpeg to
create a transparent WAV copy in the playable-audio cache and plays that cached
copy. The original file and its tanda references are not modified. M4A files
are checked first: directly playable AAC remains unchanged, while ALAC uses the
compatibility cache.

After startup and after library scans or restores, Tanda Forge also warms that
playable cache in the background for known AIFF/AIF tracks that do not already
have a cached WAV. This reduces first-play delays over time, while the existing
on-demand conversion path remains available as a fallback. M4A files are not
included in background warming: an ALAC WAV is created only when playback first
requests that track, then retained for subsequent playback until cached files
are erased.

If you intend to use compression, check **Enable live compression control** in **Settings > System** before running **Startup Flow**. Startup skips compressed cache preparation when this setting is disabled.

If **compression** (dynamic range reduction) is enabled, the system can generate compressed files on demand when a track starts, but this may cause a short delay or CPU spike. Clicking **Precompute compressed cache** renders those compressed companions in advance. This takes a long time, but it is optional and only needed if compression will be used.

If you want to keep the cache files on disk but do not fully trust them, use **Verify cached files**. This checks waveform PNGs and compressed cache files, removes broken or incomplete entries, and leaves valid cached files in place. Use **Erase Cached Files** only if you want to remove those derived files entirely and force them to be rebuilt later.

**Erase Database** now removes only the database records. It does not remove waveform or compressed cache files. After using it, run **Startup Flow** to rebuild a complete working library from the configured roots.

For one-off metadata cleanup outside the app, there is also a standalone repair utility:

```bash
node scripts/repair-instrumental-markers.js --db /path/to/tanda-player.db --dry-run
node scripts/repair-instrumental-markers.js --db /path/to/tanda-player.db
```

This scans the `tracks` table for title or artist values with a trailing `instrumental` marker, strips that marker cleanly even when it is written with dotted separators or followed by trailing qualifiers such as remaster/short tags, clears `Singer`, and forces the track's instrumental flag on.

In **Settings -> Diagnostics**, the app shows the actual `ffmpeg` and `ffprobe` paths it is using and whether each one came from the bundled app resources, a custom tools folder, or the system `PATH`.

- Normal behavior is to use the bundled binaries shipped with the app.
- If that is not possible on a particular machine, use **Choose FFmpeg tools folder** and select a folder containing `ffmpeg` and `ffprobe` (or `ffmpeg.exe` and `ffprobe.exe` on Windows).
- Resolution order is: bundled binaries, custom tools folder, then system `PATH`.
- You do not need to patch files directly into the installed app folder.

## Tips and Good Practices

- Use the clipboard as your “sandbox” for experimenting with tandas.
- Use styles to keep a consistent flow (e.g., Tango → Vals → Milonga).
- Preview cortinas with headphones so you don’t interrupt the room.
- Use the playlist start time to plan your evening and estimate timing.
- Set a playlist **expected end time** (Settings → Playlist) so auto-fill knows
  when to stop, including sessions that end after midnight.

## Compression Slider Behavior

If conversation masks a quiet opening, raise the current item’s compression mix just enough to hear it. Use the [Now Playing waveform and controls](#now-playing) to locate the slider.

If **Enable live compression control** is checked in Settings -> System, the
now-playing panel shows a **Compression** slider.

- The slider is for the current item only. Each new song or cortina starts with
  the mix back at `0%`.
- If playback starts before the compressed companion file is ready, the slider
  is temporarily disabled and displayed as `0%`.
- When the compressed companion becomes available, the slider is enabled again
  and can then be raised deliberately by the DJ.
- About 20 seconds before the effective end of the item, the app automatically
  returns the mix to `0%` so fade-outs are not corrected upward.
- If compression is disabled in Settings, no compressed companion files are built.

## Diagnostics (If Something Seems Off)

If a track ends unexpectedly early, open **Suspicious track lengths** and compare its measured duration and trims. Audition the proposed trim before saving an override.

![Diagnostics controls for reviewing short and heavily trimmed tracks](../images/user-guide/diagnostics.png)

Check **Settings → Diagnostics** for:

- Audio tool locations (ffmpeg/ffprobe)
- Waveform paths and test button
# Audio similarity and duplicate recordings

If Search shows two transfers of a favourite recording, compare the same relative passage in the report. Check affected tandas before choosing which version to use in a particular slot.

Tanda Forge 0.4.0 adds a local audio-similarity report. Open **Settings →
Library → Audio similarity report**, then choose **Generate report**. The first
run decodes each active music track after its saved start/end trims; later runs
reuse unchanged analysis data while analysing newly imported or changed tracks.
The report enters its progress state as soon as generation starts, and you can
leave it open to see progress or cancel it. Large-library comparison runs in
short cooperative batches so the application remains usable while it works.
The status changes from track analysis to a pair-comparison percentage, then
explicitly confirms when report generation is complete. An unreadable track is
reported without discarding successful work.

![Audio-similarity candidate groups and matching controls](../images/user-guide/17-audio-similarity-matching.png)

*Audio-similarity candidates show each recording's waveform and metadata,
highlight differing fields, identify affected tandas, and provide the available
match or **No match** decisions.*

The report presents confidence-ranked candidate groups. Groups still needing a
decision remain visible under **To review**, which is open by default but can be
collapsed. Confirmed matches and groups whose relationships have all been
rejected move into **Matched or reviewed**, which is closed by default and lists
the most recently processed decision first. A score is
evidence, not proof: only tracks with the same source-file hash are labelled as
exact file duplicates. Play any member to compare it; starting a similarity
preview first stops anything playing on the main output, using the configured
stop fade. Seeking changes the
shared percentage used when the next member starts. Only the current preview
shows **Stop**; starting another preview, reaching the end, encountering an
error, or leaving the report resets the old control to **Play**. Confirm either
the same recording or the same composition by checking the versions that truly
match. Unchecked versions are left outside the confirmed relationship. Reopening
the report restores those checkboxes from the saved decision, and the heading
shows a result such as **3 of 4 matched**.

### Partial confirmations and completing a candidate group

A green **Confirmed Match** tag means that the candidate contains at least one
saved confirmed relationship; it does not necessarily mean that every track in
the card has been classified. Read it together with the count in the heading:

- **2 of 3 matched** means two tracks form a confirmed relationship and the
  third track still needs a decision.
- A partially confirmed card remains under **To review**, because at least one
  relationship involving an unchecked track is still unresolved.
- When every member has been included in an appropriate confirmed group, or all
  remaining candidate pairs have been rejected, the card moves to **Matched or
  reviewed**.

To finish a partially confirmed card, use whichever workflow matches what you
hear:

1. If the remaining track belongs to the same broader relationship, check it
   along with the already confirmed tracks and choose the appropriate broader
   confirmation, such as **Confirm same performance / alternate recording**.
2. If it matches only one track, check exactly that pair and confirm the
   relationship for those two.
3. If it does not match another track, check exactly those two tracks and choose
   the single **No match** action. The confirmation names the pair. Repeat for
   any other unresolved pair involving that track.

For a previously rejected pair, selecting exactly those two tracks changes the
action to **Reconsider**. **Withdraw confirmation** removes the displayed saved
confirmation so the relationship can be reviewed again.

Relationships may be nested. For example, first select two interchangeable
files, elect their master, and confirm **Identical versions**. Then select those
two plus a third transfer and confirm **Same performance / alternate
recording**. The report retains both the two-track identical subset and the
broader three-track recording group and displays both decisions on the card.
After the first step the card deliberately remains under **To review** as **2 of
3 matched**; after the broader three-track decision it becomes **3 of 3
matched** and moves to **Matched or reviewed**.

Each group has a strongly coloured edge/header and its own collapse control.
Collapsed groups stay collapsed when the report or application is reopened, so
reviewed groups can remain out of the way until deliberately expanded.

Confirmed groups participate in the normal duplicate icons and auto-fill
exclusions even when their titles or orchestras differ. Manual playlist changes
remain unblocked. Holding a duplicate icon shows only corresponding playlist
entries and leaves that focused view in place. Choose **Show all** or press
Escape to restore the full playlist.

Normal track search shows only the elected master from a confirmed **Identical
versions** group. Confirmed transfers, remasters, or cleaned versions of the
same recording also occupy one search result; assigning it opens the version
picker so the preferred recording can still be chosen. Different performances
remain separate search results.

When a track is used in a saved tanda, a number at the right of the track text
shows the count. Tracks with no uses omit both the number and **Find tandas**
menu action. This is a count of distinct saved tandas in the library database,
not just tandas currently in the playlist, clipboard, or designer. A tanda is
counted only once even if it happens to contain more than one matching file.

The count includes tandas that use the selected track or any
DJ-confirmed **Identical** or **Same recording** copy, transfer, remaster, or
cleaned version. Those relationships may overlap: Tanda Forge follows the
complete connected recording family before counting. Broader **Same orchestra**
and **Same composition** relationships are deliberately excluded because they
represent different performances rather than another version of this song.

Open the track menu and choose **Find tandas** to replace the Search results
with that exact family of recording versions and switch to the Tandas tab,
where every saved tanda containing one of them is shown. Switch back to Tracks
to inspect the versions included in the lookup. The number and the displayed
tandas come from the same database lookup, so they remain consistent.

Using the headphone button on a same-recording search result opens all available
versions, each with its own headphone button and stable number. The assignment
picker presents the same numbered order, so a version auditioned as, for
example, **#3** can be selected immediately when adding the track to a tanda.

A normal click on a duplicate indicator still opens and scrolls to the relevant
playlist tanda. Tanda Forge expands it and briefly outlines the exact matching
track. This also works when the playlist version has different title or artist
metadata but belongs to the confirmed group.

The comparison table shows metadata and file provenance without ranking audio
quality. Selecting an editable metadata value immediately copies it to all
other members. **Undo metadata copy** in that comparison window restores each
copy in reverse order. The undo history is discarded when the window closes
and is not shown at report level or retained between sessions. Technical
identity, path, duration, trims, and analysis fields cannot be copied. After a copy, the open table is
rebuilt immediately so its values and difference colouring reflect the save.
Album remains visible as useful provenance, but it is read-only in this view so
a track cannot be moved into another album through similarity metadata assignment.
Each track-column heading also has **Edit track**, which opens the normal track
editor when all compared values need correction rather than replication. The
comparison remains open behind the editor and returns when the editor closes;
successful saves refresh it with the updated values.

**Show affected tandas** loads uses only when requested. Each tanda uses the
familiar ordered track-row layout with a play button per track and highlights
the matched position. Above it, a bordered list of artist/title/album summaries
lets you audition the confirmed alternatives. The version currently in that
tanda position has its radio button checked and is strongly outlined. Selecting
another radio button replaces only that position after confirmation, preserves
the rest of the tanda, and refreshes both the tanda and choice list after the
save succeeds. With many affected tandas, the popup remains bounded to the app
window and its content scrolls beneath the fixed heading rather than making the
window continually taller.

When adding a track from Search or a Clipboard collection to a tanda, confirmed
available alternatives are offered before anything changes. The originally
selected recording is included and preselected. Use the headphone icon to
audition through the configured headphone output, select one radio button, then
choose **Apply**, or cancel without changing the tanda. Merely suspected matches and
hidden recordings are not offered. Byte-identical alternatives do not interrupt
the add flow. Different transfers, remasters, or cleaned recordings remain a
choice because their sound may fit a tanda differently. Different performances
by the same orchestra and same-composition performances by another orchestra
are labelled as separate relationship classes; all confirmed classes continue
to protect playlist construction from accidental repetition. With no confirmed
alternative, the normal one-click add continues unchanged.

Each track in a similarity candidate displays a compact waveform below its
path. Click a point on any waveform to set the shared percentage for that
group; every waveform playhead moves to the same relative point. The currently
playing comparison seeks immediately, and subsequent **Play** actions begin at
that relative point. Focus a waveform and use the left/right arrow keys for
five-percent adjustments. This is a relative comparison, so recordings with
different durations may not land on precisely the same musical instant.
The group heading lists its distinct candidate titles beside the match count,
so collapsed groups remain identifiable without reopening them.
When confirming **Identical versions**, elect a **Master** beside one included
track. If none is elected, Tanda Forge opens a master chooser and explains that
the selected version will be assigned silently; the confirmation continues
only after a selection is made.

**Hide** removes a version from normal library/search and new tanda/playlist
selection without deleting it or changing existing references. It also removes
that version from outstanding similarity candidates; a candidate with fewer
than two visible tracks disappears from **To review**. Hidden tracks remain
visible in a management section at the bottom of this report and can be restored
there. **No match** applies to one pair, so select exactly two tracks before
using it.

## Importing more than one legacy collection

For a second archive, start from the same [Library setup flow](#initial-setup) and review that source’s style mappings before importing.

Each legacy import retains a source identity and displays its source path on
imported tanda summaries. You can import collection A and then collection B;
their tandas remain separate even if filenames, metadata, or tanda names
overlap. Reimporting the same source updates its deterministic records rather
than adding another copy, and it does not delete older imported tandas. Existing
imports made before source tracking remain valid. If an external source later
becomes unavailable, already imported tandas are retained.

## Search-index upgrade

The first start after upgrading to the indexed-search database automatically
builds local search indexes for existing tracks and tandas. No library rescan or
manual conversion is required, and audio files are not modified. Subsequent
track edits, scans, imports and tanda changes keep the indexes current.
