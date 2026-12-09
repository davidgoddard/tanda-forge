"""Run with python3 on the Pi (requires pygame), passing viewer.py as argv[1]."""
import ast
from functools import lru_cache
from pathlib import Path
import sys
import unittest
from urllib.error import HTTPError

import pygame

source = Path(sys.argv.pop(1)).read_text() if len(sys.argv) > 1 else Path("docs/remote-display-guide.md").read_text().split("<<'PY'\n", 1)[1].split("\nPY\n", 1)[0]
functions = [node for node in ast.parse(source).body if isinstance(node, ast.FunctionDef)
             and node.name in {"font", "wrap", "text_layout", "render_text", "ambient_background", "ambient_frame", "background_opacity", "get_background_image"}]
pygame.font.init()
namespace = dict(pygame=pygame, lru_cache=lru_cache, SIZE=(1280, 720), WIDTH=1280, HEIGHT=720, MAX_IMAGE_BYTES=20 * 1024 * 1024, HTTPError=HTTPError)
exec(compile(ast.Module(body=functions, type_ignores=[]), "layout", "exec"), namespace)
layout = namespace["text_layout"]


class DisplayLayoutTests(unittest.TestCase):
    def test_background_dimming_follows_app(self):
        opacity = namespace["background_opacity"]
        self.assertEqual(opacity({"display": {"imageDimOpacity": .23}}), .23)
        self.assertEqual(opacity({"display": {"mode": "cortina", "imageDimOpacity": .68}}), 0)
        self.assertEqual(opacity({"background": {"dimOpacity": .4}, "display": {"mode": "cortina"}}), .4)

    def test_device_resolution_request_and_old_server_fallback(self):
        calls = []
        def get(path, limit, timeout=4):
            calls.append(path)
            if "?" in path:
                raise HTTPError(path, 404, "Old server", {}, None)
            return b"original"
        namespace["get"] = get
        self.assertEqual(namespace["get_background_image"]("abc"), b"original")
        self.assertEqual(calls, ["/assets/abc?width=1280&height=720", "/assets/abc"])

    def test_ambient_colours_are_cached_and_varied(self):
        background = namespace["ambient_background"]
        first = background(0)
        self.assertEqual(first.get_size(), (1280, 720))
        self.assertIs(background(0), first)
        self.assertNotEqual(first.get_at((320, 200)), first.get_at((1000, 600)))
        self.assertNotEqual(first.get_at((320, 200)), background(1).get_at((320, 200)))

    def test_ambient_fade_timing(self):
        frame = namespace["ambient_frame"]
        self.assertEqual(frame(0), (0, 0))
        self.assertEqual(frame(10000), (0, 255))
        self.assertEqual(frame(12000), (1, 0))
        self.assertEqual(frame(36000), (0, 0))

    def test_normal_alignment_and_size(self):
        rows = layout(dict(title="Title", artist="Artist", singer="Singer", progressText="Playing 1/3",
                           nextTandaHintText="Coming next", nextTandaText="Next orchestra"), "")
        self.assertEqual(len(rows), 6)
        self.assertGreater(rows[0][0].get_height(), 80)
        self.assertEqual(rows[0][2], rows[1][2])
        self.assertLess(rows[0][3], 60)
        self.assertGreater(rows[-1][3], 580)
        self.assertLessEqual(abs(rows[-1][2] + rows[-1][0].size(rows[-1][1])[0] - 1230), 2)

    def test_cortina_only_shows_title_and_artist(self):
        rows = layout(dict(mode="cortina", title="Cortina", artist="Artist", singer="Hidden",
                           progressText="Hidden", nextTandaText="Hidden"), "")
        self.assertEqual([row[1] for row in rows], ["Cortina", "Artist"])
        for face, text, x, _, _ in rows:
            self.assertLessEqual(abs(x + face.size(text)[0] / 2 - 640), 1)

    def test_special_and_farewell_headlines(self):
        for headline in ("Time for a Special Performance", "That's all folks"):
            with self.subTest(headline=headline):
                rows = layout(dict(mode="cortina", title=headline, artist="", cortinaFontScale=1.15), "")
                self.assertEqual(" ".join(row[1] for row in rows), headline)
                self.assertLessEqual(len(rows), 2)
                for face, text, x, y, _ in rows:
                    self.assertLessEqual(abs(x + face.size(text)[0] / 2 - 640), 1)
                    self.assertGreaterEqual(y, 0)
                    self.assertLessEqual(y + face.get_height(), 720)

    def test_long_fields_stay_inside_screen(self):
        rows = layout({key: "A very long orchestra name " * 12 for key in
                       ("title", "artist", "singer", "progressText", "nextTandaHintText", "nextTandaText")}, "")
        for face, text, x, y, _ in rows:
            self.assertGreaterEqual(x, 0)
            self.assertGreaterEqual(y, 0)
            self.assertLessEqual(x + face.size(text)[0], 1280)
            self.assertLessEqual(y + face.get_height(), 720)

    def test_status_replaces_track_text(self):
        rows = layout(dict(title="Hidden"), "Display disconnected")
        self.assertEqual([row[1] for row in rows], ["Display disconnected"])

    def test_font_scale_increases_title(self):
        normal = layout(dict(title="Title", fontScale=1), "")[0][0].get_height()
        enlarged = layout(dict(title="Title", fontScale=1.5), "")[0][0].get_height()
        self.assertGreater(enlarged, normal)


unittest.main()
