# Remote display guide

On the DJ computer, turn on **Enable remote display support** in **Settings → Display Board**. Connect the DJ computer and viewing devices to the same trusted network. Choose a browser display for a laptop or tablet, or use the Raspberry Pi kiosk for a dedicated screen.

## Use a laptop or tablet as a display

On the DJ computer, go to **Settings → Display Board → Remote displays** and
select **Connect a browser display**. Join the same trusted network on the
viewing device, then open the short address, such as
`http://tanda-forge.local:45821/display#1234`. You can also open
`http://tanda-forge.local:45821/display` and enter the four-digit invitation
code on the page. Select **QR code** in Tanda Forge if you prefer to scan it.
If the board has nothing to show yet, it confirms the
connection and waits for playback. Try the Wi-Fi IP address
if the `.local` address does not resolve. The viewer is served by Tanda Forge
and does not need internet access or an app on the viewing device.

Each invitation works once and expires in five minutes. Open it before
creating the next one, which replaces the pending code. Keep the viewing tab
open. It can reload or reconnect within
the same session, which lasts up to 12 hours or until the DJ computer stops
remote display support. **Forget all paired displays** also ends browser
sessions. Share links privately because anyone on the network who opens a
link first can use it.

## Raspberry Pi kiosk

The lightweight kiosk uses a native fullscreen viewer on Raspberry Pi OS Lite. It has been tested on a **Raspberry Pi Zero W (Rev 1.1), Raspberry Pi OS Lite 32-bit (Bookworm)**. Connect the Pi to the monitor before booting and use a separate power supply.

1. Install **Raspberry Pi OS Lite (32-bit)** using Raspberry Pi Imager. Set a username, Wi-Fi country and your home or venue Wi-Fi credentials. Enable SSH and configure access before proceeding. Both the Pi and DJ computer should be on the same network, with internet access available to install packages.
2. Save the complete script below as `install-tanda-display.sh`. Run `bash install-tanda-display.sh` as the Pi’s normal user from an interactive SSH session or attached keyboard. Do not pipe it into Bash. For a previously installed Pi, run the same script as the original kiosk user. It detects the installation and keeps the existing Wi-Fi profiles and password.
3. On a fresh install, choose the password for **TandaForge-Display**, or press Enter for `TandaDance24`. Use the same password on every display Pi. Automatic network selection starts after reboot.
4. Reboot with `sudo reboot`. Pair the Pi from the updated Tanda Forge app. Old address-and-token settings are no longer used by the Pi viewer.

### Pair a Raspberry Pi

Local network discovery must be available between the Pi and the DJ computer.
On macOS, allow Tanda Forge to access the local network if prompted.

Select **Pair a Raspberry Pi**. The Pi shows a short-lived four-digit code over its current display. Enter that code in Tanda Forge and select **Connect display**. Leave **Remember this computer** checked for your own computers. Clear it for a visiting DJ. Guest access ends when that computer stops remote display support or after 12 hours, whichever comes first.

You can pair the same Pi with more than one computer. At a new venue it discovers a remembered computer on the network and reconnects without SSH. If its current feed is working, another computer can take over only by confirming a fresh code. Use **Forget all paired displays** on a DJ computer to revoke the credentials it issued.

If several Pis are connected, each may show its own code. Enter the code on
the screen you want to pair. Then select **Pair a Raspberry Pi** again for the
next Pi. Each remembered display reconnects independently and can show the
same Tanda Forge feed at the same time.

### Automatic Wi-Fi selection

On boot the Pi first allows its saved home or venue Wi-Fi profiles to connect. If no connection is established, it explicitly tries the saved automatic Wi-Fi profiles, then looks for **TandaForge-Display**. It joins that network when found; after three successful scans without it, the Pi creates its own hotspot. No opt-in is needed. An existing Wi-Fi connection is preserved even when it has no internet access. A failed scan or rejected display-hotspot password does not cause a competing hotspot to be created.

