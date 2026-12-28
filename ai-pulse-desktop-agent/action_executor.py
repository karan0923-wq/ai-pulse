"""
AI Pulse Desktop Agent — Skydive-Style Action Executor, Rolling Memory & Kill Switch
- Standardized DPI-aware tools (0–1000 normalized coordinates mapped to real pixels):
    mouse_move, mouse_click, mouse_drag, scroll, type_text, key_combo, wait, annotate_overlay
- Short rolling memory (last 8 actions + screen state/frame IDs) to prevent infinite loops
- Global Emergency Kill Switch (Ctrl+Shift+Esc) via Win32 GetAsyncKeyState
- Live visual guidance hooks for ClickThroughOverlay
- Backward-compatible with existing fast-path shortcuts & strict JSON schemas
"""

from __future__ import annotations

import ctypes
import io
import json
import os
import re
import threading
import time
from collections import deque
from typing import Any, Callable, Optional

import mss
import pyautogui
import pyperclip
from google.genai import types
from PIL import Image

SCREENSHOT_WIDTH = 960
SCREENSHOT_JPEG_QUALITY = 50
ROLLING_MEMORY_SIZE = 8

ALLOWED_HOTKEY_KEYS = {
    "alt", "ctrl", "shift", "win", "left", "right", "up", "down",
    "enter", "tab", "esc", "escape", "backspace", "delete", "space",
    "home", "end", "pageup", "pagedown", "f4", "f5", "f11",
    "a", "c", "v", "x", "z", "t", "w", "l", "r", "k", "m", "f", "/",
}

STRICT_ACTION_SYSTEM_PROMPT = (
    "You are Pulse's real-time desktop action engine controlling a Windows PC.\n"
    "You MUST respond with EXACTLY ONE valid JSON object — NO markdown fences, NO prose outside JSON.\n"
    "Choose strictly ONE of these standardized tools (COORDINATES NORMALIZED 0 to 1000):\n"
    '1. {"action": "mouse_click", "x": 500, "y": 500, "button": "left", "clicks": 1, "speak": "Clicking..."}\n'
    '2. {"action": "mouse_move", "x": 500, "y": 500, "speak": "Moving..."}\n'
    '3. {"action": "mouse_drag", "x1": 200, "y1": 300, "x2": 600, "y2": 300, "speak": "Dragging..."}\n'
    '4. {"action": "scroll", "x": 500, "y": 500, "delta_y": -600, "speak": "Scrolling down"}\n'
    '5. {"action": "type_text", "x": 500, "y": 200, "text": "hello", "press_enter": true, "speak": "Typing..."}\n'
    '6. {"action": "key_combo", "keys": ["ctrl", "t"], "speak": "Opening new tab"}\n'
    '7. {"action": "wait", "ms": 400, "speak": "Waiting..."}\n'
    '8. {"action": "annotate_overlay", "type": "box", "x": 420, "y": 300, "width": 160, "height": 50, "label": "Look here", "speak": "Highlighted."}\n'
    '9. {"action": "answer", "speak": "<short answer>"}\n'
    "(Legacy names click, double_click, right_click, drag, type, hotkey, amount are also accepted.)\n"
    "RULES:\n"
    "- COORDINATES MUST BE NORMALIZED 0 to 1000 (x=0 left, x=1000 right, y=0 top, y=1000 bottom).\n"
    "- Aim carefully at the CENTER of clickable links, headings, thumbnails, or input boxes.\n"
    "- Check RECENT ACTIONS memory so you NEVER repeat the exact same failed click in a loop.\n"
    "- For 'open first link' on Google Search, click the blue heading of the FIRST organic result.\n"
    "- Use scroll delta_y negative (e.g. -600) for down, positive (e.g. 600) for up.\n"
    "- Use action='answer' ONLY when the user asks a pure question with NO mouse/keyboard action needed.\n"
    "- Keep 'speak' short (3-8 words), calm, and polite."
)

