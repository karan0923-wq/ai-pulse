# AI Pulse Desktop Agent (Windows)

A lightweight, standalone Python voice agent that stays on top of all windows, sees your live screen, listens in **Hindi / Hinglish / English**, speaks in a **female voice** (`hi-IN-SwaraNeural` via Edge-TTS with Windows `pyttsx3` fallback), and controls your mouse, keyboard, and browser using **Gemini Vision**.

> **Note:** This folder is completely separate from the `ai-pulse` web app.

## Features
- **Always-on-top dark floating mini-mic pill** (draggable, built with `tkinter`)
- **Mic Toggle**, **Stop / Abort**, and **Close (`×`)** buttons with live status (*"Sun rahi hoon..."*, *"Dekh rahi hoon..."*, *"Click kar rahi hoon..."*)
- **Strict feminine Hindi/Hinglish persona** (*"kar rahi hoon"*, *"khol rahi hoon"*, *"dekh rahi hoon"*)
- **Gemini Vision JSON action loop** supporting:
  - `click` (`x`, `y`)
  - `double_click` (`x`, `y`)
  - `type` (`text`, `press_enter`)
  - `scroll` (`direction`, `amount`)
  - `hotkey` (`keys`, e.g., `["alt", "left"]` for Back)
  - `open_url` (`url`, strictly `http`/`https`)
  - `done` (`reply` spoken aloud)
- **Built-in Safety:** `pyautogui.FAILSAFE = True` — slam your mouse cursor into the **top-left corner** of your screen to abort immediately at any time.

## One-Click Launch (No PowerShell Needed)

Simply **double-click `Start-AI-Pulse-Agent.bat`** inside this folder!
- Automatically uses `.venv` if present (or system Python).
- Installs missing packages on first run automatically.
- Starts the floating glass mic orb immediately with no PowerShell commands.

### Optional: Bundle as a Standalone `.exe`
```powershell
pip install pyinstaller
pyinstaller --noconsole --onefile --name AIPulseAgent main.py
```

## Windows Setup & Run (Developer)

Open **PowerShell** inside this folder (`ai-pulse-desktop-agent`):

```powershell
# 1. Create and activate a virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Install dependencies
pip install -r requirements.txt

# 3. Configure your Gemini API key
Copy-Item .env.example .env
notepad .env
# Paste your key after GEMINI_API_KEY=

# 4. Run the floating desktop agent
python main.py
```

## Tips & Troubleshooting
- **PyAudio install issue on Python 3.12/3.13:** Run `pip install pipwin; pipwin install pyaudio` or install a matching prebuilt wheel for your Python version.
- **Change speech language:** Edit `STT_LANG` in `.env` (`en-IN` for English/Hinglish Latin script, or `hi-IN` for pure Hindi).
- **Emergency Stop:** Click **Stop** on the floating pill, or quickly move your mouse cursor to the **top-left corner (0, 0)** of your screen.
