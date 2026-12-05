"""Run: python -m unittest discover -s tools/kakao-export"""
import json
import tempfile
import threading
import time
import unittest
from datetime import datetime
from pathlib import Path

import export


class ConfigTest(unittest.TestCase):
    def write(self, data) -> Path:
        d = Path(tempfile.mkdtemp())
        p = d / "config.json"
        p.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        return p

    def test_loads_rooms_and_resolves_relative_output(self):
        p = self.write({"rooms": ["AFK팀"], "output_dir": "out"})
        cfg = export.load_config(p)
        self.assertEqual(cfg.rooms, ["AFK팀"])
        self.assertEqual(cfg.output_dir, (p.parent / "out").resolve())

    def test_rejects_empty_or_invalid_rooms(self):
        for bad in ([], {}, {"rooms": []}, {"rooms": [""]}, {"rooms": "AFK팀"}, {"rooms": [1]},
                    {"rooms": [" AFK팀"]}, {"rooms": ["a"], "timeout_sec": None}):
            with self.assertRaises(ValueError):
                export.load_config(self.write(bad))

    def test_rejects_out_of_range_timeout(self):
        with self.assertRaises(ValueError):
            export.load_config(self.write({"rooms": ["a"], "timeout_sec": 0}))


class NamingTest(unittest.TestCase):
    def test_safe_name_replaces_windows_forbidden_chars(self):
        self.assertEqual(export.safe_name('팀:회의/"공지"?'), "팀_회의__공지__")
        self.assertEqual(export.safe_name(" . "), "room")

    def test_output_path_format_and_never_reuses_existing_file(self):
        cfg = export.Config(["a"], Path(tempfile.mkdtemp()))
        when = datetime(2026, 12, 5, 15, 7, 9)
        p = export.output_path(cfg, "AFK팀", when)
        self.assertEqual(p.name, "kakao_AFK팀_20261205_150709.txt")
        p.write_text("old", encoding="utf-8")
        self.assertEqual(export.output_path(cfg, "AFK팀", when).name, "kakao_AFK팀_20261205_150709_2.txt")

    def test_title_must_match_exactly(self):
        self.assertTrue(export.title_matches("AFK팀", "AFK팀"))
        self.assertFalse(export.title_matches(" AFK팀 ", "AFK팀"))
        self.assertFalse(export.title_matches("AFK팀 공지방", "AFK팀"))
        self.assertFalse(export.title_matches("AFK", "AFK팀"))


class WaitStableTest(unittest.TestCase):
    def test_true_after_file_stops_growing(self):
        p = Path(tempfile.mkdtemp()) / "x.txt"

        def writer():
            for _ in range(3):
                with p.open("a", encoding="utf-8") as f:
                    f.write("line\n")
                time.sleep(0.1)
        threading.Thread(target=writer).start()
        self.assertTrue(export.wait_stable(p, timeout=5, interval=0.1, stable_for=0.4))

    def test_false_when_file_never_appears(self):
        p = Path(tempfile.mkdtemp()) / "missing.txt"
        self.assertFalse(export.wait_stable(p, timeout=0.5, interval=0.1, stable_for=0.2))


class DialogOwnerTest(unittest.TestCase):
    def test_owner_must_be_the_chat_window(self):
        import sys
        from unittest import mock
        gui = mock.Mock(GetWindow=lambda hwnd, flag: {1: 100, 2: 200}[hwnd])
        with mock.patch.dict(sys.modules, {"win32gui": gui, "win32con": mock.Mock(GW_OWNER=4)}):
            self.assertTrue(export.dialog_owned_by(1, 100))
            self.assertFalse(export.dialog_owned_by(2, 100))


class MainTest(unittest.TestCase):
    def test_config_error_exit_code_4(self):
        self.assertEqual(export.main(["--config", str(Path(tempfile.mkdtemp()) / "nope.json")]), 4)


if __name__ == "__main__":
    unittest.main()
