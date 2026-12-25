import type { ImageAnalysisBreakdown, ImagePromptFormat } from './promptEngine';

export interface ImageOverrides {
  subjectHint: string;
  styleOverride: string;
  cameraOverride: string;
  format: ImagePromptFormat;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

function computeAspectRatio(w: number, h: number): string {
  const ratio = w / h;
  const known: Array<[number, string]> = [
    [1, '1:1'],
    [16 / 9, '16:9'],
    [9 / 16, '9:16'],
    [4 / 3, '4:3'],
    [3 / 4, '3:4'],
    [3 / 2, '3:2'],
    [2 / 3, '2:3'],
    [4 / 5, '4:5'],
    [21 / 9, '21:9'],
  ];
  let best = '1:1';
  let bestDiff = Infinity;
  for (const [val, label] of known) {
    const diff = Math.abs(ratio - val);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = label;
    }
  }
  return best;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the uploaded image.'));
    img.src = dataUrl;
  });
}

export function buildFormattedImagePrompt(
  base: Omit<ImageAnalysisBreakdown, 'finalPrompt'>,
  format: ImagePromptFormat
): string {
  const paletteDesc = base.palette.join(', ');
  if (format === 'midjourney') {
    return `${base.subject}, ${base.artStyle}, ${base.lighting}, ${base.composition}, ${base.cameraAngle}, ${base.mood}, color palette (${paletteDesc}), ultra-detailed, crisp focus --ar ${base.aspectRatio} --stylize 200 --no ${base.negativePrompt}`;
  }
  if (format === 'video') {
    return `Cinematic motion shot of ${base.subject}. Visual style: ${base.artStyle}. Lighting: ${base.lighting}. Framing: ${base.composition}, ${base.cameraAngle}. Smooth slow dolly-in camera movement with subtle natural environmental motion, atmospheric depth, mood: ${base.mood}. Color grading anchored in ${paletteDesc}. Aspect ratio ${base.aspectRatio}.`;
  }
  if (format === 'flux') {
    return `A ${base.artStyle} depicting ${base.subject}. Captured from a ${base.cameraAngle} using ${base.composition}. Illuminated by ${base.lighting}, establishing a ${base.mood} mood with a cohesive palette of ${paletteDesc}. High micro-detail, natural textures, balanced exposure, ${base.aspectRatio} framing.`;
  }
  return [
    `Subject: ${base.subject}`,
    `Art Style: ${base.artStyle}`,
    `Lighting: ${base.lighting}`,
    `Composition: ${base.composition}`,
    `Camera Angle: ${base.cameraAngle}`,
    `Color Palette: ${paletteDesc}`,
    `Mood & Atmosphere: ${base.mood}`,
    `Aspect Ratio: ${base.aspectRatio} (${base.dimensions})`,
  ].join('\n');
}

/**
 * Genuine pixel-level local image analyzer using HTML5 Canvas.
 * Measures actual brightness, contrast, color temperature, saturation,
 * dominant quantized palette, edge density, and visual-weight centroid.
 */
