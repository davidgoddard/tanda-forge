# Music-aware Lighting Integration

Status: implemented for the first DMX-only milestone on the `music-aware-lighting` branch.

## Requirements

- **MAL-TF-001:** Only an explicitly attached main-output `HTMLAudioElement` publishes playback. Headphone/cue playback never calls the publisher.
- **MAL-TF-002:** Each play occurrence has a unique session ID and monotonically increasing sequence. Reusing the same active element for pause/resume preserves its session.
- **MAL-TF-003:** Events contain schema version, tango/cortina kind, absolute original source path, effective media position, duration, rate, state, and send time. They contain no queue or next-track data.
- **MAL-TF-004:** Start, play, pause, seek, rate change, stop, and end publish immediately; playing state is refreshed every 750 ms.
- **MAL-TF-005:** Delivery uses the existing optional loopback Lighting connection,
  with at most one active request and one latest queued snapshot. Requests time
  out after 500 ms; failures never fail playback. An unavailable endpoint uses
  exponential retry backoff starting at 10 seconds and capped at 60 seconds,
  discarding stale snapshots accumulated during a failed request.
- **MAL-TF-006:** Cortina events are identified as `cortina`, allowing Lighting to preserve its higher-priority lights-up behavior without analysing them as tango music.
- **MAL-TF-007:** When analysed track energy is enabled, tango events may include the current
  effective `kineticEnergy` and `expressiveEnergy` scores. Each is a finite number from 0 to 100.
  Missing, invalid, disabled and cortina energy is omitted rather than defaulted.

## Contract

Events are posted to `http://127.0.0.1:8080/api/playback` as schema version 1. `positionSeconds` is the browser media element's actual time, so configured silence trimming and seeks are reflected. `path` is the original library path rather than an optional compressed companion/cache path.

The existing schema remains backward compatible. Tango events optionally add `kineticEnergy` and
`expressiveEnergy`. Tanda Forge reads the effective scores at notification time, so a manual edit to
the playing track is reflected by later pause, seek and periodic notifications. Manual scores remain
authoritative under Tanda Forge's normal energy rules.

Lighting does not depend on these optional values. Users can leave Tanda Forge track energy disabled
and configure Lighting with a compatible Tango Audio Engine and its own reference calibration.
Tanda Forge never starts analysis for Lighting, and Lighting remains entirely optional.

Lighting and Tanda Forge must run on the same machine for this first version. No path translation or remote file access is attempted.