JSON_RETRY_REMINDER = (
    "INVALID OUTPUT. Return ONLY ONE raw JSON object matching one of the standardized tool schemas "
    "(mouse_click, mouse_move, mouse_drag, scroll, type_text, key_combo, wait, annotate_overlay, answer). "
    "No markdown, no extra prose."
)


# ---------------------------------------------------------------------------
# Short Rolling Memory (Last 5–8 Actions + Screen State)
# ---------------------------------------------------------------------------

class ActionMemory:
    """Tracks the last N executed actions and screen states to prevent click loops."""

    def __init__(self, maxlen: int = ROLLING_MEMORY_SIZE) -> None:
        self._items: deque[dict[str, Any]] = deque(maxlen=maxlen)

    def record(self, action: str, summary: str, window_title: str = "", frame_id: int = 0) -> None:
        self._items.append({
            "action": action,
            "summary": summary,
            "window": (window_title or "")[:40],
            "frame_id": frame_id,
            "ts": time.strftime("%H:%M:%S"),
        })

    def format_for_prompt(self) -> str:
        if not self._items:
            return "None yet."
        lines = [
            f"- [{it['ts']}] f#{it['frame_id']} ({it['window'] or 'app'}): {it['summary']}"
            for it in self._items
        ]
        return "\n".join(lines)

    def is_looping(self, summary: str) -> bool:
        """Return True if the exact same action summary already ran twice consecutively."""
        if len(self._items) < 2:
            return False
        return self._items[-1]["summary"] == summary and self._items[-2]["summary"] == summary

    def clear(self) -> None:
        self._items.clear()


# ---------------------------------------------------------------------------
# Global Emergency Kill Switch (Ctrl+Shift+Esc)
# ---------------------------------------------------------------------------

class EmergencyKillSwitch:
    """
    Lightweight Win32 GetAsyncKeyState poller for Ctrl+Shift+Esc.
    Immediately halts all OS automation when triggered.
    """

    VK_CONTROL = 0x11
    VK_SHIFT = 0x10
    VK_ESCAPE = 0x1B
    VK_X = 0x58

    def __init__(self, on_kill: Callable[[], None] | None = None, on_exit: Callable[[], None] | None = None) -> None:
        self.on_kill = on_kill
        self.on_exit = on_exit
        self.tripped = threading.Event()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if os.name != "nt" or (self._thread is not None and self._thread.is_alive()):
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._poll, name="PulseKillSwitch", daemon=True)
        self._thread.start()
        print("[SAFETY] Emergency Kill Switch active (Ctrl+Shift+Esc pause, Ctrl+Shift+X instant exit).")

    def stop(self) -> None:
        self._stop.set()

    def reset(self) -> None:
        self.tripped.clear()

    def _poll(self) -> None:
        user32 = ctypes.windll.user32
        was_kill_down = False
        was_exit_down = False
        while not self._stop.is_set():
            try:
                ctrl = bool(user32.GetAsyncKeyState(self.VK_CONTROL) & 0x8000)
                shift = bool(user32.GetAsyncKeyState(self.VK_SHIFT) & 0x8000)
                esc = bool(user32.GetAsyncKeyState(self.VK_ESCAPE) & 0x8000)
                x_key = bool(user32.GetAsyncKeyState(self.VK_X) & 0x8000)

                kill_combo = ctrl and shift and esc
                if kill_combo and not was_kill_down:
                    self.tripped.set()
                    print("[SAFETY] EMERGENCY KILL SWITCH TRIGGERED (Ctrl+Shift+Esc) — halting automation!")
                    if self.on_kill:
                        self.on_kill()
                was_kill_down = kill_combo

                exit_combo = ctrl and shift and x_key
                if exit_combo and not was_exit_down:
                    self.tripped.set()
                    print("[SAFETY] INSTANT EXIT TRIGGERED (Ctrl+Shift+X) — quitting Pulse immediately!")
                    if self.on_exit:
                        self.on_exit()
                    return
                was_exit_down = exit_combo
            except Exception:
                pass
            time.sleep(0.05)


