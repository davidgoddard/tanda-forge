# Electron Architecture and Folder Structure

- ARC-LGT-001: The sandboxed renderer may connect only to the optional local
  Lighting controller at `http://127.0.0.1:8080`; the Content Security Policy
  explicitly permits that endpoint without opening unrestricted networking.

## Overview

Tanda Forge is delivered as a desktop Electron app. The app runs entirely
offline and accesses local media via USB volumes or user-selected folders.
TypeScript is used for main, preload, and renderer code.

Requirement identifiers: All requirement bullets in this document are
identified as `ARCH-<section>.R<n>` in order under each section. Sub-bullets use
`.<letter>` suffixes.

## Process Model

- ARCH-001.R1: Main process owns the local data service, library scanning, audio
  analysis, cache generation, and filesystem-backed diagnostics.
- ARCH-001.R2: Preload exposes a minimal, typed API to the renderer via
  `contextBridge`.
- ARCH-001.R3: Renderer handles UI, interaction logic, and the current
  playback/sequencing control flow with no direct filesystem access.

## Bundled Media Tools

- ARCH-002.R1: FFmpeg/ffprobe are bundled with the app and invoked by the main
  process.
- ARCH-002.R2: The main process resolves the correct binary for the platform at
  runtime.
- ARCH-002.R3: When a library track requires both core audio analysis and a
  waveform, the scanner uses one FFmpeg decode with separate filter branches
  for silence/loudness and waveform generation. Scans use bounded cross-track
  concurrency. Existing complete analysis remains reusable across application
  upgrades unless its analysis pipeline version changes.

## Local Storage

- ARCH-003.R1: Library roots (USB and/or local folders) are configured per user.
- ARCH-003.R2: Metadata and analysis results are stored in the app data directory.
- ARCH-003.R3: Missing roots are surfaced to the UI through availability checks.
- ARCH-003.R4: Some renderer-local preferences still use local browser storage,
  but long-term persistence should trend toward the shared application data store.

## Current Folder Structure Direction

```
app/
  resources/
    ffmpeg/                 # Bundled binaries per platform
  src/
    main/
      main.ts               # Electron main entry
      ipc/                  # Domain classification and guarded registration
      library/
        scan.ts             # Library discovery
        analysis.ts         # FFmpeg/ffprobe integration
    preload/
      preload.ts            # contextBridge API
    renderer/
      index.html
      renderer.ts
      styles.css
      controllers/          # Localized orchestration
      modules/              # Localized view/helper logic
      state/                # Focused, DOM-independent feature stores
      locales/              # One explicit translation map per locale
      domain.ts             # Shared renderer-domain contracts
    shared/
      types.ts              # Shared types and IPC contracts
```

- ARCH-004.R1: Renderer feature boundaries use the concrete contracts in
  `renderer/domain.ts`; controller dependency APIs must not erase tracks,
  tandas, playlist items, validation results, or playback results to `any`.
- ARCH-004.R2: New stateful renderer slices use focused playlist, playback,
  tanda-editor, or clipboard stores whose transitions can be tested without a
  mounted DOM. A single catch-all renderer store is not introduced.
- ARCH-004.R3: Locale source maps remain separate and explicit. Runtime English
  fallback is permitted, but source-map inheritance must not conceal missing
  locale keys from completeness tests.


## Remote Display Service

- ARCH-RD-001.R1: Main owns the optional LAN HTTP service (`remote-display.ts`),
  bearer authentication, DNS-SD discovery, approved background catalog and
  display snapshots. Only authenticated GET requests expose state/events/assets;
  unauthenticated `/info` exposes discovery capabilities only. HTTP is intended
  for trusted LANs and does not encrypt tokens or display content.
- ARCH-RD-001.R2: Only the main application renderer may enable the service.
  Only the display renderer may report selected image IDs. Main resolves IDs
  from its own catalog, never arbitrary renderer-supplied paths. File identity is
  checked before serving assets; changed/removed files invalidate their IDs.
- ARCH-RD-001.R3: The service consumes display payloads after the existing AV-lag
  scheduler. Local image selections use a single-image timeline; closing the
  display window restores the server schedule. Explicit background group and
  opacity preserve normal/cortina presentation.
- ARCH-RD-001.R4: Device-sized JPEGs are produced by the resolved FFmpeg binary
  outside the Electron main process, using one conversion and one decoder/filter
  thread at a time. Inputs are opened/validated by main; the child inherits the
  descriptor. Limit conversion time to 20 seconds, source files to 64 MiB,
  output to 20 MiB, dimensions to 3840×2160, and the cache to 16 entries/32 MiB.
  Busy clients retry; failures do not stop the state service or playback.
- ARCH-RD-001.R5: The Pi viewer polls authenticated state, estimates server time,
  caches images and requests its canvas resolution. Original-image fallback
  supports older servers. The installer waits for the DRM device, uses a software
  framebuffer, and restores an identity HDMI colour matrix. It must not switch
  the installation connection; the enabled network selector acts after boot.

- ARCH-RD-001.R6: The kiosk discovers desktop hosts over DNS-SD and verifies a
  remembered host before sending its display credential. Pairing requires a
  time-limited four-digit code visible on the kiosk and entered in the main
  desktop UI. An ephemeral X25519 exchange with a desktop key commitment
  derives the confirmation code and a separate display credential. Three
  incorrect code entries close the invitation. Paired credentials are limited
  to state and display assets.
- ARCH-RD-001.R7: Remembered pairings persist across restarts. Guest credentials
  are held in memory and expire when the desktop service stops or after 12 hours.
  The kiosk keeps its live connection until it is lost or a new pairing is
  explicitly confirmed. The installer preserves Wi-Fi profiles and remembered
  pairings when updating an existing kiosk.

- ARCH-RD-001.R8: The browser board is served from the same LAN origin as the
  display API. The main renderer can issue a single-use, five-minute invitation
  link with a four-digit code and an offline-generated QR code. Five incorrect
  entries disable the pending code. Redeeming it grants a temporary display-only credential. Browser
  invitations and credentials expire on service stop or display revocation.

See [remote display setup and API](../docs/remote-display-guide.md) and
[decision record](../docs/decisions/2026-12-09-remote-display-boards.md).
