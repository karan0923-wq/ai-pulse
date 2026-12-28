"""
AI Pulse Desktop Agent — Full Windows System Control Helpers
- Explicit Chrome / Edge executable detection & launcher (never hijacks to Edge!)
- Real OS window enumeration via Win32 ctypes (count, list, focus, occlude-hide)
- User Approval Gate for destructive / sensitive actions (close app, delete/remove,
  send message, shutdown, restart, self-exit)
"""

from __future__ import annotations

import ctypes
import os
import re
import subprocess
import time
import webbrowser
from typing import Any, Callable

# Ignore system shell / background IME / invisible windows when counting real user windows
_IGNORED_WINDOW_TITLES = {
    "",
    "program manager",
    "default ime",
    "msctfime ui",
    "windows input experience",
    "microsoft text input application",
    "settings",
    "nvsvc",
    "nvidia geforce overlay",
}

_PROTECTED_TITLE_TOKENS = (
    "ai pulse",
    "powershell",
    "windows terminal",
    "command prompt",
    "cmd.exe",
    "ai-pulse-desktop-agent",
)

_CONSOLE_TITLE_TOKENS = (
    "powershell",
    "windows terminal",
    "command prompt",
    "cmd.exe",
    "ai pulse dashboard",
)


def _candidate_chrome_paths() -> list[str]:
    paths = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    local_app = os.environ.get("LOCALAPPDATA", "")
    if local_app:
        paths.append(os.path.join(local_app, r"Google\Chrome\Application\chrome.exe"))
    return paths


def _candidate_edge_paths() -> list[str]:
    paths = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    local_app = os.environ.get("LOCALAPPDATA", "")
    if local_app:
        paths.append(os.path.join(local_app, r"Microsoft\Edge\Application\msedge.exe"))
    return paths


def find_chrome_exe() -> str | None:
    for p in _candidate_chrome_paths():
        if p and os.path.isfile(p):
            return p
    return None


def find_edge_exe() -> str | None:
    for p in _candidate_edge_paths():
        if p and os.path.isfile(p):
            return p
    return None


def detect_requested_browser(command_text: str) -> str | None:
    """Return 'chrome', 'edge', or None based on explicit user wording."""
    low = (command_text or "").lower()
    if re.search(r"\b(?:not\s+in\s+edge|not\s+edge|don'?t\s+open\s+(?:in\s+)?edge)\b", low):
        return "chrome"
    if re.search(r"\b(?:google\s+chrome|chrome|क्रोम)\b", low):
        return "chrome"
    if re.search(r"\b(?:microsoft\s+edge|ms\s*edge|edge|एज)\b", low):
        return "edge"
    return None


def open_url_in_browser(
    url: str,
    requested_browser: str | None = None,
    preferred_browser: str = "chrome",
) -> str:
    """
    Launch a URL explicitly in Google Chrome (default when installed) or Microsoft Edge
    (ONLY when explicitly requested or configured as preferred).
    Returns the browser label used: 'chrome', 'edge', or 'default'.
    """
    target = (requested_browser or preferred_browser or "chrome").strip().lower()
    if target == "edge":
        edge_exe = find_edge_exe()
        if edge_exe:
            subprocess.Popen([edge_exe, url])
            print(f"[BROWSER] Launched Edge: {url}")
            return "edge"
    # Default: always prefer Google Chrome so Windows doesn't hijack to Edge!
    chrome_exe = find_chrome_exe()
    if chrome_exe:
        subprocess.Popen([chrome_exe, url])
        print(f"[BROWSER] Launched Chrome: {url}")
        return "chrome"
    # Only fall back to default browser if neither Chrome nor requested Edge was found
    webbrowser.open(url)
    print(f"[BROWSER] Launched default browser (chrome.exe not found): {url}")
    return "default"


def _get_win_title(hwnd: int) -> str:
    if os.name != "nt" or not hwnd:
        return ""
    try:
        user32 = ctypes.windll.user32
        length = user32.GetWindowTextLengthW(hwnd)
        if length <= 0:
            return ""
        buf = ctypes.create_unicode_buffer(length + 1)
        user32.GetWindowTextW(hwnd, buf, length + 1)
        return buf.value.strip()
    except Exception:
        return ""


def _is_protected_title(title: str) -> bool:
    low = (title or "").strip().lower()
    if not low:
        return True
    return any(tok in low for tok in _PROTECTED_TITLE_TOKENS)