def build_action_system_prompt(lang_code: str, learning_block: str = "") -> str:
    lang_hint = {
        "HI": "Write 'speak' in pure natural Hindi (Devanagari) with feminine first-person verbs and polite 'आप'.",
        "HING": "Write 'speak' in natural Hinglish (Roman script) with feminine first-person verbs and polite 'aap'.",
        "EN": "Write 'speak' strictly in natural English ONLY. Address the user as 'you' — NEVER use 'aap' or Hindi words.",
    }.get(lang_code, "Write 'speak' in natural Hinglish.")
    parts = [STRICT_ACTION_SYSTEM_PROMPT, f"LANGUAGE FOR 'speak': {lang_hint}"]
    if learning_block.strip():
        parts.append(learning_block.strip())
    return "\n".join(parts)


def capture_scaled_screenshot(target_width: int = SCREENSHOT_WIDTH) -> tuple[bytes, int, int, int, int]:
    """Capture primary monitor and resize cleanly to `target_width` (JPEG)."""
    mss_cls = getattr(mss, "MSS", mss.mss)
    with mss_cls() as sct:
        monitor = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
        raw = sct.grab(monitor)
        img = Image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX")

    orig_w, orig_h = pyautogui.size()
    if img.width > target_width:
        ratio = float(target_width) / float(img.width)
        new_h = max(1, int(round(img.height * ratio)))
        img = img.resize((target_width, new_h), Image.Resampling.BILINEAR)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=SCREENSHOT_JPEG_QUALITY)
    return buf.getvalue(), int(img.width), int(img.height), int(orig_w), int(orig_h)


def scale_coords(
    x: Any,
    y: Any,
    resized_w: int,
    resized_h: int,
    orig_w: int,
    orig_h: int,
) -> tuple[int, int, int, int]:
    """
    Convert normalized 0-1000 coordinates to real screen pixels:
      real_x = int((norm_x / 1000) * screen_w)
      real_y = int((norm_y / 1000) * screen_h)
    Returns (norm_x, norm_y, real_x, real_y).
    """
    try:
        norm_x = max(0, min(1000, int(round(float(x)))))
    except Exception:
        norm_x = 500
    try:
        norm_y = max(0, min(1000, int(round(float(y)))))
    except Exception:
        norm_y = 500

    real_x = int((norm_x / 1000.0) * orig_w)
    real_y = int((norm_y / 1000.0) * orig_h)
    real_x = max(6, min(max(6, orig_w - 6), real_x))
    real_y = max(6, min(max(6, orig_h - 48), real_y))
    return norm_x, norm_y, real_x, real_y


# ---------------------------------------------------------------------------
# Standardized Skydive-Style Tool Functions (0–1000 Normalized Coords)
# ---------------------------------------------------------------------------

def _screen_size() -> tuple[int, int]:
    w, h = pyautogui.size()
    return int(w), int(h)


def mouse_move(x: float, y: float, overlay: Any = None, label: str = "") -> str:
    ow, oh = _screen_size()
    nx, ny, rx, ry = scale_coords(x, y, ow, oh, ow, oh)
    pyautogui.moveTo(rx, ry, duration=0.05)
    if overlay is not None:
        overlay.show_click_ripple(rx, ry, label=label or "Move", color="#38BDF8", ttl_ms=500)
    msg = f"mouse_move norm=({nx},{ny}) -> screen=({rx},{ry})"
    print(f"[EXEC] {msg}")
    return msg


