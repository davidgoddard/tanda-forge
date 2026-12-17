# Understanding track energy

> **Experimental feature:** Track energy is an analytical aid, not an objective judgement of the
> music. If its values do not agree with your listening or DJ practice, disable **Use analysed track
> energy** in Settings. When disabled, energy colours and energy search controls are hidden, and
> energy plays no part in tanda completion, playlist auto-fill or any other Tanda Forge operation.

Tanda Forge describes a track using two independent kinds of energy. They answer different
questions for a dancer:

- **Kinetic energy** asks, “How strongly does this music invite me to keep moving?” A higher value
  usually feels more propulsive: the pulse is insistent, repeated rhythmic events reinforce the
  step, and the music keeps directing movement forwards. A lower value can leave more room to
  wait, suspend, breathe or choose when to move.
- **Expressive intensity** asks, “How much does the character of the music change while I am
  dancing?” A higher value has more contrast—expansion and contraction, rhythmic instability,
  changing emphasis, or passages that alternate between quiet and driven. A lower value maintains
  a more even character, even when its beat is strong.

![Two couples illustrating kinetic propulsion on the left and expressive contrast on the right](../images/user-guide/track-energy-dancer-perspective.png)

Neither energy is a rating, and neither is inherently better. A track can be highly kinetic but
expressively steady, dramatically expressive without constantly driving the feet, high in both,
or low in both. That distinction is why Tanda Forge shows two colour bars rather than combining
them into one number.

## Reading the colours

![Energy colour spectrum progressing from lower blue through green and yellow to higher orange and red](../images/user-guide/track-energy-colour-spectrum.png)

Both bars use the same scale: blue is lower, then green and yellow through to orange and red at the
higher end. The left bar is kinetic energy; the right bar is expressive intensity.

For the examples below, **low** means roughly 0–32, **middle** 33–66, and **high** 67–100. Those
three broad bands are only a convenient way to discuss the spectrum. Search uses a broad colour
neighbourhood and orders the closest results first, leaving the final musical judgement to the DJ.

## Traditional tango examples

These are real whole-track results from the current research database. Listening to the contrast
between the two columns is more useful than treating either number in isolation.

| Combination | Example | Kinetic | Expressive | A useful listening question |
| --- | --- | ---: | ---: | --- |
| Low / low | “Cartón Junao” — Juan D’Arienzo & Alberto Echagüe | 32 | 25 | Does its relatively even character leave the dancers more choice about when to act? |
| Low / high | “Decime Que Pasó” — Carlos Di Sarli con Roberto Rufino | 17 | 83 | Can you hear substantial musical contrast without a continuously forceful invitation to step? |
| Middle / middle | “Café Domínguez” — Ángel D’Agostino | 50 | 49 | Does this feel balanced on both axes rather than neutral or uninteresting? |
| Middle / high | “Don Agustín Bardi” — Osvaldo Pugliese | 50 | 83 | Notice how drama and changing intensity can be high while propulsion remains moderate. |
| High / low | “El Cencerro” — Juan D’Arienzo | 84 | 19 | Does the steady rhythmic drive encourage movement without large changes of character? |
| High / high | “Nada más” — Juan D’Arienzo canta Alberto Echagüe | 83 | 85 | How does strong propulsion interact with equally strong contrast and variation? |

This also explains why an unmistakably dramatic Pugliese recording need not receive the highest
kinetic colour: drama is primarily represented by expressive intensity when the rhythmic invitation
to keep stepping is only moderate.

## Electronic tango examples

Electronic production does not automatically mean high kinetic or high expressive energy. The
same combinations occur in electronic and electro tango.

