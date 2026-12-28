/**
 * AI Pulse — Cloudflare Worker Backend Proxy for Gemini API
 *
 * Keeps the owner's GEMINI_API_KEY strictly server-side as a Worker Secret.
 * Supports:
 * - CORS for AI Pulse web app (https://aipulseweb.in) & local desktop agent
 * - Text chat ({ prompt }) and multimodal Vision ({ parts: [{ type: 'text' | 'image', ... }] })
 * - Basic per-IP rate limiting + payload size validation
 * - Automatic 3.x Flash model fallback on 429 / 503 / 404
 *
 * Deploy:
 *   cd cloudflare-worker
 *   npx wrangler secret put GEMINI_API_KEY
 *   npx wrangler deploy
 */

const DEFAULT_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
];

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQ = 30;
const MAX_BODY_BYTES = 6 * 1024 * 1024; // 6 MB

// Simple in-isolate per-IP sliding window tracker
const ipBuckets = new Map();

function isAllowedOrigin(origin) {
  if (!origin) return true; // Desktop agent / curl without Origin header
  try {
    const u = new URL(origin);
    if (u.hostname === 'aipulseweb.in' || u.hostname.endsWith('.aipulseweb.in')) return true;
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    if (u.hostname.endsWith('.pages.dev') || u.hostname.endsWith('.workers.dev')) return true;
  } catch {
    return false;
  }
  return false;
}