def mouse_click(
    x: float,
    y: float,
    button: str = "left",
    clicks: int = 1,
    overlay: Any = None,
    label: str = "",
) -> str:
    ow, oh = _screen_size()
    nx, ny, rx, ry = scale_coords(x, y, ow, oh, ow, oh)
    btn = button if button in ("left", "right", "middle") else "left"
    clk = max(1, min(3, int(clicks or 1)))
    if overlay is not None:
        overlay.show_click_ripple(rx, ry, label=label or f"{btn} x{clk}", color="#00E5A0", ttl_ms=700)
    pyautogui.moveTo(rx, ry, duration=0.05)
    pyautogui.click(rx, ry, clicks=clk, button=btn)
    msg = f"mouse_click norm=({nx},{ny}) -> screen=({rx},{ry}) btn={btn} clicks={clk}"
    print(f"[EXEC] {msg}")
    return msg


def mouse_drag(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    overlay: Any = None,
    label: str = "",
) -> str:
    ow, oh = _screen_size()
    nx1, ny1, rx1, ry1 = scale_coords(x1, y1, ow, oh, ow, oh)
    nx2, ny2, rx2, ry2 = scale_coords(x2, y2, ow, oh, ow, oh)
    if overlay is not None:
        overlay.show_click_ripple(rx1, ry1, label=label or "Drag", color="#8B5CF6", ttl_ms=700)
    pyautogui.moveTo(rx1, ry1, duration=0.05)
    pyautogui.dragTo(rx2, ry2, duration=0.18, button="left")
    if overlay is not None:
        overlay.show_click_ripple(rx2, ry2, label="Drop", color="#00E5A0", ttl_ms=700)
    msg = f"mouse_drag norm=({nx1},{ny1})->({nx2},{ny2}) screen=({rx1},{ry1})->({rx2},{ry2})"
    print(f"[EXEC] {msg}")
    return msg


def scroll(x: float | None, y: float | None, delta_y: int, overlay: Any = None) -> str:
    ow, oh = _screen_size()
    if x is not None and y is not None:
        _, _, rx, ry = scale_coords(x, y, ow, oh, ow, oh)
    else:
        rx, ry = ow // 2, oh // 2
    amt = max(-1500, min(1500, int(round(float(delta_y)))))
    if amt == 0:
        amt = -600
    pyautogui.moveTo(rx, ry, duration=0.04)
    pyautogui.scroll(amt)
    if overlay is not None:
        overlay.show_click_ripple(rx, ry, label="Up" if amt > 0 else "Down", color="#38BDF8", ttl_ms=550)
    msg = f"scroll (x={rx}, y={ry}, delta_y={amt})"
    print(f"[EXEC] {msg}")
    return msg


def type_text(
    text: str,
    press_enter: bool = False,
    x: float | None = None,
    y: float | None = None,
    overlay: Any = None,
) -> str:
    if x is not None and y is not None:
        mouse_click(x, y, button="left", clicks=1, overlay=overlay, label="Type")
        time.sleep(0.12)
    if text:
        pyperclip.copy(text)
        time.sleep(0.04)
        pyautogui.hotkey("ctrl", "v")
    if press_enter:
        time.sleep(0.06)
        pyautogui.press("enter")
    msg = f"type_text (text={text!r}, press_enter={bool(press_enter)})"
    print(f"[EXEC] {msg}")
    return msg


def key_combo(keys: list[str]) -> str:
    clean = [str(k).strip().lower() for k in (keys or []) if str(k).strip().lower() in ALLOWED_HOTKEY_KEYS]
    if not clean:
        raise ValueError(f"Invalid/empty hotkey keys: {keys!r}")
    if len(clean) == 1:
        pyautogui.press(clean[0])
    else:
        pyautogui.hotkey(*clean)
    msg = f"key_combo (keys={clean})"
    print(f"[EXEC] {msg}")
    return msg


def wait(ms: int) -> str:
    clamped = max(20, min(3000, int(ms or 250)))
    time.sleep(clamped / 1000.0)
    msg = f"wait ({clamped}ms)"
    print(f"[EXEC] {msg}")
    return msg