| Combination | Example | Kinetic | Expressive | What the pairing demonstrates |
| --- | --- | ---: | ---: | --- |
| Low / low | “Tango D’Amor” — Tango Jointz | 13 | 27 | Electronic texture can remain restrained on both axes. |
| Low / middle | “Doble o Nada” — Carlos Libedinsky | 26 | 54 | Moderate internal change does not require strong propulsion. |
| Middle / low | “Libertango (Remix)” — Bond | 52 | 17 | A clearer movement invitation can coexist with a comparatively even character. |
| Middle / high | “Regina” — Electrocutango | 34 | 89 | Strong expressive contrast can dominate over rhythmic drive. |
| High / low | “El Mision” — Otros Aires | 83 | 19 | A forceful, steady drive can remain expressively consistent. |
| High / high | “The Flood” — Iwan Harlan | 84 | 70 | Both the movement invitation and the degree of change can be strong. |

## What the analyser measures

The analyser processes the complete track. It does not judge genre, orchestral reputation,
danceability or emotional quality. It measures recurring acoustic and rhythmic properties and then
calibrates each dimension against the analysed music library.

### Kinetic energy

The kinetic result is derived mainly from:

- **Pulse emphasis:** how strongly pulse-aligned events stand out from surrounding activity.
- **Rhythmic repetition:** whether repeated events continually reinforce the movement pattern.
- **Anticipation:** events that arrive with a forward-leading relationship to the pulse.
- **Bass-pulse modulation:** how the lower-frequency rhythmic layer reinforces or shapes the pulse.
- **Tempo:** a deliberately small contribution, so faster does not automatically mean more
  kinetic.

Tango Audio Engine 0.53 adds a second, accented-drive route to a high kinetic result. It measures
how abruptly a pulse-aligned event rises after normalising each frequency band against its own
recent level, what proportion of bands rise together, and whether the event recurs on a one-, two-
or four-pulse metrical lane. This allows a sharply articulated ensemble attack to express
propulsion even when the sound is not absolutely loud and the intervening pulses are weaker. The
accented route is accepted only when the normalized onset evidence is present; beat-to-beat
variation by itself remains expressive rather than kinetic.

These properties approximate rhythmic propulsion. Loudness is not used as a shortcut for energy.
A loud but rhythmically diffuse recording can therefore remain low in kinetic energy.

### Expressive intensity

The expressive result is derived from variation and contrast, including:

- **Activity spread:** how widely the amount of musical activity changes across the track.
- **Beat and bass timing variation:** changes in the regularity of rhythmic events.
- **Period variation:** changes in the prevailing rhythmic period.
- **Ranges of pulse modulation, anticipation and repetition:** the difference between restrained
  and strongly marked passages.
- **Triple-metre contrast:** changes in the strength or character of three-part rhythmic groupings.

Together these indicate how much the musical behaviour expands, contracts or changes character.
They can respond to lyrical-versus-driven passages, but expressive intensity is broader than
“lyrical”: orchestration, rhythmic contrast and changing emphasis can all contribute.

## How to use energy in Tanda Forge

- Compare the colours within one orchestra, period or style before comparing unrelated recordings.
- In the track editor, move the two colour sliders and select **Search Similar**. Results use a broad
  neighbourhood and put the closest two-dimensional matches first.
- Add artist, year, style, vocal or BPM searches when you want energy to refine a more specific
  musical question.
- When track energy is enabled, tanda completion and playlist auto-fill prefer tracks whose two
  energies are consistent with the surrounding tanda. Energy remains one preference among the
  existing musical constraints.
- Treat the colours as a fast way to narrow listening, not as a replacement for listening.

The values are relative to the analysed collection and may change when the analyser or formula is
updated. Different transfers of the same performance can also produce somewhat different results.
Manually adjusted values are retained as the DJ’s chosen interpretation.

## Energy across Tanda Forge

An auto-filled Tango Traditional playlist shows the two energy colours consistently in Search,
Clipboard and Playlist.

![Energy bars shown on tanda and track rows across Search, Clipboard and a full auto-filled Tango Traditional playlist](../images/user-guide/track-energy-three-columns.png)

Playlist statistics put the kinetic and expressive colour bands directly beneath the timeline, so
the energy progression can be read alongside tempo, vocal mix and tanda style.

![Kinetic and expressive energy colour bands in Playlist statistics](../images/user-guide/track-energy-playlist-statistics.png)
