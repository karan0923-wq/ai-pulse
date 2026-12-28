"""
Persistent local JSON store for Pulse (AI Pulse Desktop Agent):
- pulse_config.json  (language, gender, speech_rate, preferred_browser, permissions, connectors, apps_permissions)
- pulse_history.json (timestamped voice commands & Pulse replies with language badge)
"""

from __future__ import annotations

import json
import os
from datetime import datetime
from typing import Any

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_PATH = os.path.join(BASE_DIR, "pulse_config.json")
HISTORY_PATH = os.path.join(BASE_DIR, "pulse_history.json")

DEFAULT_PERMISSIONS: dict[str, bool] = {
    "microphone": True,
    "screen_vision": True,
    "mouse_keyboard": True,
    "apps_browser": True,
}

DEFAULT_CONFIG: dict[str, Any] = {
    "output_lang": "HING",              # HI | HING | EN
    "voice_gender": "female",           # female | male
    "speech_rate": 6,                   # integer % (-20..25)
    "voice_enabled": True,
    "continuous_listening": True,
    "wake_word_enabled": False,
    "preferred_browser": "chrome",      # chrome | edge | default
    "system_audio_on_demand": True,     # user mic only unless explicitly requested
    "approval_gate_enabled": True,      # confirm destructive actions before executing
    "permissions_accepted": False,      # first-time onboarding modal shown until True
    "app_scan_allowed": False,          # on-demand Windows app scan permission
    "permissions": dict(DEFAULT_PERMISSIONS),
    "connectors": {
        "browser_reader": True,
        "ai_pulse_sync": True,
        "mouse_keyboard": True,
        "system_audio": True,
        "windows_apps": True,
    },
    "apps_permissions": {},             # {app_id: bool} persistent across restarts
}

_SIMPLE_KEYS = (
    "output_lang",
    "voice_gender",
    "speech_rate",
    "voice_enabled",
    "continuous_listening",
    "wake_word_enabled",
    "preferred_browser",
    "system_audio_on_demand",
    "approval_gate_enabled",
    "permissions_accepted",
    "app_scan_allowed",
)


def load_pulse_config() -> dict[str, Any]:
    cfg = json.loads(json.dumps(DEFAULT_CONFIG))
    if not os.path.exists(CONFIG_PATH):
        return cfg
    try:
        with open(CONFIG_PATH, "r", encoding="utf-8") as f:
            raw = json.load(f)
        if not isinstance(raw, dict):
            return cfg
        for k in _SIMPLE_KEYS:
            if k in raw:
                cfg[k] = raw[k]
        if isinstance(raw.get("permissions"), dict):
            for pk in cfg["permissions"]:
                if pk in raw["permissions"]:
                    cfg["permissions"][pk] = bool(raw["permissions"][pk])
        if isinstance(raw.get("connectors"), dict):
            for ck in cfg["connectors"]:
                if ck in raw["connectors"]:
                    cfg["connectors"][ck] = bool(raw["connectors"][ck])
        if isinstance(raw.get("apps_permissions"), dict):
            cfg["apps_permissions"] = {
                str(k): bool(v) for k, v in raw["apps_permissions"].items()
            }
    except Exception as err:
        print(f"[ERR] Could not load pulse_config.json: {err}")
    return cfg


def save_pulse_config(cfg: dict[str, Any]) -> None:
    try:
        with open(CONFIG_PATH, "w", encoding="utf-8") as f:
            json.dump(cfg, f, indent=2, ensure_ascii=False)
    except Exception as err:
        print(f"[ERR] Could not save pulse_config.json: {err}")


def load_pulse_history() -> list[dict[str, str]]:
    if not os.path.exists(HISTORY_PATH):
        return []
    try:
        with open(HISTORY_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except Exception:
        return []


def append_pulse_history(role: str, text: str, lang_code: str = "") -> list[dict[str, str]]:
    items = load_pulse_history()
    entry: dict[str, str] = {
        "role": role,
        "text": text.strip(),
        "time": datetime.now().strftime("%I:%M %p · %d %b"),
    }
    if lang_code:
        entry["lang"] = lang_code.upper()
    items.append(entry)
    items = items[-200:]
    try:
        with open(HISTORY_PATH, "w", encoding="utf-8") as f:
            json.dump(items, f, indent=2, ensure_ascii=False)
    except Exception as err:
        print(f"[ERR] Could not save pulse_history.json: {err}")
    return items


def clear_pulse_history() -> None:
    try:
        with open(HISTORY_PATH, "w", encoding="utf-8") as f:
            json.dump([], f)
    except Exception:
        pass