Away from saved networks, join **TandaForge-Display** from the DJ computer. The default password is `TandaDance24`, unless changed during setup. The hotspot does not provide internet access. Network selection can take a minute or longer while saved connections and scans are tried. Boot the first Pi and wait for its hotspot before powering on additional Pis one at a time. Keep the hotspot Pi powered on throughout the event.

The service keeps a working connection rather than switching networks during an event. When returning home, reboot the Pi to give saved Wi-Fi first priority again. Do not manually disconnect the only network through which you can reach a headless Pi.

### Display behaviour

The viewer renders a 1280×720 canvas and requests 1280×720 JPEGs from the API. The desktop resizes and caches these outside its main process; clients need not decode the original large images. With the local display board open, remote boards follow its selected image. Without it, remote boards use the shared server schedule. Normal images use the app’s darkening percentage; cortina images remain undimmed, matching Electron. Soft coloured backgrounds appear when no image is displayed.

The Pi receives live updates using SSE and falls back to polling while
reconnecting. It preloads the next scheduled image and the image queued for
the other mode, including the desktop’s exact choice when its local board is
open. Regular image changes crossfade once the incoming image is ready,
even if it arrives after the scheduled transition time. The browser display also crossfades when entering
or leaving a cortina, matching the Electron board; the Pi switches the text and background together without
that crossfade to reduce rendering work. If the incoming image is unavailable, it holds
the previous complete view briefly, then uses the ambient background with
the new text. It never shows the cortina announcement over the normal image.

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

kiosk="$HOME/.local/share/tanda-display"
upgrade=false
if [[ -f "$kiosk/viewer.py" && -f "$kiosk/start.sh" ]]; then
  upgrade=true
  printf '%s\n' 'Updating the existing kiosk and preserving its Wi-Fi profiles.'
else
  read -r -s -p 'Wi-Fi passphrase for TandaForge-Display [TandaDance24]: ' wifi_password
  printf '\n'
  wifi_password=${wifi_password:-TandaDance24}
  if [[ ! "$wifi_password" =~ ^[a-zA-Z0-9-]{8,63}$ ]]; then
    printf '%s\n' 'Use 8–63 Wi-Fi passphrase characters (letters, numbers or hyphens).' >&2
    exit 1
  fi
fi

has_pairing_crypto() {
  python3 -c 'from cryptography.hazmat.primitives.asymmetric import x25519' >/dev/null 2>&1
}

if ! $upgrade; then
  sudo apt-get update
  sudo apt-get install -y --no-install-recommends xserver-xorg xinit xauth x11-xserver-utils \
    python3-pygame python3-pil python3-cryptography fonts-dejavu-core avahi-daemon avahi-utils libnss-mdns dnsmasq-base
elif ! command -v avahi-browse >/dev/null || ! has_pairing_crypto; then
  printf '%s\n' 'Installing the packages required for four-digit display pairing.'
  sudo apt-get update
  sudo apt-get install -y --no-install-recommends avahi-utils python3-cryptography
fi
if ! command -v avahi-browse >/dev/null || ! has_pairing_crypto; then
  printf '%s\n' 'Pairing dependencies are unavailable. Check the package installation above and rerun setup.' >&2
  exit 1
fi
sudo systemctl enable --now avahi-daemon

umask 077
mkdir -p "$kiosk"
umask 022

# Save both NetworkManager profiles without changing the install connection.
if ! $upgrade; then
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
fi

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

viewer_next=$(mktemp "$kiosk/viewer.py.XXXXXX")
cat > "$viewer_next" <<'PY'
from functools import lru_cache
from hashlib import sha256
from http.client import HTTPException
import hmac
from io import BytesIO
from ipaddress import IPv4Address
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
from threading import Thread
from time import monotonic, sleep
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from PIL import Image, ImageOps
import pygame

