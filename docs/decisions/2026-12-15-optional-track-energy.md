# 2026-12-15 — Optional track energy

**Status:** Accepted

**Topics:** track-energy, analysis, search, tanda-completion, playlist-auto-fill, UI; no formal
requirement identifier

## Context

Tempo and dance style do not describe whether a recording continually drives movement or changes
its musical character. DJs need a fast visual aid that remains subordinate to listening and can be
removed entirely when it does not match their judgement.

## Decision

Tanda Forge represents analysed energy with two independent whole-track values: kinetic energy and
expressive intensity. The optional Tango Audio Engine supplies energy and style in one scan when
either or both outcomes are enabled. Energy is disabled by default. When enabled it appears as two
colour lanes in track and tanda views and playlist statistics, supports broad two-dimensional
similarity searches, and contributes as a preference to tanda completion and playlist auto-fill.

Manual energy changes are the DJ’s chosen interpretation and are not replaced by later derived
values. When the feature is disabled, energy is absent from display, search and generation.

Kinetic scoring recognises two routes to propulsion: continuous/repetitive pulse drive and
recurring accented drive. The accented route requires amplitude-normalized, pulse-aligned onset
evidence from Tango Audio Engine 0.53: a rapid local rise, simultaneous participation across a
meaningful share of frequency bands, and recurrence on a one-, two- or four-pulse metrical lane.
This prevents absolute loudness or isolated dramatic accents from acting as kinetic shortcuts.

## Rationale / alternatives

A single combined score concealed the distinction between rhythmic propulsion and expressive
contrast. Exact numeric matching was also rejected in favour of broad colour neighbourhoods ordered
by proximity, leaving final selection to listening. Energy remains a preference rather than a hard
generation rule so existing musical constraints continue to lead.

## References

- `docs/track-energy-guide.md`
- `docs/code-map.md`
- `app/src/renderer/modules/playlist-energy-bar.ts`
- `app/src/renderer/modules/statistics-charts.ts`
- `app/src/shared/playlist-auto-generation.ts`
- `tests/playlist-energy-bar.test.ts`
- `tests/playlist-auto-generation.test.ts`
- `tests/e2e/workflows.e2e.ts`

## Supersedes

None.
