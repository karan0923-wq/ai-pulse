"""
AI Pulse Desktop Agent — Sleek pywebview 3D Glassmorphism Dashboard
Serves dashboard_ui.html (HTML5 + CSS3 + Canvas 3D Animated Orb) with 4 clean tabs:
  1. Chat & Voice History
  2. Connectors / Plugins (core + dynamically scanned Windows apps, line-by-line)
  3. Train / Memory (Speak-to-Teach in HI/HING/EN + Supabase Global Cloud Sync)
  4. Voice, Language & System Settings
"""

from __future__ import annotations

import os
import subprocess
import sys
import threading
import tkinter as tk
from typing import Any, Callable

from pulse_store import (
    clear_pulse_history,
    load_pulse_history,
    save_pulse_config,
)
from system_control import scan_installed_windows_apps
from training_sync import (
    create_rule,
    fetch_global_rules,
    load_trained_rules,
    merge_rules,
    publish_global_rule,
    save_trained_rules,
)

CORE_CONNECTORS = [
    ("browser_reader", "Browser / YouTube Screen Reader", "Inspect active screen for clicking links, tabs, videos & buttons."),
    ("ai_pulse_sync", "AI Pulse Web App Sync", "Localhost bridge (127.0.0.1:8765) sync with aipulseweb.in."),
    ("mouse_keyboard", "Mouse & Keyboard Automation", "PyAutoGUI click, double-click, right-click, drag, scroll & typing."),
    ("system_audio", "System Audio Listener (On-Demand)", "Only listens to PC audio when explicitly asked ('system audio suno')."),
    ("windows_apps", "Installed Windows Apps Launcher", "Launch Chrome, Edge, Settings, Notepad & scanned Windows apps."),
]


def resolve_neural_voice_name(lang_code: str, gender: str) -> str:
    is_male = str(gender).lower() == "male"
    if lang_code == "HI":
        return "hi-IN-MadhurNeural" if is_male else "hi-IN-SwaraNeural"
    return "en-IN-PrabhatNeural" if is_male else "en-IN-NeerjaNeural"


def _resource_path(filename: str) -> str:
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, filename)


class _DashboardJSAPI:
    def __init__(self, host: "PulseDashboardWindow") -> None:
        self._host = host

    def get_initial_state(self) -> dict[str, Any]:
        return self._host.build_full_state()

    def get_live_updates(self) -> dict[str, Any]:
        h_changed = self._host._consume_history_dirty()
        r_changed = self._host._consume_rules_dirty()
        out: dict[str, Any] = {
            "mode": self._host._orb_state,
            "history_changed": h_changed,
            "rules_changed": r_changed,
            "sync_status": self._host._sync_status,
        }
        if h_changed:
            out["history"] = load_pulse_history()
        if r_changed:
            out["rules"] = load_trained_rules()
        return out

    def clear_history(self) -> dict[str, Any]:
        clear_pulse_history()
        self._host._history_dirty = True
        return self._host.build_full_state()

    def rescan_apps(self) -> dict[str, Any]:
        self._host._scanned_apps = scan_installed_windows_apps(limit=150)
        return self._host.build_full_state()

    def toggle_core_connector(self, key: str, enabled: bool) -> dict[str, Any]:
        self._host.config.setdefault("connectors", {})[str(key)] = bool(enabled)
        save_pulse_config(self._host.config)
        self._host.on_config_changed(self._host.config)
        return self._host.build_full_state()

    def toggle_app_permission(self, app_id: str, enabled: bool) -> dict[str, Any]:
        self._host.config.setdefault("apps_permissions", {})[str(app_id)] = bool(enabled)
        save_pulse_config(self._host.config)
        self._host.on_config_changed(self._host.config)
        return self._host.build_full_state()

    def update_setting(self, key: str, value: Any) -> dict[str, Any]:
        self._host.config[str(key)] = value
        save_pulse_config(self._host.config)
        self._host.on_config_changed(self._host.config)
        return self._host.build_full_state()

    def test_voice(self) -> dict[str, Any]:
        self._host.on_test_voice()
        return {"ok": True}

    def teach_by_voice(self) -> dict[str, Any]:
        if self._host.on_voice_teach is None:
            return {"ok": False, "message": "Voice training listener not attached."}
        self._host.set_state("train")
        try:
            rule, msg = self._host.on_voice_teach()
            return {"ok": bool(rule), "rule": rule, "message": msg}
        finally:
            self._host.set_state("off")

    def save_rule(self, trigger: str, action_or_response: str, category: str = "Custom", publish_global: bool = False) -> dict[str, Any]:
        rules = load_trained_rules()
        rule = create_rule(
            trigger=trigger,
            action_or_response=action_or_response,
            category=category,
            lang=str(self._host.config.get("output_lang", "HING")),
            scope="global" if publish_global else "local",
        )
        rules.insert(0, rule)
        save_trained_rules(rules)
        self._host._rules_dirty = True
        msg = "Saved locally."
        if publish_global and self._host.get_supabase_creds:
            sb_url, sb_key, token = self._host.get_supabase_creds()
            ok, pub_msg = publish_global_rule(rule, sb_url, sb_key, token)
            msg = pub_msg if ok else f"Saved locally (Cloud sync: {pub_msg})"
        self._host._sync_status = msg
        return {"ok": True, "message": msg, "state": self._host.build_full_state()}

    def delete_rule(self, rule_id: str) -> dict[str, Any]:
        rules = [r for r in load_trained_rules() if str(r.get("id")) != str(rule_id)]
        save_trained_rules(rules)
        self._host._rules_dirty = True
        return self._host.build_full_state()

    def sync_global_rules(self) -> dict[str, Any]:
        if not self._host.get_supabase_creds:
            msg = "Supabase not configured."
            self._host._sync_status = msg
            return {"ok": False, "message": msg, "state": self._host.build_full_state()}
        sb_url, sb_key, token = self._host.get_supabase_creds()
        ok, remote, msg = fetch_global_rules(sb_url, sb_key, token)
        if ok:
            merged = merge_rules(load_trained_rules(), remote)
            save_trained_rules(merged)
            self._host._rules_dirty = True
        self._host._sync_status = msg
        return {"ok": ok, "message": msg, "state": self._host.build_full_state()}


