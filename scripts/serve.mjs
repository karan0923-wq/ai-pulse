/**
 * AI Pulse — Auto-Updating Private Server, PWA Host & Live Sync API
 * Serves dist/ (including manifest, sw.js, icons, offline HTML download)
 * AND runs scheduled real live feed syncs via pipeline/syncEngine.mjs.
 *
 * Host mode:
 *   Default: HOST=127.0.0.1 (private to this laptop only)
 *   Phone on same Wi-Fi: HOST=0.0.0.0 (via `npm run start:phone` or Start-AI-Pulse-Phone.bat)
 */
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  readCachedLiveSnapshot,
  readSyncConfig,
  runLiveSync,
  saveSyncConfig,
} from '../pipeline/syncEngine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT ?? 4173);
const HOST = process.env.HOST ?? '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

let syncConfig = { enabled: true, intervalMinutes: 15 };
let cachedSnapshot = null;
let syncing = false;
let activePromise = null;
let timerHandle = null;
let nextSyncAt = null;
let lastError = null;

function getLanUrls() {
  const urls = [];
  const interfaces = os.networkInterfaces();
  for (const list of Object.values(interfaces)) {
    for (const addr of list ?? []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        urls.push(`http://${addr.address}:${PORT}`);
      }
    }
  }
  return urls;
}

function scheduleTimer() {
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
  if (!syncConfig.enabled) {
    nextSyncAt = null;
    return;
  }
  const intervalMs = syncConfig.intervalMinutes * 60 * 1000;
  nextSyncAt = new Date(Date.now() + intervalMs).toISOString();
  timerHandle = setInterval(() => {
    void triggerSync('scheduled').catch(() => {});
  }, intervalMs);
}

async function triggerSync(reason = 'manual') {
  if (activePromise) return activePromise;
  syncing = true;
  lastError = null;
  console.log(`[auto-sync] Starting ${reason} sync across live AI feeds...`);

  activePromise = (async () => {
    try {
      const snapshot = await runLiveSync({ writeToDisk: true });
      // Preserve last good OpenRouter models/prices if a single scheduled tick hit a transient error
      if (cachedSnapshot) {
        const orStatus = snapshot.sourceStatuses.find((s) => s.id === 'src-openrouter-models');
        if (orStatus && orStatus.lastStatus !== 'ok' && cachedSnapshot.newModels?.length) {
          snapshot.newModels = cachedSnapshot.newModels;
          snapshot.pricePatches = cachedSnapshot.pricePatches;
          snapshot.summary.discoveredNewModels = cachedSnapshot.newModels.length;
          snapshot.summary.patchedSeedModels = cachedSnapshot.pricePatches.length;
        }
      }
      cachedSnapshot = snapshot;
      console.log(
        `[auto-sync] Complete (${reason}): ${snapshot.summary.sourcesOk}/${
          snapshot.summary.sourcesOk + snapshot.summary.sourcesFailed
        } feeds OK, ${snapshot.summary.discoveredNewModels} new models, ${
          snapshot.summary.patchedSeedModels
        } price updates, ${snapshot.summary.liveUpdatesCount} changelog items (${snapshot.durationMs}ms).`
      );
      return snapshot;
    } catch (err) {
      lastError = err?.message ?? 'Sync failed';
      console.error(`[auto-sync] Error (${reason}):`, lastError);
      throw err;
    } finally {
      syncing = false;
      activePromise = null;
      if (syncConfig.enabled) {
        nextSyncAt = new Date(Date.now() + syncConfig.intervalMinutes * 60 * 1000).toISOString();
      }
    }
  })();

  return activePromise;
}

