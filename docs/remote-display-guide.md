# Remote display guide

Enable **Settings > Display Board > Enable remote display support** on the DJ computer. Keep Tanda Forge running and copy the access token shown in settings. Use `http://tanda-forge.local:45821` as the server address. If local discovery fails, use the Mac’s Wi-Fi IP address on the display network with port `45821`.

## Raspberry Pi kiosk

The lightweight kiosk uses a native fullscreen viewer on Raspberry Pi OS Lite. It has been tested on a **Raspberry Pi Zero W (Rev 1.1), Raspberry Pi OS Lite 32-bit (Bookworm)**. Connect the Pi to the monitor before booting and use a separate power supply.

1. Install **Raspberry Pi OS Lite (32-bit)** using Raspberry Pi Imager. Set a username, Wi-Fi country and your home or venue Wi-Fi credentials. Enable SSH and configure access before proceeding. Both the Pi and DJ computer should be on the same network, with internet access available to install packages.
2. Save the complete script below as `install-tanda-display.sh`. Run `bash install-tanda-display.sh` as the Pi’s normal user from an interactive SSH session or attached keyboard. Do not pipe it into Bash. Copy the **43-character access token** from Tanda Forge settings; a PIN such as `1234` will not work. Pasted token characters are hidden.
3. Choose the password for **TandaForge-Display**, or press Enter for `TandaDance24`. Use the same password on every display Pi. The installer preserves the current connection; automatic network selection starts after reboot.
4. Reboot with `sudo reboot`. Allow the graphics device and viewer to initialise. Reconnect by SSH using the Pi’s hostname or its home-network IP address.

### Automatic Wi-Fi selection

On boot the Pi first allows its saved home or venue Wi-Fi profiles to connect. If no connection is established, it explicitly tries the saved automatic Wi-Fi profiles, then looks for **TandaForge-Display**. It joins that network when found; after three successful scans without it, the Pi creates its own hotspot. No opt-in is needed. An existing Wi-Fi connection is preserved even when it has no internet access. A failed scan or rejected display-hotspot password does not cause a competing hotspot to be created.

Away from saved networks, join **TandaForge-Display** from the DJ computer. The default password is `TandaDance24`, unless changed during setup. The hotspot does not provide internet access. Network selection can take a minute or longer while saved connections and scans are tried. Boot the first Pi and wait for its hotspot before powering on additional Pis one at a time. Keep the hotspot Pi powered on throughout the event.

The service keeps a working connection rather than switching networks during an event. When returning home, reboot the Pi to give saved Wi-Fi first priority again. Do not manually disconnect the only network through which you can reach a headless Pi.

### Display behaviour

The viewer renders a 1280×720 canvas and requests 1280×720 JPEGs from the API. The desktop resizes and caches these outside its main process; clients need not decode the original large images. With the local display board open, remote boards follow its selected image. Without it, remote boards use the shared server schedule. Normal images use the app’s darkening percentage; cortina images remain undimmed, matching Electron. Soft coloured backgrounds appear when no image is displayed.

The layout uses large serif text, left-aligned track details, right-aligned next-tanda details, and centred cortina, special-performance and farewell messages. Text shrinks to fit the line limits. DejaVu Serif substitutes for the desktop font. The installer includes graphics-device startup ordering, software rendering and a neutral HDMI colour transform to prevent the black-screen failures found on the Zero W. Viewer diagnostics are written to `~/.local/share/tanda-display/viewer.log`.

Restart the desktop app after installing an updated build to activate API changes. Until then, the viewer falls back to original image downloads and skips originals above 20 MiB or 16 megapixels. A “Display disconnected” message means state polling failed; it is not by itself evidence that the viewer crashed. The viewer retries automatically. Press Esc on an attached keyboard to exit. Rerun the installer and reboot to change its settings.

