# Remote display guide

Enable **Settings > Display Board > Enable remote display support** on the DJ computer. Keep Tanda Forge running and copy the access token shown in settings. Use `http://tanda-forge.local:45821` as the server address. If local discovery fails, use the Mac’s Wi-Fi IP address on the display network with port `45821`.

## Raspberry Pi kiosk

The lightweight kiosk targets the **Pi Zero 2 W** and also works in principle on larger Pis with Wi-Fi. It uses a native fullscreen viewer on Raspberry Pi OS Lite. Connect the Zero 2 W to the TV with a **mini-HDMI to HDMI cable** and use a separate power supply. Plug in the TV before booting the Pi. [Zero 2 W ports and specifications](https://www.raspberrypi.com/documentation/computers/zero.html)

1. Flash current **Raspberry Pi OS Lite (32-bit)** using Raspberry Pi Imager. Set a username and the correct Wi-Fi country. Give the Pi temporary internet access over Wi-Fi or Ethernet so it can install packages. Enable SSH if you want to manage it remotely.
2. Boot the Pi with its TV connected. Save the script below as `install-tanda-display.sh` and run `bash install-tanda-display.sh` as the Pi’s normal user. Enter the Tanda Forge address and token. Choose a Wi-Fi passphrase, or press Enter to use `TandaDance24`. Set the same passphrase on each Pi and use it on the Mac.
3. Reboot the first Pi with `sudo reboot`. It looks for **TandaForge-Display** and starts that hotspot if it finds no existing one. Join **TandaForge-Display** from the Mac’s Wi-Fi menu. The Mac may report that the network has no internet access. Keep it connected so the Pi can reach Tanda Forge.
4. **Wait until the first TV shows the live board before powering on the next Pi.** Start the remaining Pis one at a time and wait for each board to appear. This gives each Pi an existing hotspot to join and avoids two Pis starting competing hotspots. Keep the hotspot Pi powered on throughout the event.

After reboot, the installer’s network service uses the Pi’s Wi-Fi adapter for the display network. If you installed over Wi-Fi SSH, reconnect from the Mac after joining the hotspot. The viewer starts automatically on the HDMI console and retries if Tanda Forge is still starting or the network drops. Press Esc to return to the console. Rerun the installer and reboot to change the settings. Choose a different passphrase for a public venue so only your devices can join.

The viewer renders a 1280×720 canvas, scales it to the TV, and preloads the current and next background. It uses a static frame from animated images and skips files above 20 MiB or 16 megapixels. For the first boot test, start with background images off, then try a few 1280×720 or 1920×1080 JPEGs.

```bash
#!/usr/bin/env bash
set -euo pipefail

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
  printf '%s\n' 'Use the HTTP address (including port) and access token shown in Tanda Forge.' >&2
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
nmcli radio wifi on

while true; do
  wifi=$(nmcli -t -f DEVICE,TYPE device status |
    awk -F: '$2 == "wifi" && !device { device=$1 } END { print device }')
  if [[ -z "$wifi" ]]; then
    sleep 5
    continue
  fi
  active=$(nmcli -g GENERAL.CONNECTION device show "$wifi" || true)
  if [[ "$active" == "$client" || "$active" == "$hotspot" ]]; then
    sleep 10
    continue
  fi

  # Require three successful scans with no matching SSID before hosting.
  absent=0
  for attempt in 1 2 3; do
    if ! scan=$(nmcli --wait 15 -t -f SSID device wifi list ifname "$wifi" --rescan yes); then
      break
    fi
    if grep -Fxq "$ssid" <<< "$scan"; then
      # A visible hotspot with a bad password must not trigger a second AP.
      nmcli --wait 20 connection up id "$client" ifname "$wifi" || true
      break
    fi
    absent=$((absent + 1))
    if (( absent < 3 )); then sleep 3; fi
  done
  if (( absent == 3 )); then
    nmcli --wait 20 connection up id "$hotspot" ifname "$wifi" || true
  fi
  sleep 5
done
NETWORK
sudo chmod 755 /usr/local/sbin/tanda-display-network

sudo tee /etc/systemd/system/tanda-display-network.service >/dev/null <<'UNIT'
[Unit]
Description=Join or create the Tanda Forge display network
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


def get(path, limit):
    request = Request(origin + BASE + path, headers={"Authorization": "Bearer " + token})
    with build_opener(ProxyHandler({}), NoRedirect()).open(request, timeout=4) as response:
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
                with Image.open(BytesIO(get("/assets/" + key, MAX_IMAGE_BYTES))) as original:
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
    return pygame.font.Font("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", size)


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


def render_text(display, message):
    overlay = pygame.Surface(SIZE, pygame.SRCALPHA)
    if message:
        fields = [(message, 30)]
    else:
        fields = [(display.get(key, ""), size) for key, size in (
            ("title", 66), ("artist", 42), ("singer", 32), ("progressText", 25),
            ("nextTandaHintText", 25), ("nextTandaText", 32),
        )]
    padding = int(HEIGHT * (display.get("edgePaddingVmin", 7) / 100))
    padding = max(8, min(HEIGHT // 4, padding))
    scale = display.get("cortinaFontScale", 1.07) if display.get("mode") == "cortina" else display.get("fontScale", 1)
    scale = max(0.5, min(2.4, scale))
    factor = 1.0
    while True:
        rows = []
        for value, size in fields:
            if value:
                face = font(max(12, int(size * scale * factor)))
                rows.extend((face, line) for line in wrap(value, face, WIDTH - 2 * padding))
        height = sum(face.get_linesize() for face, _ in rows)
        if height <= HEIGHT - 2 * padding or factor <= 0.5 or display.get("autoFitText") is False:
            break
        factor -= 0.1
    y = max(padding, (HEIGHT - height) // 2)
    for face, line in rows:
        shadow = face.render(line, True, (0, 0, 0))
        text = face.render(line, True, (255, 255, 255))
        x = (WIDTH - text.get_width()) // 2
        overlay.blit(shadow, (x + 2, y + 2))
        overlay.blit(text, (x, y))
        y += face.get_linesize()
    return overlay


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
    try:
        output = screen = pygame.display.set_mode(SIZE, pygame.FULLSCREEN | pygame.SCALED)
    except pygame.error:
        output = pygame.display.set_mode((0, 0), pygame.FULLSCREEN)
        screen = pygame.Surface(SIZE).convert()
    pygame.mouse.set_visible(False)
    dim = pygame.Surface(SIZE).convert()
    dim.fill((0, 0, 0))
    paint_clock = pygame.time.Clock()
    text_key = None
    painted = None
    current_id = current = previous = None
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
        timeline = state.get("background", {}).get("timeline")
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
                current = pygame.image.frombytes(pixels, SIZE, "RGB").convert()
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
        opacity = max(0, min(0.9, display.get("imageDimOpacity", 0.68)))
        frame = (current_id, fade, opacity, text_key)
        if painted != frame:
            screen.fill((24, 18, 36))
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
        paint_clock.tick(20)


if __name__ == "__main__":
    main()
PY

cat > "$kiosk/start.sh" <<'START'
#!/usr/bin/env bash
xset s off
xset -dpms
xset s noblank
exec /usr/bin/python3 "$HOME/.local/share/tanda-display/viewer.py"
START
chmod 700 "$kiosk/start.sh"

# Console autologin gives rootless Xorg access to the physical HDMI seat.
sudo install -d /etc/systemd/system/getty@tty1.service.d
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
- `GET /assets/{id}` serves an image from the normal or cortina catalog. Each catalog entry includes the ID and relative URL. Download images ahead of time and reuse them by ID while listed. A changed file gets a new ID. If an image is removed, refresh state when its URL returns `404`.

Render the text when received. The server applies the configured audio/video lag before publishing it, and `display.avLagMs` reports the applied setting. For backgrounds, use the ordered `timeline.assetIds` with the server-clock estimate. When `epochMs` is in the future, keep the previous background and preload the first image for a crossfade at `epochMs`. This gives the displays a short preparation window after a mode or catalog change. At elapsed time `serverNowMs - epochMs`, use slot `max(0, floor(elapsed / intervalMs))` modulo the image count. Preload the next image and start each crossfade on the corresponding server-clock boundary using `fadeMs`. The snapshot also supplies the current and next IDs and the next rotation time. A null timeline calls for the client's default background. The remote displays share this schedule. The local pop-out manages its own background rotation.
