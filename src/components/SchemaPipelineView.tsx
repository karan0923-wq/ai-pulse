import { useState } from 'react';
import { Check, Copy, Database, FileJson, GitBranch, Play, Terminal } from 'lucide-react';
import sourcesSeed from '../../pipeline/sources.json';
import schemaSqlRaw from '../../supabase/schema.sql?raw';
import { getSupabaseStatusLabel } from '../lib/supabase';
import type { AIModel, ChangelogUpdate, IngestionSource } from '../types/aiPulse';

const SOURCES = sourcesSeed as IngestionSource[];

interface SchemaPipelineViewProps {
  sampleModel: AIModel;
  sampleUpdate: ChangelogUpdate;
  onOpenPipelineDrawer: () => void;
}

export function SchemaPipelineView({
  sampleModel,
  sampleUpdate,
  onOpenPipelineDrawer,
}: SchemaPipelineViewProps) {
  const [activeDoc, setActiveDoc] = useState<'sql' | 'modelJson' | 'updateJson'>('sql');
  const [copied, setCopied] = useState(false);

  const codeText =
    activeDoc === 'sql'
      ? schemaSqlRaw
      : activeDoc === 'modelJson'
      ? JSON.stringify(sampleModel, null, 2)
      : JSON.stringify(sampleUpdate, null, 2);

  const copyCode = () => {
    navigator.clipboard?.writeText(codeText).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className="space-y-5">
      {/* Architecture Overview Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-sky-500">
            <Database className="h-5 w-5" />
            <h3 className="font-display text-sm font-bold text-primary">Supabase / Postgres Schema</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-secondary">
            Includes normalized <code className="text-primary">providers</code>, <code className="text-primary">models</code>, time-series <code className="text-primary">benchmark_snapshots</code>, <code className="text-primary">changelog_updates</code> (with SHA-256 dedupe), RLS policies, and <code className="text-primary">v_latest_model_rankings</code> view.
          </p>
          <p className="mt-3 font-mono text-[10px] text-muted">
            Active: {getSupabaseStatusLabel()}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-emerald-500">
            <FileJson className="h-5 w-5" />
            <h3 className="font-display text-sm font-bold text-primary">JSON Seed &amp; Local Overrides</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-secondary">
            Clean JSON files under <code className="text-primary">src/data/</code> power offline/local rendering immediately. Browser CSV/JSON imports merge cleanly by <code className="text-primary">id</code> and persist in <code className="text-primary">localStorage</code>.
          </p>
          <p className="mt-3 font-mono text-[10px] text-muted">
            src/data/models.json · updates.json · capabilities.json
          </p>
        </div>

        <div className="surface-card flex flex-col justify-between rounded-2xl p-5">
          <div>
            <div className="flex items-center gap-2 text-emerald-500">
              <GitBranch className="h-5 w-5" />
              <h3 className="font-display text-sm font-bold text-primary">Live Auto-Sync Pipeline</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-secondary">
              {SOURCES.length} verified public feeds (OpenRouter live models API + 8 official RSS/Atom feeds) auto-sync on schedule via <code className="text-primary">pipeline/syncEngine.mjs</code> and <code className="text-primary">scripts/serve.mjs</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPipelineDrawer}
            className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Open Live Sync Controls
          </button>
        </div>
      </div>

      {/* Code Inspector */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle bg-[color:var(--bg-elevated)]/60 px-4 py-2.5 sm:px-5">
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'sql', label: 'supabase/schema.sql' },
                { id: 'modelJson', label: 'Sample Model JSON' },
                { id: 'updateJson', label: 'Sample Update JSON' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveDoc(tab.id)}
                className={`rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition ${
                  activeDoc === tab.id
                    ? 'bg-[color:var(--bg-surface)] text-sky-600 shadow-sm dark:text-sky-300'
                    : 'text-muted hover:text-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-primary hover:border-sky-500/40"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>

        <pre className="max-h-[460px] overflow-auto bg-slate-950 p-5 font-mono text-[11.5px] leading-relaxed text-slate-200">
          {codeText}
        </pre>
      </div>

      {/* CLI Quickstart */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <Terminal className="h-4 w-4 text-emerald-500" />
          Local Pipeline CLI
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <code className="rounded-xl border border-subtle bg-slate-950 px-3.5 py-2.5 text-xs text-emerald-300">
            npm run ingest:dry
          </code>
          <code className="rounded-xl border border-subtle bg-slate-950 px-3.5 py-2.5 text-xs text-sky-300">
            npm run ingest:live
          </code>
        </div>
        <p className="mt-2.5 text-xs text-muted">
          Set <code className="text-primary">VITE_SUPABASE_URL</code> and <code className="text-primary">VITE_SUPABASE_ANON_KEY</code> in <code className="text-primary">.env.local</code> to switch the frontend automatically from local JSON to Supabase PostgREST.
        </p>
      </div>
    </section>
  );
}
