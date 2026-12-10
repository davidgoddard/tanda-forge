"""Exercise the guide's network selector without changing real network settings."""
from pathlib import Path
import subprocess
import tempfile
import unittest

SCRIPT = Path("docs/remote-display-guide.md").read_text().split("<<'NETWORK'\n", 1)[1].split("\nNETWORK\n", 1)[0]
INSTALLER = Path("docs/remote-display-guide.md").read_text().split("```bash\n", 1)[1]
MOCK = r'''
sleep() {
  if [[ "$scenario" == boot_connect && "$1" == 30 ]]; then touch "$state_file"; fi
}
nmcli() {
  case "$*" in
    "-g GENERAL.STATE device show wlan0")
      if [[ -e "$state_file" || "$scenario" == connected ]]; then echo '100 (connected)'; else echo '30 (disconnected)'; fi ;;
    "-t -f UUID,TYPE,AUTOCONNECT connection show")
      printf '%s\n' 'saved:802-11-wireless:yes' 'display:802-11-wireless:no' 'wired:802-3-ethernet:yes' ;;
    "--wait 20 connection up uuid saved ifname wlan0")
      echo saved >> "$actions"
      if [[ "$scenario" == saved_connect ]]; then touch "$state_file"; return 0; fi
      return 1 ;;
    "--wait 15 -t -f SSID device wifi list ifname wlan0 --rescan yes")
      echo scan >> "$actions"
      if [[ "$scenario" == scan_failure ]]; then return 1; fi
      if [[ "$scenario" == connect_during_scan ]]; then touch "$state_file"; fi
      if [[ "$scenario" == hotspot_present || "$scenario" == bad_password ]]; then echo TandaForge-Display; fi ;;
    "--wait 20 connection up id tanda-display-infrastructure ifname wlan0")
      echo join >> "$actions"
      if [[ "$scenario" == bad_password ]]; then return 1; fi
      touch "$state_file" ;;
    "--wait 20 connection up id tanda-display-ap ifname wlan0") echo host >> "$actions" ;;
    *) echo "Unexpected nmcli command: $*" >&2; return 2 ;;
  esac
}
choose_network wlan0
'''


class NetworkSelectionTests(unittest.TestCase):
    def test_installed_kiosk_preserves_network_profiles_and_pairings(self):
        setup = INSTALLER.split('kiosk="$HOME/.local/share/tanda-display"', 1)[1].split(
            "sudo tee /usr/local/sbin/tanda-display-network", 1)[0]
        with tempfile.TemporaryDirectory(prefix="tanda-kiosk-upgrade-") as directory:
            kiosk = Path(directory, ".local", "share", "tanda-display")
            kiosk.mkdir(parents=True)
            for name in ("viewer.py", "start.sh", "pairings.json"):
                (kiosk / name).write_text("existing")
            script = r'''
set -eu
HOME=$1
sudo() { printf '%s\n' "$*"; }
avahi-browse() { :; }
python3() { :; }
kiosk="$HOME/.local/share/tanda-display"
''' + setup
            result = subprocess.run(["bash", "-c", script, "test", directory],
                                    capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("preserving its Wi-Fi profiles", result.stdout)
            self.assertNotIn("nmcli", result.stdout)
            self.assertNotIn("apt-get", result.stdout)
            self.assertEqual((kiosk / "pairings.json").read_text(), "existing")

    def test_priority_and_connection_preservation(self):
        cases = {
            "connected": [],
            "boot_connect": [],
            "saved_connect": ["saved"],
            "hotspot_present": ["saved", "scan", "join"],
            "absent": ["saved", "scan", "scan", "scan", "host"],
            "scan_failure": ["saved", "scan"],
            "bad_password": ["saved", "scan", "join"],
            "connect_during_scan": ["saved", "scan"],
        }
        with tempfile.TemporaryDirectory(prefix="tanda-network-test-") as directory:
            script = Path(directory, "network.sh")
            script.write_text(SCRIPT)
            for scenario, expected in cases.items():
                with self.subTest(scenario=scenario):
                    actions = Path(directory, scenario + ".actions")
                    actions.touch()
                    state = Path(directory, scenario + ".state")
                    result = subprocess.run(["bash", "-c", 'source "$1"\nscenario=$2\nactions=$3\nstate_file=$4\n' + MOCK,
                                             "test", str(script), scenario, str(actions), str(state)], capture_output=True, text=True)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(actions.read_text().splitlines(), expected)


if __name__ == "__main__":
    unittest.main()