SIZE = (1280, 720)
WIDTH, HEIGHT = SIZE
BASE = "/api/display/v1"
MAX_IMAGE_BYTES = 20 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 16_000_000
pairings_file = Path(__file__).with_name("pairings.json")
connection = None
pairing_code = ""
latest = None
status = "Waiting for Tanda Forge. Choose Pair a Raspberry Pi in Display Board settings."
wanted = ()
images = {}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def request_data(origin, path, limit, timeout=4, headers=None, method="GET"):
    request = Request(origin + BASE + path, headers=headers or {}, method=method)
    with build_opener(ProxyHandler({}), NoRedirect()).open(request, timeout=timeout) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Response exceeds kiosk limit")
    return data


def get(path, limit, timeout=4, selected=None):
    selected = selected or connection
    if selected is None:
        raise OSError("No paired host")
    _, origin, token = selected
    return request_data(origin, path, limit, timeout, {"Authorization": "Bearer " + token})


def pairing_mac(key, message):
    return hmac.new(key.encode("ascii"), message.encode("ascii"), sha256).hexdigest()


def pairing_exchange(origin, host_id, invitation, commitment, private_key):
    peer_key = private_key.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw).hex()
    response = json.loads(request_data(origin, "/pair/exchange", 2048, timeout=1, method="POST", headers={
        "X-Display-Invitation": invitation, "X-Display-Public-Key": peer_key,
    }))
    host_key = response["publicKey"]
    if not re.fullmatch(r"[0-9a-f]{64}", host_key) or not hmac.compare_digest(
            sha256(host_key.encode("ascii")).hexdigest(), commitment):
        raise ValueError("Desktop pairing commitment did not match")
    secret = private_key.exchange(X25519PublicKey.from_public_bytes(bytes.fromhex(host_key))).hex()
    context = f":{host_id}:{invitation}:{host_key}:{peer_key}"
    code = f"{int(pairing_mac(secret, 'code' + context)[:8], 16) % 10000:04d}"
    return code, pairing_mac(secret, "token" + context), pairing_mac(secret, "pair" + context)


def discover_servers():
    result = subprocess.run(
        ["avahi-browse", "-rpt", "_tandaforge-pair._tcp"],
        capture_output=True, text=True, timeout=5, check=True,
    )
    servers = set()
    for line in result.stdout.splitlines():
        fields = line.split(";")
        if len(fields) < 9 or fields[0] != "=" or fields[2] != "IPv4":
            continue
        try:
            address = IPv4Address(fields[7])
            port = int(fields[8])
            if 0 < port < 65536 and not (address.is_multicast or address.is_unspecified):
                servers.add(f"http://{address}:{port}")
        except ValueError:
            continue
    return sorted(servers)[:16]


