"""KakaoTalk PC (Windows) chat export automation.

For each room in config.json "rooms" (allow-list), open the room from the main window search box,
verify the window title matches exactly, trigger "export conversation" and save a .txt into output_dir.
The resulting TXT is what the SyncDay web UI reads ("TXT 파일 읽기").

Exit codes: 0 all ok, 1 some rooms failed, 2 KakaoTalk not running, 3 lock mode on, 4 config error.
Never types into a chat input: the room name goes only into the main-window search Edit.
"""
from __future__ import annotations

import argparse
import json
import logging
import re
import sys
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
log = logging.getLogger("kakao-export")


# ---------- pure logic (unit tested) ----------

@dataclass
class Config:
    rooms: list[str]
    output_dir: Path
    timeout_sec: float = 15.0


def load_config(path: Path) -> Config:
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("config must be a JSON object")
    rooms = data.get("rooms")
    if not isinstance(rooms, list) or not rooms or not all(isinstance(r, str) and r.strip() for r in rooms):
        raise ValueError("config.rooms must be a non-empty list of room names")
    if any(r != r.strip() for r in rooms):
        raise ValueError("config.rooms must not have leading/trailing spaces (titles are matched exactly)")
    out = Path(data.get("output_dir", "out"))
    if not out.is_absolute():
        out = (path.parent / out).resolve()
    try:
        timeout = float(data.get("timeout_sec", 15))
    except (TypeError, ValueError) as e:
        raise ValueError("config.timeout_sec must be a number") from e
    if not 1 <= timeout <= 300:
        raise ValueError("config.timeout_sec must be between 1 and 300")
    return Config(list(rooms), out, timeout)


_BAD_CHARS = re.compile(r'[\\/:*?"<>|\x00-\x1f]')


def safe_name(room: str) -> str:
    name = _BAD_CHARS.sub("_", room).strip(" .")
    return name[:80] or "room"


def output_path(cfg: Config, room: str, now: datetime) -> Path:
    """A path that does not exist yet, so an old file can never be mistaken for this export."""
    base = cfg.output_dir / f"kakao_{safe_name(room)}_{now:%Y%m%d_%H%M%S}"
    path, n = base.with_suffix(".txt"), 2
    while path.exists():
        path, n = base.with_name(f"{base.name}_{n}").with_suffix(".txt"), n + 1
    return path


def title_matches(window_title: str, room: str) -> bool:
    # Exact match only: a partial or whitespace-insensitive match could export the wrong room.
    return window_title == room


def wait_stable(path: Path, timeout: float, interval: float = 0.5, stable_for: float = 2.0) -> bool:
    """True once the file exists, is non-empty and its size has not changed for `stable_for` seconds."""
    deadline = time.monotonic() + timeout
    last, since = -1, None
    while time.monotonic() < deadline:
        size = path.stat().st_size if path.exists() else -1
        if size > 0 and size == last:
            since = since or time.monotonic()
            if time.monotonic() - since >= stable_for:
                return True
        else:
            since = None
        last = size
        time.sleep(interval)
    return False


# ---------- UI automation (needs pywinauto, Windows, logged-in KakaoTalk) ----------

class KakaoUnavailable(Exception):
    pass


class KakaoLocked(Exception):
    pass


def _main_window():
    from pywinauto import Desktop  # imported lazily so the pure logic is testable anywhere
    from pywinauto.findwindows import ElementNotFoundError

    try:
        win = Desktop(backend="win32").window(class_name="EVA_Window_Dblclk", title="카카오톡")
        win.wait("exists", timeout=3)
        win = win.wrapper_object()
    except (ElementNotFoundError, Exception) as e:  # noqa: BLE001 - any lookup failure means unavailable
        raise KakaoUnavailable("KakaoTalk main window not found (not running or not logged in)") from e
    check_alive(win)
    return win


def check_alive(win) -> None:
    """Called at startup and before every room: stop the batch if KakaoTalk exited or got locked."""
    try:
        import win32gui
        if not win32gui.IsWindow(win.handle):
            raise KakaoUnavailable("KakaoTalk window disappeared")
        locked = any(c.window_text().startswith("LockModeView") and c.is_visible() for c in win.descendants())
    except KakaoUnavailable:
        raise
    except Exception as e:  # noqa: BLE001 - enumeration failure means the UI is not usable
        raise KakaoUnavailable("KakaoTalk UI could not be inspected") from e
    if locked:
        raise KakaoLocked("KakaoTalk lock mode is on")


def _search_edit(main):
    # Search box of the chat list: Edit control under the ChatRoomListView_* panel (probed on 26.9.2).
    for child in main.descendants():
        if child.window_text().startswith("ChatRoomListView"):
            edits = [c for c in child.descendants() if c.class_name() == "Edit"]
            if edits:
                return edits[0]
    raise KakaoUnavailable("chat list search box not found (KakaoTalk UI changed?)")