def annotate_overlay(
    kind: str,
    x: float,
    y: float,
    width: float = 120,
    height: float = 44,
    label: str = "",
    overlay: Any = None,
) -> str:
    ow, oh = _screen_size()
    _, _, rx, ry = scale_coords(x, y, ow, oh, ow, oh)
    rw = max(24, int((max(10.0, float(width)) / 1000.0) * ow))
    rh = max(20, int((max(10.0, float(height)) / 1000.0) * oh))
    if overlay is not None:
        if kind == "ripple":
            overlay.show_click_ripple(rx, ry, label=label, color="#38BDF8", ttl_ms=1200)
        else:
            overlay.annotate_box(rx, ry, rw, rh, label=label, color="#38BDF8", ttl_ms=1800)
    msg = f"annotate_overlay ({kind}, x={rx}, y={ry}, {rw}x{rh}, label={label!r})"
    print(f"[EXEC] {msg}")
    return msg


_VALID_ACTIONS = {
    "mouse_move", "mouse_click", "mouse_drag", "scroll",
    "type_text", "key_combo", "wait", "annotate_overlay", "answer",
    # Backward-compatible aliases
    "click", "double_click", "right_click", "drag", "type", "hotkey", "done",
}


def parse_strict_action_json(raw_text: str) -> dict[str, Any]:
    """Extract and validate a single standardized action JSON object."""
    cleaned = (raw_text or "").strip()
    if not cleaned:
        raise ValueError("Empty response from Gemini.")
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("No JSON object found in response.")
    data = json.loads(cleaned[start : end + 1])
    if not isinstance(data, dict) or "action" not in data:
        raise ValueError("Missing 'action' key in JSON object.")

    action = str(data.get("action", "")).strip().lower()
    if action == "done":
        data["action"] = "answer"
        if "speak" not in data and "reply" in data:
            data["speak"] = str(data["reply"])
        action = "answer"
    if action not in _VALID_ACTIONS:
        raise ValueError(f"Unsupported action '{action}'.")
    return data


def execute_action_json(
    action_obj: dict[str, Any],
    resized_w: int,
    resized_h: int,
    orig_w: int,
    orig_h: int,
    overlay: Any = None,
) -> tuple[bool, str, str]:
    """
    Execute a validated JSON action using standardized Skydive-style tools.
    Returns (executed_ok, speak_text, summary_for_memory).
    """
    action = str(action_obj.get("action", "")).strip().lower()
    speak = str(action_obj.get("speak") or "").strip()

    try:
        if action in ("mouse_move",):
            s = mouse_move(action_obj.get("x", 500), action_obj.get("y", 500), overlay=overlay, label=speak[:24])
            return True, speak or "Moved.", s

        if action in ("mouse_click", "click"):
            btn = str(action_obj.get("button", "left")).lower()
            clk = int(action_obj.get("clicks", 1) or 1)
            s = mouse_click(action_obj.get("x", 500), action_obj.get("y", 500), button=btn, clicks=clk, overlay=overlay, label=speak[:24])
            return True, speak or "Clicked.", s

        if action == "double_click":
            s = mouse_click(action_obj.get("x", 500), action_obj.get("y", 500), button="left", clicks=2, overlay=overlay, label=speak[:24])
            return True, speak or "Opened.", s

        if action == "right_click":
            s = mouse_click(action_obj.get("x", 500), action_obj.get("y", 500), button="right", clicks=1, overlay=overlay, label=speak[:24])
            return True, speak or "Right clicked.", s

        if action in ("mouse_drag", "drag"):
            x1 = action_obj.get("x1", action_obj.get("x", 300))
            y1 = action_obj.get("y1", action_obj.get("y", 300))
            x2 = action_obj.get("x2", action_obj.get("to_x", 600))
            y2 = action_obj.get("y2", action_obj.get("to_y", 300))
            s = mouse_drag(x1, y1, x2, y2, overlay=overlay, label=speak[:20])
            return True, speak or "Dragged.", s

        if action in ("type_text", "type"):
            text = str(action_obj.get("text") or "")
            press_enter = bool(action_obj.get("press_enter", False))
            has_xy = action_obj.get("x") is not None and action_obj.get("y") is not None
            s = type_text(
                text=text,
                press_enter=press_enter,
                x=action_obj.get("x") if has_xy else None,
                y=action_obj.get("y") if has_xy else None,
                overlay=overlay,
            )
            return True, speak or "Typed.", s

        if action in ("key_combo", "hotkey"):
            s = key_combo(action_obj.get("keys") or [])
            return True, speak or "Done.", s

        if action == "scroll":
            dy = action_obj.get("delta_y", action_obj.get("amount", -600))
            s = scroll(action_obj.get("x"), action_obj.get("y"), dy, overlay=overlay)
            return True, speak or ("Scrolling up." if int(float(dy)) > 0 else "Scrolling down."), s

        if action == "wait":
            s = wait(int(action_obj.get("ms", 300) or 300))
            return True, speak, s

        if action == "annotate_overlay":
            s = annotate_overlay(
                kind=str(action_obj.get("type", "box")),
                x=action_obj.get("x", 400),
                y=action_obj.get("y", 400),
                width=action_obj.get("width", 140),
                height=action_obj.get("height", 50),
                label=str(action_obj.get("label") or speak),
                overlay=overlay,
            )
            return True, speak or "Highlighted.", s

        if action == "answer":
            print(f"[EXEC] answer (speak={speak!r})")
            return True, speak, f"answer({speak[:40]!r})"

    except Exception as exec_err:
        print(f"[EXEC-FAIL] {action} threw exception: {exec_err}")
        return False, "", f"error({action}: {exec_err})"

    print(f"[EXEC-FAIL] Unknown action: {action_obj!r}")
    return False, "", f"unknown({action})"