def remember_pairings(tokens, preferred):
    temporary = pairings_file.with_suffix(".tmp")
    with os.fdopen(os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as file:
        json.dump({"tokens": tokens, "preferred": preferred}, file)
    temporary.replace(pairings_file)


def host_is_trusted(origin, host_id, token):
    nonce = secrets.token_hex(24)
    response = json.loads(request_data(origin, "/pair/verify", 2048, timeout=1, headers={
        "X-Display-Credential": sha256(token.encode("ascii")).hexdigest(),
        "X-Display-Nonce": nonce,
    }))
    return hmac.compare_digest(response.get("proof", ""), pairing_mac(token, f"host:{host_id}:{nonce}"))


def discover_and_pair():
    global connection, pairing_code
    tokens, preferred = {}, None
    try:
        saved = json.loads(pairings_file.read_text())
        tokens = {key: value for key, value in saved.get("tokens", {}).items()
                  if re.fullmatch(r"[0-9a-f]{64}", key)
                  and isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value)}
        preferred = saved.get("preferred")
    except (OSError, ValueError, TypeError, AttributeError):
        pass
    guests = {}
    pending = None
    network_errors = (OSError, ValueError, TypeError, KeyError, HTTPException, subprocess.SubprocessError)
    while True:
        try:
            servers = discover_servers()
        except network_errors:
            servers = []
        visible = {}
        for origin in servers:
            try:
                info = json.loads(request_data(origin, "/info", 8192, timeout=1))
                host_id = info.get("hostId", "")
                if info.get("service") == "tanda-forge-display" and re.fullmatch(r"[0-9a-f]{64}", host_id):
                    visible[host_id] = (origin, info.get("invitation"), info.get("commitment"))
            except (*network_errors, AttributeError):
                continue
        if pending and pending["expires"] <= monotonic():
            pending = None
        if pending is None:
            for host_id, (_, invitation, commitment) in visible.items():
                if (isinstance(invitation, str) and re.fullmatch(r"[0-9a-f]{48}", invitation)
                        and isinstance(commitment, str) and re.fullmatch(r"[0-9a-f]{64}", commitment)):
                    pending = dict(host=host_id, invitation=invitation, commitment=commitment,
                                   key=X25519PrivateKey.generate(), expires=monotonic() + 120)
                    break
        if pending:
            host_id, invitation = pending["host"], pending["invitation"]
            if host_id in visible:
                origin, current_invitation, _ = visible[host_id]
                if current_invitation is not None and current_invitation != invitation:
                    pending = None
                    pairing_code = ""
                else:
                    try:
                        if "protocol" not in pending:
                            pending["protocol"] = pairing_exchange(
                                origin, host_id, invitation, pending["commitment"], pending["key"])
                        pairing_code, token, proof = pending["protocol"]
                        receipt = json.loads(request_data(origin, "/pair", 2048, timeout=1, method="POST", headers={
                            "X-Display-Invitation": invitation,
                            "X-Display-Proof": proof,
                        }))
                        remember = receipt["remember"] is True
                        expected = pairing_mac(token, f"accepted:{int(remember)}")
                        if hmac.compare_digest(receipt["proof"], expected):
                            if remember:
                                updated = {**tokens, host_id: token}
                                remember_pairings(updated, host_id)
                                tokens, preferred = updated, host_id
                            else:
                                guests[host_id] = (token, monotonic() + 12 * 60 * 60)
                            connection = (host_id, origin, token)
                            pending = None
                            pairing_code = ""
                    except HTTPError as error:
                        if error.code == 403 and current_invitation is None:
                            pending = None
                            pairing_code = ""
                    except network_errors:
                        pass
        else:
            pairing_code = ""
        if connection is None:
            known = {**tokens, **{key: secret for key, (secret, expires) in guests.items()
                                  if expires > monotonic()}}
            for host_id in sorted(visible, key=lambda key: (key != preferred, key)):
                token = known.get(host_id)
                if token is None:
                    continue
                origin, _, _ = visible[host_id]
                try:
                    if host_is_trusted(origin, host_id, token):
                        connection = (host_id, origin, token)
                        break
                except (*network_errors, AttributeError):
                    continue
        sleep(2)


def milliseconds():
    return monotonic() * 1000


def display_events(selected):
    _, origin, token = selected
    request = Request(origin + BASE + "/events", headers={
        "Authorization": "Bearer " + token, "Accept": "text/event-stream",
    })
    limit = 4 * 1024 * 1024
    with build_opener(ProxyHandler({}), NoRedirect()).open(request, timeout=4) as response:
        if response.headers.get_content_type() != "text/event-stream":
            raise ValueError("Not a display event stream")
        event_name, data, length = b"", [], 0
        while True:
            line = response.readline(limit + 1)
            length += len(line)
            if length > limit:
                raise ValueError("Display event exceeds kiosk limit")
            if not line:
                raise OSError("Display event stream ended")
            line = line.rstrip(b"\r\n")
            if not line:
                if event_name == b"display-state" and data:
                    yield json.loads(b"\n".join(data))
                event_name, data, length = b"", [], 0
            elif line.startswith(b":"):
                # A heartbeat also lets the caller notice a different selected host.
                yield None
            elif line.startswith(b"event:"):
                event_name = line[6:].lstrip(b" ")
            elif line.startswith(b"data:"):
                data.append(line[5:].lstrip(b" "))


