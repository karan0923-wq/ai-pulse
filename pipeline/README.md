# AI Pulse — Stubbed Ingestion Pipeline

This folder provides a production-ready blueprint for keeping **AI Pulse** updated automatically using RSS feeds, official changelog watchers, and benchmark leaderboard snapshots.

## Files
- `sources.json`: Declarative source registry covering OpenAI, Anthropic, Google Gemini, Perplexity, Meta AI, DeepSeek, Mistral, Artificial Analysis, LMArena/OpenLM, and Claude Code releases.
- `ingest.mjs`: Runnable Node.js ESM script implementing parser strategy hooks, SHA-256 content-hash deduplication, and Supabase PostgREST upsert scaffolding.
- `github-action.example.yml`: Copy into `.github/workflows/ai-pulse-ingest.yml` to execute every 6 hours.

## Running Locally
```bash
npm run ingest:dry
```

## Wiring Live Data into Supabase
1. Apply [`../supabase/schema.sql`](../supabase/schema.sql) in your Supabase project SQL editor.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env.local` for the frontend dashboard (read-only public RLS).
3. Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as CI secrets for scheduled writes.
4. Replace the stubbed parser functions in `ingest.mjs` with `fetch()` + `fast-xml-parser` / `cheerio` (respecting `ETag`, `Last-Modified`, `robots.txt`, and official API terms).
