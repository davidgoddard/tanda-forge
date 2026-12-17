# **Tanda Forge** User Guide

Use this guide to set up a music library, prepare a running order, and DJ an event.

- Set up your system, styles, and folders → [Initial Setup](#initial-setup).
- Prepare a set → [Playlist Setup](#playlist-setup), [Search and Clipboard](#search-and-clipboard), and [Playlist](#playlist).
- Run an event → [Modes](#modes), [Controls](#controls), and [Now Playing](#now-playing).
- Bring in an older library → [Importing Legacy Data](#importing-legacy-data).
- Move or recover your work → [Export and Backup](#export-and-backup).

## Overview

Tanda Forge plays your local music and keeps your track edits, saved tandas,
collections, and current playlist in its library. Start by choosing your audio
outputs and music folders. Then explore your recordings, build tandas, and
shape the running order for the room.

![DJ workspace showing Search, Clipboard, and Playlist](../images/user-guide/01-workspace.png)

- **Search (left)** finds tracks and saved tandas. Its style, rating, and tanda
  size controls help narrow the choices.
- **Clipboard (middle)** keeps ideas within reach. Use it to gather
  favourites, shortlist alternatives, or cue up a performance collection.
- **Playlist and Tanda Designer (right)** are where you arrange the evening and
  work on individual tandas.
- **Settings (top-right gear)** is where you set up the system, library,
  playlist, and Display Board.

<img src="../images/user-guide/03-main-buttons.png" width="200px" alt="Main toolbar controls">

The top toolbar also opens fullscreen, the Display Board and collection
diversity, changes the theme, and closes the app. When an update is available,
**Open releases page** opens GitHub. **Later** dismisses the notice for the
session, and **Skip this version** remembers your choice across restarts.

### Screen font size (zoom)

To enlarge form fields, labels, help text and feedback, use **Form text and
labels** in **Settings → System**. The setting takes effect immediately and
is remembered when you reopen Tanda Forge.

The app supports normal browser-style zoom controls so you can change the on-screen font size and layout density:

- **macOS**:
  - Increase size: `Command` + `+`
  - Decrease size: `Command` + `-`
  - Reset to default: `Command` + `0`
- **Windows / Linux**:
  - Increase size: `Ctrl` + `+`
  - Decrease size: `Ctrl` + `-`
  - Reset to default: `Ctrl` + `0`

### Modes

Use **Preparation** to audition and build, **Edit** to make a series of
metadata corrections, and **Live** to run the event. Preparation plays a
clicked track immediately. In Edit, the track editor stays open as you select
tracks. Live protects the playlist and asks before cueing a one-off track
from Search or Clipboard.

<img src="../images/user-guide/08-mode.png" width="200px" alt="Preparation, Edit, and Live modes">

### Menus

Open **…** on a track or tanda to see its compact letter actions. The letter
is a button label and its tooltip names the action. You can do the normal DJ
workflow through these menus without dragging items between panes.

| Action | Use it to |
|---|---|
| **S** | Search for similar music using what you know about this track or tanda. |
| **FT** | Find saved tandas containing the track or a confirmed matching recording. |
| **C** | Send a candidate to the active Clipboard collection. On a playlist tanda, this copies it. On a track in an editor or unlocked playlist position, it moves the track out. |
| **P** | Send a track or tanda to the Playlist. A mark takes priority when you’re replacing a position. |
| **T** | Open a tanda for editing, or add a track to the open tanda. |
| **E** | Open the track editor. |
| **R** | Remove an item from its collection, playlist position, or open tanda. |
| **M** / **X** | Mark a playlist position, then cross-swap it with another tanda. In Clipboard, **M** moves or copies an item to another collection. |

The available actions depend on the row and mode, and the abbreviations
follow the app language. A bright **…** can also indicate playlist overlap.
Opening that menu jumps to the first overlapping playlist item.

<img src="../images/user-guide/13-menu-playlist-tanda.png" width="180" alt="Letter actions in a playlist tanda menu">

## Initial Setup

Follow the Library setup flow from adding roots to checking readiness. If you are migrating an old Tanda Player collection, expand the optional legacy steps before scanning.

### System

#### Select Audio Outputs

Before dancers arrive, verify the main speakers and headphones separately at a safe level. Two device labels can point to the same physical output.

![Main and headphones output controls](../images/user-guide/audio-routing.png)

1. In **System**, choose **Main Output** and **Headphones Output**.
2. Headphone output enables previewing tracks without sending them to the main speakers.

#### Set Language

1. In **System**, choose **Language**.
2. UI labels, menu shortcuts, and tooltips update based on the selected language.

#### Adjust Trim Padding (Optional)

1. In **System**, set **Trim padding (sec)** to extend auto-detected track trims.
2. Use this if song tails feel too short i.e. gets cut-off at the start or end.

#### Automatic BPM Measurement (Optional)

Open **Settings → System → BPM** to enable it and choose
whether entered or derived BPM values should be used. See
[Automatic BPM measurement](#automatic-bpm-measurement) for disabling, progress
and track-editor overrides, or [how the measurement works](bpm-measurement.md)
for the illustrated explanation.

### Library

#### Manage Styles (Optional)

In **Settings → Library → Style Families**, define the style name, its
sequence code, and any sub-styles you want. For example, give Tango code
**T** and add **Traditional** and **Alternative**. You’ll use those codes
when defining playlist slots and the named styles when searching.

<img src="../images/user-guide/library-style-families.png" width="100%" alt="Style families with their playlist codes and sub-styles">

Use consistent style names on your tracks. If your old collection uses
different names, review the [legacy style mappings](#importing-legacy-data)
before importing so those names land in the families you want to search.

#### Choose Library Root Folders

![Library setup flow with configuration, migration, analysis and readiness steps](../images/user-guide/library-setup.png)


You need at least one music folder and, for a full DJ setup, a cortina folder.

1. Open **Settings** (gear icon).
2. In **Library**, click **Add Music Folder** and choose a folder.
3. (Optional) Click **Add Cortina Folder** and choose a folder.
4. Follow the **Library setup flow** shown in **Settings > Library**.
5. If migrating from an older Tanda Player system, [review the style mappings and import the legacy library](#importing-legacy-data) before scanning.
6. If you intend to use compression, first check **Enable live compression control** in **Settings > System**. Then run **Startup Flow** to scan music/cortinas and build waveforms. Compressed cache preparation runs only when compression is enabled.
7. Finish with **Verify library readiness**.
8. If you later want to unload a configured folder, use **Remove** beside that root in **Settings -> Library**.
   - Tanda Forge shows a confirmation with the affected track, tanda, and playlist counts first.
   - Confirming removal deletes that root's scanned tracks from the library database.
   - Any dependent tanda or playlist is marked invalid so the consequences remain visible and deliberate.

To relocate configured folders later, see [Moving library folders](#moving-library-folders).

### Playlist Setup

Open **Settings → Playlist** to define the running order you want to build.
The **Playlist patterns** panel shows your saved patterns and the fields
for the tanda sequence, cortina set, default tanda size, and pattern name.

![Playlist Patterns showing Existing settings and Traditional starter, with their sequences, cortina sets, and default sizes](../images/user-guide/playlist-patterns.png)

#### Define a Playlist Sequence

Type directly into **Tanda sequence**, or click **Edit sequence** to choose
each slot’s track count, style, and optional sub-style. The editor also lets
you add alternatives, duplicate slots, and move them up or down.

![Sequence editor with track count, style, and sub-style controls for each slot](../images/user-guide/playlist-sequence-editor.png)

Each number is the track count and each letter is a configured style family.
For example, `4T 4T 3W 4T 4T 3M` repeats two four-track Tango tandas, a
three-track Waltz or Vals tanda, two more four-track Tango tandas, and a
three-track Milonga tanda. Tanda Forge warns if a tanda’s style or count
doesn’t fit its position.

The sequence also supports grouped alternatives with independent sizes, for example:
`3T 3T 3W 3T 3T (2C 3M)`.
This means that slot can accept either a 2-track Candombe tanda or a 3-track Milonga tanda.
The sequence field validates both syntax and style letters, so any unknown letter code is flagged until it matches a configured style-family code.

Use `*` in place of a style letter to accept any style in any app language.
`1*` accepts one track, and `2*` accepts exactly two tracks, including a mix
such as one Tango and one Milonga. You can also use the wildcard in a group.
`(3T 2*)` accepts either a three-track Tango tanda or two tracks of any styles.

Add a sub-style in square brackets to restrict the slot further.
`3T[Alternative]` requires three tracks classified as Tango – Alternative.
`2*[Alternative]` accepts two Alternative tracks from any configured families.

#### Save and Apply a Pattern

Choose a cortina set and default tanda size, name the pattern, and select
**Save new pattern**. The table shows those three settings for each saved
pattern. Select a row’s radio button to apply it while the playlist is idle
and outside Live mode. The trash icon removes the saved definition and leaves
the current settings and playlist entries in place.

Click a saved row to load its name and values for editing. **Save changes**
updates that row. Change the name and choose **Save new pattern** to keep the
original and add a copy. Use the radio button to apply the edited pattern.

The first time Playlist patterns is available, Tanda Forge saves your current
sequence, cortina set and default tanda size as **Existing settings** and
selects it. You can keep using your current setup without taking any action.

Set your [playlist timing](#playlist-timing) and choose the cortina set here.
If you change that set later, Tanda Forge reassigns cortinas from the new set.
Keep the same set when switching patterns if you want to keep your choices.

#### Playlist Timing

In **Settings → Playlist → Schedule**, set your start and expected end times.
If the end time is earlier than the start time, Tanda Forge treats it as the
following day: for example, `20:00` to `06:00` creates a 10-hour overnight
playlist target. Identical start and end times request a 24-hour playlist.
Set **Cortina duration** if you use cortinas.

1. **Gap between tracks** controls transitions inside a tanda and between playlist items when there is no cortina.
2. **Gap before tanda** controls the handover from a cortina into the first track of the next tanda.
3. **Gap before cortina** controls the handover from the last track of a tanda into the cortina.

For all three controls:

- Positive values add silence.
- `0` means no added silence.
- Negative values create overlap/crossfade between the outgoing and incoming items.

Scheduled times use trimmed track lengths, the gaps or overlaps above, and each
planned cortina's playable length. A timed cortina's fade is part of its play
time. The estimated finish includes the closing cortina, whose last track
normally plays to its trimmed end. Unassigned cortinas use the configured
duration until a track is chosen. Manual stops, pauses, and cortina overrides
can change the actual finish.

## Search and Clipboard

### Search tracks and tandas

Type an orchestra, song title, singer, or a few words from your DJ notes.
Switch between **Tracks** and **Tandas** to find a recording or a ready-made
set. Exact and whole-word matches rank ahead of looser matches. **Jump to**
takes you to a letter in the current sort column.

![Search scoped to Traditional Vals and three-track tandas after clicking a playlist slot](../images/user-guide/search-slot-context.png)

- **Start from a playlist slot.** Click its style badge or summary to set
  Search to that position’s style and tanda size. This also works for the
  empty slot. An unqualified wildcard leaves the style unrestricted. Alternatives with
  different sizes clear the size filter. Opening the slot’s search
  context leaves your current search words in place.
- **Search freely.** Choose **All** or select style buttons yourself.
  Right-click or hold a style button to choose a sub-style. **Tanda size**
  limits only tanda results, and clearing it allows any size. Style and
  rating also narrow the Clipboard, and tanda size narrows its Tandas tab.
- **Start from something you like.** **S** opens a similarity search based on
  the track or tanda, using context such as artist, style, year, or tempo.
  **FT** finds saved tandas containing the recording or a confirmed matching
  version. In the track editor, use **S** beside a field to add just that
  value to the query.

<img src="../images/user-guide/search-substyle-menu.png" width="450px" alt="Traditional sub-style available in the Vals style menu">

Search can also use structured terms such as `singer:"Francisco Fiorentino"`,
`instrumental:true`, `bpm:59`, and `year:1941`. These match the named field.
A plain word such as `instrumental` is an ordinary text search.

### Filter by tanda rating

On short notice, use Rating to surface familiar favourites while keeping the running order intact.

![Rating options alongside the Traditional Vals filter and tanda size](../images/user-guide/search-rating-context.png)

Open **Rating** beside **Tanda size**, below the search styles, choose **At least**, **Exactly**, or **At most**, and click a star position from 1 to 5. The filter applies to tracks and tandas in **Search and Clipboard**, including collections. The Playlist stays unchanged.

**At most 3** includes 1-, 2-, and 3-star ratings, excluding unrated entries. Choose **Unrated** to find those instead. A track inherits the highest rating of every saved tanda containing it: a track in both a 2-star and a 5-star tanda counts as 5 stars, even if only the 2-star tanda is in your current collection. Ratings are recalculated when a filtered collection is rendered.

Close the Rating disclosure to save space; its summary still shows the active condition. The **Clear** button beside the summary stars or **Any rating** removes it while preserving other filters. Changing collections preserves the rating filter. The rating filter resets when the app restarts.

### Collections

Use Clipboard as a staging area. Create collections for **Favourites**,
**Performance**, **Experiments**, or anything you might want to find quickly
during an event. Each can hold tracks and tandas.

![Clipboard showing smart collection pills, a new-collection field, and Include checkboxes](../images/user-guide/clipboard-collection-controls.png)

Click a collection pill to make it active. Use **Include** to show other
collections alongside it. **C** sends items to the active writable collection,
or to **General** when a smart collection is active. Use the Clipboard’s
**Filter** field to narrow the displayed items by name, title, or artist. **M**
moves items between writable collections or copies items from a smart collection.

| Collection | What it shows |
|---|---|
| **General** | Your default writable staging area. |
| **New** | Recently added tracks and recently saved tandas. |
| **Top** | The most-played tracks and tandas. |
| **Least** | The least-played tracks and tandas, including ones with no plays. |
| **Available** | Candidates from orchestra and style combinations absent from the playlist. An orchestra that already has a Tango tanda can still appear for Vals or Milonga. It uses the default tanda size when checking for enough distinct tracks and updates as the playlist changes. |
| **Unstyled** / **Needs review** | Tracks missing a style or awaiting a style decision. See [automatic style analysis](#automatic-style-analysis). |

Use **Clear** to empty a writable collection. For ad-hoc tanda ideas, save the
tanda to the library before closing if you want to reuse it later. An unsaved
tanda in Clipboard is only a draft.

To reset the counts behind **Top** and **Least**, use **Settings → System →
Collections → Clear play counts**.

### Collection diversity

Click the graph button in the top-right toolbar when you want to expand your
repertoire. Use **Best opportunities** and **Style gaps with available tracks**
to find orchestras or styles with enough tracks for more saved tandas. The
orchestra-by-style table shows existing coverage, and the year, tempo and style
charts help you spot gaps. Use an orchestra’s search button to bring its music
into Search and start building a tanda.

![Collection diversity report showing orchestra and style coverage](../images/user-guide/diversity.png)

## Working With Tandas

Start with a saved tanda from **Tandas**, or send a track to the **Tanda
Designer** with **T**. If a playlist tanda editor is already open, **T** adds
the track there instead. With no open draft, the first track starts one at
the default tanda size.

![Tanda Designer and its draft controls](../images/user-guide/designer.png)

- **Build by ear.** Add tracks in order. Use the move controls to rearrange
  them, **R** to leave a slot empty, or **C** to move a track to Clipboard.
  Use headphones to audition without interrupting playback.
- **Build around a request.** Add the requested recording and choose
  **Complete Tanda**. It keeps your manually chosen tracks and offers
  companions, favouring the same orchestra and exact sub-style when enough
  music fits. Run it again to try another combination. If no untried
  combination fits, your selections stay in place.
- **Start with a fresh suggestion.** **Generate Tanda** uses the marked
  playlist position’s style and size. With no mark, it uses the Search style
  filters and the default tanda size. Generating from a saved tanda creates
  a separate draft. **Add to Playlist** sends the result to the marked
  position or the next empty slot without tying it to later Designer edits.

When you open Designer with **T**, the track or tanda you opened supplies the
style context. If you switch to Designer manually while a playlist position
is marked, the context follows that position. You can choose a different style
in Search at any time.

### Keep a one-off edit or save it for later

In the playlist editor, **Done** keeps changes in the current playlist.
**Save** can keep a new tanda in the library or, for a changed saved tanda,
let you choose **Save as new** or **Replace existing**. Replacing the master
updates the saved tanda wherever it is referenced. Other independently edited
playlist versions keep their own changes. A playlist-only version survives a
restart and is discarded when the playlist is cleared or replaced. An unsaved
Clipboard draft disappears when you close the app, so save it if you want
to keep it.

In Live mode, editing the current tanda requires confirmation. Playing and
already-played tracks stay locked. Finish the edit before playback reaches an
affected track. Past tandas are locked.

### Remove or delete a tanda

Use **R** to remove a tanda from a collection or playlist slot. In the Playlist,
you can send it to Clipboard before removing it. Use the editor’s trash icon
to delete a saved tanda from the library. The playlist editor offers a choice
between removing that position and deleting the master when one exists.
Deleting the master removes it from collections and the current playlist.

## Playlist

Build the evening from Search, Clipboard, or the [Tanda Designer](#working-with-tandas).
Use **P** on a finished tanda to drop it into the running order. To build a tanda
on the fly, use **P** on a track and send more tracks into the open slot until it
fills. Use **T** when you want to work in the open tanda editor.

![Playlist with a marked Vals position ready for replacement or swapping](../images/user-guide/playlist-marked-position.png)

### Move or replace tandas

- **Swap positions:** open a tanda’s menu and choose **M** to mark it.
  Open another tanda’s menu and choose **X** to swap the two.
- **Find a replacement:** mark the position with **M** to set its style and
  size filters. Search for an orchestra or other cue, or expand the tanda
  and use **S** on one of its tracks for similar recordings. Switch to
  **Tandas** to pick a replacement set and use **P** to place it. Clear the
  mark with the cross on the marked row when you’re done.
- **Change just this evening:** use **T** to open the playlist tanda, then
  reorder, remove, or add tracks. **Done** keeps the edit in this playlist.
  **Save** is for changes you want in the library. Playback locks protect
  positions or tracks that are playing or have already played.

### Filter the running order

Enter an orchestra, title, or other text in **Filter playlist**. Matching
tandas keep their **Scheduled for** time, so you can see how far apart two
appearances are even when intervening music is hidden. Clear the filter to
restore the full order. The filter changes what you see and does not alter
playback.

![Playlist filtered to one orchestra with scheduled start times still visible](../images/user-guide/playlist-orchestra-filter.png)

### Playlist tanda badges

Read the badges before starting a tanda or replacing it.

![A Traditional Tango tanda with the blue generated-tanda badge](../images/user-guide/playlist-badges.png)

| What you see | What it means and what to do |
|---|---|
| Blue **A** | Tanda Forge generated the tanda from library tracks. Audition it and use **Save** if you want to keep it as a reusable tanda. The badge letter follows the UI language. |
| Amber **✎** | The version differs from its saved master or exists only in this playlist. Hover over the pencil to see which. Use **Done** to keep a one-off change in the current playlist, or **Save** to keep it in the library. |
| Red **!** | The tanda’s style or track count differs from the configured slot. Hover over the row to compare the expected and actual values. Move or edit the tanda if the mismatch was accidental. A pencil and a mismatch can appear together. |
| Style letter or **?** | The large letter identifies the tanda’s style family. A question mark means there is no single style code to display. Check the track styles if you expected a single family. |
| Duplicate dot indicator | A solid dot marks a repeated whole tanda. A split dot indicates that some tracks are repeated. Click to jump to a match, or hold to review affected tandas with their scheduled times. |

The red **!** checks a tanda against its playlist slot. The [Playlist diversity](#playlist-diversity) report checks the tracks *within* each tanda for consistency.

### Clear and Auto-Fill

Before replacing the running order, save it so you can return to it. Choose **Clear and auto-fill** to draw on established tandas, or **Clear and auto-generate** to build from individual tracks. Review the result before going live.

![Playlist Clear dialog with the Traditional milonga pattern selected](../images/user-guide/clear-options.png)

- Click **Clear** in the playlist header to open playlist clear options.
- Pick a saved **Pattern** to apply its sequence, cortina set, and default
  tanda size with any clear action. The confirmed pattern is preselected next
  time. **Cancel** leaves the playlist and its pattern as they were.
- Choose **Clear playlist** to start with an empty playlist.
- Choose **Clear and auto-fill** to rebuild the playlist from your saved tandas
  and sequence rules until projected playback reaches the configured end time.
- Choose **Clear and auto-generate** to ignore all saved tandas and construct a
  fresh playlist entirely from library tracks. It follows the configured tanda
  sequence and sizes, strongly preferring tracks from the same orchestra with
  consistent instrumental/sung and singer metadata, then close years and tempos.
  Those preferences relax progressively only when the library cannot otherwise
  fill a slot.
- In **Settings → Playlist**, the **Auto-generation** section above **Playlist Files** sets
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

**DJ hint: Generate a traditional starting playlist, then loosen the rules.**
Save a **Traditional starter** pattern with the Traditional sub-style selected
for each slot, for example `3T[Traditional] 3T[Traditional] 3W[Traditional] 3T[Traditional] 3T[Traditional] 3M[Traditional]`.
Apply it in Preparation mode and choose **Clear and auto-generate** to build
your starting playlist from tracks classified as Traditional. Review the
result before going live.

Then select a saved **Flexible milonga** pattern with the same sizes and
style order, such as `3T 3T 3W 3T 3T 3M`. Switching patterns keeps the tandas
you’ve already generated and lets you add or swap in Alternative tandas of the
right style and size without a sub-style warning. Keep the same cortina set
in both patterns if you want to preserve your cortina assignments.

### Playlist diversity

Click the graph button beside **Playlist** for a view of the whole evening.
For this example, **Clear and auto-fill** scheduled 27 Traditional Tango, Vals,
and Milonga tandas for an 18:00–22:00 event. The projected finish is 21:57.

![Playlist diversity with the tempo timeline, vocal mix, and style strips](../images/user-guide/playlist-diversity-controls.png)

- **Playlist timeline** shows where tempo rises and falls. Click a tempo
  point, style block, or vocal-mix block to return to that position in the
  playlist.
- **Vocal mix** shows how instrumental, sung, mixed, and unknown tandas are
  distributed. Check whether long stretches lean too heavily one way.
- **Orchestra seconds** shows total playing time by orchestra. Hover or focus
  a bar to highlight that orchestra’s tempo points. Click it to filter the
  playlist to that orchestra.
- **Tandas to review** flags sets with a mix of vocals, orchestras, singers,
  or style families. Click a count to filter to those tandas. A tanda can count
  in several categories. Missing singer names do not count as another singer.

![Orchestra seconds chart showing each orchestra’s share of the playlist](../images/user-guide/playlist-orchestra-chart.png)

The year and tempo charts show the overall spread. Use the timeline when you
want to see where a change happens in the evening.

### Multiple cortinas and the cortina picker

![Cortina picker opened from a playlist boundary, with search, set selection and replacement controls](../images/user-guide/cortina-picker.png)

Tanda Forge restores your playlist when you reopen it, including cortina
order and deliberately empty breaks. Adding more tandas fills new cortina
positions from the current set and leaves existing assignments in place.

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

For what happens to cortinas when you move a playlist, see [Playlist Files](#playlist-files).

For an alternative milonga without cortinas, open the picker and click
**Remove all cortinas**. This leaves empty cortina placeholders so the playlist
can run without cortina audio. During live playback, the action clears only
upcoming editable positions. Use **Auto-fill playlist cortinas** to bring back
the cortinas from a chosen set.

### Controls

In Live mode, use **Play** to start or resume the playlist. Playback includes
the lead-in cortina when one is assigned.

If the DJ clicks an individual track in **Search** or **Clipboard** while
nothing is playing in **Live** mode, Tanda Forge asks for confirmation and
opens the performance cue. Press **Space** or **Enter** to start, or **S** to
stop and cue the track from the beginning again. The track plays on its own,
and **Performance Here** marks the resume point in the playlist. To blank the
audience board during the performance, use **Clear display text** at the
bottom-right of the playlist.

<img src="../images/user-guide/performance-cue.png" width="500" alt="Performance cue with Close, Stop, and Play now controls">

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

If headphone output is configured, use the headphone icon to preview tracks.
Two device labels can refer to the same physical output. Test both outputs
before the event.

To end the evening automatically, set **Remaining Tandas** before enabling the
last-tanda control. Choose `0` to stop after the current tanda, `1` to stop
after the next, or up to `4` to stop later. The default is `1`. Playback
includes the final cortina if one is assigned.

The board shows a countdown while more than one tanda remains, then **This is
the last tanda** during the final tanda. Lead-in cortinas still announce the
upcoming tanda. The final cortina shows **That's all folks**, which stays on
screen after playback stops until new playback or display state replaces it.

During normal playback, the board shows the current style or sub-style,
artist, and singer if known. **Next Tanda** previews the upcoming style and
artist, or **Various artists** if there is more than one. A multi-track tanda
shows **Playing N/M**. A single-track tanda omits the counter and uses **Next**.

<img src="../images/user-guide/10-last-tanda.png" width="422" alt="Playlist controls for remaining tandas and stopping for a live performance">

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

### Now Playing

![Now Playing showing ¡Ay Elena! by Julio De Caro with its waveform](../images/user-guide/15-now-playing-waveform.png)

The top bar shows the current track and its waveform. Outside Live mode, click
the waveform to jump to a position, for example to check for vocals or hear
the ending.

Waveform images are derived cache files stored beside the database, rather than
binary data inside it. Selecting a track normally loads its existing cache; if
one is genuinely missing or invalid, the app can regenerate it on demand.

The [Compression slider](#compression-slider-behavior) helps lift quiet
passages above room noise. Leave it at `0%` when the original dynamics are
audible.

### Audience Display Board

Use the monitor button in the top toolbar to open the Display Board. It shows
the main output’s track and tanda information and excludes headphone previews.
Drag the strip at the top to move it to another screen. Double-click the strip
to maximize or restore it. Set the background image folder in **Settings → Library**.

See the [remote display guide](remote-display-guide.md) for networked TVs and Raspberry Pi kiosks.

Without images, the board uses an animated background with coloured dots.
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

![Separate audience Display Board showing track and tanda information](../images/user-guide/02-display-board.png)

Display text normally uses the configured base and cortina sizes. The
default-on **Shrink long display text to fit** option measures each field at
its real window width and reduces only text that would wrap poorly or exceed
its line limit. It retains the configured size whenever the text already fits.

## Track Meta data

If several recordings have inconsistent orchestra credits, open the editor with **E** and use the artist field’s **S** button to find related entries. Switch to **Edit** mode for a series of corrections.

The artist parser normally treats `&` and the word `and` as separators between
an orchestra or primary artist and another credited performer. When the
connector is part of the artist's name, put an asterisk immediately before it
in the track editor: for example, `Simon *& Garfunkel` or `Christine *and the
Queens`. The asterisk remains visible in the artist editor so the exception can
be maintained, but is omitted from library rows, playback displays and exports.
This escape applies only to the Artist field.

Use **E** to edit a track. In **Edit** mode, the editor stays open as you
select tracks. Use **S** beside a field to add its value to the search.

For entered BPM, automatic estimates and confirmed tap-tempo corrections, see
[BPM values in the track editor](#bpm-values-in-the-track-editor).

To remove an unwanted track, open it in the editor and click the trash icon.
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

![Track editor for ¡Ay Elena! showing the active style and BPM field](../images/user-guide/track-editor-analysis.png)

In this example, Tanda Forge uses the imported **Vals - Traditional** style,
and the BPM field shows **75**. The **Using** text identifies the active style
for searches and tanda suggestions.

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

## Tango Audio Engine analysis

Tanda Forge uses the optional standalone
[Tango Audio Engine rhythm classifier](https://github.com/davidgoddard/tango-audio-engine).
Obtain a compatible executable for your platform from the
[engine’s GitHub releases](https://github.com/davidgoddard/tango-audio-engine/releases)
when a build is available. This integration supports Tango Audio Engine 0.52.0 and 0.53.0.
Existing 0.52 installations continue to provide style analysis and the original optional energy
scoring. Engine 0.53 adds the accented-drive energy diagnostics; upgrading is unnecessary when you
do not use that optional outcome.

The configured analyser can produce two independent, optional outcomes in one scan:

- **Track style** predicts Tango, Vals or Milonga and applies the selected style policy.
- **Track energy** derives kinetic energy and expressive intensity for display, searching,
  tanda completion and playlist auto-fill.

If you use the optional music-aware Lighting application, Tanda Forge also supplies its existing
effective energy scores with tango playback notifications when track energy is enabled. This lets
Lighting prefer the DJ's manually adjusted interpretation. Lighting does not require this setting:
when configured with a compatible Tango Audio Engine it can calculate its own fallback scores.
Lighting remains optional and never affects playback when it is unavailable.

For a dancer-oriented explanation of the two dimensions, the colour scale, measured properties,
and worked examples from traditional and electronic tracks, see
[Understanding track energy](track-energy-guide.md).

Enable either or both outcomes in **Settings → System → Style**. The shared **Analyse**, **Pause**,
**Retry**, and progress controls belong to the analyser; enabling both outcomes does not scan a
track twice.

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

![Energy colours across Search, Clipboard and a full auto-filled playlist](../images/user-guide/track-energy-three-columns.png)

![Kinetic and expressive energy colours in Playlist statistics](../images/user-guide/track-energy-playlist-statistics.png)

### Set up the engine

Download and configure the Tango Audio Engine once, then choose track style, track energy, or both
as outcomes of the shared scan. For an imported folder with missing genre/styles, select **Default
only** and analyse unstyled tracks. Use **Review** to listen and confirm the dance style where a
decision is still needed.

![Shared Tango Audio Engine configuration and scan controls](../images/user-guide/tango-audio-engine-setup.png)

![Optional track style and track energy outcomes](../images/user-guide/tango-audio-engine-outcomes.png)

1. Download the compatible executable for your operating system from the separate
   [Tango Audio Engine releases](https://github.com/davidgoddard/tango-audio-engine/releases)
   page. The engine is a separate download. If it comes in an archive, extract it first.
2. In **Settings → System → Style**, select **Choose executable…** and pick the
   downloaded engine executable. Tanda Forge checks its version and the FFmpeg
   installation used by the app.
3. Wait for **Ready**, or select **Test configuration** to repeat the check and see
   the result. The app remembers the executable path across restarts.
4. Under **Track style**, check **Enable automatic style analysis** and choose how its results should
   be used. Under **Track energy**, check **Use analysed track energy** when you want energy colours,
   searching and energy-aware tanda construction. Enable either outcome or both; one scan supplies
   every enabled outcome. The colour key runs from lower blue through green and yellow to higher
   orange/red energy.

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
recording is queued for multiple enabled outcomes, one engine invocation supplies them together.
Energy values are calibrated against the analysed library after the scan queue finishes, so the
colours remain stable while individual tracks are being processed.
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

## Library maintenance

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
and the app’s screens. See [Manage Styles](#manage-styles-optional).

### Scanning and caches

In **Settings -> Library**, the controls are grouped by purpose and tied together by a **Library setup flow** guide:

- **Library setup flow** opens the settings for the selected step in the
  right-hand panel. The roots step opens automatically until you configure a
  music folder. After that, the steps start collapsed.

- **Startup Flow** runs the recommended end-to-end setup in one action.
  - It scans music and cortinas, generates missing waveform PNGs, and precomputes compressed companion files.
  - The phase line ends with a ticked **Done** step when the workflow finishes successfully.
  - It is safe to run again after a shutdown or interruption; finished scans and cache work are reused where possible.
  - The one-stop setup card now mirrors scan and compression progress directly in that area and shows a rough time-remaining estimate for the current step once enough progress has been observed.
  - This is the recommended path after adding roots for the first time or after using **Erase Database**.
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
- Rescans focus analysis on new or changed files and can fill blank metadata
  when the file or import provides a value.
- **Remove** beside a configured root unloads that folder from the library after an explicit warning about the tracks removed and dependent tandas/playlists invalidated.
- **Re-parse Stored Metadata** refreshes title, artist, artist summary, and
  singer from stored tags without reanalysing audio or rebuilding caches.
- **Audio Similarity**, immediately after Re-parse Stored Metadata, is a
  post-setup maintenance panel for opening or generating the similarity report.
  It is separate from folder configuration because it operates on an already
  scanned library.
- **Derived Caches** manages the expensive on-disk cache files.
- **Library Maintenance** contains database-only cleanup.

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

### Repairing instrumental markers

For one-off metadata cleanup outside the app, there is also a standalone repair utility:

```bash
node scripts/repair-instrumental-markers.js --db /path/to/tanda-player.db --dry-run
node scripts/repair-instrumental-markers.js --db /path/to/tanda-player.db
```

This scans the `tracks` table for title or artist values with a trailing `instrumental` marker, strips that marker cleanly even when it is written with dotted separators or followed by trailing qualifiers such as remaster/short tags, clears `Singer`, and forces the track's instrumental flag on.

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

In **Settings -> Diagnostics**, the app shows the actual `ffmpeg` and `ffprobe` paths it is using and whether each one came from the bundled app resources, a custom tools folder, or the system `PATH`.

- Normal behavior is to use the bundled binaries shipped with the app.
- If that is not possible on a particular machine, use **Choose FFmpeg tools folder** and select a folder containing `ffmpeg` and `ffprobe` (or `ffmpeg.exe` and `ffprobe.exe` on Windows).
- Resolution order is: bundled binaries, custom tools folder, then system `PATH`.
- You do not need to patch files directly into the installed app folder.

## Audio similarity and duplicate recordings

If Search shows two transfers of a favourite recording, compare the same relative passage in the report. Check affected tandas before choosing which version to use in a particular slot.

Open **Settings → Library → Audio similarity report**, then choose
**Generate report**. The first
run decodes each active music track after its saved start/end trims; later runs
reuse unchanged analysis data while analysing newly imported or changed tracks.
The report enters its progress state as soon as generation starts, and you can
leave it open to see progress or cancel it. Large-library comparison runs in
short cooperative batches so the application remains usable while it works.
The status changes from track analysis to a pair-comparison percentage, then
explicitly confirms when report generation is complete. An unreadable track is
reported without discarding successful work.

Audio-similarity candidates show each recording's waveform and metadata,
highlight differing fields, identify affected tandas, and provide the available
match or **No match** decisions.

![Two reviewed versions of Gime El Viento by Aníbal Troilo, with waveforms and matching controls](../images/user-guide/17-audio-similarity-matching.png)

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

## Search-index upgrade

The first start after upgrading to the indexed-search database automatically
builds local search indexes for existing tracks and tandas. No library rescan or
manual conversion is required, and audio files are not modified. Subsequent
track edits, scans, imports and tanda changes keep the indexes current.

## Importing Legacy Data

If you are migrating from the previous system:

1. Open **Settings > Library**.
2. Review **Style Families** and **Show legacy styles** if you need to remap old style names.
3. Use **Legacy Import**.
4. This imports legacy tandas and metadata into the database so titles, artists, years, BPM, trims, loudness, and tandas are immediately available.
5. Then run **Startup Flow** to scan the files properly and build the derived assets.
6. Finish with **Verify library readiness**.

This is intentionally separate from the resumable startup flow because legacy import replaces tanda data rather than simply repairing caches.

### Mapping legacy styles

Use the optional migration branch of the [Library setup flow](#initial-setup) to review old style aliases, import the legacy records and then scan the audio files.

If key files from an old Tanda Player are available in the location the user identifies as the music and cortina source, the system will provide a button to allow importing the legacy data so that the DJ does not have to re-create all their tandas and fix up track data.

Before importing, set up the mapping of the legacy style names to the style names the new app should use for filtering and playlist construction. This is done in **Settings -> Library** under **Style Families** / **legacy style review**.

In **Library -> Style Families**, click **Show legacy styles** to view distinct classifier-derived styles from `library.dat` (`classifiers.style` plus optional `classifiers.sub-style`), how often they appear, and whether they currently map to an existing canonical style. Values with no classifier style are shown as `?`.
For each legacy style row:

- choose an existing canonical style in the dropdown to map this legacy value as an alias, or
- fill **Code / Base style / Alias** and click **Add as new style** to create and map that legacy value immediately.
- mappings are remembered per legacy root and automatically reused on future imports.

Choose **Done reviewing styles** when you are ready to continue.

When importing legacy tandas, legacy names equal to `Auto Generated Tanda` or `Saved Auto-Generated Tanda` are intentionally cleared so the app can show its richer dynamic artist-summary label instead (including simple quote/dash/spacing variants of those labels).

Although the old legacy data does include information about trims and loudness, Tanda Forge uses different analysis and audio-level handling from the older Tanda Player. Because of that, you should still run **Startup Flow** or at least the relevant **scan** step after a legacy import so Tanda Forge can analyze the real files using its own current pipeline.

### What Legacy Import changes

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

### Importing more than one legacy collection

For a second archive, start from the same [Library setup flow](#initial-setup) and review that source’s style mappings before importing.

Each legacy import retains a source identity and displays its source path on
imported tanda summaries. You can import collection A and then collection B;
their tandas remain separate even if filenames, metadata, or tanda names
overlap. Reimporting the same source updates its deterministic records rather
than adding another copy, and it does not delete older imported tandas. Existing
imports made before source tracking remain valid. If an external source later
becomes unavailable, already imported tandas are retained.

## Export and Backup

To share tonight’s running order, save a playlist. To share reusable sets, export tandas. For recovery after disk loss, use **System Export** and keep a separate backup of your source audio.

There are three different import/export areas in the app and they serve different purposes:

- **Playlist Files** in **Settings > Playlist**
- **Export Tandas** in **Settings > Library**
- **System Export / Import** in **Settings > Library**

They are deliberately separate because they back up different levels of information.

### Playlist Files

Use **Settings → Playlist → Playlist Files** to save or move the current
running order. For the full library and app data, use [System Export / Import](#system-export--import).

#### Playlist Save / Import

![Playlist Files controls](../images/user-guide/playlist-files.png)

- **Save Playlist** uses the filename extension to set the format. Use `.json`
  for Tanda Forge or `.m3u` / `.m3u8` for grouped interchange.
- Select **Include cortinas** to export their assignments in JSON or interleave
  their tracks in M3U/M3U8.
- **Import Playlist** loads either format while playback is idle. On success,
  Settings closes and the Playlist tab opens. On cancellation or failure,
  Settings stays open.

#### Native JSON Playlist Format

This is the recommended format when the destination machine is also running Tanda Forge.

JSON retains links to saved master tandas. Older JSON files without those
links relink only when one saved tanda uniquely matches the name, styles,
rating, instrumental state, and ordered tracks. Changed or ambiguous tandas
stay as playlist-local snapshots. Playlist export excludes the full library,
unrelated saved tandas, caches, and settings.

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

1. Save the playlist from the first laptop. Choose JSON for Tanda Forge or
   grouped M3U/M3U8 for another player. Select **Include cortinas** if needed.
2. Copy the playlist file to the other laptop. Keep the same relative folder
   structure inside its music and cortina roots. The absolute roots can differ.
3. Open **Settings → Playlist → Import Playlist** on the receiving laptop
   and review any warnings. Missing files and duplicate or changed relative
   paths can prevent matching.

For M3U with sibling music and cortina folders, save the playlist in their
common parent so it can refer to `music/Tango/...` and `cortinas/...`. Saving
inside the music folder also works, with paths such as `../cortinas/...`.
Use [System Export / Import](#system-export--import) to move the app’s full
data folder.

### Export Tandas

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

### System Export / Import

Use this when you want a complete backup or a machine-to-machine restoration of the app state.

![System Export and Import controls](../images/user-guide/system-transfer.png)

Choose a destination outside the active Tanda Forge data folder. The app
blocks exports into that folder or any of its subfolders.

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

### Practical Recommendation

Choose the export/import path based on what you are trying to preserve:

- **Current playlist only**: use **Playlist Files**
- **Saved tandas only**: use **Export Tandas**
- **Everything about the app state**: use **System Export / Import**

If in doubt, use **System Export** for backup and **JSON playlist export** for sharing or transferring a currently prepared playlist.

### Moving library folders

**Copy library folders** and **Move library folders** consolidate the selected
Music, Cortina, and Background roots beneath a new empty destination. Multiple
roots of the same type are merged into `Music`, `Cortinas`, or `Images`, and
files with colliding names are preserved using numbered suffixes. Both commands
switch Tanda Forge to the new location. Copy keeps the old folders and Move
attempts to delete them, so verify your backup before moving.

When the copy or move finishes, restart Tanda Forge before using playlists
or tandas. Rescan the relocated Music and Cortina folders or run **Startup
Flow**, then choose **Verify library readiness**.

### Recovery

#### Restoring From a Full Backup

If you have a previous **System Export**:

1. Open **Settings > Library**.
2. Click **Import System**.
3. Confirm the replacement.
4. Restart or continue using the restored system state.

This restores the full application data root, not just a playlist or tanda file.

#### Rebuilding After Database Loss

**Erase Database** now removes only the database records. It does not remove waveform or compressed cache files. After using it, run **Startup Flow** to rebuild a complete working library from the configured roots.

If the database has been erased or corrupted and you do **not** have a full system backup:

1. Re-add the music and cortina roots if needed.
2. If you have old-system data, review style mappings and run **Legacy Import** first.
3. Run **Startup Flow**.
4. Wait for music scan, cortina scan, waveform generation, and (if compression is enabled) compressed cache preparation to finish.
5. Run **Verify library readiness**.