```bash
#!/usr/bin/env bash
set -euo pipefail

if [[ ! -t 0 ]]; then
  printf '%s\n' 'Save this script to a file and run it from an interactive terminal.' >&2
  exit 1
fi
trap 'printf "Setup stopped at line %s. Check the preceding error.\n" "$LINENO" >&2' ERR

if (( EUID == 0 )) || ! command -v nmcli >/dev/null; then
  printf '%s\n' 'Run this as your normal user on current Raspberry Pi OS Lite.' >&2
  exit 1
fi

read -r -p 'Tanda Forge URL [http://tanda-forge.local:45821]: ' forge_url
forge_url=${forge_url:-http://tanda-forge.local:45821}
forge_url=$(printf '%s' "$forge_url" | sed 's:/*$::')
read -r -s -p 'Tanda Forge access token: ' forge_token
printf '\n'
if [[ ! "$forge_url" =~ ^http://[a-zA-Z0-9.-]+:[0-9]{1,5}$ || ! "$forge_token" =~ ^[a-zA-Z0-9_-]{43}$ ]]; then
  printf '%s\n' 'Use the HTTP address including port and the 43-character token copied from Tanda Forge, not a PIN.' >&2
  exit 1
fi
read -r -s -p 'Wi-Fi passphrase for TandaForge-Display [TandaDance24]: ' wifi_password
printf '\n'
wifi_password=${wifi_password:-TandaDance24}
if [[ ! "$wifi_password" =~ ^[a-zA-Z0-9-]{8,63}$ ]]; then
  printf '%s\n' 'Use 8–63 Wi-Fi passphrase characters (letters, numbers or hyphens).' >&2
  exit 1
fi

sudo apt-get update
sudo apt-get install -y --no-install-recommends xserver-xorg xinit xauth x11-xserver-utils \
  python3-pygame python3-pil fonts-dejavu-core avahi-daemon libnss-mdns dnsmasq-base
sudo systemctl enable --now avahi-daemon

umask 077
kiosk="$HOME/.local/share/tanda-display"
mkdir -p "$kiosk"
printf '%s\n%s\n' "$forge_url" "$forge_token" > "$kiosk/connection"
chmod 600 "$kiosk/connection"
unset forge_token
umask 022

# Save both NetworkManager profiles without changing the install connection.
ssid=TandaForge-Display
for mode in infrastructure ap; do
  profile="tanda-display-$mode"
  if ! sudo nmcli connection show id "$profile" >/dev/null 2>&1; then
    sudo nmcli connection add type wifi ifname '*' con-name "$profile" \
      ssid "$ssid" connection.autoconnect no
  fi
  sudo nmcli connection modify id "$profile" connection.autoconnect no \
    802-11-wireless.ssid "$ssid" 802-11-wireless.mode "$mode" \
    wifi-sec.key-mgmt wpa-psk wifi-sec.psk "$wifi_password"
done
unset wifi_password
sudo nmcli connection modify id tanda-display-ap 802-11-wireless.band bg \
  ipv4.method shared ipv4.addresses 10.42.0.1/24 ipv6.method disabled

sudo tee /usr/local/sbin/tanda-display-network >/dev/null <<'NETWORK'
#!/usr/bin/env bash
set -eu
export LC_ALL=C
ssid=TandaForge-Display
client=tanda-display-infrastructure
hotspot=tanda-display-ap

connected() {
  local state
  state=$(nmcli -g GENERAL.STATE device show "$1" 2>/dev/null) || return 1
  [[ "$state" == 100* ]]
}

choose_network() {
  local wifi=$1 profiles uuid scan attempt
  # An existing connection is useful even without internet. Never replace it.
  connected "$wifi" && return 0

  # Give NetworkManager's normal boot-time autoconnection a head start.
  sleep 30
  connected "$wifi" && return 0
  profiles=$(nmcli -t -f UUID,TYPE,AUTOCONNECT connection show) || return 0
  while IFS= read -r uuid; do
    [[ -n "$uuid" ]] || continue
    connected "$wifi" && return 0
    # Only saved automatic Wi-Fi profiles; the display profiles are manual.
    nmcli --wait 20 connection up uuid "$uuid" ifname "$wifi" || true
    connected "$wifi" && return 0
  done < <(awk -F: '$2 == "802-11-wireless" && $3 == "yes" { print $1 }' <<< "$profiles")

  # Only successful scans can establish that no display hotspot is present.
  for attempt in 1 2 3; do
    connected "$wifi" && return 0
    if ! scan=$(nmcli --wait 15 -t -f SSID device wifi list ifname "$wifi" --rescan yes); then
      return 0
    fi
    connected "$wifi" && return 0
    if grep -Fxq "$ssid" <<< "$scan"; then
      nmcli --wait 20 connection up id "$client" ifname "$wifi" || true
      # A visible hotspot with a bad password must not trigger another AP.
      return 0
    fi
    if (( attempt < 3 )); then sleep 3; fi
  done
  connected "$wifi" && return 0
  nmcli --wait 20 connection up id "$hotspot" ifname "$wifi" || true
}

main() {
  nmcli radio wifi on
  while true; do
    wifi=$(nmcli -t -f DEVICE,TYPE device status |
      awk -F: '$2 == "wifi" && !device { device=$1 } END { print device }')
    if [[ -n "$wifi" ]]; then choose_network "$wifi"; fi
    sleep 10
  done
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then main; fi
NETWORK
sudo chmod 755 /usr/local/sbin/tanda-display-network

sudo tee /etc/systemd/system/tanda-display-network.service >/dev/null <<'UNIT'
[Unit]
Description=Prefer saved Wi-Fi, then join or create the Tanda Forge display network
Requires=NetworkManager.service
After=NetworkManager.service

[Service]
ExecStart=/usr/local/sbin/tanda-display-network
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable tanda-display-network.service

cat > "$kiosk/viewer.py" <<'PY'
from functools import lru_cache
from http.client import HTTPException
from io import BytesIO
import json
from pathlib import Path
import re
from threading import Thread
from time import monotonic, sleep
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from PIL import Image, ImageOps
import pygame

SIZE = (1280, 720)
WIDTH, HEIGHT = SIZE
BASE = "/api/display/v1"
MAX_IMAGE_BYTES = 20 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 16_000_000
origin, token = Path(__file__).with_name("connection").read_text().splitlines()
latest = None
status = "Waiting for Tanda Forge…"
wanted = ()
images = {}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def get(path, limit, timeout=4):
    request = Request(origin + BASE + path, headers={"Authorization": "Bearer " + token})
    with build_opener(ProxyHandler({}), NoRedirect()).open(request, timeout=timeout) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Response exceeds kiosk limit")
    return data


def milliseconds():
    return monotonic() * 1000


def poll():
    global latest, status
    offset = 0
    instance = None
    while True:
        try:
            start = milliseconds()
            state = json.loads(get("/state", 4 * 1024 * 1024))
            sample = state["serverTimeMs"] - (start + milliseconds()) / 2
            if instance == state["instanceId"] and abs(sample - offset) < 1000:
                offset = 0.8 * offset + 0.2 * sample
            else:
                offset = sample
            instance = state["instanceId"]
            latest = (state, offset)
            status = ""
        except HTTPError as error:
            status = "Check the Tanda Forge access token." if error.code == 401 else "Display disconnected"
        except (OSError, ValueError, KeyError, TypeError, HTTPException):
            status = "Display disconnected"
        sleep(0.4 if not status else 1.5)


def get_background_image(key):
    path = "/assets/" + key
    try:
        return get(path + "?width=" + str(WIDTH) + "&height=" + str(HEIGHT), MAX_IMAGE_BYTES, timeout=25)
    except HTTPError as error:
        if error.code not in (404, 501):
            raise
        # Compatibility until the desktop app has been restarted with resizing support.
        return get(path, MAX_IMAGE_BYTES, timeout=15)


def background_opacity(state):
    background = state.get("background", {})
    display = state.get("display", {})
    default = 0 if display.get("mode") == "cortina" else display.get("imageDimOpacity", 0.68)
    return max(0, min(0.9, background.get("dimOpacity", default)))


def fetch_images():
    global images
    retry_after = {}
    while True:
        ids = wanted
        images = {key: value for key, value in images.items() if key in ids}
        retry_after = {key: value for key, value in retry_after.items() if key in ids}
        for key in ids:
            if key in images or milliseconds() < retry_after.get(key, 0):
                continue
            try:
                with Image.open(BytesIO(get_background_image(key))) as original:
                    if original.width * original.height > Image.MAX_IMAGE_PIXELS:
                        raise ValueError("Image too large")
                    original.draft("RGB", SIZE)
                    image = ImageOps.fit(original.convert("RGB"), SIZE, Image.Resampling.BILINEAR)
                if key in wanted:
                    images = {**images, key: image.tobytes()}
            except (OSError, ValueError, HTTPException, Image.DecompressionBombError):
                retry_after[key] = milliseconds() + 3000
        sleep(0.1)


@lru_cache(maxsize=48)
def font(size):
    return pygame.font.Font("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf", size)


def wrap(text, face, width):
    lines = []
    for paragraph in text.splitlines():
        row = ""
        for word in paragraph.split():
            candidate = (row + " " + word).strip()
            if row and face.size(candidate)[0] > width:
                lines.append(row)
                row = ""
            while face.size(word)[0] > width and len(word) > 1:
                count = 1
                while face.size(word[:count + 1])[0] <= width:
                    count += 1
                lines.append(word[:count])
                word = word[count:]
            row = (row + " " + word).strip()
        if row:
            lines.append(row)
    return lines


def text_layout(display, message):
    """Match display.css: distributed normal fields, centred cortina fields."""
    padding = max(8, min(HEIGHT // 4, int(HEIGHT * display.get("edgePaddingVmin", 7) / 100)))
    width, height = WIDTH - 2 * padding, HEIGHT - 2 * padding
    cortina = display.get("mode") == "cortina"
    centered = bool(message) or cortina
    scale = max(0.7, min(2, display.get("cortinaFontScale", 1.07) if cortina else display.get("fontScale", 1)))
    # key, font size in vmin, maximum lines, alignment, opacity, width fraction
    specs = [("title", 14, 2, "left", 1, .96), ("artist", 10.7, 2, "left", .88, .95),
             ("singer", 6.5, 2, "left", .8, .95), ("progressText", 4.7, 1, "left", .75, 1),
             ("nextTandaHintText", 3.4, 2, "right", .72, .96),
             ("nextTandaText", 4.8, 3, "right", .85, .96)]
    if cortina:
        specs = [("title", 23, 2, "center", 1, .98), ("artist", 7.8, 2, "center", .88, .96)]
    if message:
        display = {"message": message}
        specs = [("message", 4.7, 3, "center", 1, .96)]
    factor = 1.0
    while True:
        blocks = []
        for key, vmin, limit, align, opacity, fraction in specs:
            value = display.get(key, "")
            available = int(width * fraction)
            size = max(12, int(HEIGHT * vmin / 100 * scale * factor))
            face = font(size)
            lines = wrap(value, face, available)
            if display.get("autoFitText") is not False and key != "progressText" and value:
                target = limit
                compact = font(max(12, int(size * .72)))
                for count in range(1, limit):
                    if len(wrap(value, compact, available)) <= count:
                        target = count
                        break
                minimum = max(12, int(size * .5))
                while len(lines) > target and size > minimum:
                    size -= 1
                    face = font(size)
                    lines = wrap(value, face, available)
            if len(lines) > limit:
                lines = lines[:limit]
                last = lines[-1]
                while last and face.size(last + "…")[0] > available:
                    last = last[:-1]
                lines[-1] = last + "…"
            line_height = max(face.get_height(), int(size * 1.15))
            blocks.append((face, lines, line_height, align, opacity))
        occupied = sum(len(lines) * step for _, lines, step, _, _ in blocks)
        if occupied <= height or factor <= .52 or display.get("autoFitText") is False:
            break
        factor -= .04
    gap = HEIGHT * .02 if centered else max(0, (height - occupied) / max(1, len(blocks) - 1))
    y = padding + max(0, (height - occupied - gap * (len(blocks) - 1)) / 2) if centered else padding
    rows = []
    for face, lines, step, align, opacity in blocks:
        for line in lines:
            size = face.size(line)[0]
            x = (WIDTH - size) / 2 if align == "center" else WIDTH - padding - size if align == "right" else padding
            rows.append((face, line, int(x), int(y), opacity))
            y += step
        y += gap
    return rows


def render_text(display, message):
    overlay = pygame.Surface(SIZE, pygame.SRCALPHA)
    for face, line, x, y, opacity in text_layout(display, message):
        shadow = face.render(line, True, (0, 0, 0))
        text = face.render(line, True, (245, 242, 238))
        text.set_alpha(round(255 * opacity))
        shadow.set_alpha(round(140 * opacity))
        overlay.blit(shadow, (x + 2, y + 4))
        overlay.blit(text, (x, y))
    return overlay


@lru_cache(maxsize=3)
def ambient_background(index):
    """Precompute soft blue, rose and violet pools, then scale once for the Pi."""
    small = pygame.Surface((160, 90))
    colors = [(96, 154, 226), (230, 118, 150), (120, 110, 190)]
    pools = [(0.24, 0.28, 0.85), (0.74, 0.70, 0.95), (0.52, 0.44, 0.8)]
    for y in range(90):
        for x in range(160):
            pixel = [11.0, 13.0, 18.0]
            for offset, (cx, cy, radius) in enumerate(pools):
                distance = (((x / 160 - cx) * 16 / 9) ** 2 + (y / 90 - cy) ** 2) ** 0.5
                alpha = max(0, 1 - distance / radius) ** 2 * 0.65
                color = colors[(offset + index) % len(colors)]
                pixel = [value * (1 - alpha) + tint * alpha for value, tint in zip(pixel, color)]
            small.set_at((x, y), tuple(round(value) for value in pixel))
    return pygame.transform.smoothscale(small, SIZE)


def ambient_frame(now):
    # Ten-second colour fades, starting every twelve seconds, like Electron.
    phase = max(0, now) / 12000
    slot = int(phase)
    alpha = min(255, int((phase - slot) * 12000 / 10000 * 255))
    return slot % 3, alpha


def image_slot(timeline, server_now):
    ids = timeline["assetIds"]
    epoch = timeline["epochMs"]
    interval = timeline["intervalMs"]
    slot = max(0, int((server_now - epoch) // interval))
    return ids[slot % len(ids)], ids[(slot + 1) % len(ids)], epoch + slot * interval


def main():
    global wanted
    pygame.display.init()
    pygame.font.init()
    output = pygame.display.set_mode((0, 0), pygame.FULLSCREEN)
    screen = pygame.Surface(SIZE).convert()
    pygame.mouse.set_visible(False)
    dim = pygame.Surface(SIZE).convert()
    dim.fill((0, 0, 0))
    for index in range(3):
        ambient_background(index)
    paint_clock = pygame.time.Clock()
    text_key = None
    painted = None
    repaint_at = 0
    current_id = current = previous = None
    current_group = None
    Thread(target=poll, daemon=True).start()
    Thread(target=fetch_images, daemon=True).start()
    while True:
        for event in pygame.event.get():
            if event.type == pygame.QUIT or (event.type == pygame.KEYDOWN and event.key == pygame.K_ESCAPE):
                pygame.quit()
                return

        state, offset = latest or ({}, 0)
        display = state.get("display", {})
        message = status
        background = state.get("background", {})
        timeline = background.get("timeline")
        group = background.get("group", display.get("mode", "normal"))
        if group != current_group:
            current_id = current = previous = None
            current_group = group
        if not message and state.get("apiVersion") != 1:
            message = "Unsupported Tanda Forge display API"
        server_now = milliseconds() + offset
        fade = 255
        if not message and timeline and timeline["assetIds"]:
            key, following, starts_at = image_slot(timeline, server_now)
            wanted = tuple(dict.fromkeys(asset for asset in (key, following)
                                        if re.fullmatch(r"[0-9a-f]{64}", asset)))
            pixels = images.get(key)
            if key != current_id and pixels is not None and server_now >= starts_at:
                previous = current
                current = pygame.image.fromstring(pixels, SIZE, "RGB").convert()
                current_id = key
            if current_id == key and previous is not None:
                fade_ms = max(1, timeline["fadeMs"])
                fade = min(255, int(255 * max(0, server_now - starts_at) / fade_ms))
                if fade == 255:
                    previous = None
        else:
            wanted = ()
            current_id = current = previous = None

        next_text_key = (display, message)
        if next_text_key != text_key:
            overlay = render_text(display, message)
            text_key = next_text_key
        opacity = background_opacity(state)
        ambient = ambient_frame(int(milliseconds() // 250) * 250) if current is None else None
        frame = (current_id, fade, opacity, text_key, ambient)
        if painted != frame or milliseconds() >= repaint_at:
            if ambient is not None:
                index, alpha = ambient
                base = ambient_background(index)
                following = ambient_background((index + 1) % 3)
                base.set_alpha(None)
                screen.blit(base, (0, 0))
                following.set_alpha(alpha)
                screen.blit(following, (0, 0))
            else:
                screen.fill((11, 13, 18))
            if current is not None:
                if previous is not None:
                    screen.blit(previous, (0, 0))
                current.set_alpha(fade)
                screen.blit(current, (0, 0))
                dim.set_alpha(int(opacity * 255))
                screen.blit(dim, (0, 0))
            screen.blit(overlay, (0, 0))
            if output is not screen:
                pygame.transform.scale(screen, output.get_size(), output)
            pygame.display.flip()
            painted = frame
            repaint_at = milliseconds() + 1000
        paint_clock.tick(20)


if __name__ == "__main__":
    main()
PY

cat > "$kiosk/start.sh" <<'START'
#!/usr/bin/env bash
xrandr --output HDMI-1 --mode 1280x720 || true
# Set an identity HDMI colour transform; a zero matrix produces a black screen.
xrandr --output HDMI-1 --set CTM "0,1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1"
xrandr --output HDMI-1 --gamma 1:1:1 --brightness 1
xset s off
xset -dpms
xset s noblank
export SDL_VIDEODRIVER=x11
export SDL_FRAMEBUFFER_ACCELERATION=0
export SDL_RENDER_DRIVER=software
export SDL_VIDEO_WINDOW_POS=0,0
exec /usr/bin/python3 -u "$HOME/.local/share/tanda-display/viewer.py" >> "$HOME/.local/share/tanda-display/viewer.log" 2>&1
START
chmod 700 "$kiosk/start.sh"

# Use the verified software framebuffer path on the Pi Zero.
sudo install -d -m 755 /etc/X11/xorg.conf.d
sudo tee /etc/X11/xorg.conf.d/30-tanda-display-software.conf >/dev/null <<'XORG'
Section "Device"
    Identifier "Tanda display graphics"
    Driver "modesetting"
    Option "AccelMethod" "none"
    Option "ShadowFB" "true"
EndSection
XORG

# Console autologin gives rootless Xorg access to the physical HDMI seat.
sudo install -d /etc/systemd/system/getty@tty1.service.d
sudo tee /etc/systemd/system/getty@tty1.service.d/tanda-display-graphics.conf >/dev/null <<'GRAPHICS'
[Unit]
Wants=dev-dri-card0.device
After=dev-dri-card0.device
GRAPHICS
sudo tee /etc/systemd/system/getty@tty1.service.d/tanda-display.conf >/dev/null <<GETTY
[Service]
ExecStart=
ExecStart=-/sbin/agetty --autologin $(id -un) --noclear %I \$TERM
GETTY
sudo systemctl daemon-reload
sudo systemctl set-default multi-user.target
sudo systemctl enable getty@tty1.service

profile="$HOME/.bash_profile"
if [[ ! -e "$profile" ]]; then
  printf '%s\n' 'if [ -r "$HOME/.profile" ]; then . "$HOME/.profile"; fi' > "$profile"
fi
marker='# Tanda Forge HDMI kiosk on tty1'
if ! grep -Fxq "$marker" "$profile"; then
  cat >> "$profile" <<'LOGIN'

# Tanda Forge HDMI kiosk on tty1
if [ "$(tty 2>/dev/null)" = /dev/tty1 ] && [ -z "${DISPLAY:-}" ]; then
  startx "$HOME/.local/share/tanda-display/start.sh" -- :0 vt1 -keeptty -nolisten tcp
fi
LOGIN
fi

printf '%s\n' 'Tanda Forge kiosk installed. Reboot with: sudo reboot'
```