def poll():
    global latest, status, connection
    offset = 0
    instance = None
    failures = 0
    retry_stream_at = 0
    previous_connection = None
    while True:
        selected = connection
        if selected is None:
            status = "Waiting for Tanda Forge. Choose Pair a Raspberry Pi in Display Board settings."
            sleep(0.4)
            continue
        if selected != previous_connection:
            retry_stream_at = 0
            previous_connection = selected
        try:
            start = milliseconds()
            state = json.loads(get("/state", 4 * 1024 * 1024, selected=selected))
            if connection != selected:
                continue
            sample = state["serverTimeMs"] - (start + milliseconds()) / 2
            if instance == state["instanceId"] and abs(sample - offset) < 1000:
                offset = 0.8 * offset + 0.2 * sample
            else:
                offset = sample
            instance = state["instanceId"]
            latest = (state, offset)
            status = ""
            failures = 0
            if milliseconds() >= retry_stream_at:
                try:
                    resync_at = milliseconds() + 60_000
                    for event in display_events(selected):
                        if connection != selected or milliseconds() >= resync_at:
                            break
                        if event is not None:
                            offset = (offset if event["instanceId"] == instance
                                      else event["serverTimeMs"] - milliseconds())
                            instance = event["instanceId"]
                            latest = (event, offset)
                    # Refresh the round-trip clock estimate before reopening.
                    continue
                except (OSError, ValueError, KeyError, TypeError, HTTPException):
                    retry_stream_at = milliseconds() + 5000
        except (OSError, ValueError, KeyError, TypeError, HTTPException):
            if connection == selected:
                failures += 1
                if failures >= 2:
                    connection = None
                    failures = 0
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


def image_fade_alpha(now, started_at, duration_ms):
    return min(255, int(255 * max(0, now - started_at) / max(1, duration_ms)))


def wanted_backgrounds(background, key, following):
    # With a desktop board open, use its queued image. Otherwise the next
    # mode starts its server timeline at the first catalog image.
    group = background.get("group", "images")
    cortina = group == "cortina_images"
    upcoming = background.get("upcomingAssetIds") or {}
    other_group = "images" if cortina else "cortina_images"
    alternate = background.get("normalAssets" if cortina else "cortinaAssets") or []
    first = upcoming.get(other_group) or (alternate[0].get("id") if alternate else None)
    if following == key:
        following = upcoming.get(group)
    return tuple(dict.fromkeys(asset for asset in (key, following, first)
                              if isinstance(asset, str) and re.fullmatch(r"[0-9a-f]{64}", asset)))


def hold_mode_transition(display, background, presented_mode, pixels_ready, elapsed_ms):
    mode = "cortina" if display.get("mode") == "cortina" else "normal"
    asset_group = "cortinaAssets" if mode == "cortina" else "normalAssets"
    return (mode != presented_mode and bool(display.get("useBackgroundImages"))
            and bool(background.get(asset_group)) and not pixels_ready and elapsed_ms < 750)