def _chat_windows(main) -> dict:
    from pywinauto import Desktop
    return {w.handle: w for w in Desktop(backend="win32").windows(class_name="EVA_Window_Dblclk")
            if w.handle != main.handle and w.process_id() == main.process_id()}


def _open_room(main, room: str, timeout: float):
    """Returns (window, opened_by_us). Picks the exact-title window, or a newly opened one."""
    import win32con
    from pywinauto.timings import wait_until_passes

    before = _chat_windows(main)
    main.restore()
    edit = _search_edit(main)
    edit.set_edit_text(room)
    time.sleep(0.6)
    # Posted straight to the search Edit handle: Enter can never land in a chat composer.
    edit.post_message(win32con.WM_KEYDOWN, win32con.VK_RETURN, 0)
    edit.post_message(win32con.WM_KEYUP, win32con.VK_RETURN, 0)

    def find():
        now = _chat_windows(main)
        exact = [w for w in now.values() if title_matches(w.window_text(), room)]
        if exact:
            return exact[0], exact[0].handle not in before
        new = [w for h, w in now.items() if h not in before]
        if new:
            return new[0], True
        raise LookupError
    try:
        return wait_until_passes(timeout, 0.3, find)
    finally:
        edit.set_edit_text("")


def _export(chat, target: Path, timeout: float) -> None:
    from pywinauto import Desktop

    chat.set_focus()
    if not chat.is_active():
        raise RuntimeError("chat window is not in the foreground")
    # shortcut: Ctrl+S opens "대화 내용 저장" on the tested PC build; switch to the menu path if a build differs.
    # Ctrl+S cannot send a draft (only Enter does), so a focused composer is not a send risk.
    chat.type_keys("^s", set_foreground=False)
    dialog = Desktop(backend="win32").window(class_name="#32770", process=chat.process_id(), active_only=True)
    dialog.wait("visible", timeout=timeout)
    if not dialog_owned_by(dialog.wrapper_object().handle, chat.handle):
        raise RuntimeError("save dialog does not belong to the chat window")
    dialog.child_window(class_name="Edit", found_index=0).set_edit_text(str(target))
    dialog.child_window(title_re=r"^(저장|&Save|Save).*", class_name="Button").click()


def dialog_owned_by(dialog_hwnd: int, chat_hwnd: int) -> bool:
    """A top-level save dialog has no parent, so check its Win32 owner window instead."""
    import win32con
    import win32gui
    return win32gui.GetWindow(dialog_hwnd, win32con.GW_OWNER) == chat_hwnd


def export_room(main, room: str, cfg: Config, dry_run: bool) -> str:
    chat, opened_by_us = _open_room(main, room, cfg.timeout_sec)
    try:
        if not title_matches(chat.window_text(), room):
            return "skipped: opened window title differs"
        if dry_run:
            return "dry-run ok"
        cfg.output_dir.mkdir(parents=True, exist_ok=True)
        target = output_path(cfg, room, datetime.now())
        _export(chat, target, cfg.timeout_sec)
        if not wait_stable(target, cfg.timeout_sec * 2):
            return "failed: export file did not appear"
        return "saved"  # file name contains the room name, so it is not logged
    finally:
        if opened_by_us:  # never close a chat the user already had open
            chat.close()


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Export allow-listed KakaoTalk PC chats to TXT")
    ap.add_argument("--config", type=Path, default=HERE / "config.json")
    ap.add_argument("--dry-run", action="store_true", help="open rooms and check titles only")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    try:
        cfg = load_config(args.config)
    except (OSError, ValueError, TypeError, AttributeError) as e:
        log.error("config error: %s", e)
        return 4
    try:
        main_win = _main_window()
    except KakaoUnavailable as e:
        log.error("%s", e)
        return 2
    except KakaoLocked as e:
        log.error("%s", e)
        return 3

    failed = 0
    for i, room in enumerate(cfg.rooms, 1):
        try:
            check_alive(main_win)
        except KakaoUnavailable as e:
            log.error("stopped before room %d: %s", i, e)
            return 2
        except KakaoLocked as e:
            log.error("stopped before room %d: %s", i, e)
            return 3
        try:
            status = export_room(main_win, room, cfg, args.dry_run)
        except Exception as e:  # noqa: BLE001 - one room failing must not stop the others
            status = f"failed: {type(e).__name__}"
        if not status.startswith(("saved", "dry-run")):
            failed += 1
        # Room names are logged by index only: they can be personal.
        log.info("room %d/%d: %s", i, len(cfg.rooms), status)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
