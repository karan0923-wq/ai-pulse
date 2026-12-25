/**
 * Pure Node.js PNG icon generator for AI Pulse PWA (zero native dependencies).
 * Produces crisp anti-aliased app icons for Windows/Mac, Android, and iOS.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ICONS_DIR = path.resolve(__dirname, '../public/icons');

// Precomputed CRC-32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (wx * vx + wy * vy) / len2));
  const dx = px - (ax + t * vx);
  const dy = py - (ay + t * vy);
  return Math.hypot(dx, dy);
}

function roundedRectSdf(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function blendPixel(buf, idx, r, g, b, alpha) {
  const a = clamp01(alpha);
  if (a <= 0) return;
  const inv = 1 - a;
  buf[idx] = Math.round(r * a + buf[idx] * inv);
  buf[idx + 1] = Math.round(g * a + buf[idx + 1] * inv);
  buf[idx + 2] = Math.round(b * a + buf[idx + 2] * inv);
  buf[idx + 3] = 255;
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const half = size / 2;

  // Inner emblem bounds (maskable leaves extra safe padding for Android circles)
  const pad = maskable ? size * 0.2 : size * 0.12;
  const eh = half - pad;
  const er = eh * 0.42;

  // Heartbeat / Pulse polyline normalized in [-1, 1] inside the emblem
  const pts = [
    [-0.68, 0.04],
    [-0.36, 0.04],
    [-0.18, -0.46],
    [0.06, 0.48],
    [0.24, -0.18],
    [0.39, 0.04],
    [0.68, 0.04],
  ].map(([nx, ny]) => [half + nx * eh * 0.96, half + ny * eh * 0.96]);

  const strokeW = Math.max(2, eh * 0.115);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const idx = (y * size + x) * 4;

      // Obsidian background with subtle radial cyan glow
      const gd = Math.hypot(px - half, py - size * 0.35) / (size * 0.72);
      const glow = Math.pow(clamp01(1 - gd), 2.2) * 0.28;
      rgba[idx] = Math.round(8 + glow * 14);
      rgba[idx + 1] = Math.round(11 + glow * 130);
      rgba[idx + 2] = Math.round(18 + glow * 195);
      rgba[idx + 3] = 255;

      // Outer gradient rounded emblem
      const d = roundedRectSdf(px, py, half, half, eh, eh, er);
      if (d < 1.2) {
        const t = clamp01(((px - pad) + (py - pad)) / (size * 1.4 - pad * 2));
        // sky-500 (#0ea5e9) -> cyan-500 (#06b6d4) -> emerald-500 (#10b981)
        const r = t < 0.5 ? lerp(14, 6, t * 2) : lerp(6, 16, (t - 0.5) * 2);
        const g = t < 0.5 ? lerp(165, 182, t * 2) : lerp(182, 185, (t - 0.5) * 2);
        const b = t < 0.5 ? lerp(233, 212, t * 2) : lerp(212, 129, (t - 0.5) * 2);
        const a = clamp01(0.75 - d);
        blendPixel(rgba, idx, r, g, b, a);
      }

      // Crisp white ECG pulse waveform
      let minSeg = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const sd = distToSegment(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
        if (sd < minSeg) minSeg = sd;
      }
      if (minSeg < strokeW + 1.1) {
        const a = clamp01(strokeW + 0.5 - minSeg);
        blendPixel(rgba, idx, 255, 255, 255, a);
      }

      // Small glowing emerald live dot (top-right corner of non-maskable emblem)
      if (!maskable) {
        const dotX = half + eh * 0.78;
        const dotY = half - eh * 0.78;
        const dotR = eh * 0.145;
        const dd = Math.hypot(px - dotX, py - dotY);
        if (dd < dotR + eh * 0.065) {
          blendPixel(rgba, idx, 8, 11, 18, clamp01(dotR + eh * 0.065 - dd));
        }
        if (dd < dotR + 0.8) {
          blendPixel(rgba, idx, 52, 211, 153, clamp01(dotR + 0.4 - dd));
        }
      }
    }
  }
  return encodePng(size, size, rgba);
}

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0ea5e9"/>
      <stop offset="50%" stop-color="#06b6d4"/>
      <stop offset="100%" stop-color="#10b981"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="#080b12"/>
  <rect x="64" y="64" width="384" height="384" rx="88" fill="url(#bg)"/>
  <polyline
    points="126,264 188,264 222,168 268,348 302,222 330,264 386,264"
    fill="none"
    stroke="#ffffff"
    stroke-width="28"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <circle cx="404" cy="108" r="34" fill="#080b12"/>
  <circle cx="404" cy="108" r="22" fill="#34d399"/>
</svg>
`;

async function main() {
  await fs.mkdir(ICONS_DIR, { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(ICONS_DIR, 'icon-192.png'), renderIcon(192, false)),
    fs.writeFile(path.join(ICONS_DIR, 'icon-512.png'), renderIcon(512, false)),
    fs.writeFile(path.join(ICONS_DIR, 'maskable-512.png'), renderIcon(512, true)),
    fs.writeFile(path.join(ICONS_DIR, 'apple-touch-icon.png'), renderIcon(180, false)),
    fs.writeFile(path.join(ICONS_DIR, 'icon.svg'), ICON_SVG, 'utf8'),
  ]);
  console.log('Generated AI Pulse PWA icons in public/icons/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
