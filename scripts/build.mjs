/**
 * Pure-JS / WASM Production Build Script for AI Pulse
 * Uses TypeScript (tsc API) + Rollup WASM + PostCSS/Tailwind CSS v3.
 * Zero unsigned native .node/.exe binaries — compatible with Windows Smart App Control / WDAC.
 */
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import commonjs from '@rollup/plugin-commonjs';
import resolve from '@rollup/plugin-node-resolve';
import replace from '@rollup/plugin-replace';
import { rollup } from '@rollup/wasm-node';
import autoprefixer from 'autoprefixer';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const ASSETS_DIR = path.join(DIST, 'assets');

function parseDotEnv(content) {
  const vars = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    vars[key] = val;
  }
  return vars;
}

async function loadViteEnv() {
  const env = {};
  for (const file of ['.env', '.env.local', '.env.production', '.env.production.local']) {
    try {
      const content = await fs.readFile(path.join(ROOT, file), 'utf8');
      Object.assign(env, parseDotEnv(content));
    } catch {
      // Optional env files
    }
  }
  for (const [k, v] of Object.entries(process.env)) {
    if ((k.startsWith('VITE_') || k.startsWith('NEXT_PUBLIC_')) && v !== undefined) {
      env[k] = v;
    }
  }
  return {
    VITE_SUPABASE_URL: env.VITE_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    VITE_SUPABASE_ANON_KEY:
      env.VITE_SUPABASE_ANON_KEY ??
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      '',
    VITE_ELEVENLABS_API_KEY: env.VITE_ELEVENLABS_API_KEY ?? '',
    VITE_ELEVENLABS_VOICE_ID: env.VITE_ELEVENLABS_VOICE_ID ?? '',
    VITE_ELEVENLABS_VOICE_HI_FEMALE: env.VITE_ELEVENLABS_VOICE_HI_FEMALE ?? '',
    VITE_ELEVENLABS_VOICE_HI_MALE: env.VITE_ELEVENLABS_VOICE_HI_MALE ?? '',
    VITE_ELEVENLABS_VOICE_EN_FEMALE: env.VITE_ELEVENLABS_VOICE_EN_FEMALE ?? '',
    VITE_ELEVENLABS_VOICE_EN_MALE: env.VITE_ELEVENLABS_VOICE_EN_MALE ?? '',
    VITE_TURNSTILE_SITE_KEY: env.VITE_TURNSTILE_SITE_KEY ?? '',
    VITE_AI_PROXY_URL: env.VITE_AI_PROXY_URL ?? env.AI_PROXY_URL ?? '',
  };
}

function buildLucideIconMap() {
  const map = new Map();
  const barrelPath = path.join(ROOT, 'node_modules', 'lucide-react', 'dist', 'esm', 'lucide-react.js');
  if (!fsSync.existsSync(barrelPath)) return map;
  const content = fsSync.readFileSync(barrelPath, 'utf8');
  const exportRegex = /export\s*\{([^}]+)\}\s*from\s*['"]\.\/icons\/([^'"]+)['"]/g;
  let match;
  while ((match = exportRegex.exec(content)) !== null) {
    const file = match[2];
    const specifiers = match[1].split(',');
    for (const raw of specifiers) {
      const part = raw.trim();
      if (!part) continue;
      const asParts = part.split(/\s+as\s+/);
      const exported = (asParts[1] ?? asParts[0]).trim();
      map.set(exported, path.join(ROOT, 'node_modules', 'lucide-react', 'dist', 'esm', 'icons', file));
    }
  }
  return map;
}

const LUCIDE_ICON_MAP = buildLucideIconMap();

function rewriteLucideImports(code) {
  if (!code.includes('lucide-react') || LUCIDE_ICON_MAP.size === 0) return code;
  return code.replace(
    /import\s*\{([^}]+)\}\s*from\s*['"]lucide-react['"];?/g,
    (full, specList) => {
      const specs = specList
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const lines = [];
      for (const spec of specs) {
        const [orig, alias] = spec.split(/\s+as\s+/).map((s) => s.trim());
        const target = LUCIDE_ICON_MAP.get(orig);
        if (!target) return full; // Safe fallback
        const normalized = target.replace(/\\/g, '/');
        lines.push(`import ${alias ?? orig} from ${JSON.stringify(normalized)};`);
      }
      return lines.join('\n');
    }
  );
}

