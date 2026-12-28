"""
AI Pulse Desktop Agent — Voice Training / Memory Store & Supabase Global Cloud Sync
- Persistent local rules in trained_rules.json
- Parses spoken training commands in Hindi, Hinglish, and English:
    - "Pulse, seekho..." / "Pulse, yaad rakhna..."
    - "Pulse, train: jab main X boloon to Y karna"
    - "when I say X, do Y"
- Syncs with Supabase `public.pulse_global_rules` table:
    - Admin-gated writes (owner email)
    - Publicly readable by active Pulse desktop clients
    - Periodic background sync (every 12 min) + manual Sync Now
"""

from __future__ import annotations

import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from typing import Any, Callable

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
TRAINED_RULES_PATH = os.path.join(BASE_DIR, "trained_rules.json")
SYNC_INTERVAL_SECONDS = 720.0  # 12 minutes


def load_trained_rules() -> list[dict[str, Any]]:
    if not os.path.exists(TRAINED_RULES_PATH):
        return []
    try:
        with open(TRAINED_RULES_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except Exception as err:
        print(f"[TRAIN ERR] Could not load trained_rules.json: {err}")
        return []


def save_trained_rules(rules: list[dict[str, Any]]) -> None:
    try:
        with open(TRAINED_RULES_PATH, "w", encoding="utf-8") as f:
            json.dump(rules, f, indent=2, ensure_ascii=False)
    except Exception as err:
        print(f"[TRAIN ERR] Could not save trained_rules.json: {err}")


def create_rule(
    trigger: str,
    action_or_response: str,
    category: str = "Custom",
    lang: str = "HING",
    scope: str = "local",
    enabled: bool = True,
) -> dict[str, Any]:
    return {
        "id": str(uuid.uuid4()),
        "trigger": trigger.strip(),
        "action_or_response": action_or_response.strip(),
        "category": (category or "Custom").strip(),
        "lang": (lang or "HING").upper(),
        "scope": "global" if scope == "global" else "local",
        "enabled": bool(enabled),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }


def is_spoken_training_command(raw_text: str) -> bool:
    t = (raw_text or "").strip().lower()
    if not t:
        return False
    return bool(
        re.search(
            r"\b(?:seekho|sikho|yaad\s+rakhna|yaad\s+rakho|train\s*:?|teach\s*:?|remember\s*:?)\b"
            r"|सीखो|याद\s+रखना|याद\s+रखो|ट्रेन",
            t,
        )
    )


def parse_spoken_training_rule(raw_text: str, lang_code: str = "HING") -> dict[str, Any]:
    """
    Extract a structured {trigger, action_or_response, category, lang} rule from
    spoken Hindi / Hinglish / English text.
    """
    cleaned = re.sub(
        r"^(?:hey\s+|hi\s+|ok\s+|okay\s+)?(?:pulse\s*[,:-]?\s*)?(?:seekho|sikho|yaad\s+rakhna|yaad\s+rakho|train|teach|remember|सीखो|याद\s+रखना|याद\s+रखो|ट्रेन)\s*[:,-]?\s*",
        "",
        (raw_text or "").strip(),
        flags=re.IGNORECASE,
    ).strip()

    # Pattern 1: "jab main X boloon/bolu/kahoon to Y karna/karo"
    m = re.match(
        r"^(?:jab\s+main|jab|जब\s+मैं|जब)\s+(.+?)\s+(?:boloon|bolu|bataoon|kahoon|kahu|बोलूँ|बोलूं|कहूँ|कहूं)\s+(?:to|toh|then|तो)\s+(.+)$",
        cleaned,
        flags=re.IGNORECASE,
    )
    if m:
        return create_rule(m.group(1), m.group(2), category="Workflow", lang=lang_code)

    # Pattern 2: "when I say X, do/reply Y"
    m2 = re.match(
        r"^(?:when\s+i\s+say|if\s+i\s+say)\s+(.+?)\s*(?:,|then)\s*(?:do|say|reply|open)?\s*(.+)$",
        cleaned,
        flags=re.IGNORECASE,
    )
    if m2:
        return create_rule(m2.group(1), m2.group(2), category="Workflow", lang=lang_code)

    # Pattern 3: explicit arrow "X -> Y"
    if "->" in cleaned:
        left, right = cleaned.split("->", 1)
        if left.strip() and right.strip():
            return create_rule(left, right, category="Custom", lang=lang_code)

    # Fallback: general behavior / preference rule
    return create_rule("Always remember", cleaned or raw_text, category="Behavior", lang=lang_code)


def match_trained_rule(raw_text: str, rules: list[dict[str, Any]]) -> dict[str, Any] | None:
    low = re.sub(r"[।.,!?]+", " ", (raw_text or "").strip().lower())
    low = re.sub(r"\s+", " ", low).strip()
    if not low:
        return None
    for rule in rules:
        if not rule.get("enabled", True):
            continue
        trig = re.sub(r"[।.,!?]+", " ", str(rule.get("trigger", "")).strip().lower())
        trig = re.sub(r"\s+", " ", trig).strip()
        if not trig or trig == "always remember":
            continue
        if low == trig or (len(trig) >= 4 and trig in low):
            return rule
    return None


def format_rules_for_prompt(rules: list[dict[str, Any]]) -> str:
    active = [r for r in rules if r.get("enabled", True)]
    if not active:
        return ""
    lines = ["LEARNED USER & GLOBAL RULES (FOLLOW STRICTLY):"]
    for r in active[-30:]:
        trig = str(r.get("trigger", "")).strip()
        resp = str(r.get("action_or_response", "")).strip()
        if trig and resp:
            scope = "GLOBAL" if r.get("scope") == "global" else "LOCAL"
            lines.append(f"- [{scope}] When user says/asks '{trig}': {resp}")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Supabase Global Rules Cloud Sync (public.pulse_global_rules)
# ---------------------------------------------------------------------------

def _supabase_headers(anon_key: str, access_token: str = "") -> dict[str, str]:
    headers = {
        "apikey": anon_key,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    else:
        headers["Authorization"] = f"Bearer {anon_key}"
    return headers


def fetch_global_rules(
    supabase_url: str,
    supabase_anon_key: str,
    access_token: str = "",
) -> tuple[bool, list[dict[str, Any]], str]:
    base = (supabase_url or "").strip().rstrip("/")
    key = (supabase_anon_key or "").strip()
    if not base or not key:
        return False, [], "Supabase URL/Key not configured in .env."
    url = f"{base}/rest/v1/pulse_global_rules?select=*&enabled=eq.true&order=created_at.desc"
    req = urllib.request.Request(url, headers=_supabase_headers(key, access_token), method="GET")
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            rows = json.loads(resp.read().decode("utf-8"))
        if not isinstance(rows, list):
            return False, [], "Unexpected response format."
        normalized: list[dict[str, Any]] = []
        for r in rows:
            normalized.append({
                "id": str(r.get("id") or uuid.uuid4()),
                "trigger": str(r.get("trigger_phrase") or r.get("trigger") or "").strip(),
                "action_or_response": str(r.get("action_or_response") or "").strip(),
                "category": str(r.get("category") or "Global"),
                "lang": str(r.get("lang") or "HING").upper(),
                "scope": "global",
                "enabled": bool(r.get("enabled", True)),
                "created_at": str(r.get("created_at") or datetime.now(timezone.utc).isoformat()),
            })
        return True, normalized, f"Synced {len(normalized)} global rule(s)."
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")[:200]
        return False, [], f"HTTP {err.code}: {body}"
    except Exception as err:
        return False, [], str(err)


def publish_global_rule(
    rule: dict[str, Any],
    supabase_url: str,
    supabase_anon_key: str,
    access_token: str = "",
) -> tuple[bool, str]:
    base = (supabase_url or "").strip().rstrip("/")
    key = (supabase_anon_key or "").strip()
    if not base or not key:
        return False, "Supabase URL/Key not configured in .env."
    url = f"{base}/rest/v1/pulse_global_rules"
    payload = {
        "id": rule["id"],
        "trigger_phrase": rule["trigger"],
        "action_or_response": rule["action_or_response"],
        "category": rule.get("category", "Global"),
        "lang": rule.get("lang", "HING"),
        "enabled": bool(rule.get("enabled", True)),
    }
    headers = _supabase_headers(key, access_token)
    headers["Prefer"] = "resolution=merge-duplicates,return=minimal"
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=10) as _resp:
            pass
        print(f"[SYNC] Published global rule: {rule['trigger']!r}")
        return True, "Published globally to all Pulse users."
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")[:200]
        print(f"[SYNC ERR] Publish HTTP {err.code}: {body}")
        return False, f"HTTP {err.code}: {body}"
    except Exception as err:
        print(f"[SYNC ERR] Publish failed: {err}")
        return False, str(err)


def merge_rules(local_rules: list[dict[str, Any]], global_rules: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_id: dict[str, dict[str, Any]] = {}
    for r in local_rules:
        if r.get("scope") != "global":
            by_id[str(r.get("id"))] = r
    for g in global_rules:
        by_id[str(g.get("id"))] = g
    return sorted(by_id.values(), key=lambda x: str(x.get("created_at", "")), reverse=True)


def start_global_sync_loop(
    get_creds_fn: Callable[[], tuple[str, str, str]],
    on_synced_fn: Callable[[list[dict[str, Any]], str], None],
    interval_sec: float = SYNC_INTERVAL_SECONDS,
) -> threading.Event:
    stop_event = threading.Event()

    def _loop() -> None:
        # Initial sync shortly after startup
        if stop_event.wait(3.0):
            return
        while not stop_event.is_set():
            sb_url, sb_key, token = get_creds_fn()
            if sb_url and sb_key:
                ok, remote, msg = fetch_global_rules(sb_url, sb_key, token)
                if ok:
                    merged = merge_rules(load_trained_rules(), remote)
                    save_trained_rules(merged)
                    on_synced_fn(merged, msg)
            if stop_event.wait(interval_sec):
                break

    threading.Thread(target=_loop, name="PulseGlobalSync", daemon=True).start()
    return stop_event
