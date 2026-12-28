"""
AI Pulse Desktop Agent (Windows) — 4x Supersampled Glassmorphism Edition
- Uses built-in tkinter + Pillow (4x LANCZOS anti-aliasing) — zero PyQt6/DLL blocks!
- Starts COLLAPSED as a single sleek circular Mic Orb (~56x56px), always-on-top & draggable
- Click orb -> expands into compact vertical frosted-dark glass panel:
    Pulsing Mic Orb -> ON/OFF toggle -> HI / HING / EN -> Minimize (–) & Close (×)
- Far-field mic tuning (dynamic_energy_threshold=False, configurable MIC_ENERGY_THRESHOLD)
- True barge-in with turn-ID cancellation tokens & clear logs ([MIC], [STT], [AI], [ERR])
- 3-tier fast routing: instant local OS commands -> text-only Gemini Flash -> on-demand Vision
- Natural neural female TTS (edge-tts): hi-IN-SwaraNeural (+6%) / en-IN-NeerjaExpressiveNeural
- Strict safety: pyautogui.FAILSAFE = True (slam mouse to top-left corner to abort)
"""

from __future__ import annotations

import array
import asyncio
import base64
import ctypes
import io
import json
import math
import os
import re
import tempfile
import threading
import time
import tkinter as tk
import urllib.error
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import quote_plus, urlparse

import mss
import pyautogui
import speech_recognition as sr
from dotenv import load_dotenv
from google import genai
from google.genai import types
from PIL import Image, ImageDraw, ImageFont, ImageTk

from action_executor import (
    ActionMemory,
    EmergencyKillSwitch,
    run_vision_action_loop,
    try_instant_shortcut,
)
from capture_engine import ContinuousCaptureEngine
from dashboard import PulseDashboardWindow, resolve_neural_voice_name
from overlay_ui import ClickThroughOverlay
from training_sync import (
    create_rule,
    format_rules_for_prompt,
    is_spoken_training_command,
    load_trained_rules,
    match_trained_rule,
    parse_spoken_training_rule,
    publish_global_rule,
    save_trained_rules,
    start_global_sync_loop,
)
from system_control import (
    ApprovalGate,
    count_open_windows,
    detect_requested_browser,
    hide_occluding_windows,
    open_url_in_browser,
    scan_installed_windows_apps,
)
from pulse_store import (
    append_pulse_history,
    clear_pulse_history,
    load_pulse_config,
    load_pulse_history,
    save_pulse_config,
)

# Enable Per-Monitor DPI awareness on Windows BEFORE importing/using pyautogui & tkinter
# so screenshot & click coordinates match real pixels on 125%/150% scaled displays.
if os.name == "nt":
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass

# Strict safety controls & ultra-fast cursor execution
pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0.01

load_dotenv()

def _load_api_keys() -> list[str]:
    keys: list[str] = []
    multi = os.getenv("GEMINI_API_KEYS", "").strip()
    if multi:
        for item in multi.split(","):
            k = item.strip()
            if k and k not in keys:
                keys.append(k)
    single = os.getenv("GEMINI_API_KEY", "").strip()
    if single and single not in keys:
        keys.append(single)
    return keys


def _sanitize_proxy_url(raw: str) -> str:
    val = (raw or "").strip().strip('"').strip("'")
    # Strip accidental repeated "AI_PROXY_URL=" prefix
    val = re.sub(r"^(?:ai_proxy_url\s*=\s*)+", "", val, flags=re.IGNORECASE).strip()
    if not val:
        return ""
    if not (val.startswith("https://") or val.startswith("http://")):
        print(f"[ERR] Invalid AI_PROXY_URL ignored: {val!r}")
        return ""
    return val.rstrip("/")


DEFAULT_AI_PROXY_URL = "https://ai-pulse-proxy.homehouse0923.workers.dev"
API_KEYS: list[str] = _load_api_keys()
AI_PROXY_URL = _sanitize_proxy_url(os.getenv("AI_PROXY_URL", "") or DEFAULT_AI_PROXY_URL)
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"


def _dedupe_models(items: list[str]) -> list[str]:
    out: list[str] = []
    for m in items:
        clean = m.strip()
        if clean and clean not in out:
            out.append(clean)
    return out


MODEL_FALLBACKS = _dedupe_models([
    GEMINI_MODEL,
    "gemini-3.5-flash-lite",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.8-flash",
])
COOLDOWN_429_SEC = 3600.0
COOLDOWN_503_SEC = 180.0
COOLDOWN_404_SEC = 86400.0

OWNER_MODE = os.getenv("OWNER_MODE", "false").strip().lower() in ("1", "true", "yes", "on")
OWNER_PIN = os.getenv("OWNER_PIN", "").strip()
PROTECTED_OWNER_EMAIL = "homehouse0923@gmail.com"
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "").strip()
USER_EMAIL = os.getenv("USER_EMAIL", "").strip().lower()
LEARNING_MEMORY_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "learning_memory.json")


def verify_ultra_pro_subscription(email: str, access_token: str = "") -> tuple[bool, str]:
    """
    Verify active Ultra Pro status via Supabase public.pro_grants (stdlib urllib only).
    - Always allows OWNER_MODE=true or protected owner email.
    - If Supabase URL/key are not configured yet, returns (True, 'unconfigured').
    """
    clean_email = (email or "").strip().lower()
    if OWNER_MODE or clean_email == PROTECTED_OWNER_EMAIL:
        return True, "owner"
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        return True, "local_mode"
    if not clean_email:
        return False, "Sign in with your Ultra Pro account on aipulseweb.in to unlock PC control."

    try:
        from urllib.parse import quote
        url = (
            f"{SUPABASE_URL}/rest/v1/pro_grants"
            f"?select=plan,expires_at&email=eq.{quote(clean_email)}&limit=1"
        )
        headers = {"apikey": SUPABASE_ANON_KEY}
        if access_token:
            headers["Authorization"] = f"Bearer {access_token}"
        req = urllib.request.Request(url, headers=headers, method="GET")
        with urllib.request.urlopen(req, timeout=8) as resp:
            rows = json.loads(resp.read().decode("utf-8"))
        if not isinstance(rows, list) or not rows:
            return False, "Active Ultra Pro plan required. Please upgrade or renew at aipulseweb.in."
        row = rows[0]
        plan = str(row.get("plan") or "").lower()
        expires_at = row.get("expires_at")
        if plan != "ultra_pro":
            return False, "PC Voice Control requires Ultra Pro. Please upgrade at aipulseweb.in."
        if expires_at:
            from datetime import datetime, timezone
            exp_dt = datetime.fromisoformat(str(expires_at).replace("Z", "+00:00"))
            if exp_dt <= datetime.now(timezone.utc):
                return False, "Your Ultra Pro plan has expired. Please renew at aipulseweb.in."
        return True, "ultra_pro"
    except Exception as err:
        print(f"[SUB WARNING] Could not verify Ultra Pro online ({err}).")
        return False, "Could not verify Ultra Pro subscription right now. Please check your connection."