function rawAndJsonAndTsPlugin() {
  let loadedCount = 0;
  return {
    name: 'ai-pulse-transforms',
    resolveId(source, importer) {
      if (source.endsWith('?raw') && importer) {
        const clean = source.slice(0, -4);
        const resolved = path.resolve(path.dirname(importer), clean);
        return `${resolved}?raw`;
      }
      return null;
    },
    async load(id) {
      loadedCount++;
      if (loadedCount % 250 === 0) {
        console.log(`[build] ...loaded ${loadedCount} modules (latest: ${path.basename(id)})`);
      }
      if (id.endsWith('?raw')) {
        const filePath = id.slice(0, -4);
        const rawText = await fs.readFile(filePath, 'utf8');
        return `export default ${JSON.stringify(rawText)};`;
      }
      if (id.endsWith('.json')) {
        const text = await fs.readFile(id, 'utf8');
        return `export default ${text};`;
      }
      if (id.endsWith('.css')) {
        return '';
      }
      if (/\.(ts|tsx)$/.test(id) && !id.includes('node_modules')) {
        const source = await fs.readFile(id, 'utf8');
        const rewritten = rewriteLucideImports(source);
        const transpiled = ts.transpileModule(rewritten, {
          fileName: id,
          compilerOptions: {
            target: ts.ScriptTarget.ES2022,
            module: ts.ModuleKind.ESNext,
            jsx: ts.JsxEmit.ReactJSX,
            esModuleInterop: true,
            sourceMap: false,
          },
        });
        return transpiled.outputText;
      }
      return null;
    },
  };
}

async function buildCss() {
  const cssPath = path.join(ROOT, 'src', 'index.css');
  const cssSource = await fs.readFile(cssPath, 'utf8');
  const result = await postcss([
    tailwindcss({ config: path.join(ROOT, 'tailwind.config.js') }),
    autoprefixer(),
  ]).process(cssSource, {
    from: cssPath,
    to: path.join(ASSETS_DIR, 'style.css'),
  });
  await fs.writeFile(path.join(ASSETS_DIR, 'style.css'), result.css, 'utf8');
}

async function buildJs(viteEnv) {
  const envReplacements = {
    'process.env.NODE_ENV': JSON.stringify('production'),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(viteEnv.VITE_SUPABASE_URL),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(viteEnv.VITE_SUPABASE_ANON_KEY),
    'import.meta.env.VITE_ELEVENLABS_API_KEY': JSON.stringify(viteEnv.VITE_ELEVENLABS_API_KEY),
    'import.meta.env.VITE_ELEVENLABS_VOICE_ID': JSON.stringify(viteEnv.VITE_ELEVENLABS_VOICE_ID),
    'import.meta.env.VITE_ELEVENLABS_VOICE_HI_FEMALE': JSON.stringify(
      viteEnv.VITE_ELEVENLABS_VOICE_HI_FEMALE
    ),
    'import.meta.env.VITE_ELEVENLABS_VOICE_HI_MALE': JSON.stringify(
      viteEnv.VITE_ELEVENLABS_VOICE_HI_MALE
    ),
    'import.meta.env.VITE_ELEVENLABS_VOICE_EN_FEMALE': JSON.stringify(
      viteEnv.VITE_ELEVENLABS_VOICE_EN_FEMALE
    ),
    'import.meta.env.VITE_ELEVENLABS_VOICE_EN_MALE': JSON.stringify(
      viteEnv.VITE_ELEVENLABS_VOICE_EN_MALE
    ),
    'import.meta.env.VITE_TURNSTILE_SITE_KEY': JSON.stringify(
      viteEnv.VITE_TURNSTILE_SITE_KEY
    ),
  };

  const bundle = await rollup({
    input: path.join(ROOT, 'src', 'main.tsx'),
    onwarn(warning, warn) {
      if (
        warning.code === 'MODULE_LEVEL_DIRECTIVE' ||
        warning.code === 'CIRCULAR_DEPENDENCY' ||
        warning.code === 'EVAL'
      ) {
        return;
      }
      warn(warning);
    },
    plugins: [
      replace({
        preventAssignment: true,
        include: [
          /src[\\/]/,
          /node_modules[\\/]react/,
          /node_modules[\\/]scheduler/,
          /node_modules[\\/]prop-types/,
          /node_modules[\\/]recharts/,
          /node_modules[\\/]tiny-invariant/,
          /node_modules[\\/]react-smooth/,
          /node_modules[\\/]react-transition-group/,
          /node_modules[\\/]dom-helpers/,
        ],
        values: envReplacements,
      }),
      rawAndJsonAndTsPlugin(),
      resolve({
        browser: true,
        extensions: ['.tsx', '.ts', '.mjs', '.js', '.jsx', '.json'],
        preferBuiltins: false,
      }),
      commonjs({
        include: [
          /node_modules[\\/]react/,
          /node_modules[\\/]scheduler/,
          /node_modules[\\/]prop-types/,
          /node_modules[\\/]react-is/,
          /node_modules[\\/]react-smooth/,
          /node_modules[\\/]react-transition-group/,
          /node_modules[\\/]recharts/,
          /node_modules[\\/]victory-vendor/,
          /node_modules[\\/]lodash/,
          /node_modules[\\/]eventemitter3/,
          /node_modules[\\/]fast-equals/,
          /node_modules[\\/]decimal\.js-light/,
          /node_modules[\\/]tiny-invariant/,
          /node_modules[\\/]clsx/,
          /node_modules[\\/]object-assign/,
          /node_modules[\\/]dom-helpers/,
          /node_modules[\\/]d3-/,
          /node_modules[\\/]internmap/,
        ],
        exclude: [/node_modules[\\/]lucide-react/],
      }),
    ],
  });

  await bundle.write({
    file: path.join(ASSETS_DIR, 'app.js'),
    format: 'es',
    sourcemap: false,
  });
  await bundle.close();
}

