# 2026-12-09 — Remote display boards and Pi kiosk

- **Status:** Accepted.
- **Topics / requirements:** remote-display, Pi Zero W, network recovery, graphics,
  image synchronization; UI-060.R23–R26, ARCH-RD-001.R1–R5.
- **Decision:** Enable the authenticated read-only LAN service explicitly in the
  desktop settings. Mirror the open local board's selected image; use a shared
  timeline when it is closed. Clients report rendering dimensions in image
  requests; bounded off-process FFmpeg conversion and caching reduce transfers
  and Pi memory use. Keep the existing delayed display payload and audio routing.
- **Rationale / alternatives:** Independent desktop/remote shuffles showed different
  images. Original full-resolution downloads exceeded Pi decoding limits. Applying
  normal dimming to cortina images disagreed with Electron. The Pi uses a native
  software-rendered viewer rather than a browser, with a serif fallback font and
  lightweight ambient gradients. Hardware testing identified a DRM startup race
  and an all-zero HDMI colour matrix; the installer now handles both.
- **Networking:** Preserve connected Wi-Fi without testing internet reachability.
  Give saved automatic profiles first priority, then join TandaForge-Display,
  then host after three successful scans find no hotspot. A scan failure or bad
  hotspot password cannot establish absence. Keep established connections stable
  during an event; reboot to re-evaluate saved Wi-Fi first. The earlier service
  replaced home Wi-Fi and stranded a headless Pi. A subsequent hotspot opt-in
  was rejected by the user in favour of this automatic priority order.
- **Verification workflow:** Keep LAN-listening Electron tests in a separate
  `test:e2e:network` suite, excluded by the default Playwright configuration.
  The user requested this to avoid repeated firewall prompts during ordinary E2E.
- **Pairing follow-up (2026-12-10):** The Pi can remember multiple DJ computers
  and reconnect by DNS-SD on a different network. A code shown on the Pi
  authorizes pairing or handover in the desktop UI. Guest access is temporary.
  The guide's installer detects and upgrades an existing kiosk while preserving
  Wi-Fi profiles. This replaces address-and-token setup for the Pi.
- **CI compatibility follow-up:** Clean Linux installation exposed node-gyp 12
  using tar’s removed streaming extraction API. The user approved raising the
  development Node requirement to keep patched tar 8 and pair it with node-gyp
  13.2. CI pins Node 22.23.5; cached local builds alone are insufficient evidence
  for native dependency upgrades. This supersedes the earlier assumption that
  the tar override was compatible with node-gyp 12.
- **Dependencies:** Preserve the user's audit updates and pin compatible security
  overrides for tar/minimatch. Do not force the legacy glob chain to a modern
  incompatible API or downgrade electron-builder solely to clear audit counts.
- **References:** [Setup/API](../remote-display-guide.md),
  [service](../../app/src/main/remote-display.ts),
  [image conversion](../../app/src/main/remote-display-images.ts),
  [requirements](../../design/05-ui-principles-and-components.md),
  [architecture](../../design/07-electron-architecture-and-structure.md).
- **Supersedes:** Earlier unrecorded prototype behaviour: independent shuffles,
  full-size-only assets, unconditional hotspot takeover and hotspot opt-in.
  No prior indexed decision is superseded.
