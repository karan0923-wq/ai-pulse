import { useCallback, useEffect, useRef, useState } from 'react';

interface CinematicSplashLoaderProps {
  visible: boolean;
  onComplete?: () => void;
  durationMs?: number;
}

interface WarpStreak {
  angle: number;
  dist: number;
  speed: number;
  len: number;
  width: number;
  color: string;
}

interface HudRing {
  z: number;
  rot: number;
  rotSpeed: number;
  segments: number;
  tickCount: number;
  color: string;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
}

interface GlobeNode {
  lat: number; // -1..1
  lon: number; // radians
  size: number;
}

const STREAK_COLORS = ['#00e5ff', '#38bdf8', '#0ea5e9', '#ffffff', '#e0f2fe'];
const RING_COLORS = ['#00e5ff', '#38bdf8', '#0ea5e9'];
const FADE_OUT_MS = 550;

export function CinematicSplashLoader({
  visible,
  onComplete,
  durationMs = 4200,
}: CinematicSplashLoaderProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const completedRef = useRef(false);
  const fadingStartedRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [progress, setProgress] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);

  const triggerFadeOut = useCallback(() => {
    if (fadingStartedRef.current || completedRef.current) return;
    fadingStartedRef.current = true;
    setFadingOut(true);
    fadeTimerRef.current = window.setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current?.();
      }
    }, FADE_OUT_MS);
  }, []);

  useEffect(() => {
    if (!visible) return;
    completedRef.current = false;
    fadingStartedRef.current = false;
    setProgress(0);
    setFadingOut(false);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Phase 1: Radial warp streaks
    const streaks: WarpStreak[] = Array.from({ length: 130 }, () => ({
      angle: Math.random() * Math.PI * 2,
      dist: 12 + Math.random() * Math.max(width, height) * 0.65,
      speed: 8 + Math.random() * 18,
      len: 28 + Math.random() * 105,
      width: 0.8 + Math.random() * 1.8,
      color: STREAK_COLORS[Math.floor(Math.random() * STREAK_COLORS.length)],
    }));

    // Phase 1: Concentric rotating segmented HUD / radar rings zooming toward viewer
    const rings: HudRing[] = Array.from({ length: 9 }, (_, i) => ({
      z: (i + 1) / 9,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.008 + Math.random() * 0.014),
      segments: 3 + (i % 4),
      tickCount: 16 + (i % 3) * 12,
      color: RING_COLORS[i % RING_COLORS.length],
    }));

    // Phase 2: Floating starfield / data particles
    const stars: StarDot[] = Array.from({ length: 90 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.7 + Math.random() * 1.5,
      alpha: 0.2 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
    }));

    // Phase 2: Stylized digital Earth landmass/data nodes
    const globeNodes: GlobeNode[] = [];
    for (let i = 0; i < 160; i++) {
      const lat = (Math.random() - 0.5) * 1.72;
      const lon = Math.random() * Math.PI * 2;
      // Cluster loosely into continent-like bands for organic stylized Earth feel
      const wave = Math.sin(lon * 2.1 + lat * 2.8) + Math.cos(lon * 3.4 - lat * 1.9);
      if (wave > -0.25) {
        globeNodes.push({ lat, lon, size: 1.0 + Math.random() * 1.9 });
      }
    }

    const startTime = performance.now();
    let lastTime = startTime;

    const drawHudTunnel = (
      c: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      maxR: number,
      phase1Alpha: number,
      dt: number
    ) => {
      c.save();
      c.globalAlpha = phase1Alpha;

      // Portal core cyan bloom
      const portalGrad = c.createRadialGradient(cx, cy, 4, cx, cy, maxR * 0.42);
      portalGrad.addColorStop(0, 'rgba(0, 229, 255, 0.34)');
      portalGrad.addColorStop(0.35, 'rgba(14, 165, 233, 0.14)');
      portalGrad.addColorStop(1, 'rgba(3, 7, 18, 0)');
      c.fillStyle = portalGrad;
      c.fillRect(0, 0, width, height);

      // Rotating segmented HUD / radar rings zooming toward viewer
      for (const ring of rings) {
        ring.z -= 0.011 * dt;
        ring.rot += ring.rotSpeed * dt;
        if (ring.z <= 0.04) ring.z = 1;

        const scale = 1 / (ring.z * 2.2 + 0.16);
        const radius = Math.min(maxR * 1.35, maxR * 0.24 * scale);
        const alpha = Math.min(1, (1 - ring.z) * 1.45) * Math.min(1, ring.z * 3.5);
        if (alpha <= 0.02 || radius < 12) continue;

        c.save();
        c.translate(cx, cy);
        c.rotate(ring.rot);
        c.globalAlpha = alpha * phase1Alpha;
        c.strokeStyle = ring.color;

        // Segmented outer HUD arcs
        const segArc = (Math.PI * 2) / ring.segments;
        c.lineWidth = Math.max(1.2, 2.4 * (1 - ring.z));
        for (let s = 0; s < ring.segments; s++) {
          const a0 = s * segArc + 0.16;
          const a1 = (s + 1) * segArc - 0.18;
          c.beginPath();
          c.arc(0, 0, radius, a0, a1);
          c.stroke();
        }

        // Subtle inner dashed radar ring
        c.lineWidth = 1;
        c.setLineDash([4, 7]);
        c.globalAlpha = alpha * 0.45 * phase1Alpha;
        c.beginPath();
        c.arc(0, 0, radius * 0.88, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);

        // Crisp radial telemetry tick marks
        c.globalAlpha = alpha * 0.65 * phase1Alpha;
        for (let k = 0; k < ring.tickCount; k++) {
          const ta = (k / ring.tickCount) * Math.PI * 2;
          const tLen = k % 4 === 0 ? 9 : 4;
          c.beginPath();
          c.moveTo(Math.cos(ta) * (radius - tLen), Math.sin(ta) * (radius - tLen));
          c.lineTo(Math.cos(ta) * radius, Math.sin(ta) * radius);
          c.stroke();
        }
        c.restore();
      }

      // High-speed radial cyan/white warp streaks
      for (const s of streaks) {
        s.dist += s.speed * (1 + s.dist / (maxR * 0.6)) * dt;
        if (s.dist > maxR * 1.45) {
          s.angle = Math.random() * Math.PI * 2;
          s.dist = 10 + Math.random() * 45;
          s.speed = 9 + Math.random() * 18;
        }
        const x1 = cx + Math.cos(s.angle) * s.dist;
        const y1 = cy + Math.sin(s.angle) * s.dist;
        const x2 = cx + Math.cos(s.angle) * (s.dist + s.len * (0.4 + s.dist / maxR));
        const y2 = cy + Math.sin(s.angle) * (s.dist + s.len * (0.4 + s.dist / maxR));

        c.globalAlpha = Math.min(0.92, (s.dist / (maxR * 0.5)) * 0.85) * phase1Alpha;
        c.strokeStyle = s.color;
        c.lineWidth = s.width;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x1, y1);
        c.lineTo(x2, y2);
        c.stroke();
      }

      c.restore();
    };

    const drawDigitalGlobe = (
      c: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      globeR: number,
      globeAlpha: number,
      elapsedSec: number
    ) => {
      c.save();
      c.globalAlpha = globeAlpha;

      // Floating subtle starfield / data particles
      for (const st of stars) {
        const twinkle = 0.55 + 0.45 * Math.sin(elapsedSec * 2.1 + st.phase);
        c.globalAlpha = st.alpha * twinkle * globeAlpha;
        c.fillStyle = '#bae6fd';
        c.beginPath();
        c.arc(st.x * width, st.y * height, st.r, 0, Math.PI * 2);
        c.fill();
      }

      c.globalAlpha = globeAlpha;

      // Ambient atmospheric glow behind globe
      const halo = c.createRadialGradient(cx, cy, globeR * 0.55, cx, cy, globeR * 2.15);
      halo.addColorStop(0, 'rgba(0, 229, 255, 0.32)');
      halo.addColorStop(0.45, 'rgba(14, 165, 233, 0.14)');
      halo.addColorStop(1, 'rgba(3, 7, 18, 0)');
      c.fillStyle = halo;
      c.beginPath();
      c.arc(cx, cy, globeR * 2.15, 0, Math.PI * 2);
      c.fill();

      // Faint tilted orbital wireframe ring behind globe
      c.save();
      c.translate(cx, cy);
      c.rotate(-0.28);
      c.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.ellipse(0, 0, globeR * 1.52, globeR * 0.42, 0, Math.PI, Math.PI * 2);
      c.stroke();
      c.restore();

      // Core stylized dark-blue illuminated sphere
      const sphereGrad = c.createRadialGradient(
        cx - globeR * 0.28,
        cy - globeR * 0.28,
        globeR * 0.08,
        cx,
        cy,
        globeR
      );
      sphereGrad.addColorStop(0, '#0ea5e9');
      sphereGrad.addColorStop(0.42, '#075985');
      sphereGrad.addColorStop(0.84, '#082f49');
      sphereGrad.addColorStop(1, '#020617');
      c.fillStyle = sphereGrad;
      c.beginPath();
      c.arc(cx, cy, globeR, 0, Math.PI * 2);
      c.fill();

      // Clip interior wireframes & glowing data nodes inside globe sphere
      c.save();
      c.beginPath();
      c.arc(cx, cy, globeR - 1, 0, Math.PI * 2);
      c.clip();

      const spin = elapsedSec * 0.45;

      // Latitude wireframe lines
      c.strokeStyle = 'rgba(0, 229, 255, 0.18)';
      c.lineWidth = 1;
      for (const latFactor of [-0.62, -0.32, 0, 0.32, 0.62]) {
        const y = cy + globeR * latFactor;
        const rx = Math.sqrt(Math.max(0, 1 - latFactor * latFactor)) * globeR;
        c.beginPath();
        c.ellipse(cx, y, rx, rx * 0.18, 0, 0, Math.PI * 2);
        c.stroke();
      }

      // Rotating longitude meridian arcs
      for (let m = 0; m < 6; m++) {
        const angle = (m / 6) * Math.PI + spin;
        const cosA = Math.cos(angle);
        c.strokeStyle = 'rgba(56, 189, 248, 0.20)';
        c.beginPath();
        c.ellipse(cx, cy, Math.abs(cosA) * globeR, globeR, 0, 0, Math.PI * 2);
        c.stroke();
      }

      // Glowing cyan landmass / network nodes rotating across the sphere
      for (const node of globeNodes) {
        const lon = node.lon + spin;
        const z = Math.sin(lon);
        if (z < -0.1) continue;
        const x = cx + Math.cos(lon) * Math.sqrt(Math.max(0, 1 - node.lat * node.lat)) * globeR;
        const y = cy + node.lat * globeR * 0.94;
        const depthAlpha = Math.min(1, 0.25 + z * 0.85);
        c.globalAlpha = depthAlpha * globeAlpha;
        c.fillStyle = z > 0.65 ? '#e0f2fe' : '#00e5ff';
        c.beginPath();
        c.arc(x, y, node.size * (0.7 + z * 0.4), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      // Crisp specular cyan rim edge on globe
      c.strokeStyle = 'rgba(0, 229, 255, 0.72)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, cy, globeR, 0, Math.PI * 2);
      c.stroke();

      // Sweeping front neon cyan energy arc orbiting around the globe
      c.save();
      c.translate(cx, cy);
      c.rotate(-0.28);
      const sweep = (elapsedSec * 1.4) % (Math.PI * 2);
      const rx = globeR * 1.52;
      const ry = globeR * 0.42;

      c.strokeStyle = 'rgba(0, 229, 255, 0.35)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, 0, Math.PI);
      c.stroke();

      // Bright sweeping arc segment + traveling head
      const arcGrad = c.createLinearGradient(-rx, 0, rx, 0);
      arcGrad.addColorStop(0, 'rgba(0, 229, 255, 0)');
      arcGrad.addColorStop(0.5, '#00e5ff');
      arcGrad.addColorStop(1, '#ffffff');
      c.strokeStyle = arcGrad;
      c.lineWidth = 3.2;
      c.lineCap = 'round';
      c.shadowColor = '#00e5ff';
      c.shadowBlur = 16;
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, sweep, sweep + 1.35);
      c.stroke();

      const headX = Math.cos(sweep + 1.35) * rx;
      const headY = Math.sin(sweep + 1.35) * ry;
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(headX, headY, 3.6, 0, Math.PI * 2);
      c.fill();
      c.restore();

      c.restore();
    };

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const elapsedSec = elapsed / 1000;
      const dt = Math.min(48, now - lastTime) / 16.67;
      lastTime = now;

      const t = Math.min(1, elapsed / durationMs);
      setProgress(t);

      if (ctx) {
        const cx = width * 0.5;
        const cy = height * 0.5 - (width >= 640 ? 22 : 16);
        const maxR = Math.max(width, height) * 0.65;
        const globeBaseR = Math.min(118, Math.max(76, Math.min(width, height) * 0.165));

        ctx.fillStyle = '#030712';
        ctx.fillRect(0, 0, width, height);

        if (reducedMotion) {
          drawDigitalGlobe(ctx, cx, cy, globeBaseR, 1, 0.5);
        } else {
          // Phase 1 (0s – 2.2s): Cybernetic HUD tunnel zooming smoothly
          // Smooth cross-fade around t = 0.44..0.60 into Phase 2 Glowing Digital Globe
          const phase1Alpha = t < 0.44 ? 1 : t < 0.60 ? 1 - (t - 0.44) / 0.16 : 0;
          const phase2Alpha = t < 0.42 ? 0 : t < 0.62 ? (t - 0.42) / 0.20 : 1;

          if (phase1Alpha > 0.01) {
            drawHudTunnel(ctx, cx, cy, maxR, phase1Alpha, dt);
          }
          if (phase2Alpha > 0.01) {
            const settleScale = 0.72 + Math.min(1, phase2Alpha) * 0.28;
            drawDigitalGlobe(ctx, cx, cy, globeBaseR * settleScale, phase2Alpha, elapsedSec);
          }
        }
      }

      if (elapsed >= durationMs) {
        triggerFadeOut();
        return;
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, [visible, durationMs, triggerFadeOut]);

  if (!visible) return null;

  // Fade in AI Pulse wordmark & tagline as Phase 2 Digital Globe settles
  const wordmarkAlpha =
    progress < 0.48 ? 0 : progress < 0.68 ? (progress - 0.48) / 0.2 : 1;
  const wordmarkY = (1 - wordmarkAlpha) * 14;

  return (
    <div
      className="fixed inset-0 z-[98] flex flex-col items-center justify-end overflow-hidden bg-[#030712] pb-[18vh] text-white sm:pb-[19vh]"
      style={{
        opacity: fadingOut ? 0 : 1,
        transform: fadingOut ? 'scale(1.05)' : 'scale(1)',
        transition: `opacity ${FADE_OUT_MS}ms ease-out, transform ${FADE_OUT_MS}ms ease-out`,
        pointerEvents: fadingOut ? 'none' : 'auto',
      }}
      role="status"
      aria-live="polite"
      aria-label="AI Pulse — Frontier AI Observatory"
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Wordmark & Tagline fading cleanly below the glowing globe */}
      <div
        className="relative z-10 flex flex-col items-center gap-2 px-6 text-center"
        style={{
          opacity: wordmarkAlpha,
          transform: `translate3d(0, ${wordmarkY}px, 0)`,
          willChange: 'opacity, transform',
        }}
      >
        <h1 className="hero-title-glass-3d font-hero text-4xl font-extrabold uppercase tracking-[0.24em] sm:text-5xl">
          AI Pulse
        </h1>
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.3em] text-sky-300/90 sm:text-xs">
          Frontier AI Observatory
        </p>
      </div>

      {/* Subtle Skip Intro button */}
      <button
        type="button"
        onClick={triggerFadeOut}
        className="fixed bottom-6 right-6 z-20 rounded-full border border-sky-400/30 bg-slate-950/60 px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-200 backdrop-blur-md transition hover:border-cyan-300/70 hover:bg-sky-500/15 hover:text-white"
      >
        Skip Intro
      </button>
    </div>
  );
}
