# AI Pulse

**Frontier AI Model Intelligence, Live Rankings & Voice-Controlled Desktop Companion**

[![Live App](https://img.shields.io/badge/Live%20App-aipulseweb.in-0ea5e9?style=flat-square)](https://aipulseweb.in)
[![License: MIT](https://img.shields.io/badge/License-MIT-00e5a0?style=flat-square)](#license)
[![Windows Agent](https://img.shields.io/badge/Desktop%20Agent-AI--Pulse--Agent.exe-6366f1?style=flat-square)](#download--install-ai-pulse-agentexe)

**[Open AI Pulse → https://aipulseweb.in](https://aipulseweb.in)**

AI Pulse is a fast, glassmorphic AI observatory and companion platform combining:
1. A **live web dashboard** tracking frontier AI models, benchmarks, pricing, release updates, capability comparisons, prompt tools, and real-world ideas.
2. **Pulse (`AI-Pulse-Agent.exe`)**, a lightweight Windows voice & computer-use companion that connects directly to the web app's unified dashboard via a localhost bridge (`http://127.0.0.1:8765`).

---

## Screenshots & Demo

> Replace the placeholders below with your latest screenshots or demo GIF.

| Web Observatory (Dark / Light Glass UI) | Unified Voice Assistant & Connectors |
| :---: | :---: |
| `![AI Pulse Dashboard](./docs/screenshots/dashboard-preview.png)` | `![Pulse Voice & Connectors](./docs/screenshots/voice-panel-preview.png)` |

**Demo GIF Placeholder:**
```markdown
![AI Pulse Desktop Agent Demo](./docs/screenshots/pulse-demo.gif)
```

---

## Key Features

### Web Observatory (`https://aipulseweb.in`)
- **Live KPI Strip & Model Rankings:** Sortable, filterable benchmarks (AA Intelligence Index, Arena Elo, Coding, Vision, Context Window, Latency, Throughput, Pricing, and License).
- **Verified Updates & Release Feed:** Automated live sync pulling newly launched models and official announcements from OpenRouter and provider RSS/Atom feeds.
- **Side-by-Side Comparison & Capability Matrix:** Compare up to 4 models head-to-head and explore workflow recommendations ("Which AI for What?").
- **3D Frosted Glass Design:** Polished **Obsidian Dark** and **Porcelain Light** themes with responsive desktop/mobile navigation and PWA install support.
- **Secure Cloud Backend:** Authentication, access tiers (`Free`, `Pro`, `Ultra Pro`), and global training rules powered by **Supabase** with Row Level Security (RLS) and a **Cloudflare Worker** managed AI proxy.

### Pulse Desktop Agent (`AI-Pulse-Agent.exe`)
- **Silent Background Daemon:** Runs cleanly with a minimal floating Pulse Orb — no separate terminal window or static browser tab.
- **Unified Web Control Panel:** Manage settings, permissions, installed app connectors, and voice history directly inside **Account Settings → Voice Assistant** on `https://aipulseweb.in`.
- **Natural Multi-Language Voice:** Supports **Hindi (`hi-IN`)**, **Hinglish**, and **English (`en-IN`)** with synced STT, AI prompt rules, and neural `edge-tts` voices (`Swara` / `Madhur` / `Neerja` / `Prabhat`).
- **Low-Latency System Control:** Instant local shortcuts (tabs, scroll, copy/cut/paste, media controls, explicit Chrome/Edge routing) plus normalized `0–1000` Vision actions with rolling memory.
- **Safety First:**
  - First-time **Permission Onboarding** checklist (`Microphone`, `Screen Vision`, `Mouse & Keyboard`, `App Connectors`).
  - **On-Demand App Scan** — nothing is scanned until you click **Allow & Scan Installed Apps**.
  - **Approval Gate** for destructive actions (closing windows, deleting text/items, exiting Pulse).
  - Global emergency hotkeys: **`Ctrl+Shift+Esc`** (halt automation) and **`Ctrl+Shift+X`** (instant exit).

---

## Download & Install `AI-Pulse-Agent.exe`

1. Download the latest Windows executable from GitHub Releases:
   - **[Download AI-Pulse-Agent.exe (Latest Release)](https://github.com/karan0923-wq/ai-pulse/releases/latest/download/AI-Pulse-Agent.exe)**
   - Optional checksum verification: each release also includes `AI-Pulse-Agent.exe.sha256`.
2. Double-click **`AI-Pulse-Agent.exe`** to start Pulse silently (a small floating Orb appears in the bottom-right corner).
   > **Note (Windows SmartScreen):** Because releases are currently unsigned while code signing via SignPath Foundation is pending, Windows may show *"Windows protected your PC"*. Click **More info → Run anyway** only if you downloaded the file directly from this repository's official Releases page.
3. Open **[https://aipulseweb.in](https://aipulseweb.in)**, sign in, and go to **Account Settings → Voice Assistant**.
   - You will see the live **`PC Connected`** indicator.
   - Complete the one-time **Permission Onboarding** card and (optionally) click **Allow & Scan Installed Apps** under **Connectors**.

---

## Local Bridge API (`http://127.0.0.1:8765`)

When `AI-Pulse-Agent.exe` is running, it exposes a localhost-only HTTP bridge with CORS restricted to `aipulseweb.in` and `localhost` so the web app can communicate directly with your PC without sending local config to external servers:

| Method & Endpoint | Description |
| :--- | :--- |
| `GET /status` | Live state (`connected`, `agent_running`, `active_lang`, `muted`, `voice_name`, permissions, onboarding flags). |
| `GET /apps` | Returns core connectors and scanned Windows apps (empty until `app_scan_allowed` is granted). |
| `POST /apps/scan` | Grants app scan permission, scans Start Menu / Registry / Program Files, and returns the sorted list. |
| `POST /apps/revoke` | Revokes app scan permission and clears the cached list. |
| `POST /apps/toggle` | Persists a core connector or installed app ON/OFF state to `pulse_config.json`. |
| `GET /history` | Returns recent voice commands and Pulse replies. |
| `POST /history/clear` | Clears saved voice command history. |
| `POST /settings` | Updates language (`HI`/`HING`/`EN`), voice gender, speech rate, browser preference, wake word, and safety toggles. |
| `POST /permissions` | Saves first-time onboarding consent and per-capability toggles to `pulse_config.json`. |
| `GET /rules` / `POST /rules` | Reads or manages learned rules (global cloud rule writes are owner-gated via RLS). |

---

## Development Setup

### Web App
```bash
npm install
npm run dev       # Start local dev server
npm run build     # Type-check & build production bundle
```

### Live Data Sync Pipeline
```bash
npm run ingest:dry   # Fetch live feeds without writing files
npm run ingest:live  # Update data/live-sync.json (+ optional Supabase upsert)
```

### Desktop Agent (Python 3.12+, Windows)
```powershell
cd ai-pulse-desktop-agent
pip install -r requirements.txt
python main.py
```

### Automated Releases (CI/CD)
Pushing a version tag (`v*`, e.g., `v2.0.1`) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml), which builds `AI-Pulse-Agent.exe` on `windows-latest` with PyInstaller, generates a SHA-256 checksum, and publishes both to GitHub Releases. The workflow is pre-structured for **SignPath Foundation** code signing.

---

## Configuration & Privacy

- Copy `.env.example` to `.env.local` (web app) or `ai-pulse-desktop-agent/.env` (desktop agent) for optional custom configuration.
- **Never commit** `.env`, `.env.local`, `pulse_config.json`, `pulse_history.json`, or `trained_rules.json` (protected via `.gitignore`).
- All database schema and Row Level Security policies live in [`supabase/schema.sql`](supabase/schema.sql).

---

## License

This project is released under the **MIT License**. See [LICENSE](LICENSE) for details (or include a standard MIT License file at the repository root if distributing externally).

---

Built by **Karan** · [https://aipulseweb.in](https://aipulseweb.in)
