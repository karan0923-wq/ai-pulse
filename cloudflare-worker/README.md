# AI Pulse — Cloudflare Worker Gemini Proxy

Deploy this single-file Worker so all **AI Pulse** web app and **Desktop Agent** users can use AI Chat, Voice, and Vision without entering their own API key.

## Quick Deploy (Windows PowerShell)

```powershell
cd cloudflare-worker
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

Copy the deployed URL (e.g., `https://ai-pulse-proxy.<your-subdomain>.workers.dev`) and add it to:
- **AI Pulse Web App (`.env.local` / Cloudflare Pages env vars):** `VITE_AI_PROXY_URL=https://...`
- **Desktop Agent (`ai-pulse-desktop-agent/.env`):** `AI_PROXY_URL=https://...`