class PulseDashboardWindow:
    def __init__(
        self,
        root: tk.Tk,
        config: dict[str, Any],
        on_config_changed: Callable[[dict[str, Any]], None],
        on_test_voice: Callable[[], None],
        on_open_owner_learning: Callable[[], None] | None = None,
        show_owner_button: bool = False,
        on_voice_teach: Callable[[], tuple[dict[str, Any] | None, str]] | None = None,
        get_supabase_creds: Callable[[], tuple[str, str, str]] | None = None,
    ) -> None:
        self.root = root
        self.config = config
        self.on_config_changed = on_config_changed
        self.on_test_voice = on_test_voice
        self.on_open_owner_learning = on_open_owner_learning
        self.show_owner_button = show_owner_button
        self.on_voice_teach = on_voice_teach
        self.get_supabase_creds = get_supabase_creds

        self._orb_state = "off"
        self._sync_status = "Local + Cloud Ready"
        self._history_dirty = True
        self._rules_dirty = True
        self._scanned_apps: list[dict[str, str]] = []
        self._wv_win = None
        self._wv_started = False
        self._api = _DashboardJSAPI(self)

        # Do NOT auto-scan installed Windows apps before explicit user permission (app_scan_allowed)
        if bool(self.config.get("app_scan_allowed", False)):
            threading.Thread(target=self._bg_scan_apps, daemon=True).start()

    def _bg_scan_apps(self) -> None:
        self._scanned_apps = scan_installed_windows_apps(limit=150)

    def _consume_history_dirty(self) -> bool:
        val = self._history_dirty
        self._history_dirty = False
        return val

    def _consume_rules_dirty(self) -> bool:
        val = self._rules_dirty
        self._rules_dirty = False
        return val

    def set_state(self, mode: str) -> None:
        self._orb_state = mode

    def refresh_history(self) -> None:
        self._history_dirty = True

    def mark_rules_updated(self, status_msg: str = "") -> None:
        self._rules_dirty = True
        if status_msg:
            self._sync_status = status_msg

    def build_full_state(self) -> dict[str, Any]:
        conn_cfg = self.config.setdefault("connectors", {})
        app_perms = self.config.setdefault("apps_permissions", {})
        core = [
            {"key": k, "name": n, "desc": d, "enabled": bool(conn_cfg.get(k, True))}
            for k, n, d in CORE_CONNECTORS
        ]
        apps = [
            {**a, "enabled": bool(app_perms.get(a["id"], True))}
            for a in self._scanned_apps
        ]
        return {
            "mode": self._orb_state,
            "config": dict(self.config),
            "history": load_pulse_history(),
            "rules": load_trained_rules(),
            "connectors": {"core": core, "apps": apps},
            "sync_status": self._sync_status,
        }

    def show(self) -> None:
        if self._wv_started and self._wv_win is not None:
            try:
                self._wv_win.show()
                return
            except Exception:
                pass
        html_path = _resource_path("dashboard_ui.html")
        try:
            import webview  # type: ignore

            # Launch pywebview cleanly on its own thread so Tkinter Floating Orb stays silky smooth
            def _run_wv() -> None:
                try:
                    win = webview.create_window(
                        title="Pulse — AI Pulse Desktop Dashboard",
                        url=f"file:///{html_path.replace(os.sep, '/')}",
                        js_api=self._api,
                        width=960,
                        height=680,
                        min_size=(720, 520),
                        background_color="#060913",
                        text_select=False,
                    )
                    self._wv_win = win
                    self._wv_started = True
                    webview.start(debug=False)
                except Exception as err:
                    print(f"[DASHBOARD ERR] pywebview failed ({err}). Opening dashboard in browser fallback.")
                    self._wv_started = False
                    if os.path.exists(html_path):
                        subprocess.Popen(["cmd", "/c", "start", "", html_path], shell=False)

            threading.Thread(target=_run_wv, name="PulseWebViewDashboard", daemon=True).start()
        except Exception as import_err:
            print(f"[DASHBOARD ERR] pywebview unavailable ({import_err}).")