export async function analyzeImageLocally(
  dataUrl: string,
  overrides: ImageOverrides
): Promise<ImageAnalysisBreakdown> {
  const img = await loadImage(dataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const aspectRatio = computeAspectRatio(w, h);

  // Downsample for fast pixel analysis
  const sampleW = 140;
  const sampleH = Math.max(40, Math.round((h / w) * sampleW));
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  let sumLum = 0;
  let sumLum2 = 0;
  let sumSat = 0;
  let sumWarm = 0;
  let leftLum = 0;
  let rightLum = 0;
  let topLum = 0;
  let bottomLum = 0;
  let centerWeight = 0;
  let weightedX = 0;
  let weightedY = 0;
  let edgeAccum = 0;

  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  const totalPixels = sampleW * sampleH;

  for (let y = 0; y < sampleH; y++) {
    for (let x = 0; x < sampleW; x++) {
      const i = (y * sampleW + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const [, sat] = rgbToHsl(r, g, b);
      sumLum += lum;
      sumLum2 += lum * lum;
      sumSat += sat;
      sumWarm += r - b;

      if (x < sampleW / 2) leftLum += lum;
      else rightLum += lum;
      if (y < sampleH / 2) topLum += lum;
      else bottomLum += lum;

      // Salience proxy: saturation + deviation from mid-brightness
      const salience = sat * 1.4 + Math.abs(lum - 128) / 128;
      weightedX += (x / sampleW) * salience;
      weightedY += (y / sampleH) * salience;
      centerWeight += salience;

      // Quantize RGB into 32-step buckets to find dominant palette
      const qr = Math.round(r / 32) * 32;
      const qg = Math.round(g / 32) * 32;
      const qb = Math.round(b / 32) * 32;
      const key = `${qr},${qg},${qb}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.count++;
        existing.r += r;
        existing.g += g;
        existing.b += b;
      } else {
        buckets.set(key, { count: 1, r, g, b });
      }

      // Simple horizontal edge gradient
      if (x > 0) {
        const pi = (y * sampleW + (x - 1)) * 4;
        const pLum = 0.2126 * data[pi] + 0.7152 * data[pi + 1] + 0.0722 * data[pi + 2];
        edgeAccum += Math.abs(lum - pLum);
      }
    }
  }

  const avgLum = sumLum / totalPixels;
  const variance = Math.max(0, sumLum2 / totalPixels - avgLum * avgLum);
  const stdLum = Math.sqrt(variance);
  const avgSat = sumSat / totalPixels;
  const avgWarm = sumWarm / totalPixels;
  const avgEdge = edgeAccum / totalPixels;

  // Pick top 5 visually distinct dominant colors
  const sortedBuckets = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  const paletteRgb: Array<[number, number, number]> = [];
  for (const bkt of sortedBuckets) {
    const r = bkt.r / bkt.count;
    const g = bkt.g / bkt.count;
    const b = bkt.b / bkt.count;
    const distinct = paletteRgb.every(
      ([pr, pg, pb]) => Math.hypot(r - pr, g - pg, b - pb) > 46
    );
    if (distinct) {
      paletteRgb.push([r, g, b]);
      if (paletteRgb.length >= 5) break;
    }
  }
  const palette = paletteRgb.map(([r, g, b]) => rgbToHex(r, g, b));

  // Derive honest labels
  const brightnessLabel =
    avgLum < 75 ? 'Low-key dark' : avgLum < 120 ? 'Moody mid-dark' : avgLum < 175 ? 'Balanced' : 'High-key bright';
  const contrastLabel =
    stdLum < 38 ? 'Soft low-contrast' : stdLum < 68 ? 'Balanced contrast' : 'High dramatic contrast';
  const temperatureLabel =
    avgWarm > 18 ? 'Warm / golden' : avgWarm < -14 ? 'Cool / cyan-blue' : 'Neutral balanced';
  const saturationLabel =
    avgSat < 0.12 ? 'Monochrome / desaturated' : avgSat < 0.3 ? 'Subtle muted color' : avgSat < 0.5 ? 'Rich natural color' : 'Vibrant high-saturation';

  // Directional light heuristic
  const lrDiff = (leftLum - rightLum) / (totalPixels / 2);
  const tbDiff = (topLum - bottomLum) / (totalPixels / 2);
  const lightDir =
    Math.abs(lrDiff) > 22
      ? lrDiff > 0
        ? 'side-lit from the left'
        : 'side-lit from the right'
      : tbDiff > 24
      ? 'lit from above with grounded lower shadows'
      : tbDiff < -24
      ? 'backlit / glowing from below'
      : 'evenly diffused ambient lighting';

  const lighting = `${brightnessLabel}, ${contrastLabel.toLowerCase()}, ${temperatureLabel.toLowerCase()} color cast, ${lightDir}`;

  // Style heuristic from saturation, color spread, and edge density
  const autoStyle =
    avgSat < 0.08
      ? 'monochrome fine-art photography with crisp tonal grain'
      : avgSat > 0.48 && avgEdge > 16
      ? 'vibrant digital illustration / stylized 3D visual with crisp edges'
      : avgEdge < 9
      ? 'minimalist flat graphic / soft atmospheric render with smooth gradients'
      : sortedBuckets.length < 40
      ? 'clean vector-inspired graphic design with bold flat tones'
      : 'high-resolution editorial photography with natural textures and depth';

  const artStyle =
    overrides.styleOverride && overrides.styleOverride !== 'auto'
      ? overrides.styleOverride
      : autoStyle;

  // Composition from centroid & aspect ratio
  const cx = centerWeight > 0 ? weightedX / centerWeight : 0.5;
  const cy = centerWeight > 0 ? weightedY / centerWeight : 0.5;
  const hPos = cx < 0.42 ? 'left-weighted rule-of-thirds' : cx > 0.58 ? 'right-weighted rule-of-thirds' : 'centered symmetrical';
  const vPos = cy < 0.42 ? 'upper-frame focal emphasis' : cy > 0.58 ? 'lower-frame grounded emphasis' : 'balanced eye-line horizon';
  const orientationDesc =
    w > h * 1.15 ? 'wide landscape framing' : h > w * 1.15 ? 'vertical portrait framing' : 'square balanced framing';
  const composition = `${orientationDesc}, ${hPos} composition with ${vPos}`;

  const autoCamera =
    h > w * 1.25
      ? 'eye-level portrait framing, 50mm–85mm shallow depth-of-field look'
      : w > h * 1.6
      ? 'wide cinematic establishing shot, 24mm–35mm lens feel'
      : 'medium eye-level shot, 35mm–50mm crisp natural lens';

  const cameraAngle =
    overrides.cameraOverride && overrides.cameraOverride !== 'auto'
      ? overrides.cameraOverride
      : autoCamera;

  const mood =
    avgLum < 80
      ? avgWarm < -10
        ? 'moody, mysterious, atmospheric nocturnal energy'
        : 'dramatic, intimate, cinematic depth'
      : avgSat > 0.45
      ? 'energetic, vivid, eye-catching contemporary tone'
      : 'clean, calm, refined modern aesthetic';

  const subject =
    overrides.subjectHint.trim() ||
    'primary subject matching the uploaded reference image (add a brief subject hint above for higher precision or enable Gemini 4 Hydrogen Vision)';

  const baseBreakdown: Omit<ImageAnalysisBreakdown, 'finalPrompt'> = {
    subject,
    artStyle,
    lighting,
    composition,
    cameraAngle,
    mood,
    palette,
    aspectRatio,
    dimensions: `${w} × ${h}px`,
    brightnessLabel,
    contrastLabel,
    temperatureLabel,
    saturationLabel,
    negativePrompt: 'blurry, low resolution, watermark, text artifacts, distorted proportions, washed-out exposure',
    engine: 'local',
  };

  return {
    ...baseBreakdown,
    finalPrompt: buildFormattedImagePrompt(baseBreakdown, overrides.format),
  };
}
