# AI Pulse — Frontier Model Intelligence & Updates Dashboard

A responsive web dashboard that tracks major AI models, benchmarks, pricing, capabilities, and official release updates across **OpenAI (ChatGPT)**, **Google (Gemini / Gemma)**, **Anthropic (Claude)**, **Perplexity**, **Meta / Muse (Llama)**, **DeepSeek**, **xAI (Grok)**, **Mistral AI**, **Alibaba Qwen**, **Moonshot AI (Kimi)**, and **Zhipu AI (GLM)**.

## What's Included

1. **Top KPI Strip**: Live reactive metrics for total tracked models (proprietary vs. open-weights breakdown), latest release date, #1 overall chat/reasoning model (AA Intelligence Index v5.1 + Arena Elo leader), and fastest low-latency option (TTFT & tok/s).
2. **Rankings & Benchmarks Table**: Sortable and filterable by Model, Provider, AA Intelligence Index v5.1 / Arena Elo toggle, Coding, Vision, Context Window, Latency (TTFT & throughput), Pricing Tier ($/1M in/out), License (Proprietary vs. Open), and Modality chips. Every row includes a source tag, confidence dot (verified vs. estimated sub-scores), and last verified date. Select up to 4 rows to open the **Side-by-Side Comparison Modal**, or click any row for the **Model Detail Drawer** (API ID copy, benchmark bars, strengths/limitations, and interactive cost calculator).
3. **Updates & Changelog Feed**: Filterable by provider, category (`Reasoning`, `Coding`, `Search`, `Multimodal`, `Agents`, `Pricing`), date range (7d/30d/90d/custom), keyword search, and saved bookmarks, linking directly to official provider release notes.
4. **Capability Matrix ("Which AI for What?")**: Interactive workflow cards (Deep Research, Coding Agents, Long Context, Image & Video, Voice & Realtime, Low Cost / High Volume, Local / Open-Weights, Reasoning & Science) showing top pick, runner-up, best value, best open-weights option, sample task cost estimates, routing tips, and a full **Models × Capabilities Heatmap**.
5. **Analytics & Spend Simulator**: Recharts scatter plot (Intelligence vs. Price Pareto frontier on a log scale), switchable leaderboard bar chart, changelog velocity chart, and interactive monthly API cost simulator.
6. **Data Layer, Admin/Import Drawer & Stubbed Pipeline**:
   - Clean JSON seed data under [`src/data/`](src/data/)
   - Production Supabase / PostgreSQL DDL in [`supabase/schema.sql`](supabase/schema.sql) + optional PostgREST client adapter in [`src/lib/supabase.ts`](src/lib/supabase.ts)
   - Slide-over **Admin / Import Drawer** to paste or upload CSV/JSON updates with live validation, diff preview (`new` vs. `update`), instant browser-persisted import, CSV/JSON export, reset to seed, and simulated pipeline dry-run
   - Stubbed RSS/changelog/leaderboard ingestion pipeline in [`pipeline/`](pipeline/)

## Getting Started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

Run a live sync or dry-run from the CLI:

```bash
npm run ingest:dry    # Fetch live feeds and print summary (no file writes)
npm run ingest:live   # Fetch live feeds and write data/live-sync.json (+ optional Supabase upsert)
```

## Install on Your Laptop & Phone (Private)

- **Windows Laptop — Always Live (Recommended)**: Double-click [`Setup-Laptop-Always-Live.bat`](Setup-Laptop-Always-Live.bat) once. It adds a silent Windows Startup shortcut (`Start-AI-Pulse-Silent.vbs`) bound strictly to `127.0.0.1` so live syncing runs automatically on every login with no terminal window, plus a standalone **AI Pulse** Desktop app shortcut. Use [`Stop-AI-Pulse.bat`](Stop-AI-Pulse.bat) to pause or [`Remove-Laptop-AutoStart.bat`](Remove-Laptop-AutoStart.bat) to undo cleanly anytime.
- **Manual Windows Start**: Double-click [`Start-AI-Pulse.bat`](Start-AI-Pulse.bat) (private `127.0.0.1` mode), then click **Get App** in the header (or Chrome/Edge's address-bar install icon) to install AI Pulse as a desktop app.
- **iPhone & Android (same private home Wi-Fi)**: Double-click [`Start-AI-Pulse-Phone.bat`](Start-AI-Pulse-Phone.bat) (or run `npm run start:phone`), open the displayed `http://192.168.x.x:4173` URL on your phone, and choose **Share → Add to Home Screen** (iOS Safari) or **⋮ → Add to Home screen** (Android Chrome).
- **Standalone Offline Copy**: Click **Get App → Download Offline App** to save a single self-contained `AI-Pulse-Offline-YYYY-MM-DD.html` file with all CSS, JS, charts, 11 AI logos, and the latest live data baked inside.

## Automatic Updates (Always Fresh)

When served with `npm run preview` (or `npm run dev`), [`scripts/serve.mjs`](scripts/serve.mjs) runs a real background auto-sync scheduler powered by [`pipeline/syncEngine.mjs`](pipeline/syncEngine.mjs):

- **Syncs immediately on startup** and automatically on a recurring interval (default: **every 15 minutes**, changeable live from the **Auto** control in the header: `1m`, `5m`, `15m`, `30m`, `1h`, or `6h`).
- Pulls live pricing, context windows, and newly launched models from the public **OpenRouter Models API** plus official **OpenAI News RSS**, **Anthropic Claude Code Atom**, **Google AI Blog RSS**, **Google DeepMind RSS**, **Hugging Face RSS**, **Gemini JS SDK**, **Mistral TS SDK**, and **Ollama Releases**.
- **Preserves** curated verified benchmark scores (AA v5.1, Arena Elo) and your manual CSV/JSON browser imports (highest precedence).
- The browser tab polls `/api/sync/status` every 20s and updates KPIs, rankings, charts, and changelog cards automatically in place without needing a manual page refresh.

## Optional: Connect Live Supabase

1. Run [`supabase/schema.sql`](supabase/schema.sql) inside your Supabase SQL Editor.
2. Copy `.env.example` to `.env.local` and set:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
   ```
3. Restart `npm run dev` — the frontend automatically hydrates from Supabase when configured and falls back cleanly to local seed JSON + `localStorage` otherwise.

## Note on Windows Application Control Compatibility

This project uses a pure-JS / WebAssembly build pipeline (`tsc` + `@rollup/wasm-node` + `tailwindcss@3.4` + `postcss` in [`scripts/build.mjs`](scripts/build.mjs)) with zero unsigned native `.node` or `.exe` binaries, so it builds and runs cleanly on Windows environments with Smart App Control / WDAC policies enabled and on Node v26+.

## Data Transparency

The bundled seed snapshot reflects publicly available benchmarks, pricing, and changelog updates as of **December 20, 2026**. Rows tagged with an amber indicator include estimated latency, throughput, or comparative sub-scores where standardized public numbers are not uniformly published.
