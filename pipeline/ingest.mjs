/**
 * AI Pulse — Live Automated Ingestion CLI
 * Usage:
 *   npm run ingest:dry    # Fetches live feeds & prints summary without modifying files
 *   npm run ingest:live   # Fetches live feeds, updates data/live-sync.json (+ optional Supabase upsert)
 */
import { runLiveSync } from './syncEngine.mjs';

const isLive = process.argv.includes('--live');

async function upsertToSupabase(updates) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.log('[pipeline] No SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY set — local snapshot saved only.');
    return;
  }
  const rows = updates.map((u) => ({
    id: u.id,
    provider_id: u.providerId,
    title: u.title,
    categories: u.categories,
    published_date: u.date,
    impact: u.impact,
    summary: u.summary,
    affected_models: u.affectedModels,
    metric_badge: u.metricBadge ?? null,
    official_url: u.officialUrl,
    source_tag: u.sourceTag,
    content_hash: u.id,
  }));

  const res = await fetch(`${url}/rest/v1/changelog_updates?on_conflict=content_hash`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    throw new Error(`Supabase upsert failed: HTTP ${res.status} ${await res.text()}`);
  }
  console.log(`[pipeline] Upserted ${rows.length} updates into Supabase.`);
}

async function main() {
  console.log(`\n=== AI Pulse Live Sync (${isLive ? 'LIVE WRITE' : 'DRY RUN'}) ===`);
  const snapshot = await runLiveSync({ writeToDisk: isLive });

  for (const s of snapshot.sourceStatuses) {
    const icon = s.lastStatus === 'ok' ? '✓' : '✗';
    const extra =
      s.lastStatus === 'ok'
        ? `${s.sampleItemsDetected} item(s) (${s.durationMs}ms)`
        : `FAILED: ${s.error}`;
    console.log(`  ${icon} ${s.name} -> ${extra}`);
  }

  console.log(
    `\nSummary: ${snapshot.summary.sourcesOk} OK, ${snapshot.summary.sourcesFailed} failed | ` +
      `${snapshot.summary.discoveredNewModels} new models, ${snapshot.summary.patchedSeedModels} price patches, ` +
      `${snapshot.summary.liveUpdatesCount} updates (${snapshot.durationMs}ms).`
  );

  if (isLive) {
    console.log('Saved live snapshot to data/live-sync.json');
    await upsertToSupabase(snapshot.updates);
  } else {
    console.log('Dry-run complete. No files were written.');
  }
}

main().catch((err) => {
  console.error('[pipeline] Fatal error:', err);
  process.exit(1);
});