## API for other clients

For Raspberry Pi clients, browse DNS-SD for `_tandaforge._tcp.local.` or configure the server address manually. The read-only HTTP API is under `/api/display/v1`. Send `Authorization: Bearer <access-token>` on all requests except `GET /info`, which reports the API version and capabilities. Use HTTP on a trusted event network because it does not encrypt the token or display data.

- `GET /state` returns the full current display, appearance settings, image catalog, and background timeline. Use `serverTimeMs` with the midpoint of the request and response times to estimate the server clock offset. Periodically refresh the estimate and prefer samples with short round trips.
- `GET /events` sends the same full snapshot immediately and after state or catalog changes as `display-state` server-sent events. Reconnect for a fresh snapshot after a disconnect. The server sends comment heartbeats during quiet periods. Clients without streaming support can poll `/state`. Scope revisions to `instanceId`. Recalculate the image from the timeline even when the revision stays the same.
- `GET /assets/{id}?width=1280&height=720` requests a JPEG cropped to fill the device’s rendering canvas. Send the canvas resolution, not necessarily the monitor’s native resolution. Both dimensions must be positive integers, with width at most 3840 and height at most 2160. Resized variants are cached by image ID and dimensions; only one conversion runs at a time. Retry `503` responses after the `Retry-After` interval. A failed conversion returns `422`, and originals larger than 64 MiB return `413`. `/info` advertises `resized-background-assets` when supported.
- `GET /assets/{id}` serves an image from the normal or cortina catalog. Each catalog entry includes the ID and relative URL. Download images ahead of time and reuse them by ID while listed. A changed file gets a new ID. If an image is removed, refresh state when its URL returns `404`.

