"""Exercise the Pi pairing loop from the guide without pygame or hardware."""
import ast
from hashlib import sha256
import hmac
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
from types import SimpleNamespace
import unittest
from urllib.error import HTTPError


SOURCE = Path("docs/remote-display-guide.md").read_text().split("<<'PY'\n", 1)[1].split("\nPY\n", 1)[0]
FUNCTIONS = [node for node in ast.parse(SOURCE).body if isinstance(node, ast.FunctionDef)
             and node.name in {"pairing_mac", "discover_and_pair", "wanted_backgrounds",
                               "hold_mode_transition", "display_events", "image_fade_alpha"}]


class StopLoop(Exception):
    pass


class PairingTests(unittest.TestCase):
    def test_background_fade_uses_full_duration_from_presentation(self):
        namespace = {}
        exec(compile(ast.Module(body=FUNCTIONS, type_ignores=[]), "viewer", "exec"), namespace)
        alpha = namespace["image_fade_alpha"]
        self.assertEqual([alpha(now, 10_000, 2500) for now in
                          (10_000, 10_500, 11_000, 11_500, 12_000, 12_500)],
                         [0, 51, 102, 153, 204, 255])

    def test_cortina_title_waits_for_image_with_a_bounded_fallback(self):
        namespace = {}
        exec(compile(ast.Module(body=FUNCTIONS, type_ignores=[]), "viewer", "exec"), namespace)
        hold = namespace["hold_mode_transition"]
        display = {"mode": "cortina", "useBackgroundImages": True}
        background = {"cortinaAssets": [{"id": "cortina"}]}
        self.assertTrue(hold(display, background, "normal", False, 300))
        self.assertFalse(hold(display, background, "normal", True, 300))
        self.assertFalse(hold(display, background, "normal", False, 750))
        self.assertFalse(hold(display, {}, "normal", False, 0))

    def test_sse_delivers_updates_and_heartbeats(self):
        response = BytesIO(b'event: display-state\nid: 4\ndata: {"display":{"mode":"cortina"}}\n\n: heartbeat\n\n')
        response.headers = SimpleNamespace(get_content_type=lambda: "text/event-stream")
        namespace = dict(
            BASE="/api/display/v1", json=json, Request=lambda *_args, **_kwargs: None,
            ProxyHandler=lambda _options: None, NoRedirect=lambda: None,
            build_opener=lambda *_args: SimpleNamespace(open=lambda *_args, **_kwargs: response),
        )
        exec(compile(ast.Module(body=FUNCTIONS, type_ignores=[]), "viewer", "exec"), namespace)
        events = namespace["display_events"](("host", "http://192.0.2.1:45821", "token"))
        self.assertEqual(next(events), {"display": {"mode": "cortina"}})
        self.assertIsNone(next(events))
        with self.assertRaises(OSError):
            next(events)

    def test_prefetches_one_image_for_the_next_mode_without_displacing_active_images(self):
        namespace = {"re": re}
        exec(compile(ast.Module(body=FUNCTIONS, type_ignores=[]), "viewer", "exec"), namespace)
        wanted = namespace["wanted_backgrounds"]
        first, next_image, cortina, other_cortina = (char * 64 for char in "abcd")
        background = {
            "group": "images",
            "normalAssets": [{"id": first}, {"id": next_image}],
            "cortinaAssets": [{"id": cortina}, {"id": other_cortina}],
        }
        self.assertEqual(wanted(background, first, next_image), (first, next_image, cortina))
        background["upcomingAssetIds"] = {"images": next_image, "cortina_images": other_cortina}
        self.assertEqual(wanted(background, first, first), (first, next_image, other_cortina))
        del background["upcomingAssetIds"]
        background["group"] = "cortina_images"
        self.assertEqual(wanted(background, cortina, cortina), (cortina, first))
        self.assertEqual(wanted({"group": "images"}, None, None), ())

    def test_active_host_stays_until_confirmed_handover_and_remembered_host_reconnects(self):
        home, laptop = "a" * 64, "b" * 64
        home_url, laptop_url = "http://192.0.2.1:45821", "http://192.0.2.2:45821"
        home_token, code, invitation = "c" * 64, "0123", "e" * 48
        commitment, token, proof = "f" * 64, "d" * 64, "1" * 64
        saved = {"tokens": {home: home_token}, "preferred": home}
        rounds = 0

        def stop_or_advance(_seconds):
            nonlocal rounds
            if rounds == 0:
                self.assertEqual(namespace["connection"], (home, home_url, home_token))
                self.assertEqual(namespace["pairing_code"], code)
            rounds += 1
            if rounds >= 2:
                raise StopLoop

        def request(origin, path, _limit, **options):
            if path == "/info":
                return json.dumps({"service": "tanda-forge-display",
                                   "hostId": home if origin == home_url else laptop,
                                   "invitation": invitation if origin == laptop_url else None,
                                   "commitment": commitment})
            self.assertEqual(path, "/pair")
            self.assertEqual(options["method"], "POST")
            if rounds == 0:
                raise HTTPError(origin, 403, "not confirmed", {}, None)
            mac = namespace["pairing_mac"]
            self.assertEqual(options["headers"]["X-Display-Proof"], proof)
            return json.dumps({"proof": mac(token, "accepted:1"), "remember": True})

        def persist(tokens, preferred):
            saved.update(tokens=tokens, preferred=preferred)

        namespace = dict(
            sha256=sha256, hmac=hmac, json=json, re=re, HTTPException=OSError, HTTPError=HTTPError,
            subprocess=subprocess, X25519PrivateKey=SimpleNamespace(generate=lambda: object()),
            monotonic=lambda: 0, sleep=stop_or_advance,
            pairings_file=SimpleNamespace(read_text=lambda: json.dumps(saved)),
            request_data=request, remember_pairings=persist,
            pairing_exchange=lambda *_: (code, token, proof),
            discover_servers=lambda: [home_url, laptop_url],
            connection=(home, home_url, home_token), pairing_code="",
        )
        exec(compile(ast.Module(body=FUNCTIONS, type_ignores=[]), "pairing", "exec"), namespace)
        with self.assertRaises(StopLoop):
            namespace["discover_and_pair"]()
        token = saved["tokens"][laptop]
        self.assertEqual(namespace["connection"], (laptop, laptop_url, token))
        self.assertEqual(saved["preferred"], laptop)
        self.assertEqual(saved["tokens"][home], home_token)

        new_url = "http://192.0.2.9:45821"
        namespace.update(
            connection=None, discover_servers=lambda: [new_url],
            request_data=lambda *_args, **_kwargs: json.dumps(
                {"service": "tanda-forge-display", "hostId": laptop}),
            host_is_trusted=lambda origin, host_id, secret: (origin, host_id, secret) == (new_url, laptop, token),
        )
        with self.assertRaises(StopLoop):
            namespace["discover_and_pair"]()
        self.assertEqual(namespace["connection"], (laptop, new_url, token))


if __name__ == "__main__":
    unittest.main()