def main():
    global wanted
    pygame.display.init()
    pygame.font.init()
    output = pygame.display.set_mode((0, 0), pygame.FULLSCREEN)
    screen = output if output.get_size() == SIZE else pygame.Surface(SIZE).convert()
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
    fade_started_at = fade_duration_ms = 0
    current_group = None
    current_opacity = 0
    presented_display = {}
    presented_mode = "normal"
    pending_mode = None
    pending_since = 0
    Thread(target=poll, daemon=True).start()
    Thread(target=discover_and_pair, daemon=True).start()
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
        if not message and state.get("apiVersion") != 1:
            message = "Unsupported Tanda Forge display API"
        server_now = milliseconds() + offset
        mode = "cortina" if display.get("mode") == "cortina" else "normal"
        expected_group = "cortina_images" if mode == "cortina" else "images"
        if pending_mode != mode:
            pending_mode, pending_since = mode, milliseconds()
        fade = 255
        key, pixels, starts_at = None, None, server_now
        if not message and timeline and timeline["assetIds"]:
            key, following, starts_at = image_slot(timeline, server_now)
            wanted = wanted_backgrounds(background, key, following)
            if group == expected_group:
                pixels = images.get(key)
        else:
            wanted = wanted_backgrounds(background, None, None) if not message else ()

        hold = not message and hold_mode_transition(
            display, background, presented_mode, pixels is not None and server_now >= starts_at,
            milliseconds() - pending_since,
        )
        if hold:
            display = presented_display
        elif not message and timeline and timeline["assetIds"] and group == expected_group:
            if current_group != expected_group and (pixels is None or server_now < starts_at):
                current_id = current = previous = None
                current_group = None
            if (key != current_id or group != current_group) and pixels is not None and server_now >= starts_at:
                previous = current if group == current_group else None
                current = pygame.image.fromstring(pixels, SIZE, "RGB").convert()
                if previous is not None:
                    previous.set_alpha(None)
                    fade_started_at = milliseconds()
                    fade_duration_ms = timeline["fadeMs"]
                current_id = key
                current_group = group
            if group == current_group:
                current_opacity = background_opacity(state)
        else:
            current_id = current = previous = None
            current_group = None
        if previous is not None:
            fade = image_fade_alpha(milliseconds(), fade_started_at, fade_duration_ms)
            if fade == 255:
                previous = None
        if not hold and not message:
            presented_display, presented_mode = display, mode

        next_text_key = (display, message)
        if next_text_key != text_key:
            overlay = render_text(display, message)
            text_key = next_text_key
        opacity = current_opacity
        ambient = ambient_frame(int(milliseconds() // 250) * 250) if current is None else None
        visible_code = pairing_code
        frame = (current_id, fade, opacity, text_key, ambient, visible_code)
        if painted != frame or milliseconds() >= repaint_at:
            if ambient is not None:
                index, alpha = ambient
                base = ambient_background(index)
                following = ambient_background((index + 1) % 3)
                base.set_alpha(None)
                screen.blit(base, (0, 0))
                following.set_alpha(alpha)
                screen.blit(following, (0, 0))
            if current is not None:
                if previous is not None:
                    screen.blit(previous, (0, 0))
                current.set_alpha(fade)
                screen.blit(current, (0, 0))
                if opacity:
                    dim.set_alpha(int(opacity * 255))
                    screen.blit(dim, (0, 0))
            screen.blit(overlay, (0, 0))
            if visible_code:
                label = font(26).render("Enter this code in Tanda Forge: " + visible_code,
                                        True, (255, 255, 255))
                box = label.get_rect(midbottom=(WIDTH // 2, HEIGHT - 20))
                pygame.draw.rect(screen, (15, 17, 22), box.inflate(28, 16), border_radius=6)
                screen.blit(label, box)
            if output is not screen:
                pygame.transform.scale(screen, output.get_size(), output)
            pygame.display.flip()
            painted = frame
            repaint_at = milliseconds() + 1000
        paint_clock.tick(20)


if __name__ == "__main__":
    main()
PY
python3 -c 'import pathlib, sys; compile(pathlib.Path(sys.argv[1]).read_bytes(), "viewer.py", "exec")' "$viewer_next"
mv "$viewer_next" "$kiosk/viewer.py"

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

The kiosk browses `_tandaforge-pair._tcp.local.` for paired and pairable hosts.
Manual API clients can browse `_tandaforge._tcp.local.` or configure the server
address directly. Expand **Manual API access** in Display Board settings to
find the token. The display API is under `/api/display/v1`. Manual clients
send `Authorization: Bearer <access-token>` for state, events and assets.
`GET /info` reports the API version and capabilities. Use a trusted event
network because HTTP does not encrypt display credentials or data. If a venue
blocks discovery or isolates clients, use the Pi’s display hotspot instead.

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
