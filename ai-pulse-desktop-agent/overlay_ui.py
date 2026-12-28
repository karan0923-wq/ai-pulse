"""
AI Pulse Desktop Agent — Safe Click-Through Transparent Overlay
FIXED: Never renders a solid black screen and NEVER locks out mouse clicks!
- Uses unique chroma key #FF00FE + explicit Win32 SetLayeredWindowAttributes(LWA_COLORKEY)
- Window stays WITHDRAWN (completely invisible & unmapped) when there are no active
  annotations/ripples to draw — auto-hides the instant highlights expire.
- Applies WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE
  so even while visible, 100% of mouse clicks pass straight through to apps underneath.
"""

from __future__ import annotations

import ctypes
import os
import time
import tkinter as tk
from typing import Any

# Unique magenta chroma key (BGR COLORREF = 0x00FE00FF) — never collides with dark UI!
KEY_COLOR = "#FF00FE"
KEY_COLORREF = 0x00FE00FF

GWL_EXSTYLE = -20
WS_EX_LAYERED = 0x00080000
WS_EX_TRANSPARENT = 0x00000020
WS_EX_TOPMOST = 0x00000008
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_NOACTIVATE = 0x08000000
LWA_COLORKEY = 0x00000001

STATE_STYLE: dict[str, tuple[str, str]] = {
    "off": ("#64748B", "PAUSED"),
    "idle": ("#64748B", "IDLE"),
    "listen": ("#00E5A0", "LISTENING"),
    "think": ("#8B5CF6", "THINKING"),
    "speak": ("#38BDF8", "SPEAKING"),
    "act": ("#0EA5E9", "ACTING"),
    "error": ("#FB7185", "ATTENTION"),
    "paused": ("#F59E0B", "PAUSED"),
}