def run_vision_action_loop(
    command: str,
    lang_code: str,
    active_title: str,
    call_gemini_fn: Callable[[Any, str, bool], str],
    learning_block: str = "",
    capture_engine: Any = None,
    overlay: Any = None,
    kill_switch: Optional[EmergencyKillSwitch] = None,
    memory: Optional[ActionMemory] = None,
) -> tuple[bool, str, str]:
    """
    Real-time Skydive-style Vision -> JSON -> Execute turn with:
    - ContinuousCaptureEngine frame reuse (fallback to direct capture if unavailable)
    - Short rolling ActionMemory (prevents infinite click loops)
    - EmergencyKillSwitch guard (Ctrl+Shift+Esc)
    - Live ClickThroughOverlay visual highlights
    Returns (ok, speak_text, raw_response).
    """
    if kill_switch is not None and kill_switch.tripped.is_set():
        print("[SAFETY] Skipped Vision turn because Emergency Kill Switch is tripped.")
        return False, "", "KILL_SWITCH_TRIPPED"

    frame_id = 0
    if capture_engine is not None:
        frame = capture_engine.get_latest_frame(force_fresh=True)
        if frame is not None:
            jpeg_bytes = frame.jpeg_bytes
            resized_w, resized_h = frame.resized_w, frame.resized_h
            orig_w, orig_h = frame.orig_w, frame.orig_h
            frame_id = frame.frame_id
        else:
            jpeg_bytes, resized_w, resized_h, orig_w, orig_h = capture_scaled_screenshot(SCREENSHOT_WIDTH)
    else:
        jpeg_bytes, resized_w, resized_h, orig_w, orig_h = capture_scaled_screenshot(SCREENSHOT_WIDTH)

    mem_block = memory.format_for_prompt() if memory is not None else "None yet."
    sys_prompt = build_action_system_prompt(lang_code, learning_block)
    base_prompt = (
        f"User command: {command}\n"
        f"Active window title: {active_title or 'Unknown'}\n"
        "Coordinate system: NORMALIZED 0 to 1000 (x=0 left, x=1000 right, y=0 top, y=1000 bottom).\n"
        f"Recent actions memory (avoid repeating failed clicks):\n{mem_block}\n"
        "Return ONLY the single JSON tool call."
    )

    last_raw = ""
    for attempt in (1, 2):
        if kill_switch is not None and kill_switch.tripped.is_set():
            return False, "", "KILL_SWITCH_TRIPPED"
        prompt = base_prompt if attempt == 1 else f"{base_prompt}\n\n{JSON_RETRY_REMINDER}"
        raw = call_gemini_fn(
            [types.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg"), prompt],
            sys_prompt,
            True,
        )
        last_raw = raw or ""
        try:
            action_obj = parse_strict_action_json(last_raw)
        except Exception as parse_err:
            print(f"[EXEC-FAIL] Attempt {attempt}/2 JSON parse failed ({parse_err}). Raw response: {last_raw!r}")
            if attempt == 1:
                continue
            return False, "", last_raw

        ok, speak, summary = execute_action_json(action_obj, resized_w, resized_h, orig_w, orig_h, overlay=overlay)
        if memory is not None:
            if memory.is_looping(summary):
                print(f"[MEMORY] Loop guard detected repeated action: {summary}")
            memory.record(str(action_obj.get("action", "")), summary, active_title, frame_id)
        if not ok:
            print(f"[EXEC-FAIL] Action execution failed. Raw response: {last_raw!r}")
        return ok, speak, last_raw

    return False, "", last_raw


def try_instant_shortcut(
    raw_command: str,
    lang_code: str,
    active_title: str,
    focus_browser_fn: Callable[[list[str]], str | None],
    is_protected_fn: Callable[[str], bool],
) -> tuple[bool, str]:
    """Zero-Vision-delay keyboard shortcuts for browsers, YouTube, and Windows."""
    t = re.sub(r"[।.,!?]+", " ", (raw_command or "").strip().lower())
    t = re.sub(r"\s+", " ", t).strip()
    if not t:
        return False, ""

    def has_any(*phrases: str) -> bool:
        return any(p in t for p in phrases)

    words = t.split()
    has_click_or_type = has_any(
        "click", "dabao", "type", "likho", "dikhana", "dikha", "dekho", "select",
        "क्लिक", "दबाओ", "लिखो",
    )
    on_youtube = "youtube" in (active_title or "").lower()

    def _ensure_target_focused() -> None:
        if is_protected_fn(active_title):
            focus_browser_fn(["youtube", "chrome", "edge", "brave", "firefox", "opera"])

    if t in ("select all", "sab select karo", "all select", "सब सेलेक्ट करो"):
        _ensure_target_focused()
        key_combo(["ctrl", "a"])
        return True, {"HI": "सब सेलेक्ट कर लिया।", "HING": "Sab select kar liya.", "EN": "Selected all."}[lang_code]

    if t in ("cut", "cut this", "cut karo", "cut that", "कट", "कट करो"):
        _ensure_target_focused()
        key_combo(["ctrl", "x"])
        return True, {"HI": "कट कर लिया।", "HING": "Cut kar liya.", "EN": "Cut."}[lang_code]

    if t in ("undo", "undo karo", "undo that", "अनडू", "अनडू करो"):
        _ensure_target_focused()
        key_combo(["ctrl", "z"])
        return True, {"HI": "अनडू कर दिया।", "HING": "Undo kar diya.", "EN": "Undone."}[lang_code]

    if t in ("copy", "copy this", "copy karo", "copy that", "कॉपी", "कॉपी करो"):
        _ensure_target_focused()
        key_combo(["ctrl", "c"])
        return True, {"HI": "कॉपी कर लिया।", "HING": "Copy kar liya.", "EN": "Copied."}[lang_code]

    if t in ("paste", "paste this", "paste karo", "paste that", "पेस्ट", "पेस्ट करो"):
        _ensure_target_focused()
        key_combo(["ctrl", "v"])
        return True, {"HI": "पेस्ट कर दिया।", "HING": "Paste kar diya.", "EN": "Pasted."}[lang_code]

    if t in ("enter", "press enter", "enter dabao", "enter karo", "एंटर", "एंटर दबाओ"):
        _ensure_target_focused()
        key_combo(["enter"])
        return True, {"HI": "एंटर दबा दिया।", "HING": "Enter daba diya.", "EN": "Pressed enter."}[lang_code]

    if has_any("new tab", "naya tab", "नया टैब") and not has_click_or_type:
        _ensure_target_focused()
        key_combo(["ctrl", "t"])
        return True, {"HI": "नया टैब खोल रही हूँ।", "HING": "Naya tab khol rahi hoon.", "EN": "Opening new tab."}[lang_code]

    if has_any("refresh", "reload", "refresh page", "रिफ्रेश", "रीलोड") and not has_click_or_type:
        _ensure_target_focused()
        key_combo(["ctrl", "r"])
        return True, {"HI": "पेज रिफ्रेश कर रही हूँ।", "HING": "Page refresh kar rahi hoon.", "EN": "Refreshing page."}[lang_code]

    if has_any("address bar", "url bar", "search bar", "सर्च बार", "एड्रेस बार") and not has_click_or_type:
        _ensure_target_focused()
        if on_youtube and has_any("search bar", "सर्च बार"):
            key_combo(["/"])
        else:
            key_combo(["ctrl", "l"])
        return True, {"HI": "सर्च बार खोल दिया।", "HING": "Search bar focus kar diya.", "EN": "Focused search bar."}[lang_code]

    if t in (
        "pause", "play", "resume", "pause video", "play video", "stop video",
        "video pause", "video play", "video stop", "video roko", "video chalao",
        "roko", "chalao", "पॉज़", "प्ले", "वीडियो रोको", "वीडियो चलाओ",
    ):
        _ensure_target_focused()
        key_combo(["k" if on_youtube else "space"])
        return True, {"HI": "हो गया।", "HING": "Ho gaya.", "EN": "Done."}[lang_code]

    if t in ("mute", "unmute", "mute video", "unmute video", "awaaz band", "sound off", "म्यूट", "अनम्यूट"):
        _ensure_target_focused()
        key_combo(["m"])
        return True, {"HI": "हो गया।", "HING": "Ho gaya.", "EN": "Toggled mute."}[lang_code]

    if t in ("fullscreen", "full screen", "video fullscreen", "फुल स्क्रीन") and not has_click_or_type:
        _ensure_target_focused()
        key_combo(["f" if on_youtube else "f11"])
        return True, {"HI": "फुल स्क्रीन कर दिया।", "HING": "Fullscreen kar diya.", "EN": "Toggled fullscreen."}[lang_code]

    if not has_click_or_type:
        if has_any("scroll down", "niche scroll", "neeche scroll", "neeche jao", "niche jao", "scroll karo", "स्क्रॉल डाउन", "स्क्रॉल करो") or (len(words) <= 3 and has_any("niche", "neeche", "नीचे")):
            _ensure_target_focused()
            scroll(None, None, -600)
            return True, {"HI": "नीचे स्क्रॉल कर रही हूँ।", "HING": "Niche scroll kar rahi hoon.", "EN": "Scrolling down."}[lang_code]

        if has_any("scroll up", "upar scroll", "upar jao", "ऊपर जाओ", "स्क्रॉल अप") or (len(words) <= 3 and has_any("upar", "ऊपर")):
            _ensure_target_focused()
            scroll(None, None, 600)
            return True, {"HI": "ऊपर स्क्रॉल कर रही हूँ।", "HING": "Upar scroll kar rahi hoon.", "EN": "Scrolling up."}[lang_code]

    return False, ""