def list_open_windows(include_protected: bool = False) -> list[dict[str, Any]]:
    """Enumerate real visible top-level Windows OS windows via Win32 ctypes."""
    if os.name != "nt":
        return []
    windows: list[dict[str, Any]] = []
    seen_hwnds: set[int] = set()
    try:
        user32 = ctypes.windll.user32
        WNDENUMPROC = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
        user32.IsIconic.argtypes = [ctypes.c_void_p]
        user32.IsZoomed.argtypes = [ctypes.c_void_p]

        def _cb(hwnd, _lp):
            h_int = int(hwnd or 0)
            if not h_int or h_int in seen_hwnds:
                return True
            if not user32.IsWindowVisible(hwnd):
                return True
            title = _get_win_title(h_int)
            if not title:
                return True
            low = title.lower()
            if low in _IGNORED_WINDOW_TITLES:
                return True
            # Skip tiny tool / floating overlay windows
            if not include_protected and _is_protected_title(title):
                return True
            seen_hwnds.add(h_int)
            hwnd_ptr = ctypes.c_void_p(h_int)
            windows.append({
                "hwnd": h_int,
                "title": title,
                "is_minimized": bool(user32.IsIconic(hwnd_ptr)),
                "is_maximized": bool(user32.IsZoomed(hwnd_ptr)),
            })
            return True

        user32.EnumWindows(WNDENUMPROC(_cb), 0)
    except Exception as err:
        print(f"[ERR] list_open_windows failed: {err}")
    return windows


def count_open_windows(include_protected: bool = False) -> tuple[int, list[str]]:
    wins = list_open_windows(include_protected=include_protected)
    titles = [w["title"] for w in wins]
    return len(wins), titles


def hide_occluding_windows() -> int:
    """Minimize PowerShell / console / Dashboard windows so Vision clicks hit the real app."""
    if os.name != "nt":
        return 0
    hidden = 0
    try:
        user32 = ctypes.windll.user32
        WNDENUMPROC = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
        user32.ShowWindow.argtypes = [ctypes.c_void_p, ctypes.c_int]

        def _cb(hwnd, _lp):
            if not user32.IsWindowVisible(hwnd):
                return True
            title = _get_win_title(int(hwnd)).lower()
            if any(tok in title for tok in _CONSOLE_TITLE_TOKENS):
                user32.ShowWindow(ctypes.c_void_p(int(hwnd)), 6)  # SW_MINIMIZE
                nonlocal hidden
                hidden += 1
            return True

        user32.EnumWindows(WNDENUMPROC(_cb), 0)
    except Exception as err:
        print(f"[ERR] hide_occluding_windows failed: {err}")
    return hidden


# ---------------------------------------------------------------------------
# Safety-First User Approval Gate
# ---------------------------------------------------------------------------

APPROVAL_TTL_SECONDS = 30.0

_YES_TOKENS = (
    "yes", "yeah", "yep", "sure", "approve", "approved", "confirm", "confirmed",
    "ok", "okay", "go ahead", "do it", "proceed",
    "haan", "han", "ha", "ji", "kar do", "kardo", "bilkul",
    "हां", "हाँ", "जी", "कर दो",
)

_NO_TOKENS = (
    "no", "nope", "cancel", "abort", "stop", "don't", "do not",
    "nahi", "nahin", "mat karo", "cancel karo", "ruko",
    "नहीं", "मत करो", "रद्द",
)