class ClickThroughOverlay:
    """
    Safe transparent pass-through overlay:
    - Starts WITHDRAWN (hidden) so it can never show a black screen or block input.
    - Temporarily reveals only during active bounding-box / ripple animations,
      with full Win32 WS_EX_TRANSPARENT + LWA_COLORKEY click-through.
    """

    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.win: tk.Toplevel | None = None
        self.canvas: tk.Canvas | None = None
        self._enabled = False
        self._visible = False
        self._state = "off"
        self._items: list[dict[str, Any]] = []
        self._trail: list[tuple[int, int, float]] = []
        self._after_id: str | None = None
        self.screen_w = root.winfo_screenwidth()
        self.screen_h = root.winfo_screenheight()

    def start(self) -> None:
        if self.win is not None and self.win.winfo_exists():
            return
        try:
            win = tk.Toplevel(self.root)
            win.title("AI Pulse Overlay")
            win.overrideredirect(True)
            win.attributes("-topmost", True)
            win.configure(bg=KEY_COLOR)
            try:
                win.attributes("-transparentcolor", KEY_COLOR)
            except Exception:
                pass
            win.geometry(f"{self.screen_w}x{self.screen_h}+0+0")

            canvas = tk.Canvas(
                win,
                width=self.screen_w,
                height=self.screen_h,
                bg=KEY_COLOR,
                highlightthickness=0,
                bd=0,
            )
            canvas.pack(fill="both", expand=True)
            win.update_idletasks()
            self._apply_win32_clickthrough(win)

            # Start withdrawn so idle desktop is 100% unobstructed
            win.withdraw()
            self._visible = False

            self.win = win
            self.canvas = canvas
            self._enabled = True
            self._tick()
            print(f"[OVERLAY] Safe click-through overlay ready (auto-hide, {self.screen_w}x{self.screen_h})")
        except Exception as err:
            print(f"[OVERLAY ERR] Could not start overlay: {err}")

    def _apply_win32_clickthrough(self, win: tk.Toplevel) -> None:
        if os.name != "nt":
            return
        try:
            user32 = ctypes.windll.user32
            user32.GetWindowLongW.argtypes = [ctypes.c_void_p, ctypes.c_int]
            user32.GetWindowLongW.restype = ctypes.c_long
            user32.SetWindowLongW.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_long]
            user32.SetLayeredWindowAttributes.argtypes = [
                ctypes.c_void_p,
                ctypes.c_uint32,
                ctypes.c_ubyte,
                ctypes.c_uint32,
            ]
            # Use the real top-level HWND (GetParent if child frame returned)
            hwnd_int = win.winfo_id()
            user32.GetParent.argtypes = [ctypes.c_void_p]
            user32.GetParent.restype = ctypes.c_void_p
            parent = user32.GetParent(ctypes.c_void_p(hwnd_int))
            hwnd = parent if parent else ctypes.c_void_p(hwnd_int)

            style = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
            new_style = (
                style
                | WS_EX_LAYERED
                | WS_EX_TRANSPARENT
                | WS_EX_TOPMOST
                | WS_EX_TOOLWINDOW
                | WS_EX_NOACTIVATE
            )
            user32.SetWindowLongW(hwnd, GWL_EXSTYLE, new_style)
            # Re-apply explicit chroma key so Windows DWM NEVER renders a black box!
            user32.SetLayeredWindowAttributes(hwnd, KEY_COLORREF, 255, LWA_COLORKEY)
        except Exception as err:
            print(f"[OVERLAY ERR] Win32 click-through style failed: {err}")

    def _ensure_visible(self, should_show: bool) -> None:
        if self.win is None or not self.win.winfo_exists():
            return
        if should_show and not self._visible:
            self.win.deiconify()
            self.win.lift()
            self._apply_win32_clickthrough(self.win)
            self._visible = True
        elif not should_show and self._visible:
            self.win.withdraw()
            self._visible = False

    def stop(self) -> None:
        self._enabled = False
        self._visible = False
        if self._after_id is not None:
            try:
                self.root.after_cancel(self._after_id)
            except Exception:
                pass
            self._after_id = None
        if self.win is not None:
            try:
                self.win.destroy()
            except Exception:
                pass
            self.win = None
            self.canvas = None

    def set_state(self, mode: str) -> None:
        self._state = mode if mode in STATE_STYLE else "idle"

    def annotate_box(
        self,
        x: int,
        y: int,
        width: int = 120,
        height: int = 44,
        label: str = "",
        color: str = "#38BDF8",
        ttl_ms: int = 1400,
    ) -> None:
        """Thread-safe: draw a glowing bounding box + floating label on screen."""
        exp = time.monotonic() + (max(200, int(ttl_ms)) / 1000.0)
        item = {
            "kind": "box",
            "x": int(x),
            "y": int(y),
            "w": max(16, int(width)),
            "h": max(16, int(height)),
            "label": str(label)[:42],
            "color": color,
            "expires": exp,
        }
        self.root.after(0, lambda: self._items.append(item))

    def show_click_ripple(
        self,
        x: int,
        y: int,
        label: str = "",
        color: str = "#00E5A0",
        ttl_ms: int = 700,
    ) -> None:
        """Thread-safe: draw an animated expanding ring + cursor trail point at (x, y)."""
        now = time.monotonic()
        dur = max(0.25, float(ttl_ms) / 1000.0)
        item = {
            "kind": "ripple",
            "x": int(x),
            "y": int(y),
            "label": str(label)[:32],
            "color": color,
            "start": now,
            "expires": now + dur,
            "dur": dur,
        }

        def _push() -> None:
            self._items.append(item)
            self._trail.append((int(x), int(y), now + 0.9))
            self._trail = self._trail[-10:]

        self.root.after(0, _push)

    def _tick(self) -> None:
        if not self._enabled or self.canvas is None or self.win is None or not self.win.winfo_exists():
            return
        now = time.monotonic()
        self._trail = [(tx, ty, exp) for (tx, ty, exp) in self._trail if exp > now]
        alive = [it for it in self._items if it["expires"] > now]
        self._items = alive

        # ONLY show the transparent overlay when there is an active highlight/ripple to draw!
        has_active_visual = bool(alive or len(self._trail) >= 2)
        if not has_active_visual:
            self._ensure_visible(False)
            self._after_id = self.root.after(80, self._tick)
            return

        self._ensure_visible(True)
        c = self.canvas
        c.delete("all")

        # Animated cursor trail
        if len(self._trail) >= 2:
            for i in range(len(self._trail) - 1):
                x1, y1, _ = self._trail[i]
                x2, y2, _ = self._trail[i + 1]
                c.create_line(x1, y1, x2, y2, fill="#38BDF8", width=2)

        # Active bounding boxes & click ripples
        for it in alive:
            if it["kind"] == "box":
                x, y, w, h = it["x"], it["y"], it["w"], it["h"]
                color = it["color"]
                c.create_rectangle(x - 2, y - 2, x + w + 2, y + h + 2, outline="#0EA5E9", width=1)
                c.create_rectangle(x, y, x + w, y + h, outline=color, width=2)
                lbl = it["label"]
                if lbl:
                    tx, ty = x, max(16, y - 22)
                    c.create_rectangle(tx, ty, tx + max(60, len(lbl) * 7 + 12), ty + 19, fill="#0D1426", outline=color, width=1)
                    c.create_text(tx + 6, ty + 9, text=lbl, fill="#F1F5F9", font=("Segoe UI Bold", 8), anchor="w")
            elif it["kind"] == "ripple":
                frac = min(1.0, max(0.0, (now - it["start"]) / it["dur"]))
                r = 8 + frac * 28
                x, y = it["x"], it["y"]
                c.create_oval(x - r, y - r, x + r, y + r, outline=it["color"], width=2)
                c.create_oval(x - 4, y - 4, x + 4, y + 4, fill=it["color"], outline="")
                if it["label"]:
                    c.create_text(x + 14, y - 14, text=it["label"], fill="#F8FAFC", font=("Segoe UI Bold", 8), anchor="w")

        self._after_id = self.root.after(40, self._tick)