async function copyPublicAssets() {
  const pubDir = path.join(ROOT, 'public');
  if (!fsSync.existsSync(pubDir)) return;
  await fs.cp(pubDir, DIST, { recursive: true });
}

async function buildHtml() {
  let html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  const buildVer = Date.now().toString(36);
  const distHtml = html.replace(
    '<script type="module" src="/src/main.tsx"></script>',
    `  <link rel="stylesheet" href="/assets/style.css?v=${buildVer}" />\n    <script type="module" src="/assets/app.js?v=${buildVer}"></script>`
  );
  await fs.writeFile(path.join(DIST, 'index.html'), distHtml, 'utf8');

  // Build self-contained single-file offline HTML copy (works double-clicked on laptop/phone!)
  const [cssText, jsText] = await Promise.all([
    fs.readFile(path.join(ASSETS_DIR, 'style.css'), 'utf8'),
    fs.readFile(path.join(ASSETS_DIR, 'app.js'), 'utf8'),
  ]);
  const safeCss = cssText.replace(/<\/style/gi, '<\\/style');
  const safeJs = jsText.replace(/<\/script/gi, '<\\/script');
  const offlineHtml = html
    .replace(/\s*<link rel="manifest"[^>]*>\r?\n?/gi, '\n')
    .replace(/\s*<link rel="icon"[^>]*>\r?\n?/gi, '\n')
    .replace(/\s*<link rel="apple-touch-icon"[^>]*>\r?\n?/gi, '\n')
    .replace(
      '<script type="module" src="/src/main.tsx"></script>',
      () =>
        `<style>${safeCss}</style>\n    <!-- AI_PULSE_PRELOAD_SLOT -->\n    <script type="module">${safeJs}</script>`
    );
  await fs.writeFile(path.join(DIST, 'AI-Pulse-Offline.html'), offlineHtml, 'utf8');
}

async function main() {
  const started = Date.now();
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(ASSETS_DIR, { recursive: true });

  console.log('[build] Starting CSS and JS build...');
  const viteEnv = await loadViteEnv();
  await buildCss();
  console.log(`[build] CSS complete (${Date.now() - started}ms). Bundling JS...`);
  await buildJs(viteEnv);
  console.log(`[build] JS complete (${Date.now() - started}ms). Copying PWA assets & writing HTML...`);
  await copyPublicAssets();
  await buildHtml();

  const [jsStat, cssStat, offlineStat] = await Promise.all([
    fs.stat(path.join(ASSETS_DIR, 'app.js')),
    fs.stat(path.join(ASSETS_DIR, 'style.css')),
    fs.stat(path.join(DIST, 'AI-Pulse-Offline.html')),
  ]);

  console.log(
    `AI Pulse build complete in ${Date.now() - started}ms\n` +
      `  dist/index.html + PWA manifest/sw/icons\n` +
      `  dist/assets/style.css (${(cssStat.size / 1024).toFixed(1)} kB)\n` +
      `  dist/assets/app.js    (${(jsStat.size / 1024).toFixed(1)} kB)\n` +
      `  dist/AI-Pulse-Offline.html (${(offlineStat.size / 1024).toFixed(1)} kB)`
  );
}

main().catch((err) => {
  console.error('[build] Failed:', err);
  process.exit(1);
});