class ApprovalGate:
    """Tracks a single pending destructive/sensitive action awaiting user confirmation."""

    def __init__(self) -> None:
        self._pending: dict[str, Any] | None = None

    def set_pending(self, description: str, callback: Callable[[], str]) -> None:
        self._pending = {
            "description": description,
            "callback": callback,
            "expires_at": time.monotonic() + APPROVAL_TTL_SECONDS,
        }
        print(f"[APPROVAL] Waiting for user confirmation (30s): {description}")

    def has_pending(self) -> bool:
        if self._pending is None:
            return False
        if time.monotonic() > float(self._pending["expires_at"]):
            print("[APPROVAL] Pending action expired.")
            self._pending = None
            return False
        return True

    def clear(self) -> None:
        self._pending = None

    def check_response(self, raw_text: str) -> tuple[str, str]:
        """
        Check user reply against pending action.
        Returns (status, result_message):
          - ('none', '')          -> no active pending action
          - ('approved', msg)     -> executed callback
          - ('cancelled', msg)    -> user declined
          - ('unrelated', '')     -> not a yes/no reply (keep or clear as needed)
        """
        if not self.has_pending():
            return "none", ""
        t = re.sub(r"[।.,!?]+", " ", (raw_text or "").strip().lower())
        t = re.sub(r"\s+", " ", t).strip()
        words = t.split()

        if len(words) <= 4 and (t in _YES_TOKENS or any(w in ("yes", "approve", "haan", "han", "confirm", "हां", "हाँ") for w in words)):
            pending = self._pending
            self._pending = None
            print(f"[APPROVAL] Approved: {pending['description']}")
            result = pending["callback"]()
            return "approved", result

        if len(words) <= 4 and (t in _NO_TOKENS or any(w in ("no", "cancel", "nahi", "nahin", "abort", "नहीं") for w in words)):
            desc = self._pending["description"] if self._pending else ""
            self._pending = None
            print(f"[APPROVAL] Cancelled: {desc}")
            return "cancelled", ""

        return "unrelated", ""


# ---------------------------------------------------------------------------
# Dynamic Windows Installed Apps Scanner (Start Menu + Registry + Common Apps)
# ---------------------------------------------------------------------------

def _app_id(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", name.strip().lower()).strip("_")


def scan_installed_windows_apps(limit: int = 120) -> list[dict[str, str]]:
    """
    Scan installed Windows applications from:
    1) Common built-in / browser executables
    2) Start Menu shortcuts (.lnk)
    3) Registry Uninstall keys (HKLM / HKCU / Wow6432Node)
    Returns deduplicated, alphabetically sorted list of {id, name, category, source}.
    """
    found: dict[str, dict[str, str]] = {}

    def _add(name: str, category: str, source: str) -> None:
        clean = (name or "").strip()
        if not clean or len(clean) < 2 or len(clean) > 64:
            return
        low = clean.lower()
        # Skip noisy helper entries / uninstallers / redistributables
        skip_tokens = (
            "uninstall", "update", "updater", "helper", "redistributable",
            "vc_redist", "runtime", "webview2", "sdk", "driver", "manual",
            "readme", "documentation", "help", "license", "release notes",
        )
        if any(tok in low for tok in skip_tokens):
            return
        aid = _app_id(clean)
        if not aid or aid in found:
            return
        found[aid] = {"id": aid, "name": clean, "category": category, "source": source}

    # 1. Common browsers & Windows utilities
    if find_chrome_exe():
        _add("Google Chrome", "Browser", "Program Files")
    if find_edge_exe():
        _add("Microsoft Edge", "Browser", "Program Files")
    for name, cat in (
        ("Notepad", "System"),
        ("Calculator", "System"),
        ("File Explorer", "System"),
        ("Windows Settings", "System"),
        ("Paint", "System"),
        ("Task Manager", "System"),
    ):
        _add(name, cat, "Windows")

    # 2. Start Menu shortcuts (.lnk)
    start_dirs = [
        os.path.join(os.environ.get("PROGRAMDATA", ""), r"Microsoft\Windows\Start Menu\Programs"),
        os.path.join(os.environ.get("APPDATA", ""), r"Microsoft\Windows\Start Menu\Programs"),
    ]
    for base in start_dirs:
        if not base or not os.path.isdir(base):
            continue
        for root_dir, _dirs, files in os.walk(base):
            for fname in files:
                if fname.lower().endswith(".lnk"):
                    display = os.path.splitext(fname)[0]
                    _add(display, "Installed App", "Start Menu")

    # 3. Registry Uninstall keys
    if os.name == "nt":
        try:
            import winreg
            reg_paths = [
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
                (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
            ]
            for hive, subkey in reg_paths:
                try:
                    with winreg.OpenKey(hive, subkey) as key:
                        count = winreg.QueryInfoKey(key)[0]
                        for i in range(count):
                            try:
                                sk_name = winreg.EnumKey(key, i)
                                with winreg.OpenKey(key, sk_name) as item:
                                    disp, _ = winreg.QueryValueEx(item, "DisplayName")
                                    _add(str(disp), "Installed App", "Registry")
                            except OSError:
                                continue
                except OSError:
                    continue
        except Exception as err:
            print(f"[ERR] Registry app scan skipped: {err}")

    items = sorted(found.values(), key=lambda a: a["name"].lower())
    return items[:limit]