Render the text when received. The server applies the configured audio/video lag before publishing it, and `display.avLagMs` reports the applied setting. For backgrounds, use the ordered `timeline.assetIds` with the server-clock estimate. When `epochMs` is in the future, keep the previous background and preload the first image for a crossfade at `epochMs`. This gives the displays a short preparation window after a mode or catalog change. At elapsed time `serverNowMs - epochMs`, use slot `max(0, floor(elapsed / intervalMs))` modulo the image count. Preload the next image and start each crossfade on the corresponding server-clock boundary using `fadeMs`. The snapshot also supplies the current and next IDs and the next rotation time. A null timeline calls for the client's default background. When the local pop-out is open, its selected image is published as a single-image timeline; remote clients follow that selection as soon as it is downloaded. When the pop-out is closed, remote displays share the server rotation schedule. Use `background.group` to distinguish normal and cortina backgrounds, and `background.dimOpacity` for the black overlay opacity (0–0.9). Do not dim the image again using a separate local setting.


## Verification commands

`npm run test:e2e` runs the ordinary Electron workflows and excludes network
integration tests. `npm run test:e2e:network` explicitly runs the remote-display
service/image tests; these bind a LAN server and may prompt for incoming network
connections in the operating-system firewall. This separation does not suppress
firewall prompts or change system permissions. Use `-- --list` with either
command to inspect the selected tests without launching Electron.

The installer can also be checked with `bash -n` after extracting its Bash block.
Run `python3 tests/remote-display-network.test.py` locally for mocked networking
scenarios. On a Pi with Pygame installed, run
`python3 tests/remote-display-layout.test.py /path/to/viewer.py` for rendering tests.