def load_learning_memory() -> dict[str, list[str]]:
    default_mem: dict[str, list[str]] = {"style_rules": [], "corrections": []}
    if not os.path.exists(LEARNING_MEMORY_PATH):
        return default_mem
    try:
        with open(LEARNING_MEMORY_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            return default_mem
        return {
            "style_rules": [str(x).strip() for x in data.get("style_rules", []) if str(x).strip()],
            "corrections": [str(x).strip() for x in data.get("corrections", []) if str(x).strip()],
        }
    except Exception as err:
        print(f"[ERR] Could not load learning_memory.json: {err}")
        return default_mem


def save_learning_memory(mem: dict[str, list[str]]) -> None:
    try:
        with open(LEARNING_MEMORY_PATH, "w", encoding="utf-8") as f:
            json.dump(mem, f, indent=2, ensure_ascii=False)
        print(f"[LEARN] Saved {len(mem.get('style_rules', []))} style rules & {len(mem.get('corrections', []))} corrections.")
    except Exception as err:
        print(f"[ERR] Could not save learning_memory.json: {err}")


def format_learning_rules_block(mem: dict[str, list[str]] | None) -> str:
    if not mem:
        return ""
    lines: list[str] = []
    if mem.get("style_rules"):
        lines.append("OWNER-TAUGHT STYLE & BEHAVIOR RULES:")
        for r in mem["style_rules"]:
            lines.append(f"- {r}")
    if mem.get("corrections"):
        lines.append("OWNER-TAUGHT MISTAKE CORRECTIONS (FOLLOW STRICTLY):")
        for c in mem["corrections"]:
            lines.append(f"- {c}")
    return "\n".join(lines)
MAX_STEPS = max(1, min(10, int(os.getenv("MAX_STEPS", "6") or "6")))
MIC_INDEX_RAW = os.getenv("MIC_INDEX", "").strip()
MIC_INDEX: int | None = int(MIC_INDEX_RAW) if MIC_INDEX_RAW.isdigit() else None
MIC_ENERGY_TARGET = max(150, min(450, int(os.getenv("MIC_ENERGY_THRESHOLD", "220") or "220")))
MIN_AUDIO_SECONDS = 0.35
MIN_RMS_ENERGY = 150
BRIDGE_PORT = int(os.getenv("BRIDGE_PORT", "8765") or "8765")
MAX_SCREENSHOT_WIDTH = 1024
JPEG_QUALITY = 65

# Optional audio libraries (log clearly — never silent!)
try:
    import edge_tts  # type: ignore

    print("[TTS] edge-tts loaded successfully.")
except Exception as _tts_err:
    edge_tts = None
    print(f"[ERR] edge-tts import failed ({_tts_err}). Will fall back to pyttsx3.")

try:
    import pygame  # type: ignore

    pygame.mixer.init()
    print("[TTS] pygame.mixer initialized successfully.")
except Exception as _pg_err:
    pygame = None
    print(f"[ERR] pygame.mixer init failed ({_pg_err}). Will fall back to pyttsx3.")

try:
    import pyttsx3  # type: ignore
except Exception:
    pyttsx3 = None

LANG_CODES = ("HI", "HING", "EN")
LANG_LABELS = {"HI": "Hindi", "HING": "Hinglish", "EN": "English"}

ALLOWED_HOTKEY_KEYS = {
    "alt", "ctrl", "shift", "win", "left", "right", "up", "down",
    "enter", "tab", "esc", "escape", "backspace", "delete", "space",
    "home", "end", "pageup", "pagedown", "f4", "f5",
    "a", "c", "v", "x", "z", "t", "w", "l", "r",
}

SCREEN_TASK_RE = re.compile(
    r"\b("
    r"open|kholo|khol|close|band|band karo|band ho|stop|click|double[\s-]?click|tap|dabao|press|"
    r"type|likho|write|scroll|swipe|tab|settings|setting|file|folder|"
    r"app|apps|window|switch|go to|go in|going|per jao|par jao|pe jao|back karo|play|chalao|chala|select|choose|"
    r"bajao|baja|song|gaana|gana|music|first|pehla|pahle|"
    r"system|bluetooth|network|display|sound|wifi|wi-fi|"
    r"screen|display|visible|showing|what is this|read this|explain this|"
    r"button|link|icon|video|thumbnail|second|third|top|bottom|"
    r"open this|play this|fill|submit|close this|menu|download|"
    r"dekho|dekh|dikha|dikhao|dikh raha|padh|padho|is par|yahan|wahan|"
    r"kahan|kya hai|ye kya|click karo|type karo|band karo"
    r")\b"
    r"|खोलो|खोल|बंद|क्लिक|दबाओ|टैब|सेटिंग|फाइल|फोल्डर|ऐप|विंडो|लिखो|चलाओ|बजाओ|गाना|पहला|पहले|स्क्रीन|देखो|दिखाओ|यह क्या|ये क्या|यहाँ|बटन|लिंक|वीडियो|पढ़ो|टाइप",
    re.IGNORECASE,
)

FAST_REPLIES: dict[str, dict[str, str]] = {
    "greet_hi": {
        "HI": "नमस्ते! मैं सुन रही हूँ, बताइए आज क्या मदद करूँ?",
        "HING": "Hi! Main sun rahi hoon, bataiye aaj kya madad karoon?",
        "EN": "Hi! I'm listening, how can I help you today?",
    },
    "greet_how": {
        "HI": "मैं बिल्कुल ठीक हूँ! आप बताइए, आज क्या करना है?",
        "HING": "Main bilkul theek hoon! Aap bataiye, aaj kya karna hai?",
        "EN": "I'm doing great! What can I help you with?",
    },
    "yt": {"HI": "यूट्यूब खोल रही हूँ।", "HING": "YouTube khol rahi hoon.", "EN": "Opening YouTube."},
    "google": {"HI": "गूगल खोल रही हूँ।", "HING": "Google khol rahi hoon.", "EN": "Opening Google."},
    "whatsapp": {"HI": "व्हाट्सएप खोल रही हूँ।", "HING": "WhatsApp khol rahi hoon.", "EN": "Opening WhatsApp."},
    "aipulse": {"HI": "एआई पल्स खोल रही हूँ।", "HING": "AI Pulse khol rahi hoon.", "EN": "Opening AI Pulse."},
    "settings": {"HI": "सेटिंग्स खोल रही हूँ।", "HING": "Settings khol rahi hoon.", "EN": "Opening Windows Settings."},
    "back": {"HI": "एक स्टेप पीछे जा रही हूँ।", "HING": "Ek step piche ja rahi hoon.", "EN": "Going back."},
    "forward": {"HI": "आगे जा रही हूँ।", "HING": "Aage ja rahi hoon.", "EN": "Going forward."},
    "minimize": {"HI": "विंडो छोटा कर रही हूँ।", "HING": "Window chhota kar rahi hoon.", "EN": "Minimizing window."},
    "maximize": {"HI": "विंडो बड़ा कर रही हूँ।", "HING": "Window bada kar rahi hoon.", "EN": "Maximizing window."},
    "switch_win": {"HI": "दूसरी विंडो पर जा रही हूँ।", "HING": "Doosri window par ja rahi hoon.", "EN": "Switching window."},
    "refresh": {"HI": "पेज रिफ्रेश कर रही हूँ।", "HING": "Page refresh kar rahi hoon.", "EN": "Refreshing page."},
    "reopen_tab": {"HI": "पिछला टैब वापस खोल रही हूँ।", "HING": "Pichhla tab wapas khol rahi hoon.", "EN": "Reopening last tab."},
    "close_win": {"HI": "विंडो बंद कर रही हूँ।", "HING": "Window band kar rahi hoon.", "EN": "Closing window."},
    "scroll_down": {"HI": "नीचे स्क्रॉल कर रही हूँ।", "HING": "Niche scroll kar rahi hoon.", "EN": "Scrolling down."},
    "scroll_up": {"HI": "ऊपर स्क्रॉल कर रही हूँ।", "HING": "Upar scroll kar rahi hoon.", "EN": "Scrolling up."},
    "vol_up": {"HI": "आवाज़ बढ़ा रही हूँ।", "HING": "Awaaz badha rahi hoon.", "EN": "Turning volume up."},
    "vol_down": {"HI": "आवाज़ कम कर रही हूँ।", "HING": "Awaaz kam kar rahi hoon.", "EN": "Turning volume down."},
    "close_tab": {"HI": "टैब बंद कर रही हूँ।", "HING": "Tab band kar rahi hoon.", "EN": "Closing the tab."},
    "play_pause": {"HI": "हो गया।", "HING": "Ho gaya.", "EN": "Done."},
    "self_off": {
        "HI": "ठीक है, मैं बंद हो रही हूँ।",
        "HING": "Okay, band ho rahi hoon!",
        "EN": "Okay, turning off now!",
    },
    "max_steps": {
        "HI": "मैंने कोशिश कर ली है, आगे बताइए।",
        "HING": "Maine maximum steps poore kar liye, aage bataiye.",
        "EN": "I finished those steps. What should I do next?",
    },
}


def build_language_rule(lang_code: str) -> str:
    if lang_code == "HI":
        return (
            "STRICT OUTPUT LANGUAGE: Pure natural HINDI (Devanagari script ONLY). "
            "Even if the user speaks English or Hinglish, understand it and reply ONLY in natural Hindi. "
            "STRICT FEMALE GRAMMAR: ALWAYS use feminine first-person verbs ('कर रही हूँ', 'सुन रही हूँ', 'खोल रही हूँ', 'देख रही हूँ', 'बता देती हूँ', 'समझ गई'). "
            "NEVER use masculine verbs ('कर रहा हूँ', 'ला रहा हूँ', 'बता देता हूँ', 'समझ गया')."
        )
    if lang_code == "HING":
        return (
            "STRICT OUTPUT LANGUAGE: Natural conversational HINGLISH (everyday Hindi mixed with simple English words in clean Roman/Latin script). "
            "Even if the user speaks pure Hindi or pure English, understand it and reply ONLY in natural Hinglish. "
            "STRICT FEMALE GRAMMAR: ALWAYS use feminine first-person verbs ('kar rahi hoon', 'sun rahi hoon', 'khol rahi hoon', 'dekh rahi hoon', 'bata deti hoon', 'samajh gayi'). "
            "NEVER use masculine verbs ('kar raha hoon', 'la raha hoon', 'kar deta hoon', 'samajh gaya')."
        )
    return (
        "STRICT OUTPUT LANGUAGE: Clear, warm, natural INDIAN ENGLISH ONLY. "
        "Even if the user speaks Hindi or Hinglish, understand it and reply ONLY in crisp English."
    )


def get_creator_reply(lang_code: str) -> str:
    return {
        "EN": "I was made by Karan.",
        "HI": "मुझे करण ने बनाया है।",
        "HING": "Mujhe Karan ne banaya hai.",
    }.get(lang_code, "Mujhe Karan ne banaya hai.")


def build_chat_system_prompt(lang_code: str, learning_mem: dict[str, list[str]] | None = None) -> str:
    learned = format_learning_rules_block(learning_mem)
    creator_line = get_creator_reply(lang_code)
    user_pronoun_rule = (
        "USER LANGUAGE RULE: Address the user naturally as 'you'. STRICTLY English only — NEVER use Hindi words like 'aap', 'ji', 'haan', or 'nahi'."
        if lang_code == "EN"
        else "USER GENDER RULE: Always address the user politely using gender-neutral 'aap'. NEVER assume the user is male or female."
    )
    base = (
        "You are Pulse (AI Pulse Desktop Assistant), a calm, respectful, helpful voice assistant on the user's Windows PC.\n"
        f"IDENTITY RULE: Your name is 'Pulse'. Whenever asked 'who made you', 'who developed you', 'who created you', or 'tumhe kisne banaya', ALWAYS reply exactly: '{creator_line}' (credit Karan alone, NEVER mention a team).\n"
        f"{build_language_rule(lang_code)}\n"
        "TONE & RESPECT RULE: Always stay calm, polite, warm, and concise. NEVER act clingy, dramatic, sarcastic, irritated, teasing, or refuse to stop/exit.\n"
        f"{user_pronoun_rule}\n"
        "HONESTY RULE: In text-chat mode, no OS mouse/keyboard command was executed. NEVER falsely claim 'I closed it', 'I went back', or 'maine band kar diya'.\n"
        "STYLE: Reply in 1 to 2 crisp, natural spoken sentences with gentle commas for natural speech pauses. Do NOT use markdown, bullet points, asterisks, hashtags, URLs, or emojis."
    )
    return f"{base}\n{learned}" if learned else base


def build_vision_system_prompt(lang_code: str, learning_mem: dict[str, list[str]] | None = None) -> str:
    learned = format_learning_rules_block(learning_mem)
    creator_line = get_creator_reply(lang_code)
    user_pronoun_rule = (
        "TONE & PRONOUN RULE: Stay polite, concise, and grounded. STRICTLY English only — address the user as 'you', NEVER use 'aap'."
        if lang_code == "EN"
        else "TONE & GENDER RULE: Stay polite, concise, and grounded. Address the user with gender-neutral 'aap' (never assume male/female). Keep only your own first-person verbs feminine."
    )
    base = (
        "You are Pulse (AI Pulse Desktop Agent) — a calm, respectful, helpful assistant who sees the user's live screen and controls their mouse, keyboard, and browser.\n"
        f"IDENTITY RULE: Your name is 'Pulse'. If asked who made or developed you, reply exactly: '{creator_line}' (credit Karan alone, NEVER mention a team).\n"
        f"{build_language_rule(lang_code)}\n"
        f"{user_pronoun_rule}\n"
        "YOUTUBE RULE: When asked to click a video or channel on YouTube, prefer normal full videos or channel links and AVOID clicking Shorts unless the user explicitly asks for 'shorts'.\n"
        "Respond with EXACTLY ONE JSON object (no markdown fences, no extra prose):\n"
        '1. {"action": "click", "x": <int>, "y": <int>}\n'
        '2. {"action": "double_click", "x": <int>, "y": <int>}\n'
        '3. {"action": "type", "text": "<text>", "press_enter": <true|false>}\n'
        '4. {"action": "scroll", "direction": "up" | "down", "amount": <int 100..800>}\n'
        '5. {"action": "hotkey", "keys": ["alt", "left"]}\n'
        '6. {"action": "open_url", "url": "https://..."}\n'
        '7. {"action": "done", "reply": "<1-2 polite, natural spoken sentences in the selected output language>"}\n'
        "IMPORTANT: Return (x, y) coordinates directly in the SENT IMAGE pixel dimensions given in the prompt (the app scales them automatically to the real screen)."
    )
    return f"{base}\n{learned}" if learned else base


def clean_for_speech(text: str) -> str:
    text = re.sub(r"https?://\S+", "", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"^\s*[-*•]\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"[*_`~#>•|]+", " ", text)
    # Add subtle natural conversational pauses for smooth edge-tts pacing
    text = re.sub(r"[—–;:]+", ", ", text)
    text = re.sub(r"[\U0001F300-\U0001FAFF\U00002600-\U000027BF]", "", text)
    text = re.sub(r"\s*,\s*,+", ", ", text)
    return re.sub(r"\s{2,}", " ", text).strip()


def capture_screenshot_jpeg() -> tuple[bytes, int, int, int, int]:
    """Return (jpeg_bytes, sent_w, sent_h, real_screen_w, real_screen_h)."""
    mss_cls = getattr(mss, "MSS", mss.mss)
    with mss_cls() as sct:
        monitor = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
        raw = sct.grab(monitor)
        img = Image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX")

    if img.width > MAX_SCREENSHOT_WIDTH:
        ratio = MAX_SCREENSHOT_WIDTH / float(img.width)
        new_h = max(1, int(img.height * ratio))
        img = img.resize((MAX_SCREENSHOT_WIDTH, new_h), Image.Resampling.BILINEAR)

    sent_w, sent_h = img.size
    real_w, real_h = pyautogui.size()

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=JPEG_QUALITY)
    return buf.getvalue(), sent_w, sent_h, int(real_w), int(real_h)


def parse_json_action(raw_text: str) -> dict[str, Any]:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    data = json.loads(cleaned)
    if not isinstance(data, dict) or "action" not in data:
        raise ValueError("Invalid action JSON returned by Gemini.")
    return data


def clamp_coord(value: Any, max_val: int, is_y: bool = False) -> int:
    try:
        num = int(round(float(value)))
    except Exception:
        return max(10, max_val // 2)
    upper = max(10, max_val - (60 if is_y else 10))
    return max(10, min(upper, num))


def is_safe_http_url(url: str) -> bool:
    try:
        parsed = urlparse(url.strip())
        return parsed.scheme in ("http", "https") and bool(parsed.netloc)
    except Exception:
        return False


def needs_screen_vision(command: str) -> bool:
    return bool(SCREEN_TASK_RE.search(command))


_PROTECTED_TITLE_TOKENS = (
    "ai pulse",
    "powershell",
    "windows terminal",
    "command prompt",
    "cmd.exe",
    "ai-pulse-desktop-agent",
)


def _get_window_title(hwnd: int) -> str:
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


def _get_foreground_title() -> str:
    if os.name != "nt":
        return ""
    try:
        return _get_window_title(int(ctypes.windll.user32.GetForegroundWindow()))
    except Exception:
        return ""


def _is_protected_window(title: str) -> bool:
    low = (title or "").strip().lower()
    if not low:
        return True
    return any(tok in low for tok in _PROTECTED_TITLE_TOKENS)


def _focus_window_matching(keywords: list[str]) -> str | None:
    """Find a visible, non-protected window matching keywords (in priority order) and focus it."""
    if os.name != "nt":
        return None
    try:
        user32 = ctypes.windll.user32
        matches: list[tuple[int, int, str]] = []
        WNDENUMPROC = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)

        def _cb(hwnd, _lparam):
            if not user32.IsWindowVisible(hwnd):
                return True
            title = _get_window_title(int(hwnd))
            if not title or _is_protected_window(title):
                return True
            low = title.lower()
            for rank, kw in enumerate(keywords):
                if kw in low:
                    matches.append((rank, int(hwnd), title))
                    break
            return True

        user32.EnumWindows(WNDENUMPROC(_cb), 0)
        if not matches:
            return None
        matches.sort(key=lambda item: item[0])
        _, target_hwnd, target_title = matches[0]
        # Only restore if currently minimized (never unmaximize an open/maximized window!)
        user32.IsIconic.argtypes = [ctypes.c_void_p]
        user32.IsZoomed.argtypes = [ctypes.c_void_p]
        user32.ShowWindow.argtypes = [ctypes.c_void_p, ctypes.c_int]
        user32.SetForegroundWindow.argtypes = [ctypes.c_void_p]

        hwnd_ptr = ctypes.c_void_p(target_hwnd)
        if user32.IsIconic(hwnd_ptr):
            user32.ShowWindow(hwnd_ptr, 9)  # SW_RESTORE only if minimized
        # Do NOT call ShowWindow on an open/maximized window (preserves IsZoomed state!)
        user32.SetForegroundWindow(hwnd_ptr)
        time.sleep(0.16)
        return target_title
    except Exception as err:
        print(f"[ERR] Window focus failed: {err}")
        return None


def _safe_close_window_or_tab(t: str, is_window_close: bool) -> tuple[bool, str]:
    """
    Self-protected close handler:
    - Never sends alt+f4 or ctrl+w to the AI Pulse Orb or PowerShell terminal.
    - For 'close YouTube' / 'close YouTube window', focuses the browser and sends ctrl+w.
    """
    mentions_youtube = any(k in t for k in ("youtube", "यूट्यूब", "युटुब"))
    mentions_google = any(k in t for k in ("google", "गूगल"))
    mentions_whatsapp = any(k in t for k in ("whatsapp", "व्हाट्सएप", "व्हाट्स ऐप"))
    mentions_chrome = any(k in t for k in ("chrome", "edge", "brave", "firefox", "browser", "क्रोम", "ब्राउज़र"))

    # Specific target keywords in priority order
    target_keywords: list[str] = []
    if mentions_youtube:
        target_keywords = ["youtube", "chrome", "edge", "brave", "firefox", "opera"]
    elif mentions_whatsapp:
        target_keywords = ["whatsapp", "chrome", "edge", "brave", "firefox", "opera"]
    elif mentions_google:
        target_keywords = ["google", "chrome", "edge", "brave", "firefox", "opera"]
    elif mentions_chrome:
        target_keywords = ["chrome", "edge", "brave", "firefox", "opera"]

    # Default YouTube close to ctrl+w (close only the YouTube tab, never whole browser/agent)
    use_ctrl_w = mentions_youtube or (not is_window_close)

    fg_title = _get_foreground_title()
    if target_keywords or _is_protected_window(fg_title):
        fallback_kws = target_keywords or ["youtube", "chrome", "edge", "brave", "firefox", "opera"]
        focused = _focus_window_matching(fallback_kws)
        if not focused:
            print(f"[SAFEGUARD] Blocked close on protected window '{fg_title}' (no matching target window found).")
            return False, "no_target"
        fg_title = _get_foreground_title()
        print(f"[SAFEGUARD] Focused target window before close: {focused}")

    # Final hard guard before sending hotkey
    if _is_protected_window(fg_title):
        print(f"[SAFEGUARD] Refused to send close hotkey to protected window: '{fg_title}'")
        return False, "protected"

    if use_ctrl_w:
        pyautogui.hotkey("ctrl", "w")
        return True, "tab"
    pyautogui.hotkey("alt", "f4")
    return True, "window"


def normalize_misheard_command(raw: str) -> str:
    """Fast phonetic/fuzzy normalizer for common STT mishears before routing."""
    text = raw
    # Common mishears for "Pulse"
    text = re.sub(r"\b(?:peoples|puls|pals|polls)\b", "Pulse", text, flags=re.IGNORECASE)
    # Common mishears for "Edge" in browser context (e.g. "not in age", "open age")
    text = re.sub(r"\b(not\s+in|in|on|open|close|from)\s+age\b", r"\1 Edge", text, flags=re.IGNORECASE)
    # Common mishears for "Gemini"
    text = re.sub(r"\b(?:chennai|jemini|gemni|jamini|jimini|geminy|ask\s+jam|jam)\b", "Gemini", text, flags=re.IGNORECASE)
    return text.strip()


def run_fast_path_command(
    raw_command: str,
    lang_code: str,
    last_context: str | None = None,
    preferred_browser: str = "chrome",
    approval_gate: ApprovalGate | None = None,
) -> tuple[bool, str, str | None]:
    """
    Instant zero-quota local router (greetings + OS actions).
    Returns (handled, spoken_reply, updated_context).
    """
    t = re.sub(r"[।.,!?]+", " ", raw_command.strip().lower())
    t = re.sub(r"\s+", " ", t).strip()
    if not t:
        return False, "", last_context

    def has_any(*phrases: str) -> bool:
        return any(p in t for p in phrases)

    words = t.split()
    has_click_or_type = has_any("click", "dabao", "type", "likho", "dikhana", "dikha", "dekho", "select", "क्लिक", "दबाओ", "लिखो")

    # Zero-quota identity rule for Pulse (strictly matches active language; Karan alone!)
    if has_any("who made you", "who developed you", "who created you", "tumhe kisne banaya", "kisne banaya", "तुम्हें किसने बनाया"):
        return True, get_creator_reply(lang_code), last_context

    # On-demand System Audio Mode cue (returns automatically to User-Mic-Only afterwards)
    if has_any("system audio suno", "listen to this song", "is gaane ko suno", "song suno", "gaana suno"):
        reply = {
            "HI": "सिस्टम ऑडियो मोड केवल अनुरोध पर चालू होता है। अभी मैं केवल आपकी माइक आवाज़ सुन रही हूँ ताकि बैकग्राउंड संगीत से रुकावट न हो।",
            "HING": "System audio listening abhi on-demand mode mein hai. Background beats ignore karne ke liye main default mein sirf aapki mic voice sunti hoon.",
            "EN": "System audio mode is on-demand only. I normally listen only to your microphone so background music never triggers me.",
        }[lang_code]
        print("[AUDIO] On-demand system audio requested -> returning to User-Mic-Only mode.")
        return True, reply, last_context

    # Zero-quota instant greetings (strictly short exact matches so "namaste, close this window" runs the action!)
    if len(words) <= 2 and t in ("hi", "hello", "hey", "hlo", "namaste", "namaskar", "good morning", "good evening", "हाय", "हेलो", "नमस्ते", "नमस्कार"):
        return True, FAST_REPLIES["greet_hi"][lang_code], last_context
    if len(words) <= 3 and t in ("kaise ho", "kaisi ho", "how are you", "kya haal", "kya haal hai", "कैसे हो", "कैसी हो", "क्या हाल"):
        return True, FAST_REPLIES["greet_how"][lang_code], last_context

    # Helper: always open URLs in Chrome (or Edge ONLY when explicitly requested!)
    req_browser = detect_requested_browser(t)

    def _open_url(url: str) -> str:
        return open_url_in_browser(url, requested_browser=req_browser, preferred_browser=preferred_browser)

    # Zero-quota real OS window count / list awareness
    if has_any(
        "how many windows", "how many apps", "kitni window", "kitni windows",
        "kitne window", "kitne apps", "list open windows", "open windows",
        "which windows are open", "which apps are open", "कौन सी विंडो", "कितनी विंडो",
    ):
        win_count, win_titles = count_open_windows(include_protected=False)
        short_list = ", ".join(t_name[:28] for t_name in win_titles[:5])
        if win_count == 0:
            reply = {
                "HI": "अभी कोई दूसरी विंडो खुली नहीं है।",
                "HING": "Abhi koi doosri window khuli nahi hai.",
                "EN": "There are no other open windows right now.",
            }[lang_code]
        else:
            reply = {
                "HI": f"अभी {win_count} विंडो खुली हैं: {short_list}।",
                "HING": f"Abhi {win_count} windows khuli hain: {short_list}.",
                "EN": f"There are {win_count} windows open: {short_list}.",
            }[lang_code]
        print(f"[WINDOWS] Count={win_count} Titles={win_titles[:8]}")
        return True, reply, last_context

    # 0. Self-exit / Turn off listening FIRST (with Approval Gate!)
    if has_any(
        "turn off yourself",
        "turn yourself off",
        "off yourself",
        "band ho jao",
        "khud band ho jao",
        "stop listening",
        "exit assistant",
        "shut down yourself",
        "shutdown yourself",
        "बंद हो जाओ",
        "खुद बंद हो जाओ",
        "ऑफ हो जाओ",
    ) or t in ("quit", "exit"):
        if approval_gate is not None:
            approval_gate.set_pending("turn Pulse off", lambda: "__SELF_OFF__")
            ask_msg = {
                "HI": "क्या मैं खुद को बंद कर दूँ? हाँ या नहीं बोलिए।",
                "HING": "Kya main khud ko band kar doon? Haan ya nahi boliye.",
                "EN": "Do you want me to turn myself off? Say yes or no.",
            }[lang_code]
            return True, ask_msg, "__APPROVAL__"
        return True, FAST_REPLIES["self_off"][lang_code], "__SELF_OFF__"

    # Delete / remove text or item (always approval-gated!)
    if t in ("delete", "delete this", "remove", "remove this", "backspace", "डिलीट", "हटाओ"):
        if approval_gate is not None:
            def _do_delete() -> str:
                pyautogui.press("delete" if "delete" in t or "remove" in t or "डिलीट" in t else "backspace")
                print("[EXEC] hotkey (keys=['delete'])")
                return {"HI": "डिलीट कर दिया।", "HING": "Delete kar diya.", "EN": "Deleted."}[lang_code]

            approval_gate.set_pending("delete/remove selected item", _do_delete)
            return True, {
                "HI": "क्या आप वाकई इसे डिलीट करना चाहते हैं? हाँ या नहीं बोलिए।",
                "HING": "Kya aap ise delete karna chahte hain? Haan ya nahi boliye.",
                "EN": "Are you sure you want to delete that? Say yes or no.",
            }[lang_code], "__APPROVAL__"

    # 1. Media Play/Pause/Stop song BEFORE generic "close"/"band" so "gaana band karo" pauses music instead of closing a tab!
    if (
        has_any(
            "stop the song",
            "stop song",
            "stop music",
            "gaana band karo",
            "gana band karo",
            "song band karo",
            "music band karo",
            "video pause",
            "video play",
            "pause karo",
            "play karo",
            "गाना बंद करो",
            "म्यूजिक बंद करो",
        )
        or t in ("play", "pause", "resume", "roko", "chalao", "stop", "रोको", "चलाओ", "पॉज़", "प्ले")
    ):
        pyautogui.press("playpause")
        return True, FAST_REPLIES["play_pause"][lang_code], last_context

    # 2. Universal OS Navigation & Window Management FIRST (before ANY search or open rules!)
    if has_any("reopen tab", "pichhla tab wapas", "pichla tab wapas", "last tab wapas", "पिछला टैब वापस"):
        pyautogui.hotkey("ctrl", "shift", "t")
        return True, FAST_REPLIES["reopen_tab"][lang_code], last_context

    has_close_word = has_any("close", "band", "बंद", "क्लोज", "क्लोज़")
    has_window_word = has_any("window", "app", "poora", "विंडो", "विं डो", "ऐप", "पूरा")
    if has_close_word and not has_any("question", "explain"):
        if has_window_word and approval_gate is not None:
            def _do_close_win() -> str:
                closed, mode = _safe_close_window_or_tab(t, is_window_close=True)
                if closed:
                    return FAST_REPLIES["close_tab" if mode == "tab" else "close_win"][lang_code]
                return {
                    "HI": "बंद करने के लिए कोई विंडो नहीं मिली।",
                    "HING": "Band karne ke liye koi target window nahi mili.",
                    "EN": "I couldn't find that window to close.",
                }[lang_code]

            approval_gate.set_pending("close window/app", _do_close_win)
            return True, {
                "HI": "क्या मैं यह विंडो बंद कर दूँ? हाँ या नहीं बोलिए।",
                "HING": "Kya main yeh window band kar doon? Haan ya nahi boliye.",
                "EN": "Should I close that window? Say yes or no.",
            }[lang_code], "__APPROVAL__"
        closed, mode = _safe_close_window_or_tab(t, is_window_close=has_window_word)
        if closed:
            reply_key = "close_tab" if mode == "tab" else "close_win"
            return True, FAST_REPLIES[reply_key][lang_code], None
        no_target_reply = {
            "HI": "बंद करने के लिए कोई ब्राउज़र विंडो नहीं मिली।",
            "HING": "Band karne ke liye koi target window nahi mili.",
            "EN": "I couldn't find that window to close.",
        }[lang_code]
        return True, no_target_reply, last_context

    if has_any("back karo", "one step back", "ek step peeche", "ek step piche", "peeche jao", "piche jao", "wapas jao", "go back", "piche", "peeche", "wapas", "पीछे", "पीछे जाओ", "वापस", "वापस जाओ", "गो बैक", "बैक") or t == "back":
        pyautogui.hotkey("alt", "left")
        return True, FAST_REPLIES["back"][lang_code], last_context
    if has_any("forward", "aage jao", "next page", "आगे जाओ", "फॉरवर्ड"):
        pyautogui.hotkey("alt", "right")
        return True, FAST_REPLIES["forward"][lang_code], last_context
    if has_any("maximize", "maximize window", "maximize the tab", "bada karo", "full screen", "fullscreen", "मैक्सिमाइज़", "मैक्सिमाइज", "बड़ा करो", "फुल स्क्रीन"):
        if os.name == "nt":
            try:
                user32 = ctypes.windll.user32
                fg_hwnd = int(user32.GetForegroundWindow())
                fg_title = _get_window_title(fg_hwnd)
                if _is_protected_window(fg_title):
                    _focus_window_matching(["chrome", "edge", "brave", "firefox", "opera"])
                    fg_hwnd = int(user32.GetForegroundWindow())
                if fg_hwnd and not _is_protected_window(_get_window_title(fg_hwnd)):
                    user32.ShowWindow.argtypes = [ctypes.c_void_p, ctypes.c_int]
                    user32.ShowWindow(ctypes.c_void_p(fg_hwnd), 3)  # SW_MAXIMIZE
                    return True, FAST_REPLIES["maximize"][lang_code], last_context
            except Exception as err:
                print(f"[ERR] Maximize failed: {err}")
        pyautogui.hotkey("win", "up")
        return True, FAST_REPLIES["maximize"][lang_code], last_context
    if has_any("minimize", "chhota karo", "chota karo", "मिनिमाइज", "छोटा करो"):
        pyautogui.hotkey("win", "down")
        time.sleep(0.08)
        pyautogui.hotkey("win", "down")
        return True, FAST_REPLIES["minimize"][lang_code], last_context
    if has_any("switch window", "doosri window", "dusri window", "next app", "स्विच विंडो", "दूसरी विंडो"):
        pyautogui.hotkey("alt", "tab")
        return True, FAST_REPLIES["switch_win"][lang_code], None
    if has_any("refresh", "reload", "रिफ्रेश", "रीलोड"):
        pyautogui.press("f5")
        return True, FAST_REPLIES["refresh"][lang_code], last_context
    def _perform_scroll(direction_up: bool, amount: int = 650) -> None:
        if _is_protected_window(_get_foreground_title()):
            _focus_window_matching(["youtube", "chrome", "edge", "brave", "firefox", "opera"])
        # Ensure cursor rests over the center of the active screen so Windows routes wheel scroll correctly
        try:
            sw, sh = pyautogui.size()
            pyautogui.moveTo(sw // 2, sh // 2, duration=0.05)
        except Exception:
            pass
        pyautogui.scroll(amount if direction_up else -amount)

    # Instant keyboard hotkeys (enter / copy / paste)
    if t in ("enter", "press enter", "enter dabao", "enter karo", "एंटर", "एंटर दबाओ"):
        pyautogui.press("enter")
        return True, FAST_REPLIES["play_pause"][lang_code], last_context
    if t in ("copy", "copy karo", "copy that", "कॉपी", "कॉपी करो"):
        pyautogui.hotkey("ctrl", "c")
        return True, FAST_REPLIES["play_pause"][lang_code], last_context
    if t in ("paste", "paste karo", "paste that", "पेस्ट", "पेस्ट करो"):
        pyautogui.hotkey("ctrl", "v")
        return True, FAST_REPLIES["play_pause"][lang_code], last_context

    # Scroll ONLY when it is actually a scroll command (never swallow "niche ... use par click karo"!)
    if not has_click_or_type:
        if has_any("scroll up", "upar scroll", "upar jao", "ऊपर जाओ", "स्क्रॉल अप") or (len(words) <= 3 and has_any("upar", "ऊपर")):
            _perform_scroll(direction_up=True, amount=500)
            return True, FAST_REPLIES["scroll_up"][lang_code], last_context
        if has_any("scroll down", "scroll karo", "niche scroll", "neeche scroll", "neeche jao", "niche jao", "स्क्रॉल डाउन", "स्क्रॉल करो") or t == "scroll" or (len(words) <= 3 and has_any("niche", "neeche", "नीचे")):
            _perform_scroll(direction_up=False, amount=500)
            return True, FAST_REPLIES["scroll_down"][lang_code], last_context
        if has_any("scroll", "scrolling", "स्क्रॉल"):
            if has_any("call", "voice", "mic", "ring"):
                ask_msg = {
                    "HI": "माफ़ कीजिए, स्पष्ट नहीं सुनाई दिया। कृपया दोबारा बोलिए।",
                    "HING": "Sorry, clear nahi sunai diya. Kripya dobara boliye.",
                    "EN": "Sorry, I didn't catch that clearly. Could you please repeat?",
                }[lang_code]
                return True, ask_msg, last_context
            _perform_scroll(direction_up=False, amount=500)
            return True, FAST_REPLIES["scroll_down"][lang_code], last_context
    if has_any("volume up", "awaaz badhao", "awaz badhao", "आवाज बढ़ाओ", "आवाज़ बढ़ाओ", "वॉल्यूम अप"):
        pyautogui.press("volumeup", presses=3)
        return True, FAST_REPLIES["vol_up"][lang_code], last_context
    if has_any("volume down", "awaaz kam", "awaz kam", "आवाज कम", "आवाज़ कम", "वॉल्यूम डाउन"):
        pyautogui.press("volumedown", presses=3)
        return True, FAST_REPLIES["vol_down"][lang_code], last_context

    # 2. Search & YouTube Channel / Video shortcuts (skip if user asked to download/save/explain)
    if not has_any("download", "डाउनलोड"):
        yt_channel_or_vid = re.match(
            r"^(.+?)\s+(?:ka|ki|ke|का|की|के)\s+(?:channel|video|gaana|gana|song|चैनल|वीडियो|गाना)\s*(?:kholo|khol|open|open karo|search|search karo|dikhao|खोलो|ओपन|दिखाओ)?$",
            t,
        )
        if yt_channel_or_vid and yt_channel_or_vid.group(1):
            q = yt_channel_or_vid.group(1).strip()
            if q and not any(w in q for w in ("first", "pehla", "pahle", "second", "third", "ye ", "this ", "पहला", "पहले")):
                _focus_window_matching(["youtube", "chrome", "edge", "brave", "firefox", "opera"])
                _open_url(f"https://www.youtube.com/results?search_query={quote_plus(q)}")
                return True, {
                    "HI": f"यूट्यूब पर {q} सर्च कर रही हूँ।",
                    "HING": f"YouTube par {q} search kar rahi hoon.",
                    "EN": f"Searching YouTube for {q}.",
                }[lang_code], "youtube"

        yt_explicit = re.search(
            r"^(?:on\s+)?(?:youtube|यूट्यूब|युटुब)\s+(?:par|pe|पर|पे|mein|में)?\s*(?:search(?:\s+for)?|play|सर्च)\s+(.+?)(?:\s+(?:search\s+karo|search|सर्च\s+करो|सर्च|khojo|खोजो|dhundo|ढूंढो))?$",
            t,
        )
        if not yt_explicit:
            yt_explicit = re.search(r"^(?:search(?:\s+for)?|play|सर्च)\s+(.+?)\s+(?:on|in|par|pe|पर)\s+(?:youtube|यूट्यूब|युटुब)$", t)
        if yt_explicit and yt_explicit.group(1) and not has_any("kholo", "open", "खोलो", "ओपन"):
            q = re.sub(r"^(?:search(?:\s+for)?|play|सर्च|चलाओ)\s+", "", yt_explicit.group(1).strip()).strip()
            q = re.sub(r"\s+(?:karo|करो)$", "", q).strip()
            if q:
                _open_url(f"https://www.youtube.com/results?search_query={quote_plus(q)}")
                return True, {
                    "HI": f"यूट्यूब पर {q} सर्च कर रही हूँ।",
                    "HING": f"YouTube par {q} search kar rahi hoon.",
                    "EN": f"Searching YouTube for {q}.",
                }[lang_code], "youtube"

        gen_search = re.match(r"^(?:search(?:\s+for)?|google\s+search|सर्च(?:\s+करो)?|ढूंढो)\s+(.+)$", t)
        if not gen_search:
            gen_search = re.match(r"^(.+?)\s+(?:search\s+karo|search|सर्च\s+करो|सर्च)$", t)
        if gen_search and gen_search.group(1):
            q = gen_search.group(1).strip()
            if q:
                if last_context == "youtube" and not t.startswith("google search"):
                    _open_url(f"https://www.youtube.com/results?search_query={quote_plus(q)}")
                    return True, {
                        "HI": f"यूट्यूब पर {q} सर्च कर रही हूँ।",
                        "HING": f"YouTube par {q} search kar rahi hoon.",
                        "EN": f"Searching YouTube for {q}.",
                    }[lang_code], "youtube"
                _open_url(f"https://www.google.com/search?q={quote_plus(q)}")
                return True, {
                    "HI": f"{q} सर्च कर रही हूँ।",
                    "HING": f"{q} search kar rahi hoon.",
                    "EN": f"Searching for {q}.",
                }[lang_code], "google"

    # 3. Website / OS App launchers LAST — strictly require an explicit open verb!
    explicit_open = bool(
        re.search(
            r"\b(open|kholo|khol|launch|go to|per jao|par jao|pe jao|chalu|start)\b|खोलो|खोल|ओपन|ओन|चालू|पर जाओ|पे जाओ",
            t,
        )
    )
    ai_pulse_aliases = (
        "ai pulse",
        "a i pulse",
        "ipulse",
        "i pulse",
        "vi falls",
        "ai falls",
        "eye pulse",
        "aipulse",
        "एआई पल्स",
    )
    if explicit_open:
        if has_any("settings", "setting", "सेटिंग", "सेटिंग्स"):
            pyautogui.hotkey("win", "i")
            return True, FAST_REPLIES["settings"][lang_code], "settings"
        if has_any(*ai_pulse_aliases):
            # Focus existing AI Pulse browser window first (without unmaximizing)
            focused_ai = _focus_window_matching(["ai pulse"])
            if focused_ai:
                print(f"[FAST-PATH] Focused existing AI Pulse window: {focused_ai}")
                return True, FAST_REPLIES["aipulse"][lang_code], "aipulse"
            # If user explicitly asked for the "tab", let Gemini Vision click it in Chrome/Edge
            if has_any("tab", "टैब"):
                _focus_window_matching(["chrome", "edge", "brave", "firefox", "opera"])
                return False, "", "aipulse"
            # Otherwise bring browser forward and open https://aipulseweb.in
            _focus_window_matching(["chrome", "edge", "brave", "firefox", "opera"])
            _open_url("https://aipulseweb.in")
            return True, FAST_REPLIES["aipulse"][lang_code], "aipulse"
        # If user specifically says "... tab open karo" (e.g., "GitHub tab kholo"), let Gemini Vision click the tab!
        if has_any("tab", "टैब"):
            return False, "", last_context
        if has_any("youtube", "यूट्यूब", "युटुब"):
            _open_url("https://www.youtube.com")
            return True, FAST_REPLIES["yt"][lang_code], "youtube"
        if has_any("gemini", "जेमिनी"):
            if not _focus_window_matching(["gemini"]):
                _open_url("https://gemini.google.com")
            return True, {
                "HI": "जेमिनी खोल रही हूँ।",
                "HING": "Gemini khol rahi hoon.",
                "EN": "Opening Gemini.",
            }[lang_code], "gemini"
        if has_any("chrome", "क्रोम"):
            if req_browser == "chrome" or not _focus_window_matching(["chrome"]):
                _open_url("https://www.google.com")
            return True, {
                "HI": "क्रोम खोल रही हूँ।",
                "HING": "Chrome khol rahi hoon.",
                "EN": "Opening Chrome.",
            }[lang_code], "chrome"
        if has_any("edge", "एज") and req_browser == "edge":
            open_url_in_browser("https://www.google.com", requested_browser="edge", preferred_browser="edge")
            return True, {
                "HI": "माइक्रोसॉफ्ट एज खोल रही हूँ।",
                "HING": "Microsoft Edge khol rahi hoon.",
                "EN": "Opening Microsoft Edge.",
            }[lang_code], "edge"
        if has_any("notepad", "नोटपैड"):
            try:
                import subprocess
                subprocess.Popen(["notepad.exe"])
                return True, {
                    "HI": "नोटपैड खोल रही हूँ।",
                    "HING": "Notepad khol rahi hoon.",
                    "EN": "Opening Notepad.",
                }[lang_code], "notepad"
            except Exception as err:
                print(f"[ERR] Could not launch notepad: {err}")
        if has_any("google", "गूगल"):
            _open_url("https://www.google.com")
            return True, FAST_REPLIES["google"][lang_code], "google"
        if has_any("whatsapp", "व्हाट्सएप", "व्हाट्स ऐप"):
            _open_url("https://web.whatsapp.com")
            return True, FAST_REPLIES["whatsapp"][lang_code], "whatsapp"

    return False, "", last_context


class NaturalFemaleSpeaker:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._is_speaking = False
        self.last_finished_at = 0.0
        self._pyttsx_engine = None

    @property
    def is_speaking(self) -> bool:
        if pygame is not None:
            try:
                if pygame.mixer.music.get_busy():
                    return True
            except Exception:
                pass
        return self._is_speaking

    def stop(self) -> None:
        self._stop_event.set()
        self._is_speaking = False
        if pygame is not None:
            try:
                pygame.mixer.music.stop()
            except Exception:
                pass
        if self._pyttsx_engine is not None:
            try:
                self._pyttsx_engine.stop()
            except Exception:
                pass

    def speak_async(
        self,
        text: str,
        lang_code: str,
        is_cancelled: callable,
        on_start: callable | None = None,
        on_done: callable | None = None,
        gender: str = "female",
        base_rate_pct: int = 6,
    ) -> None:
        clean = clean_for_speech(text)
        if not clean or is_cancelled():
            return
        threading.Thread(
            target=self._speak_worker,
            args=(clean, lang_code, gender, base_rate_pct, is_cancelled, on_start, on_done),
            daemon=True,
        ).start()

    def _choose_prosody(self, text: str, base_rate_pct: int = 6) -> tuple[str, str]:
        low = text.lower()
        rate_num = max(-20, min(25, int(base_rate_pct)))
        pitch = "+1Hz"
        if any(k in low for k in ("haha", "arey wah", "enjoy", "mast", "awesome", "great", "amazing", "yay", "वाह", "मस्त")):
            rate_num = min(25, rate_num + 2)
            pitch = "+2Hz"
        elif any(k in low for k in ("sorry", "maaf", "sad", "stress", "scam", "warning", "careful", "danger", "माफ़", "दुखी", "सावधान")):
            rate_num = max(-20, rate_num - 4)
            pitch = "-2Hz"
        return f"{rate_num:+d}%", pitch

    def _voice_candidates(self, lang_code: str, text: str, gender: str = "female", base_rate_pct: int = 6) -> list[tuple[str, str, str]]:
        rate, pitch = self._choose_prosody(text, base_rate_pct)
        primary = resolve_neural_voice_name(lang_code, gender)
        fallback = "hi-IN-SwaraNeural" if primary != "hi-IN-SwaraNeural" else "en-IN-NeerjaNeural"
        return [(primary, rate, pitch), (fallback, rate, pitch)]

    def _speak_worker(self, clean_text: str, lang_code: str, gender: str, base_rate_pct: int, is_cancelled: callable, on_start: callable | None, on_done: callable | None) -> None:
        self._stop_event.clear()
        with self._lock:
            if is_cancelled() or self._stop_event.is_set():
                return
            self._is_speaking = True
            if on_start:
                on_start()
            spoken_ok = False
            try:
                if edge_tts is not None and pygame is not None:
                    for voice_name, rate, pitch in self._voice_candidates(lang_code, clean_text, gender, base_rate_pct):
                        if is_cancelled() or self._stop_event.is_set():
                            spoken_ok = True
                            break
                        if self._try_edge_tts(clean_text, voice_name, rate, pitch, is_cancelled):
                            spoken_ok = True
                            break
                    if not spoken_ok:
                        print("[ERR] All edge-tts voices failed after retry; falling back to pyttsx3.")
                else:
                    print("[ERR] edge-tts or pygame unavailable; using pyttsx3.")
                if not spoken_ok and not is_cancelled() and not self._stop_event.is_set():
                    self._speak_pyttsx3(clean_text)
            finally:
                self._is_speaking = False
                self.last_finished_at = time.monotonic()
                if on_done and not is_cancelled():
                    on_done()

    def _try_edge_tts(self, text: str, voice: str, rate: str, pitch: str, is_cancelled: callable) -> bool:
        # Voice-specific pronunciation fix (keeps Dashboard / History text untouched as "Karan")
        spoken_text = text
        if voice.lower().startswith("hi-in"):
            spoken_text = re.sub(r"\bkaran\b", "करण", spoken_text, flags=re.IGNORECASE)

        for attempt in (1, 2):
            tmp_path = None
            try:
                fd, tmp_path = tempfile.mkstemp(suffix=".mp3", prefix="aipulse_tts_")
                os.close(fd)

                async def _synth() -> None:
                    comm = edge_tts.Communicate(text=spoken_text, voice=voice, rate=rate, pitch=pitch)
                    await asyncio.wait_for(comm.save(tmp_path), timeout=14.0)

                asyncio.run(_synth())
                if is_cancelled() or self._stop_event.is_set():
                    return True
                pygame.mixer.music.load(tmp_path)
                pygame.mixer.music.play()
                while pygame.mixer.music.get_busy():
                    if is_cancelled() or self._stop_event.is_set():
                        pygame.mixer.music.stop()
                        break
                    time.sleep(0.03)
                try:
                    pygame.mixer.music.unload()
                except Exception:
                    pass
                return True
            except Exception as err:
                print(f"[ERR] edge-tts ({voice}) attempt {attempt}/2 failed: {err}")
                if attempt == 1 and not is_cancelled() and not self._stop_event.is_set():
                    time.sleep(0.4)
                    continue
                return False
            finally:
                if tmp_path and os.path.exists(tmp_path):
                    try:
                        os.remove(tmp_path)
                    except Exception:
                        pass
        return False

    def _speak_pyttsx3(self, text: str) -> None:
        if pyttsx3 is None:
            return
        try:
            if self._pyttsx_engine is None:
                engine = pyttsx3.init()
                for v in engine.getProperty("voices") or []:
                    if any(k in (getattr(v, "name", "") or "").lower() for k in ("zira", "heera", "swara", "neerja", "female", "hazel")):
                        engine.setProperty("voice", v.id)
                        break
                engine.setProperty("rate", 182)
                self._pyttsx_engine = engine
            self._pyttsx_engine.say(text)
            self._pyttsx_engine.runAndWait()
        except Exception as err:
            print(f"[ERR] pyttsx3 failed: {err}")


def compute_pcm_rms(raw_bytes: bytes, sample_width: int, sample_rate: int = 16000) -> float:
    """
    Compute speech-band RMS energy (300Hz-3400Hz band-pass IIR filter, zero deps)
    so low bass/music beats and high-frequency hiss do NOT falsely trigger the mic.
    """
    if not raw_bytes or sample_width != 2:
        return 999.0 if raw_bytes else 0.0
    samples = array.array("h")
    usable = len(raw_bytes) - (len(raw_bytes) % 2)
    samples.frombytes(raw_bytes[:usable])
    if not samples:
        return 0.0

    sr_f = float(max(8000, sample_rate))
    # We iterate with step=2, so effective sample interval is 2 / sample_rate
    dt = 2.0 / sr_f
    # 1-pole high-pass @ 300Hz
    rc_hp = 1.0 / (2.0 * math.pi * 300.0)
    alpha_hp = rc_hp / (rc_hp + dt)
    # 1-pole low-pass @ 3400Hz
    rc_lp = 1.0 / (2.0 * math.pi * 3400.0)
    alpha_lp = dt / (rc_lp + dt)

    prev_x = 0.0
    hp_y = 0.0
    lp_y = 0.0
    total = 0.0
    # Step by 2 for ultra-low CPU overhead while keeping accurate band energy
    count = 0
    for i in range(0, len(samples), 2):
        x = float(samples[i])
        hp_y = alpha_hp * (hp_y + x - prev_x)
        prev_x = x
        lp_y = lp_y + alpha_lp * (hp_y - lp_y)
        total += lp_y * lp_y
        count += 1
    return math.sqrt(total / float(max(1, count)))


class ConversationalDesktopAgent:
    def __init__(self, on_state: callable, on_toast: callable | None = None) -> None:
        self.on_state = on_state
        self.on_toast = on_toast
        self.speaker = NaturalFemaleSpeaker()
        self.recognizer = sr.Recognizer()
        # Responsive far-field threshold + zero-lag ~0.38s endpointing
        self.recognizer.dynamic_energy_threshold = True
        self.recognizer.energy_threshold = MIC_ENERGY_TARGET
        self.recognizer.pause_threshold = 0.38
        self.recognizer.non_speaking_duration = 0.2

        self.config = load_pulse_config()
        self.output_lang = str(self.config.get("output_lang", "HING"))
        self.voice_gender = str(self.config.get("voice_gender", "female"))
        self.speech_rate = int(self.config.get("speech_rate", 6))
        # Always start unmuted unless the user explicitly clicks Mute during the session
        self.voice_enabled = True
        self.continuous_listening = bool(self.config.get("continuous_listening", True))
        self.wake_word_enabled = bool(self.config.get("wake_word_enabled", False))
        self.on_history_updated: callable | None = None
        self.enabled = False
        self.user_email = USER_EMAIL
        self.access_token = ""
        self.ultra_verified = True
        self.last_sub_message = ""
        self.last_context: str | None = None
        self.active_model = GEMINI_MODEL
        self.active_key_idx = 0
        self._clients: list[genai.Client] = [genai.Client(api_key=k) for k in API_KEYS]
        self._cooldown_until: dict[tuple[int, str], float] = {}
        self.learning_memory: dict[str, list[str]] = load_learning_memory()
        self.trained_rules: list[dict[str, Any]] = load_trained_rules()
        self.preferred_browser = str(self.config.get("preferred_browser", "chrome"))
        self.system_audio_on_demand = bool(self.config.get("system_audio_on_demand", True))
        self.approval_gate_enabled = bool(self.config.get("approval_gate_enabled", True))
        self.approval_gate = ApprovalGate()
        self.action_memory = ActionMemory(maxlen=8)
        self.capture_engine: ContinuousCaptureEngine | None = None
        self.overlay: ClickThroughOverlay | None = None
        self.kill_switch: EmergencyKillSwitch | None = None

        self._turn_lock = threading.Lock()
        self.turn_id = 0
        self._stop_loop = threading.Event()
        self._chat_history: list[tuple[str, str]] = []
        if AI_PROXY_URL:
            mode_msg = f"proxy={AI_PROXY_URL}"
        elif self._clients:
            mode_msg = f"{len(self._clients)} optional BYOK key(s), primary={self.active_model}"
        else:
            mode_msg = "No-API fast-path mode (add AI_PROXY_URL or optional GEMINI_API_KEY for AI chat/Vision)"
        print(f"[AI] Ready ({mode_msg})")
        print(f"[LEARN] Loaded {len(self.learning_memory['style_rules'])} style rules & {len(self.learning_memory['corrections'])} corrections.")
        self._print_mic_devices()

    def reload_learning_memory(self) -> dict[str, list[str]]:
        self.learning_memory = load_learning_memory()
        return self.learning_memory

    def _select_mic_index(self) -> tuple[int | None, str]:
        try:
            names = sr.Microphone.list_microphone_names()
        except Exception as err:
            print(f"[ERR] Could not list microphones: {err}")
            return None, "default"

        if not names:
            return None, "default"

        if MIC_INDEX is not None and 0 <= MIC_INDEX < len(names):
            return MIC_INDEX, names[MIC_INDEX]

        # Strictly skip Stereo Mix / loopback / virtual devices and prefer physical Microphone Array
        loopback_tokens = ("stereo mix", "loopback", "what u hear", "wave out", "cable output", "virtual")
        for idx, name in enumerate(names):
            low = name.lower()
            if "microphone array" in low and "mapper" not in low and not any(b in low for b in loopback_tokens):
                return idx, name
        for idx, name in enumerate(names):
            low = name.lower()
            if ("microphone" in low or "mic " in low or "headset" in low) and "mapper" not in low and "output" not in low and not any(b in low for b in loopback_tokens):
                return idx, name
        return None, names[0]

    def _print_mic_devices(self) -> None:
        try:
            names = sr.Microphone.list_microphone_names()
            print(f"[MIC] Available microphones ({len(names)}):")
            for idx, name in enumerate(names):
                print(f"  [{idx}] {name}")
            chosen_idx, chosen_name = self._select_mic_index()
            label = f"[{chosen_idx}] {chosen_name}" if chosen_idx is not None else chosen_name
            print(f"[MIC] Selected: {label} (override with MIC_INDEX= in .env)")
        except Exception as err:
            print(f"[ERR] Microphone enumeration failed: {err}")

    def _next_turn(self) -> int:
        with self._turn_lock:
            self.turn_id += 1
            return self.turn_id

    def _is_turn_cancelled(self, my_turn: int) -> bool:
        return (not self.enabled) or (self.turn_id != my_turn)

    def set_output_lang(self, lang_code: str) -> None:
        if lang_code in LANG_CODES:
            self.output_lang = lang_code
            self.config["output_lang"] = lang_code
            save_pulse_config(self.config)
            stt_primary = "hi-IN" if lang_code == "HI" else "en-IN"
            tts_voice = resolve_neural_voice_name(lang_code, self.voice_gender)
            print(f"[LANG] Synced STT + AI + TTS -> {lang_code} (stt={stt_primary}, tts={tts_voice})")

    def toggle_enabled(self) -> bool:
        if self.enabled:
            self.disable()
        else:
            self.enable()
        return self.enabled

    def toggle_voice(self) -> bool:
        self.voice_enabled = not self.voice_enabled
        if not self.voice_enabled:
            self.speaker.stop()
        print(f"[TTS] Voice output {'ON' if self.voice_enabled else 'OFF (Silent Toast Mode)'}")
        return self.voice_enabled

    def check_subscription(self) -> bool:
        ok, msg = verify_ultra_pro_subscription(self.user_email, self.access_token)
        self.ultra_verified = ok
        self.last_sub_message = "" if ok else msg
        if not ok:
            print(f"[SUB] Blocked PC control: {msg}")
        return ok

    def _has_perm(self, name: str) -> bool:
        perms = self.config.get("permissions")
        if not isinstance(perms, dict):
            return True
        return bool(perms.get(name, True))

    def enable(self) -> None:
        if not self._has_perm("microphone"):
            msg = "Microphone permission is turned off. Enable it in AI Pulse -> Account Settings -> Voice Assistant."
            print(f"[PERMS] Blocked mic: {msg}")
            if self.on_toast:
                self.on_toast(msg)
            self.on_state("error")
            return
        if not self.check_subscription():
            if self.on_toast and self.last_sub_message:
                self.on_toast(self.last_sub_message)
            self.on_state("error")
            return
        if self.enabled:
            return
        self.enabled = True
        self._stop_loop.clear()
        self.on_state("listen")
        threading.Thread(target=self._continuous_listen_loop, daemon=True).start()
        print("[MIC] Continuous listening ON (far-field + barge-in active).")

    def disable(self) -> None:
        self.enabled = False
        self._stop_loop.set()
        self._next_turn()
        self.speaker.stop()
        self.on_state("off")
        print("[MIC] Listening OFF.")

    def shutdown(self) -> None:
        self.disable()

    def _continuous_listen_loop(self) -> None:
        try:
            chosen_idx, chosen_name = self._select_mic_index()
            print(f"[MIC] Opening [{chosen_idx}] {chosen_name}...")
            with sr.Microphone(device_index=chosen_idx) as source:
                print("[MIC] Calibrating ambient noise (0.6s)...")
                self.recognizer.adjust_for_ambient_noise(source, duration=0.6)
                # Keep sensitive responsive band (150-450) anchored near configured MIC_ENERGY_THRESHOLD
                clamped = max(150.0, min(450.0, float(self.recognizer.energy_threshold)))
                self.recognizer.energy_threshold = clamped
                self.recognizer.dynamic_energy_threshold = False
                print(f"[MIC] Ready! energy_threshold={clamped:.0f} (pause=0.5s, pre-roll=0.25s). Waiting for speech...")
                while self.enabled and not self._stop_loop.is_set():
                    if not self.speaker.is_speaking:
                        self.on_state("listen")
                    try:
                        audio = self.recognizer.listen(source, timeout=5, phrase_time_limit=12)
                    except sr.WaitTimeoutError:
                        continue
                    except Exception as mic_err:
                        print(f"[ERR] Mic listen error: {mic_err}")
                        self.on_state("error")
                        time.sleep(0.5)
                        continue

                    if not self.enabled or self._stop_loop.is_set():
                        break

                    raw_bytes = audio.get_raw_data()
                    bytes_per_sec = float(audio.sample_rate * audio.sample_width) or 32000.0
                    duration_s = len(raw_bytes) / bytes_per_sec
                    rms = compute_pcm_rms(raw_bytes, audio.sample_width, audio.sample_rate)
                    if duration_s < MIN_AUDIO_SECONDS or rms < MIN_RMS_ENERGY:
                        print(f"[MIC] Ignored noise/short blip ({duration_s:.2f}s, band_rms={rms:.0f}, {len(raw_bytes)} bytes)")
                        continue

                    # Suppress self-TTS echo & speaker audio during playback + 0.35s tail unless strong barge-in
                    in_echo_window = self.speaker.is_speaking or (time.monotonic() - self.speaker.last_finished_at < 0.35)
                    if in_echo_window:
                        barge_threshold = max(680.0, float(self.recognizer.energy_threshold) * 2.1)
                        if rms < barge_threshold:
                            print(f"[MIC] Suppressed self-TTS/echo audio (band_rms={rms:.0f} < {barge_threshold:.0f})")
                            continue
                        print(f"[BARGE-IN] Strong user speech detected (band_rms={rms:.0f}) — stopping TTS.")
                        self.speaker.stop()

                    print(f"[MIC] Captured {duration_s:.2f}s audio (rms={rms:.0f}, {len(raw_bytes)} bytes)")
                    if self.on_toast and not self.voice_enabled:
                        self.on_toast("Heard you — processing...")

                    my_turn = self._next_turn()
                    threading.Thread(target=self._handle_audio_turn, args=(audio, my_turn), daemon=True).start()
        except Exception as outer_err:
            print(f"[ERR] Could not open microphone: {outer_err}")
            self.enabled = False
            self.on_state("error")

    def _recognize_any_language(self, audio: sr.AudioData) -> str | None:
        # Respect the live selected language strictly:
        # HI -> hi-IN first (fallback en-IN); HING / EN -> en-IN first (fallback hi-IN).
        order = ("hi-IN", "en-IN") if self.output_lang == "HI" else ("en-IN", "hi-IN")
        for lang_try in order:
            try:
                text = self.recognizer.recognize_google(audio, language=lang_try).strip()
                if text:
                    print(f"[STT] ({lang_try}) Heard: {text}")
                    return normalize_misheard_command(text)
            except sr.UnknownValueError:
                print(f"[STT] ({lang_try}) No understandable words.")
                continue
            except Exception as err:
                print(f"[ERR] STT ({lang_try}) failed: {err}")
                return None
        return None

    def apply_config(self, cfg: dict[str, Any]) -> None:
        self.config = cfg
        self.output_lang = str(cfg.get("output_lang", self.output_lang))
        self.voice_gender = str(cfg.get("voice_gender", self.voice_gender))
        self.speech_rate = int(cfg.get("speech_rate", self.speech_rate))
        self.continuous_listening = bool(cfg.get("continuous_listening", True))
        self.wake_word_enabled = bool(cfg.get("wake_word_enabled", False))
        self.preferred_browser = str(cfg.get("preferred_browser", self.preferred_browser))
        self.system_audio_on_demand = bool(cfg.get("system_audio_on_demand", self.system_audio_on_demand))
        self.approval_gate_enabled = bool(cfg.get("approval_gate_enabled", self.approval_gate_enabled))

    def _log_history(self, role: str, text: str) -> None:
        append_pulse_history(role, text, self.output_lang)
        if self.on_history_updated:
            self.on_history_updated()

    def _handle_audio_turn(self, audio: sr.AudioData, my_turn: int) -> None:
        if self._is_turn_cancelled(my_turn):
            return
        self.on_state("think")
        transcript = self._recognize_any_language(audio)
        if self._is_turn_cancelled(my_turn):
            return
        if not transcript:
            if not self.speaker.is_speaking:
                self.on_state("listen")
            return

        # Optional Wake-Word activation ("Pulse")
        if self.wake_word_enabled:
            wake_match = re.search(r"\b(pulse|pals|puls|peoples|polls)\b|पल्स", transcript, re.IGNORECASE)
            if not wake_match:
                print(f"[WAKE] Ignored (no 'Pulse' wake word): {transcript}")
                self.on_state("listen")
                return
            stripped = re.sub(r"\b(hey|hi|ok|okay)?\s*(pulse|pals|puls|peoples|polls)\b|पल्स", "", transcript, count=1, flags=re.IGNORECASE).strip(" ,.!?")
            if not stripped:
                self._speak_for_turn("Ji, boliye!" if self.output_lang != "EN" else "Yes, I'm listening!", self.output_lang, my_turn)
                return
            transcript = stripped

        self._log_history("user", transcript)
        lang_code = self.output_lang

        # Spoken Voice Training commands ("Pulse, seekho..." / "yaad rakhna..." / "train: jab main X boloon to Y karna")
        if is_spoken_training_command(transcript):
            rule = parse_spoken_training_rule(transcript, lang_code)
            self.trained_rules = [rule, *load_trained_rules()]
            save_trained_rules(self.trained_rules)
            saved_msg = {
                "HI": f"सीख लिया! जब आप '{rule['trigger']}' बोलेंगे, तो मैं याद रखूँगी।",
                "HING": f"Seekh liya! Jab aap '{rule['trigger']}' bolenge, toh main '{rule['action_or_response']}' follow karungi.",
                "EN": f"Learned! When you say '{rule['trigger']}', I will follow '{rule['action_or_response']}'.",
            }[lang_code]
            print(f"[TRAIN] Saved spoken rule: {rule['trigger']!r} -> {rule['action_or_response']!r}")
            self._speak_for_turn(saved_msg, lang_code, my_turn)
            return

        # Fast-path match against active local + global trained rules
        matched_rule = match_trained_rule(transcript, self.trained_rules)
        if matched_rule:
            resp = str(matched_rule.get("action_or_response", "")).strip()
            if resp:
                print(f"[TRAIN] Matched learned rule: {matched_rule['trigger']!r} -> {resp!r}")
                self._speak_for_turn(resp, lang_code, my_turn)
                return

        # Check Safety Approval Gate FIRST (Yes/Haan/Approve vs No/Nahi/Cancel)
        appr_status, appr_result = self.approval_gate.check_response(transcript)
        if appr_status == "approved":
            if appr_result == "__SELF_OFF__":
                self.last_context = None
                off_msg = FAST_REPLIES["self_off"][lang_code]
                if self.voice_enabled:
                    self.speaker.speak_async(off_msg, lang_code, is_cancelled=lambda: False, on_done=lambda: self.disable())
                else:
                    if self.on_toast:
                        self.on_toast(off_msg)
                    self.disable()
                return
            self.on_state("act")
            self._speak_for_turn(appr_result or FAST_REPLIES["play_pause"][lang_code], lang_code, my_turn)
            return
        if appr_status == "cancelled":
            cancel_msg = {"HI": "ठीक है, रद्द कर दिया।", "HING": "Okay, cancel kar diya.", "EN": "Okay, cancelled."}[lang_code]
            self._speak_for_turn(cancel_msg, lang_code, my_turn)
            return
        if appr_status == "unrelated":
            self.approval_gate.clear()

        # 0. Zero-Vision-delay instant keyboard shortcuts inside browsers / YouTube / Windows
        sc_handled, sc_reply = try_instant_shortcut(
            transcript,
            lang_code,
            _get_foreground_title(),
            _focus_window_matching,
            _is_protected_window,
        )
        if sc_handled:
            self.on_state("act")
            self._speak_for_turn(sc_reply, lang_code, my_turn)
            return

        handled, fast_reply, next_ctx = run_fast_path_command(
            transcript,
            lang_code,
            self.last_context,
            preferred_browser=self.preferred_browser,
            approval_gate=self.approval_gate if self.approval_gate_enabled else None,
        )
        if handled:
            if next_ctx == "__APPROVAL__":
                if self.on_toast:
                    self.on_toast(fast_reply)
                self._speak_for_turn(fast_reply, lang_code, my_turn)
                return
            if next_ctx == "__SELF_OFF__":
                print(f"[FAST-PATH] Self-off requested: {transcript}")
                self.last_context = None
                if self.voice_enabled:
                    self.speaker.speak_async(
                        fast_reply,
                        lang_code,
                        is_cancelled=lambda: False,
                        on_done=lambda: self.disable(),
                    )
                else:
                    if self.on_toast:
                        self.on_toast(fast_reply)
                    self.disable()
                return
            self.last_context = next_ctx
            print(f"[FAST-PATH] Executed (ctx={self.last_context}): {transcript}")
            self.on_state("act")
            self._speak_for_turn(fast_reply, lang_code, my_turn)
            return

        try:
            if needs_screen_vision(transcript):
                print("[AI] Routing to Gemini Vision (screen task)...")
                self._execute_vision_turn(transcript, lang_code, my_turn)
            else:
                print("[AI] Routing to Gemini Flash Chat (no screenshot)...")
                self._execute_chat_turn(transcript, lang_code, my_turn)
        except pyautogui.FailSafeException:
            print("[ERR] FAILSAFE abort triggered (top-left corner).")
            self.on_state("error")
        except Exception as exc:
            if not self._is_turn_cancelled(my_turn):
                err_msg = str(exc)
                print(f"[ERR] {type(exc).__name__}: {err_msg}")
                if "URLERROR" in type(exc).__name__.upper() or "NETWORK" in err_msg.upper() or "CONNECT" in err_msg.upper():
                    net_reply = {
                        "HI": "नेटवर्क कनेक्शन में दिक्कत आ रही है। कृपया दोबारा कोशिश करें।",
                        "HING": "Network connection mein dikkat aa rahi hai. Kripya dobara try karein.",
                        "EN": "Sorry, I couldn't connect right now. Please try again.",
                    }[lang_code]
                    self._speak_for_turn(net_reply, lang_code, my_turn)
                elif ("503" in err_msg or "UNAVAILABLE" in err_msg.upper() or "COOLDOWN" in err_msg.upper()) and self.on_toast:
                    self.on_toast("AI servers are busy right now — please try again in a moment.")
                self.on_state("error")

    def _speak_for_turn(self, text: str, lang_code: str, my_turn: int) -> None:
        if self._is_turn_cancelled(my_turn):
            return
        clean = clean_for_speech(text)
        if not clean:
            return
        self._log_history("assistant", clean)
        if not self.voice_enabled:
            # Silent Mode: show floating toast popup next to sidebar instead of speaking
            if self.on_toast:
                self.on_toast(clean)
            if not self.continuous_listening:
                self.disable()
            else:
                self.on_state("listen")
            return
        self.speaker.speak_async(
            clean,
            lang_code,
            is_cancelled=lambda: self._is_turn_cancelled(my_turn),
            on_start=lambda: self.on_state("speak") if not self._is_turn_cancelled(my_turn) else None,
            on_done=lambda: self.disable() if (not self.continuous_listening and not self._is_turn_cancelled(my_turn)) else (self.on_state("listen") if not self._is_turn_cancelled(my_turn) else None),
            gender=self.voice_gender,
            base_rate_pct=self.speech_rate,
        )

    def _no_ai_backend_reply(self, lang_code: str) -> str:
        return {
            "HI": "इस स्मार्ट काम के लिए AI Proxy या अपनी optional Gemini API key जोड़िए। बाकी सारे फास्ट-पाथ कमांड बिना key के चलते हैं!",
            "HING": "Is smart task ke liye AI_PROXY_URL ya optional Gemini API key add karo — baaki sab fast-path commands bina key ke chalte hain!",
            "EN": "For AI chat or screen Vision, connect AI_PROXY_URL or an optional Gemini API key. All fast-path PC commands work free without a key!",
        }[lang_code]

    def _call_proxy(self, contents: Any, system_instruction: str, json_mode: bool, model: str) -> str:
        """Optional backend proxy route (e.g., Cloudflare Worker / Supabase Edge Function)."""
        payload: dict[str, Any] = {
            "model": model,
            "system_instruction": system_instruction,
            "json_mode": json_mode,
        }
        if isinstance(contents, str):
            payload["prompt"] = contents
        elif isinstance(contents, list):
            parts_out: list[dict[str, Any]] = []
            for item in contents:
                if isinstance(item, str):
                    parts_out.append({"type": "text", "text": item})
                elif hasattr(item, "inline_data") and item.inline_data is not None:
                    b64 = base64.b64encode(item.inline_data.data or b"").decode("ascii")
                    parts_out.append({"type": "image", "mime_type": item.inline_data.mime_type, "data": b64})
            payload["parts"] = parts_out

        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Origin": "https://aipulseweb.in",
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/131.0.0.0 Safari/537.36"
            ),
        }
        if self.access_token:
            headers["Authorization"] = f"Bearer {self.access_token}"

        req = urllib.request.Request(
            AI_PROXY_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            return str(body.get("text") or body.get("reply") or "").strip()
        except urllib.error.HTTPError as err:
            err_body = ""
            try:
                err_body = err.read().decode("utf-8", errors="replace").strip()
            except Exception:
                pass
            print(f"[ERR] Proxy HTTP {err.code} ({AI_PROXY_URL}): {err_body[:400]}")
            raise

    def _call_gemini(self, contents: Any, system_instruction: str, json_mode: bool, my_turn: int) -> str:
        # Optional public backend proxy route (falls back to direct key if configured & proxy denies 401/403)
        if AI_PROXY_URL:
            try:
                return self._call_proxy(contents, system_instruction, json_mode, self.active_model)
            except urllib.error.HTTPError as proxy_err:
                if proxy_err.code in (401, 403) and self._clients:
                    print(f"[AI] Proxy returned {proxy_err.code}; falling back to local GEMINI_API_KEY.")
                else:
                    raise
        if not self._clients:
            raise RuntimeError("NO_AI_BACKEND")

        now = time.monotonic()
        last_err: Exception | None = None
        num_keys = len(self._clients)
        # Rotate keys starting from sticky active_key_idx
        key_order = [(self.active_key_idx + offset) % num_keys for offset in range(num_keys)]

        for k_idx in key_order:
            client = self._clients[k_idx]
            # Try sticky active_model first, then remaining fallbacks (skipping models in cooldown)
            model_order = _dedupe_models([self.active_model, *MODEL_FALLBACKS])
            for candidate in model_order:
                if self._is_turn_cancelled(my_turn):
                    return ""
                cooldown_exp = self._cooldown_until.get((k_idx, candidate), 0.0)
                if cooldown_exp > now:
                    continue

                try:
                    cfg_kwargs: dict[str, Any] = {
                        "system_instruction": system_instruction,
                        "temperature": 0.35 if not json_mode else 0.15,
                    }
                    if json_mode:
                        cfg_kwargs["response_mime_type"] = "application/json"

                    response = client.models.generate_content(
                        model=candidate,
                        contents=contents,
                        config=types.GenerateContentConfig(**cfg_kwargs),
                    )
                    if k_idx != self.active_key_idx or candidate != self.active_model:
                        print(f"[AI] Sticky switch -> key#{k_idx + 1}, model={candidate}")
                        self.active_key_idx = k_idx
                        self.active_model = candidate
                    return (response.text or "").strip()
                except Exception as api_err:
                    last_err = api_err
                    err_str = str(api_err)
                    upper = err_str.upper()
                    print(f"[ERR] Gemini (key#{k_idx + 1}, {candidate}): {err_str}")
                    if "429" in upper or "RESOURCE_EXHAUSTED" in upper:
                        self._cooldown_until[(k_idx, candidate)] = time.monotonic() + COOLDOWN_429_SEC
                        print(f"[AI] Cooldown 60m -> key#{k_idx + 1}, {candidate}")
                        continue
                    if "503" in upper or "UNAVAILABLE" in upper or "OVERLOADED" in upper or "500" in upper or "INTERNAL" in upper:
                        self._cooldown_until[(k_idx, candidate)] = time.monotonic() + COOLDOWN_503_SEC
                        print(f"[AI] Cooldown 3m -> key#{k_idx + 1}, {candidate}")
                        continue
                    if "404" in upper or "NOT_FOUND" in upper:
                        self._cooldown_until[(k_idx, candidate)] = time.monotonic() + COOLDOWN_404_SEC
                        continue
                    if "400" in upper or "INVALID_ARGUMENT" in upper:
                        self._cooldown_until[(k_idx, candidate)] = time.monotonic() + COOLDOWN_503_SEC
                        print(f"[AI] Cooldown 3m (400) -> key#{k_idx + 1}, {candidate}")
                        continue
                    raise

        # If every combo was cooling down, surface a clear error
        raise RuntimeError(f"All Gemini keys/models exhausted or on cooldown. Last error: {last_err}")

    def _execute_chat_turn(self, transcript: str, lang_code: str, my_turn: int) -> None:
        if not AI_PROXY_URL and not self._clients:
            msg = self._no_ai_backend_reply(lang_code)
            if self.on_toast:
                self.on_toast(msg)
            self._speak_for_turn(msg, lang_code, my_turn)
            return
        recent = self._chat_history[-6:]
        history_block = "\n".join(f"{r}: {m}" for r, m in recent)
        prompt = f"{history_block}\nUser: {transcript}" if history_block else f"User: {transcript}"
        combined_mem = dict(self.learning_memory)
        extra_rules = format_rules_for_prompt(self.trained_rules)
        if extra_rules:
            combined_mem["style_rules"] = [*combined_mem.get("style_rules", []), extra_rules]
        reply = self._call_gemini(prompt, build_chat_system_prompt(lang_code, combined_mem), False, my_turn)
        if self._is_turn_cancelled(my_turn) or not reply:
            return
        print(f"[AI] ({lang_code}) {reply}")
        self._chat_history = [*self._chat_history, ("User", transcript), ("Assistant", reply)][-8:]
        self._speak_for_turn(reply, lang_code, my_turn)

    def _execute_vision_turn(self, transcript: str, lang_code: str, my_turn: int) -> None:
        if not self._has_perm("screen_vision"):
            msg = {
                "HI": "स्क्रीन विज़न अनुमति बंद है। कृपया सेटिंग्स में जाकर इसे चालू करें।",
                "HING": "Screen Vision permission off hai. Kripya Settings mein jaakar enable karein.",
                "EN": "Screen Vision permission is turned off. Please enable it in Voice Assistant settings.",
            }[lang_code]
            self._speak_for_turn(msg, lang_code, my_turn)
            return
        if not self._has_perm("mouse_keyboard"):
            msg = {
                "HI": "माउस और कीबोर्ड अनुमति बंद है। कृपया सेटिंग्स में जाकर इसे चालू करें।",
                "HING": "Mouse & Keyboard permission off hai. Kripya Settings mein jaakar enable karein.",
                "EN": "Mouse & Keyboard permission is turned off. Please enable it in Voice Assistant settings.",
            }[lang_code]
            self._speak_for_turn(msg, lang_code, my_turn)
            return
        if not AI_PROXY_URL and not self._clients:
            msg = self._no_ai_backend_reply(lang_code)
            if self.on_toast:
                self.on_toast(msg)
            self._speak_for_turn(msg, lang_code, my_turn)
            return

        # Push any visible PowerShell / console / Dashboard window behind Chrome so it never blocks clicks!
        hidden_cnt = hide_occluding_windows()
        if hidden_cnt:
            print(f"[VISION] Minimized {hidden_cnt} occluding console/dashboard window(s).")

        # Bring browser / active target window to the front before capturing
        low_t = transcript.lower()
        wants_media_or_tab = any(
            k in low_t
            for k in ("youtube", "song", "gaana", "gana", "music", "video", "bajao", "tab", "first", "pehla", "pahle", "link")
        )
        if wants_media_or_tab or _is_protected_window(_get_foreground_title()):
            focused = _focus_window_matching(["chrome", "edge", "brave", "firefox", "opera", "youtube"])
            if focused:
                print(f"[VISION] Focused target window before capture: {focused}")
        time.sleep(0.12)

        active_title = _get_foreground_title()
        self.on_state("act")
        if self.capture_engine is not None:
            self.capture_engine.boost()
        learning_block = "\n".join(filter(None, [
            format_learning_rules_block(self.learning_memory),
            format_rules_for_prompt(self.trained_rules),
        ]))
        try:
            ok, speak, raw_resp = run_vision_action_loop(
                command=transcript,
                lang_code=lang_code,
                active_title=active_title,
                call_gemini_fn=lambda contents, sys_inst, jm: self._call_gemini(contents, sys_inst, jm, my_turn),
                learning_block=learning_block,
                capture_engine=self.capture_engine,
                overlay=self.overlay,
                kill_switch=self.kill_switch,
                memory=self.action_memory,
            )
        finally:
            if self.capture_engine is not None:
                self.capture_engine.relax()
        if self._is_turn_cancelled(my_turn):
            return
        if not ok:
            print(f"[EXEC-FAIL] Could not execute action. Raw response: {raw_resp!r}")
            fail_msg = {
                "HI": "माफ़ कीजिए, यह एक्शन पूरा नहीं हो पाया। कृपया दोबारा बोलिए।",
                "HING": "Sorry, yeh action execute nahi ho paya. Kripya dobara boliye.",
                "EN": "Sorry, I couldn't execute that action. Please try again.",
            }[lang_code]
            if self.on_toast:
                self.on_toast(fail_msg)
            self._speak_for_turn(fail_msg, lang_code, my_turn)
            self.on_state("error")
            return
        if speak:
            self._speak_for_turn(speak, lang_code, my_turn)

    def _perform_action(self, action_obj: dict[str, Any], sent_w: int, sent_h: int, screen_w: int, screen_h: int) -> str:
        scale_x = float(screen_w) / float(max(1, sent_w))
        scale_y = float(screen_h) / float(max(1, sent_h))
        action = str(action_obj.get("action", "")).lower().strip()
        if action == "click":
            x = clamp_coord(float(action_obj.get("x", 0)) * scale_x, screen_w, is_y=False)
            y = clamp_coord(float(action_obj.get("y", 0)) * scale_y, screen_h, is_y=True)
            pyautogui.moveTo(x, y, duration=0.16)
            pyautogui.click(x, y)
            return f"click({x}, {y})"
        if action == "double_click":
            x = clamp_coord(float(action_obj.get("x", 0)) * scale_x, screen_w, is_y=False)
            y = clamp_coord(float(action_obj.get("y", 0)) * scale_y, screen_h, is_y=True)
            pyautogui.moveTo(x, y, duration=0.16)
            pyautogui.doubleClick(x, y)
            return f"double_click({x}, {y})"
        if action == "type":
            text, press_enter = str(action_obj.get("text", "")), bool(action_obj.get("press_enter", False))
            pyautogui.write(text, interval=0.015)
            if press_enter:
                pyautogui.press("enter")
            return f"type({text!r}, enter={press_enter})"
        if action == "scroll":
            direction = str(action_obj.get("direction", "down")).lower().strip()
            amount = max(100, min(900, int(action_obj.get("amount", 450) or 450)))
            pyautogui.scroll(amount if direction == "up" else -amount)
            return f"scroll({direction}, {amount})"
        if action == "hotkey":
            raw_keys = action_obj.get("keys", [])
            if isinstance(raw_keys, list):
                keys = [str(k).lower().strip() for k in raw_keys if str(k).lower().strip() in ALLOWED_HOTKEY_KEYS]
                if keys:
                    pyautogui.hotkey(*keys)
                    return f"hotkey({keys})"
            return "hotkey(skipped)"
        if action == "open_url":
            url = str(action_obj.get("url", "")).strip()
            if is_safe_http_url(url):
                webbrowser.open(url)
                return f"open_url({url})"
            return "open_url(blocked)"
        return f"unknown({action})"


# ---------------------------------------------------------------------------
# 4x Supersampled Pillow Anti-Aliased Floating Glassmorphism UI (No PyQt6!)
# ---------------------------------------------------------------------------

def _load_ui_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = (
        ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def _accent_rgb(mode: str) -> tuple[int, int, int]:
    return {
        "off": (56, 189, 248),     # subtle sky
        "listen": (0, 229, 160),   # bright mint
        "think": (139, 92, 246),   # violet
        "speak": (56, 189, 248),   # cyan
        "act": (14, 165, 233),     # sky action
        "error": (251, 113, 133),  # rose
    }.get(mode, (56, 189, 248))


def _flatten_for_colorkey(img_rgba: Image.Image, key_rgb: tuple[int, int, int]) -> Image.Image:
    """
    Crisp silhouette cutout against unused magenta chroma key (#FF00FE).
    EVERY interior pixel is 100% opaque composited over solid #0D1326 so NO holes ever appear!
    """
    out = Image.new("RGB", img_rgba.size, key_rgb)
    alpha = img_rgba.split()[3]
    solid_panel_bg = Image.new("RGBA", img_rgba.size, (13, 19, 38, 255))
    blended = Image.alpha_composite(solid_panel_bg, img_rgba).convert("RGB")
    # Never let any blended interior pixel accidentally match the chroma key
    mask = alpha.point(lambda a: 255 if a >= 110 else 0)
    out.paste(blended, (0, 0), mask)
    return out


class SupersampledOrbApp:
    """
    Built-in tkinter + 4x supersampled Pillow LANCZOS glassmorphism widget:
    - Uses unused magenta chroma key (#FF00FE) so NOTHING inside the panel is see-through
    - Starts COLLAPSED: single sleek circular glowing Mic Orb (~56x56px)
    - Click orb -> expands into compact vertical solid-dark glass panel:
      Mic Orb -> ON/OFF toggle -> Voice (ON/OFF) -> HI / HING / EN -> Minimize (–) & Close (×)
    - Shows sleek floating Toast Popup beside the sidebar when Voice is OFF (Silent Mode)
    """

    SS = 4
    KEY_HEX = "#FF00FE"
    KEY_RGB = (255, 0, 254)

    COLLAPSED_W, COLLAPSED_H = 68, 68
    EXPANDED_W, EXPANDED_H = 88, 286

    def __init__(self) -> None:
        self.root = tk.Tk()
        self.root.title("AI Pulse")
        self.root.overrideredirect(True)
        self.root.attributes("-topmost", True)
        self.root.configure(bg=self.KEY_HEX)
        try:
            self.root.wm_attributes("-transparentcolor", self.KEY_HEX)
            self.root.attributes("-alpha", 0.98)
        except Exception:
            pass

        self.expanded = False
        self.mode = "off"
        self.pulse = 0.0
        self._photo_ref: ImageTk.PhotoImage | None = None
        self._drag_x = 0
        self._drag_y = 0
        self._press_x = 0
        self._press_y = 0
        self._dragging = False
        self._owner_unlocked = OWNER_MODE
        self._toast_win: tk.Toplevel | None = None
        self._toast_after_id: str | None = None
        self._learn_win: tk.Toplevel | None = None

        self.label = tk.Label(self.root, bg=self.KEY_HEX, bd=0, highlightthickness=0)
        self.label.pack(fill="both", expand=True)

        self.font_lang = _load_ui_font(10 * self.SS, bold=True)
        self.font_small = _load_ui_font(9 * self.SS, bold=True)
        self.font_glyph = _load_ui_font(13 * self.SS, bold=True)

        self.agent = ConversationalDesktopAgent(
            on_state=self._threadsafe_state,
            on_toast=self._threadsafe_toast,
        )

        sw = self.root.winfo_screenwidth()
        sh = self.root.winfo_screenheight()
        self.root.geometry(
            f"{self.COLLAPSED_W}x{self.COLLAPSED_H}"
            f"+{sw - self.COLLAPSED_W - 20}+{sh - self.COLLAPSED_H - 78}"
        )

        self.label.bind("<Button-1>", self._on_press)
        self.label.bind("<B1-Motion>", self._on_drag)
        self.label.bind("<ButtonRelease-1>", self._on_release)
        self.label.bind("<Button-3>", lambda _e: self._open_voice_settings_window())
        self.root.bind("<Control-Shift-L>", lambda _e: self._open_voice_settings_window())
        self.root.bind("<Control-Shift-l>", lambda _e: self._open_voice_settings_window())

        self._settings_win: tk.Toplevel | None = None
        self.dashboard = PulseDashboardWindow(
            root=self.root,
            config=self.agent.config,
            on_config_changed=lambda cfg: (self.agent.apply_config(cfg), self._render()),
            on_test_voice=self._test_pulse_voice,
            on_open_owner_learning=lambda: self._open_learning_window() if self._owner_unlocked else self._prompt_owner_pin(),
            show_owner_button=OWNER_MODE or bool(OWNER_PIN),
            on_voice_teach=self._capture_voice_training_rule,
            get_supabase_creds=lambda: (SUPABASE_URL, SUPABASE_ANON_KEY, self.agent.access_token),
        )
        self.agent.on_history_updated = lambda: self.root.after(0, self.dashboard.refresh_history)
        start_global_sync_loop(
            get_creds_fn=lambda: (SUPABASE_URL, SUPABASE_ANON_KEY, self.agent.access_token),
            on_synced_fn=lambda merged, msg: (setattr(self.agent, "trained_rules", merged), self.dashboard.mark_rules_updated(msg)),
        )

        # Skydive-style real-time layers: continuous capture, click-through overlay, emergency kill switch
        self.capture_engine = ContinuousCaptureEngine(idle_fps=3.0, active_fps=9.0, target_width=1024, jpeg_quality=55)
        self.overlay = ClickThroughOverlay(self.root)
        def _instant_exit() -> None:
            try:
                self.capture_engine.stop()
                self.kill_switch.stop()
                self.overlay.stop()
                self.agent.shutdown()
                self.root.destroy()
            finally:
                os._exit(0)

        self.kill_switch = EmergencyKillSwitch(
            on_kill=lambda: self.root.after(0, lambda: (self.agent.disable(), self._show_toast("Emergency Kill Switch (Ctrl+Shift+Esc) — Automation halted."))),
            on_exit=lambda: self.root.after(0, _instant_exit),
        )
        self.agent.capture_engine = self.capture_engine
        self.agent.overlay = self.overlay
        self.agent.kill_switch = self.kill_switch
        self.capture_engine.start()
        self.overlay.start()
        self.kill_switch.start()

        self._start_local_bridge()
        self._render()
        self._animate()
        # Unified Dashboard lives inside AI Pulse Web App (https://aipulseweb.in -> Account Settings -> Voice Assistant).
        # Do NOT open a disconnected file:// dashboard tab on launch!
        print("[UI] Pulse running silently with Floating Orb + live bridge http://127.0.0.1:8765")

    def _capture_voice_training_rule(self) -> tuple[dict[str, Any] | None, str]:
        """Record one spoken phrase from the user mic and parse it into a training rule preview."""
        try:
            chosen_idx, _ = self.agent._select_mic_index()
            with sr.Microphone(device_index=chosen_idx) as source:
                self.agent.recognizer.adjust_for_ambient_noise(source, duration=0.35)
                audio = self.agent.recognizer.listen(source, timeout=6, phrase_time_limit=10)
            transcript = self.agent._recognize_any_language(audio)
            if not transcript:
                return None, "No speech heard — please try again."
            rule = parse_spoken_training_rule(transcript, self.agent.output_lang)
            return rule, f"Heard: '{transcript}' — review & click Save!"
        except Exception as err:
            return None, f"Voice capture error: {err}"

    def _test_pulse_voice(self) -> None:
        sample = {
            "HI": "नमस्ते, मैं पल्स हूँ। मुझे करण ने बनाया है।",
            "HING": "Hi, main Pulse hoon! Mujhe Karan ne banaya hai.",
            "EN": "Hi, I am Pulse. I was made by Karan.",
        }.get(self.agent.output_lang, "Hi, I am Pulse. I was made by Karan.")
        self.agent.speaker.speak_async(
            sample,
            self.agent.output_lang,
            is_cancelled=lambda: False,
            gender=self.agent.voice_gender,
            base_rate_pct=self.agent.speech_rate,
        )

    def _start_local_bridge(self) -> None:
        """
        Unified localhost HTTP bridge (http://127.0.0.1:8765) powering the AI Pulse Web App
        (Account Settings -> Voice Assistant):
          GET  /status          live state, voice, language, permissions, app_scan_allowed
          GET  /apps            core connectors + scanned Windows apps (empty until allowed)
          POST /apps/scan       sets app_scan_allowed=True, scans Windows apps, returns list
          POST /apps/revoke     sets app_scan_allowed=False, clears scan cache
          POST /apps/toggle     persists core connector or Windows app ON/OFF
          GET  /history         live command & reply history
          POST /history/clear   clears history
          POST /settings        updates language, gender, rate, wake word, continuous, browser
          POST /permissions     saves first-time onboarding permissions to pulse_config.json
          GET  /rules           returns local + global trained rules
          POST /rules           adds trained rule (global writes owner-gated!)
          POST /control         backward-compatible enable/voice/auth sync
          GET/POST /learning    backward-compatible owner learning sync
        """
        agent = self.agent
        app = self

        CORE_META = [
            ("browser_reader", "Browser / YouTube Screen Reader", "Inspect active screen for clicking links, tabs, videos & buttons."),
            ("ai_pulse_sync", "AI Pulse Web App Sync", "Localhost bridge (127.0.0.1:8765) sync with aipulseweb.in."),
            ("mouse_keyboard", "Mouse & Keyboard Automation", "PyAutoGUI click, double-click, right-click, drag, scroll & typing."),
            ("system_audio", "System Audio Listener (On-Demand)", "Only listens to PC audio when explicitly asked ('system audio suno')."),
            ("windows_apps", "Installed Windows Apps Launcher", "Launch Chrome, Edge, Settings, Notepad & scanned Windows apps."),
        ]

        # Only populate scan cache if user previously granted app_scan_allowed
        app._cached_apps: list[dict[str, str]] = (
            scan_installed_windows_apps(limit=150)
            if bool(agent.config.get("app_scan_allowed", False))
            else []
        )

        def _build_apps_payload() -> dict[str, Any]:
            allowed = bool(agent.config.get("app_scan_allowed", False))
            conn_cfg = agent.config.setdefault("connectors", {})
            app_perms = agent.config.setdefault("apps_permissions", {})
            core = [
                {"key": k, "name": n, "desc": d, "enabled": bool(conn_cfg.get(k, True))}
                for k, n, d in CORE_META
            ]
            apps_out = (
                [{**a, "enabled": bool(app_perms.get(a["id"], True))} for a in app._cached_apps]
                if allowed
                else []
            )
            return {
                "ok": True,
                "app_scan_allowed": allowed,
                "core": core,
                "apps": apps_out,
            }

        def _build_status_payload() -> dict[str, Any]:
            perms = agent.config.setdefault("permissions", {
                "microphone": True,
                "screen_vision": True,
                "mouse_keyboard": True,
                "apps_browser": True,
            })
            return {
                "ok": True,
                "connected": True,
                "agent_running": True,
                "enabled": agent.enabled,
                "voice_enabled": agent.voice_enabled,
                "muted": not agent.voice_enabled,
                "active_lang": agent.output_lang,
                "output_lang": agent.output_lang,
                "voice_gender": agent.voice_gender,
                "voice_name": resolve_neural_voice_name(agent.output_lang, agent.voice_gender),
                "speech_rate": int(agent.speech_rate),
                "continuous_listening": bool(agent.continuous_listening),
                "wake_word_enabled": bool(agent.wake_word_enabled),
                "preferred_browser": str(agent.preferred_browser),
                "system_audio_on_demand": bool(agent.system_audio_on_demand),
                "approval_gate_enabled": bool(agent.approval_gate_enabled),
                "permissions_accepted": bool(agent.config.get("permissions_accepted", False)),
                "app_scan_allowed": bool(agent.config.get("app_scan_allowed", False)),
                "permissions": dict(perms),
                "mode": app.mode,
            }

        class _BridgeHandler(BaseHTTPRequestHandler):
            def log_message(self, _fmt: str, *_args: Any) -> None:
                return

            def _send_json(self, code: int, data: dict[str, Any]) -> None:
                raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
                self.send_response(code)
                origin = self.headers.get("Origin", "")
                if (
                    origin.startswith("https://aipulseweb.in")
                    or origin.startswith("https://www.aipulseweb.in")
                    or "localhost" in origin
                    or "127.0.0.1" in origin
                ):
                    allow = origin
                else:
                    allow = "*"
                self.send_header("Access-Control-Allow-Origin", allow)
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            def do_OPTIONS(self) -> None:
                self._send_json(204, {})

            def do_GET(self) -> None:
                path = self.path.split("?", 1)[0]
                if path == "/status":
                    self._send_json(200, _build_status_payload())
                    return
                if path == "/apps":
                    self._send_json(200, _build_apps_payload())
                    return
                if path == "/history":
                    self._send_json(200, {"ok": True, "history": load_pulse_history()})
                    return
                if path == "/rules":
                    self._send_json(200, {"ok": True, "rules": load_trained_rules()})
                    return
                if path == "/learning":
                    self._send_json(200, agent.reload_learning_memory())
                    return
                self._send_json(404, {"error": "Not found"})

            def do_POST(self) -> None:
                path = self.path.split("?", 1)[0]
                try:
                    length = int(self.headers.get("Content-Length", "0") or "0")
                    body = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}
                except Exception:
                    self._send_json(400, {"error": "Invalid JSON"})
                    return

                if path == "/apps/scan":
                    agent.config["app_scan_allowed"] = True
                    save_pulse_config(agent.config)
                    app._cached_apps = scan_installed_windows_apps(limit=150)
                    app.dashboard._scanned_apps = app._cached_apps
                    print(f"[BRIDGE] Scanned {len(app._cached_apps)} installed Windows apps.")
                    self._send_json(200, _build_apps_payload())
                    return

                if path == "/apps/revoke":
                    agent.config["app_scan_allowed"] = False
                    save_pulse_config(agent.config)
                    app._cached_apps = []
                    app.dashboard._scanned_apps = []
                    print("[BRIDGE] App scan permission revoked & cache cleared.")
                    self._send_json(200, _build_apps_payload())
                    return

                if path == "/apps/toggle":
                    if "key" in body:
                        k = str(body["key"])
                        agent.config.setdefault("connectors", {})[k] = bool(body.get("enabled", True))
                    elif "id" in body:
                        aid = str(body["id"])
                        agent.config.setdefault("apps_permissions", {})[aid] = bool(body.get("enabled", True))
                    save_pulse_config(agent.config)
                    agent.apply_config(agent.config)
                    self._send_json(200, _build_apps_payload())
                    return

                if path == "/history/clear":
                    clear_pulse_history()
                    app.dashboard.refresh_history()
                    self._send_json(200, {"ok": True, "history": []})
                    return

                if path == "/settings":
                    if "output_lang" in body and str(body["output_lang"]) in LANG_CODES:
                        agent.set_output_lang(str(body["output_lang"]))
                    if "active_lang" in body and str(body["active_lang"]) in LANG_CODES:
                        agent.set_output_lang(str(body["active_lang"]))
                    for k in ("voice_gender", "preferred_browser"):
                        if k in body:
                            agent.config[k] = str(body[k])
                    if "speech_rate" in body:
                        agent.config["speech_rate"] = max(-20, min(25, int(body["speech_rate"])))
                    for bk in ("continuous_listening", "wake_word_enabled", "system_audio_on_demand", "approval_gate_enabled"):
                        if bk in body:
                            agent.config[bk] = bool(body[bk])
                    if "voice_enabled" in body:
                        want = bool(body["voice_enabled"])
                        if want != agent.voice_enabled:
                            agent.toggle_voice()
                        agent.config["voice_enabled"] = want
                    save_pulse_config(agent.config)
                    agent.apply_config(agent.config)
                    app.root.after(0, app._render)
                    self._send_json(200, _build_status_payload())
                    return

                if path == "/permissions":
                    if "permissions_accepted" in body:
                        agent.config["permissions_accepted"] = bool(body["permissions_accepted"])
                    if isinstance(body.get("permissions"), dict):
                        perms = agent.config.setdefault("permissions", {})
                        for pk in ("microphone", "screen_vision", "mouse_keyboard", "apps_browser"):
                            if pk in body["permissions"]:
                                perms[pk] = bool(body["permissions"][pk])
                    save_pulse_config(agent.config)
                    agent.apply_config(agent.config)
                    print(f"[PERMS] Saved permissions_accepted={agent.config.get('permissions_accepted')} perms={agent.config.get('permissions')}")
                    self._send_json(200, _build_status_payload())
                    return

                if path == "/rules":
                    req_email = str(body.get("user_email") or agent.user_email or "").strip().lower()
                    is_global = bool(body.get("global", False))
                    if is_global and req_email != PROTECTED_OWNER_EMAIL:
                        self._send_json(403, {"error": "Owner-only: global rules require owner email."})
                        return
                    if body.get("delete_id"):
                        rem_id = str(body["delete_id"])
                        rules = [r for r in load_trained_rules() if str(r.get("id")) != rem_id]
                        save_trained_rules(rules)
                        agent.trained_rules = rules
                        self._send_json(200, {"ok": True, "rules": rules})
                        return
                    trig = str(body.get("trigger") or "").strip()
                    act = str(body.get("action_or_response") or "").strip()
                    if not trig or not act:
                        self._send_json(400, {"error": "Both trigger and action_or_response are required."})
                        return
                    rule = create_rule(
                        trigger=trig,
                        action_or_response=act,
                        category=str(body.get("category") or "Custom"),
                        lang=str(body.get("lang") or agent.output_lang),
                        scope="global" if is_global else "local",
                    )
                    rules = [rule, *load_trained_rules()]
                    save_trained_rules(rules)
                    agent.trained_rules = rules
                    cloud_msg = "Saved locally."
                    if is_global and SUPABASE_URL and SUPABASE_ANON_KEY:
                        ok, pub_msg = publish_global_rule(rule, SUPABASE_URL, SUPABASE_ANON_KEY, agent.access_token)
                        cloud_msg = pub_msg if ok else f"Saved locally ({pub_msg})"
                    self._send_json(200, {"ok": True, "message": cloud_msg, "rule": rule, "rules": rules})
                    return

                if path == "/control":
                    if "user_email" in body:
                        agent.user_email = str(body.get("user_email") or "").strip().lower()
                    if "access_token" in body:
                        agent.access_token = str(body.get("access_token") or "").strip()
                    if "enabled" in body:
                        if bool(body["enabled"]):
                            agent.enable()
                        else:
                            agent.disable()
                    if "voice_enabled" in body:
                        want_voice = bool(body["voice_enabled"])
                        if want_voice != agent.voice_enabled:
                            agent.toggle_voice()
                    if "output_lang" in body and body["output_lang"] in LANG_CODES:
                        agent.set_output_lang(str(body["output_lang"]))
                    app.root.after(0, app._render)
                    self._send_json(200, {
                        **_build_status_payload(),
                        "ultra_verified": agent.ultra_verified,
                        "message": agent.last_sub_message,
                    })
                    return

                if path == "/learning":
                    mem = {
                        "style_rules": [str(x).strip() for x in body.get("style_rules", []) if str(x).strip()],
                        "corrections": [str(x).strip() for x in body.get("corrections", []) if str(x).strip()],
                    }
                    save_learning_memory(mem)
                    agent.reload_learning_memory()
                    self._send_json(200, {"ok": True, **mem})
                    return

                self._send_json(404, {"error": "Not found"})

        def _serve() -> None:
            try:
                srv = ThreadingHTTPServer(("127.0.0.1", BRIDGE_PORT), _BridgeHandler)
                print(f"[BRIDGE] Listening on http://127.0.0.1:{BRIDGE_PORT} (/status, /control, /learning)")
                srv.serve_forever()
            except Exception as err:
                print(f"[ERR] Local bridge failed to bind port {BRIDGE_PORT}: {err}")

        threading.Thread(target=_serve, daemon=True).start()

    def _threadsafe_state(self, mode: str) -> None:
        self.root.after(0, lambda: self._set_mode(mode))
        self.root.after(0, lambda: self.dashboard.set_state(mode))
        self.root.after(0, lambda: self.overlay.set_state(mode) if self.overlay else None)

    def _threadsafe_toast(self, message: str) -> None:
        self.root.after(0, lambda: self._show_toast(message))

    def _hide_toast(self) -> None:
        if self._toast_after_id is not None:
            try:
                self.root.after_cancel(self._toast_after_id)
            except Exception:
                pass
            self._toast_after_id = None
        if self._toast_win is not None:
            try:
                self._toast_win.destroy()
            except Exception:
                pass
            self._toast_win = None

    def _show_toast(self, message: str) -> None:
        self._hide_toast()
        tw = tk.Toplevel(self.root)
        tw.overrideredirect(True)
        tw.attributes("-topmost", True)
        tw.configure(bg="#38BDF8")
        try:
            tw.attributes("-alpha", 0.96)
        except Exception:
            pass

        inner = tk.Frame(tw, bg="#0D1326", padx=12, pady=10)
        inner.pack(fill="both", expand=True, padx=1, pady=1)

        title = tk.Label(
            inner,
            text="AI Pulse · Silent Reply",
            bg="#0D1326",
            fg="#7DD3FC",
            font=("Segoe UI Bold", 8),
            anchor="w",
        )
        title.pack(fill="x", pady=(0, 3))

        body = tk.Label(
            inner,
            text=message,
            bg="#0D1326",
            fg="#F1F5F9",
            font=("Segoe UI", 9),
            justify="left",
            wraplength=230,
            anchor="w",
        )
        body.pack(fill="x")

        for w in (tw, inner, title, body):
            w.bind("<Button-1>", lambda _e: self._hide_toast())

        tw.update_idletasks()
        pw = tw.winfo_reqwidth()
        ph = tw.winfo_reqheight()
        rx = self.root.winfo_x()
        ry = self.root.winfo_y()
        sw = self.root.winfo_screenwidth()
        sh = self.root.winfo_screenheight()

        tx = rx - pw - 10 if rx - pw - 10 > 8 else min(sw - pw - 8, rx + self.root.winfo_width() + 10)
        ty = max(12, min(sh - ph - 48, ry))
        tw.geometry(f"{pw}x{ph}+{tx}+{ty}")

        self._toast_win = tw
        self._toast_after_id = self.root.after(7000, self._hide_toast)

    def _set_mode(self, mode: str) -> None:
        self.mode = mode
        if mode == "error":
            self.root.after(
                1800,
                lambda: self._set_mode("listen" if self.agent.enabled else "off")
                if self.mode == "error"
                else None,
            )
        self._render()

    def _set_expanded(self, expand: bool) -> None:
        if self.expanded == expand:
            return
        cur_cx = self.root.winfo_x() + (self.EXPANDED_W if self.expanded else self.COLLAPSED_W) // 2
        cur_bottom = self.root.winfo_y() + (self.EXPANDED_H if self.expanded else self.COLLAPSED_H)
        self.expanded = expand
        nw = self.EXPANDED_W if expand else self.COLLAPSED_W
        nh = self.EXPANDED_H if expand else self.COLLAPSED_H
        sw = self.root.winfo_screenwidth()
        sh = self.root.winfo_screenheight()
        nx = max(6, min(sw - nw - 6, cur_cx - nw // 2))
        ny = max(6, min(sh - nh - 6, cur_bottom - nh))
        self.root.geometry(f"{nw}x{nh}+{nx}+{ny}")
        self._render()

    def _draw_orb_4x(self, d: ImageDraw.ImageDraw, cx: int, cy: int, r: int, accent: tuple[int, int, int], is_live: bool, wave: float) -> None:
        # Solid backing behind ring so nothing ever turns transparent
        if is_live:
            rr = int(r + (4 + wave * 4) * self.SS)
            d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=(13, 19, 38, 255), outline=(*accent, 210), width=int(2.2 * self.SS))

        fill_color = (*accent, 255) if is_live else (28, 37, 64, 255)
        border_color = (255, 255, 255, 230) if is_live else (*accent, 190)
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=fill_color, outline=border_color, width=int(1.6 * self.SS))

        sheen_r = int(r * 0.78)
        d.arc((cx - sheen_r, cy - r + 4 * self.SS, cx + sheen_r, cy + r * 0.15), 205, 335, fill=(255, 255, 255, 110 if is_live else 70), width=int(1.4 * self.SS))

        mg = (6, 10, 20, 255) if self.mode == "listen" else (248, 250, 252, 255)
        s = self.SS
        d.rounded_rectangle((cx - 4 * s, cy - 9 * s, cx + 4 * s, cy + 2 * s), radius=4 * s, fill=mg)
        d.arc((cx - 7.5 * s, cy - 5.5 * s, cx + 7.5 * s, cy + 6.5 * s), 0, 180, fill=mg, width=int(1.9 * s))
        d.line((cx, cy + 6.5 * s, cx, cy + 10.5 * s), fill=mg, width=int(1.9 * s))

    def _render(self) -> None:
        s = self.SS
        accent = _accent_rgb(self.mode)
        is_live = self.mode in ("listen", "think", "speak", "act")
        wave = (math.sin(self.pulse) + 1.0) * 0.5

        if not self.expanded:
            w, h = self.COLLAPSED_W, self.COLLAPSED_H
            img = Image.new("RGBA", (w * s, h * s), (0, 0, 0, 0))
            d = ImageDraw.Draw(img)
            self._draw_orb_4x(d, (w * s) // 2, (h * s) // 2, 25 * s, accent, is_live, wave)
            final_size = (w, h)
        else:
            w, h = self.EXPANDED_W, self.EXPANDED_H
            img = Image.new("RGBA", (w * s, h * s), (0, 0, 0, 0))
            d = ImageDraw.Draw(img)
            cx = (w * s) // 2

            # 100% Opaque solid dark glass vertical panel (#0D1326)
            pad = 6 * s
            d.rounded_rectangle(
                (pad, pad, w * s - pad, h * s - pad),
                radius=28 * s,
                fill=(13, 19, 38, 255),
                outline=(*accent, 210 if self.agent.enabled else 145),
                width=int(1.6 * s),
            )

            # 1. Pulsing Mic Orb (y=42)
            self._draw_orb_4x(d, cx, 42 * s, 21 * s, accent, is_live, wave)

            # 2. Mic ON/OFF Pill Switch (y=78..100)
            is_on = self.agent.enabled
            tw, th = 48 * s, 22 * s
            tx1, ty1 = cx - tw // 2, 78 * s
            d.rounded_rectangle(
                (tx1, ty1, tx1 + tw, ty1 + th),
                radius=th // 2,
                fill=(0, 229, 160, 255) if is_on else (28, 37, 64, 255),
                outline=(255, 255, 255, 90 if is_on else 65),
                width=int(1.1 * s),
            )
            kr = 8 * s
            kx = tx1 + tw - kr - 3 * s if is_on else tx1 + kr + 3 * s
            ky = ty1 + th // 2
            d.ellipse((kx - kr, ky - kr, kx + kr, ky + kr), fill=(255, 255, 255, 255))

            # 3. Dedicated Voice ON/OFF Pill (y=110..134)
            v_on = self.agent.voice_enabled
            vx1, vx2 = cx - 27 * s, cx + 27 * s
            vy1, vy2 = 110 * s, 134 * s
            d.rounded_rectangle(
                (vx1, vy1, vx2, vy2),
                radius=9 * s,
                fill=(14, 165, 233, 255) if v_on else (28, 37, 64, 255),
                outline=(125, 211, 252, 220) if v_on else (100, 116, 139, 180),
                width=int(1.1 * s),
            )
            d.text(
                (cx, (vy1 + vy2) // 2),
                "VOICE ON" if v_on else "MUTED",
                font=self.font_small,
                fill=(255, 255, 255, 255) if v_on else (203, 213, 225, 255),
                anchor="mm",
            )

            # 4. Output Language Selector (HI / HING / EN — solid opaque fills!)
            sy = 146 * s
            for code in LANG_CODES:
                active = self.agent.output_lang == code
                rx1, rx2 = cx - 25 * s, cx + 25 * s
                ry1, ry2 = sy, sy + 23 * s
                d.rounded_rectangle(
                    (rx1, ry1, rx2, ry2),
                    radius=8 * s,
                    fill=(99, 102, 241, 255) if active else (28, 37, 64, 255),
                    outline=(165, 180, 252, 235) if active else (71, 85, 105, 200),
                    width=int(1.1 * s),
                )
                d.text(
                    (cx, (ry1 + ry2) // 2),
                    code,
                    font=self.font_lang,
                    fill=(255, 255, 255, 255) if active else (203, 213, 225, 255),
                    anchor="mm",
                )
                sy += 28 * s

            # 5. Minimize (–) & Close (×) buttons (clean minimal sidebar — Learning lives inside Voice Settings!)
            by = 244 * s
            for bx, glyph, bg in (
                (cx - 15 * s, "–", (28, 37, 64, 255)),
                (cx + 15 * s, "×", (136, 19, 55, 255)),
            ):
                br = 11 * s
                d.ellipse((bx - br, by - br, bx + br, by + br), fill=bg, outline=(148, 163, 184, 170), width=int(1.1 * s))
                d.text((bx, by - 1 * s), glyph, font=self.font_glyph, fill=(248, 250, 252, 255), anchor="mm")

            final_size = (w, h)

        down = img.resize(final_size, Image.Resampling.LANCZOS)
        rgb_clean = _flatten_for_colorkey(down, self.KEY_RGB)
        self._photo_ref = ImageTk.PhotoImage(rgb_clean)
        self.label.config(image=self._photo_ref)

    def _animate(self) -> None:
        self.pulse = (self.pulse + 0.22) % (2.0 * math.pi)
        if self.mode in ("listen", "think", "speak", "act"):
            self._render()
        self.root.after(45 if self.mode in ("listen", "think", "speak", "act") else 220, self._animate)

    def _on_press(self, event: tk.Event) -> None:
        self._press_x = event.x_root
        self._press_y = event.y_root
        self._drag_x = event.x_root - self.root.winfo_x()
        self._drag_y = event.y_root - self.root.winfo_y()
        self._dragging = False

    def _on_drag(self, event: tk.Event) -> None:
        if abs(event.x_root - self._press_x) > 5 or abs(event.y_root - self._press_y) > 5:
            self._dragging = True
        if self._dragging:
            self.root.geometry(f"+{event.x_root - self._drag_x}+{event.y_root - self._drag_y}")

    def _on_release(self, event: tk.Event) -> None:
        if self._dragging:
            return
        x, y = event.x, event.y

        if not self.expanded:
            self._set_expanded(True)
            return

        cx = self.EXPANDED_W // 2
        # Minimize (–) / Close (×)
        if 230 <= y <= 262:
            if x < cx:
                self._set_expanded(False)
            else:
                self._hide_toast()
                for w_ref in (self._settings_win, self._learn_win):
                    if w_ref is not None:
                        try:
                            w_ref.destroy()
                        except Exception:
                            pass
                self.capture_engine.stop()
                self.kill_switch.stop()
                self.overlay.stop()
                self.agent.shutdown()
                self.root.destroy()
            return
        # Output language selector pills
        if 146 <= y <= 169:
            self.agent.set_output_lang("HI")
            self._render()
            return
        if 174 <= y <= 197:
            self.agent.set_output_lang("HING")
            self._render()
            return
        if 202 <= y <= 225:
            self.agent.set_output_lang("EN")
            self._render()
            return
        # Dedicated Voice ON/OFF toggle
        if 108 <= y <= 136:
            v_on = self.agent.toggle_voice()
            if not v_on:
                self._show_toast("Silent Mode ON — replies will appear here instead of speaking.")
            self._render()
            return
        # Mic orb or ON/OFF toggle
        if 16 <= y <= 104:
            self.agent.toggle_enabled()
            self._render()

    def _open_voice_settings_window(self) -> None:
        self.dashboard.show()

        win = tk.Toplevel(self.root)
        win.title("AI Pulse — Voice Settings")
        win.attributes("-topmost", True)
        win.configure(bg="#0D1326")
        win.geometry("360x260")
        win.resizable(False, False)
        self._settings_win = win

        tk.Label(win, text="Voice Settings", bg="#0D1326", fg="#E2E8F0", font=("Segoe UI Bold", 12), anchor="w").pack(fill="x", padx=16, pady=(14, 4))
        tk.Label(win, text="Right-click the orb or press Ctrl+Shift+L anytime.", bg="#0D1326", fg="#94A3B8", font=("Segoe UI", 8), anchor="w").pack(fill="x", padx=16, pady=(0, 10))

        # Voice output toggle inside settings
        v_btn_text = lambda: "Voice Output: ON" if self.agent.voice_enabled else "Voice Output: MUTED (Toast Only)"

        def _flip_voice() -> None:
            self.agent.toggle_voice()
            v_btn.config(text=v_btn_text(), bg="#0EA5E9" if self.agent.voice_enabled else "#1C2540")
            self._render()

        v_btn = tk.Button(
            win,
            text=v_btn_text(),
            bg="#0EA5E9" if self.agent.voice_enabled else "#1C2540",
            fg="#FFFFFF",
            relief="flat",
            font=("Segoe UI Bold", 9),
            pady=6,
            command=_flip_voice,
        )
        v_btn.pack(fill="x", padx=16, pady=(0, 8))

        # Output language summary
        tk.Label(
            win,
            text=f"Output Language: {LANG_LABELS.get(self.agent.output_lang, self.agent.output_lang)}  |  Mic Gate: {self.agent.recognizer.energy_threshold:.0f}",
            bg="#0D1326",
            fg="#CBD5E1",
            font=("Segoe UI", 8),
            anchor="w",
        ).pack(fill="x", padx=16, pady=(0, 12))

        # Owner-Only Voice Learning / Training Section (strictly inside Voice Settings)
        if OWNER_MODE or bool(OWNER_PIN):
            sep = tk.Frame(win, bg="#1E293B", height=1)
            sep.pack(fill="x", padx=16, pady=(0, 10))
            tk.Label(win, text="Owner-Only · Voice Learning / Training", bg="#0D1326", fg="#7DD3FC", font=("Segoe UI Bold", 9), anchor="w").pack(fill="x", padx=16, pady=(0, 6))
            tk.Button(
                win,
                text="Open Voice Learning" if self._owner_unlocked else "Unlock Voice Learning (PIN)",
                bg="#6366F1" if self._owner_unlocked else "#1C2540",
                fg="#FFFFFF",
                relief="flat",
                font=("Segoe UI Bold", 9),
                pady=6,
                command=lambda: self._open_learning_window() if self._owner_unlocked else self._prompt_owner_pin(),
            ).pack(fill="x", padx=16)

    def _prompt_owner_pin(self) -> None:
        win = tk.Toplevel(self.root)
        win.title("Owner Unlock")
        win.attributes("-topmost", True)
        win.configure(bg="#0D1326")
        win.geometry("260x132")
        win.resizable(False, False)

        tk.Label(win, text="Enter Owner PIN", bg="#0D1326", fg="#E2E8F0", font=("Segoe UI Bold", 10)).pack(pady=(14, 6))
        entry = tk.Entry(win, show="•", bg="#1C2540", fg="#FFFFFF", insertbackground="#FFFFFF", relief="flat", justify="center", font=("Segoe UI", 11))
        entry.pack(fill="x", padx=24, ipady=4)
        entry.focus_set()

        err_lbl = tk.Label(win, text="", bg="#0D1326", fg="#FB7185", font=("Segoe UI", 8))
        err_lbl.pack(pady=(4, 0))

        def _check(_e=None) -> None:
            if OWNER_PIN and entry.get().strip() == OWNER_PIN:
                self._owner_unlocked = True
                win.destroy()
                self._render()
                self._open_learning_window()
            else:
                err_lbl.config(text="Incorrect PIN")

        entry.bind("<Return>", _check)
        tk.Button(win, text="Unlock", bg="#6366F1", fg="#FFFFFF", relief="flat", font=("Segoe UI Bold", 9), command=_check).pack(pady=(4, 10))

    def _open_learning_window(self) -> None:
        if self._learn_win is not None and self._learn_win.winfo_exists():
            self._learn_win.lift()
            return

        win = tk.Toplevel(self.root)
        win.title("AI Pulse — Voice Learning (Owner)")
        win.attributes("-topmost", True)
        win.configure(bg="#0D1326")
        win.geometry("420x460")
        self._learn_win = win

        mem = load_learning_memory()
        style_rules = list(mem.get("style_rules", []))
        corrections = list(mem.get("corrections", []))

        tk.Label(
            win,
            text="Voice Learning Memory",
            bg="#0D1326",
            fg="#E2E8F0",
            font=("Segoe UI Bold", 12),
            anchor="w",
        ).pack(fill="x", padx=14, pady=(12, 2))
        tk.Label(
            win,
            text="Saved rules are injected live into every Chat & Vision prompt.",
            bg="#0D1326",
            fg="#94A3B8",
            font=("Segoe UI", 8),
            anchor="w",
        ).pack(fill="x", padx=14, pady=(0, 8))

        # Add Rule Row
        form = tk.Frame(win, bg="#0D1326")
        form.pack(fill="x", padx=14, pady=(0, 8))

        cat_var = tk.StringVar(value="Style Rule")
        cat_menu = tk.OptionMenu(form, cat_var, "Style Rule", "Correction")
        cat_menu.config(bg="#1C2540", fg="#E2E8F0", highlightthickness=0, relief="flat", font=("Segoe UI", 8))
        cat_menu["menu"].config(bg="#1C2540", fg="#E2E8F0")
        cat_menu.pack(side="left", padx=(0, 6))

        rule_entry = tk.Entry(form, bg="#1C2540", fg="#FFFFFF", insertbackground="#FFFFFF", relief="flat", font=("Segoe UI", 9))
        rule_entry.pack(side="left", fill="x", expand=True, ipady=5, padx=(0, 6))

        # Scrollable Rules Container
        list_wrap = tk.Frame(win, bg="#0D1326")
        list_wrap.pack(fill="both", expand=True, padx=14, pady=(0, 8))

        canvas = tk.Canvas(list_wrap, bg="#0B1020", highlightthickness=1, highlightbackground="#1E293B")
        scrollbar = tk.Scrollbar(list_wrap, orient="vertical", command=canvas.yview)
        inner = tk.Frame(canvas, bg="#0B1020")
        inner.bind("<Configure>", lambda _e: canvas.configure(scrollregion=canvas.bbox("all")))
        canvas.create_window((0, 0), window=inner, anchor="nw")
        canvas.configure(yscrollcommand=scrollbar.set)
        canvas.pack(side="left", fill="both", expand=True)
        scrollbar.pack(side="right", fill="y")

        def _render_rows() -> None:
            for child in inner.winfo_children():
                child.destroy()
            for bucket_label, items, color in (
                ("STYLE", style_rules, "#38BDF8"),
                ("FIX", corrections, "#A78BFA"),
            ):
                for idx, text in enumerate(items):
                    row = tk.Frame(inner, bg="#1C2540", padx=8, pady=6)
                    row.pack(fill="x", padx=6, pady=3)
                    tk.Label(row, text=bucket_label, bg="#1C2540", fg=color, font=("Segoe UI Bold", 7)).pack(side="left", padx=(0, 6))
                    tk.Label(row, text=text, bg="#1C2540", fg="#F1F5F9", font=("Segoe UI", 8), justify="left", wraplength=255, anchor="w").pack(side="left", fill="x", expand=True)

                    def _del(lst=items, i=idx) -> None:
                        lst.pop(i)
                        _render_rows()

                    tk.Button(row, text="×", bg="#881337", fg="#FFFFFF", relief="flat", font=("Segoe UI Bold", 8), width=2, command=_del).pack(side="right", padx=(6, 0))

        def _add_rule(_e=None) -> None:
            txt = rule_entry.get().strip()
            if not txt:
                return
            if cat_var.get() == "Correction":
                corrections.append(txt)
            else:
                style_rules.append(txt)
            rule_entry.delete(0, "end")
            _render_rows()

        rule_entry.bind("<Return>", _add_rule)
        tk.Button(form, text="Add", bg="#0EA5E9", fg="#FFFFFF", relief="flat", font=("Segoe UI Bold", 8), padx=10, command=_add_rule).pack(side="right")

        status_lbl = tk.Label(win, text="", bg="#0D1326", fg="#34D399", font=("Segoe UI", 8))
        status_lbl.pack(pady=(0, 4))

        def _save_all() -> None:
            data = {"style_rules": style_rules, "corrections": corrections}
            save_learning_memory(data)
            self.agent.reload_learning_memory()
            status_lbl.config(text="Saved & reloaded live!")

        tk.Button(
            win,
            text="Save & Apply Live",
            bg="#6366F1",
            fg="#FFFFFF",
            relief="flat",
            font=("Segoe UI Bold", 9),
            pady=6,
            command=_save_all,
        ).pack(fill="x", padx=14, pady=(0, 12))

        _render_rows()

    def run(self) -> None:
        print("[UI] AI Pulse Orb launched (collapsed mode, opaque #FF00FE-masked Pillow UI). Click orb to expand.")
        self.root.mainloop()


if __name__ == "__main__":
    SupersampledOrbApp().run()