function buildPayload() {
  return {
    serverMode: 'live-node',
    enabled: syncConfig.enabled,
    intervalMinutes: syncConfig.intervalMinutes,
    syncing,
    lastError,
    lastSyncAt: cachedSnapshot?.lastSyncAt ?? null,
    nextSyncAt,
    summary: cachedSnapshot?.summary ?? null,
    sourceStatuses: cachedSnapshot?.sourceStatuses ?? [],
    pricePatches: cachedSnapshot?.pricePatches ?? [],
    newModels: cachedSnapshot?.newModels ?? [],
    updates: cachedSnapshot?.updates ?? [],
  };
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
    const pathname = reqUrl.pathname;

    // Live Sync API
    if (pathname === '/api/live-data' && req.method === 'GET') {
      sendJson(res, 200, buildPayload());
      return;
    }

    if (pathname === '/api/sync/status' && req.method === 'GET') {
      const { pricePatches, newModels, updates, ...statusOnly } = buildPayload();
      void pricePatches;
      void newModels;
      void updates;
      sendJson(res, 200, statusOnly);
      return;
    }

    if (pathname === '/api/network-info' && req.method === 'GET') {
      sendJson(res, 200, {
        host: HOST,
        port: PORT,
        lanExposed: HOST === '0.0.0.0' || HOST === '::',
        localUrl: `http://127.0.0.1:${PORT}`,
        lanUrls: getLanUrls(),
      });
      return;
    }

    if (pathname === '/api/download-offline' && req.method === 'GET') {
      const offlineTemplate = await fs.readFile(path.join(DIST, 'AI-Pulse-Offline.html'), 'utf8');
      const preload = buildPayload();
      const safeJson = JSON.stringify(preload).replace(/<\/script/gi, '<\\/script');
      const stamped = offlineTemplate.replace(
        '<!-- AI_PULSE_PRELOAD_SLOT -->',
        `<script>window.__AI_PULSE_PRELOAD__=${safeJson};</script>`
      );
      const stampDate = new Date().toISOString().slice(0, 10);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': `attachment; filename="AI-Pulse-Offline-${stampDate}.html"`,
        'Cache-Control': 'no-store',
      });
      res.end(stamped);
      return;
    }

    if (pathname === '/api/sync' && req.method === 'POST') {
      await triggerSync('manual');
      sendJson(res, 200, buildPayload());
      return;
    }

    if (pathname === '/api/sync/config' && req.method === 'POST') {
      const body = await readJsonBody(req);
      syncConfig = await saveSyncConfig({
        enabled: body.enabled ?? syncConfig.enabled,
        intervalMinutes: body.intervalMinutes ?? syncConfig.intervalMinutes,
      });
      scheduleTimer();
      console.log(
        `[auto-sync] Schedule updated: enabled=${syncConfig.enabled}, every ${syncConfig.intervalMinutes} min.`
      );
      sendJson(res, 200, buildPayload());
      return;
    }

    // Static assets (including manifest, sw.js, icons)
    let filePath = path.join(DIST, decodeURIComponent(pathname));
    if (pathname === '/' || !path.extname(filePath)) {
      filePath = path.join(DIST, 'index.html');
    }
    if (!filePath.startsWith(DIST)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] ?? 'application/octet-stream' };
    if (
      pathname === '/sw.js' ||
      pathname === '/manifest.webmanifest' ||
      ext === '.html' ||
      ext === '.js' ||
      ext === '.css'
    ) {
      headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
    }
    res.writeHead(200, headers);
    res.end(data);
  } catch (err) {
    if ((req.url ?? '').startsWith('/api/')) {
      sendJson(res, 500, { error: err?.message ?? 'Internal server error' });
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});

async function start() {
  syncConfig = await readSyncConfig();
  cachedSnapshot = await readCachedLiveSnapshot();

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.log(`AI Pulse is already running at http://127.0.0.1:${PORT}`);
      process.exit(0);
    }
    console.error('[server] Error:', err);
    process.exit(1);
  });

  server.listen(PORT, HOST, () => {
    const lan = getLanUrls();
    console.log(`AI Pulse serving dist/ at http://127.0.0.1:${PORT} (bound: ${HOST})`);
    if ((HOST === '0.0.0.0' || HOST === '::') && lan.length > 0) {
      console.log(`[private-lan] Same Wi-Fi phone URL(s): ${lan.join(', ')}`);
    }
    console.log(
      `[auto-sync] Auto-update ${syncConfig.enabled ? 'ENABLED' : 'PAUSED'} (interval: ${
        syncConfig.intervalMinutes
      } min).`
    );
    scheduleTimer();
    if (syncConfig.enabled) {
      void triggerSync('startup').catch(() => {});
    }
  });
}

start().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});