function corsHeaders(origin) {
  const allow = origin && isAllowedOrigin(origin) ? origin : 'https://aipulseweb.in';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function checkRateLimit(ip) {
  const now = Date.now();
  const prev = ipBuckets.get(ip) || [];
  const fresh = prev.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (fresh.length >= RATE_LIMIT_MAX_REQ) {
    ipBuckets.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  ipBuckets.set(ip, fresh);
  // Periodic light cleanup
  if (ipBuckets.size > 500) {
    for (const [k, arr] of ipBuckets.entries()) {
      const kept = arr.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (kept.length === 0) ipBuckets.delete(k);
      else ipBuckets.set(k, kept);
    }
  }
  return true;
}

function buildGeminiContents(payload) {
  if (Array.isArray(payload.parts) && payload.parts.length > 0) {
    const parts = [];
    for (const item of payload.parts) {
      if (!item || typeof item !== 'object') continue;
      if (item.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
        parts.push({ text: item.text });
      } else if (item.type === 'image' && typeof item.data === 'string' && item.data.length > 0) {
        parts.push({
          inlineData: {
            mimeType: typeof item.mime_type === 'string' ? item.mime_type : 'image/jpeg',
            data: item.data,
          },
        });
      }
    }
    if (parts.length > 0) return [{ role: 'user', parts }];
  }
  if (typeof payload.prompt === 'string' && payload.prompt.trim()) {
    return [{ role: 'user', parts: [{ text: payload.prompt }] }];
  }
  return null;
}

function extractReplyText(json) {
  const candidates = json?.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return '';
  const parts = candidates[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();
}

const OWNER_EMAIL = 'homehouse0923@gmail.com';

async function verifyUltraProAccess(request, env) {
  const supabaseUrl = (env.SUPABASE_URL || '').replace(/\/$/, '');
  const supabaseKey = (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || '').trim();
  // If Supabase secrets aren't configured on this Worker yet, allow basic proxy operation
  if (!supabaseUrl || !supabaseKey) {
    return { ok: true, reason: 'no_supabase_gate_configured' };
  }

  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Sign in with an active Ultra Pro account to use managed AI proxy.' };
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Missing bearer token.' };
  }

  try {
    // 1. Verify JWT with Supabase Auth (never trust client-sent email!)
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: supabaseKey },
    });
    if (!userRes.ok) {
      return { ok: false, status: 401, error: 'Invalid or expired session. Please sign in again.' };
    }
    const userJson = await userRes.json();
    const email = String(userJson?.email || '').trim().toLowerCase();
    if (!email) {
      return { ok: false, status: 401, error: 'Authenticated account has no verified email.' };
    }
    if (email === OWNER_EMAIL) {
      return { ok: true, email, plan: 'owner' };
    }

    // 2. Verify active ultra_pro grant in public.pro_grants
    const grantRes = await fetch(
      `${supabaseUrl}/rest/v1/pro_grants?select=plan,expires_at&email=eq.${encodeURIComponent(email)}&limit=1`,
      {
        headers: {
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY ? env.SUPABASE_SERVICE_ROLE_KEY : token}`,
          apikey: supabaseKey,
        },
      }
    );
    if (!grantRes.ok) {
      return { ok: false, status: 403, error: 'Could not verify Ultra Pro subscription status.' };
    }
    const rows = await grantRes.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) {
      return { ok: false, status: 403, error: 'Ultra Pro subscription required for managed AI proxy.' };
    }
    const isUltra = String(row.plan || '').toLowerCase() === 'ultra_pro';
    const isActive = !row.expires_at || Date.parse(row.expires_at) > Date.now();
    if (!isUltra || !isActive) {
      return { ok: false, status: 403, error: 'Active Ultra Pro plan required. Pro users can enter their own BYOK API key.' };
    }
    return { ok: true, email, plan: 'ultra_pro' };
  } catch (err) {
    return { ok: false, status: 502, error: err instanceof Error ? err.message : 'Auth check failed.' };
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const headers = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (request.method === 'GET') {
      return new Response(
        JSON.stringify({ ok: true, service: 'ai-pulse-gemini-proxy', models: DEFAULT_MODELS }),
        { status: 200, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }

    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    if (!isAllowedOrigin(origin)) {
      return new Response(JSON.stringify({ error: 'Origin not allowed' }), {
        status: 403,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!checkRateLimit(clientIp)) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please wait a minute.' }), {
        status: 429,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    // Server-side Ultra Pro entitlement check (never trust client-side plan flags)
    const ultraCheck = await verifyUltraProAccess(request, env);
    if (!ultraCheck.ok) {
      return new Response(JSON.stringify({ error: ultraCheck.error }), {
        status: ultraCheck.status || 403,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const apiKey = (env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'Proxy secret GEMINI_API_KEY is not configured.' }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return new Response(JSON.stringify({ error: 'Payload too large (max 6 MB).' }), {
        status: 413,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    let payload;
    try {
      const rawText = await request.text();
      if (rawText.length > MAX_BODY_BYTES) {
        return new Response(JSON.stringify({ error: 'Payload too large.' }), {
          status: 413,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }
      payload = JSON.parse(rawText);
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON body.' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const contents = buildGeminiContents(payload);
    if (!contents) {
      return new Response(JSON.stringify({ error: 'Missing prompt or parts.' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const requestedModel = typeof payload.model === 'string' ? payload.model.trim() : '';
    const modelOrder = [
      ...(requestedModel ? [requestedModel] : []),
      ...DEFAULT_MODELS.filter((m) => m !== requestedModel),
    ];

    const geminiBody = {
      contents,
      generationConfig: {
        temperature: payload.json_mode ? 0.15 : 0.35,
        ...(payload.json_mode ? { responseMimeType: 'application/json' } : {}),
      },
    };
    if (typeof payload.system_instruction === 'string' && payload.system_instruction.trim()) {
      geminiBody.systemInstruction = {
        parts: [{ text: payload.system_instruction.trim() }],
      };
    }

    let lastStatus = 502;
    let lastError = 'Upstream Gemini error';

    for (const model of modelOrder) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(geminiBody),
        });
        if (res.ok) {
          const data = await res.json();
          const text = extractReplyText(data);
          return new Response(JSON.stringify({ text, reply: text, model }), {
            status: 200,
            headers: { ...headers, 'Content-Type': 'application/json' },
          });
        }
        lastStatus = res.status;
        lastError = await res.text();
        if (![400, 404, 429, 500, 503].includes(res.status)) {
          break;
        }
      } catch (err) {
        lastStatus = 502;
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    return new Response(
      JSON.stringify({ error: lastError.slice(0, 400), status: lastStatus }),
      { status: lastStatus, headers: { ...headers, 'Content-Type': 'application/json' } }
    );
  },
};
