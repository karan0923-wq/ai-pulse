import { useCallback, useEffect, useRef, useState } from 'react';

interface CinematicSplashLoaderProps {
  visible: boolean;
  onComplete?: () => void;
  durationMs?: number;
}

interface StarParticle {
  x: number;
  y: number;
  z: number;
  prevZ: number;
  color: string;
  size: number;
}

const STAR_COLORS = ['#FFFFFF', '#FFFFFF', '#7C5CFC', '#A78BFA', '#00E5A0', '#38BDF8'];
const STAR_COUNT = 280;
const FADE_OUT_MS = 500;

export function CinematicSplashLoader({
  visible,
  onComplete,
  durationMs = 2800,
}: CinematicSplashLoaderProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const completedRef = useRef(false);
  const fadingStartedRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [warpProgress, setWarpProgress] = useState(0);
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
    setWarpProgress(0);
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
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const maxDepth = Math.max(width, height, 1000);
    const makeStar = (initial = false): StarParticle => {
      const spread = maxDepth * 1.45;
      const z = initial ? Math.random() * maxDepth : maxDepth * (0.75 + Math.random() * 0.25);
      return {
        x: (Math.random() - 0.5) * spread,
        y: (Math.random() - 0.5) * spread,
        z,
        prevZ: z,
        color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
        size: 0.9 + Math.random() * 1.9,
      };
    };

    const stars: StarParticle[] = Array.from({ length: STAR_COUNT }, () => makeStar(true));

    const startTime = performance.now();
    let lastTime = startTime;

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const dt = Math.min(48, now - lastTime) / 16.67;
      lastTime = now;

      const t = Math.min(1, elapsed / durationMs);
      setWarpProgress(t);

      if (ctx && !reducedMotion) {
        const cx = width * 0.5;
        const cy = height * 0.5;

        // Smooth exponential hyperspace acceleration
        const speed = (12 + Math.pow(t, 2.0) * 82) * dt;

        ctx.fillStyle = 'rgba(5, 5, 7, 0.3)';
        ctx.fillRect(0, 0, width, height);

        // Ambient violet / cyan center core glow
        const coreRadius = Math.min(width, height) * (0.28 + t * 0.24);
        const coreGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, coreRadius);
        coreGlow.addColorStop(0, `rgba(124, 92, 252, ${0.15 + t * 0.16})`);
        coreGlow.addColorStop(0.5, `rgba(0, 229, 160, ${0.05 + t * 0.08})`);
        coreGlow.addColorStop(1, 'rgba(5, 5, 7, 0)');
        ctx.fillStyle = coreGlow;
        ctx.fillRect(0, 0, width, height);

        const fov = maxDepth * 0.58;

        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          s.prevZ = s.z;
          s.z -= speed;

          if (s.z <= 2) {
            stars[i] = makeStar(false);
            continue;
          }

          const sx = (s.x / s.z) * fov + cx;
          const sy = (s.y / s.z) * fov + cy;
          const px = (s.x / s.prevZ) * fov + cx;
          const py = (s.y / s.prevZ) * fov + cy;

          if (sx < -60 || sx > width + 60 || sy < -60 || sy > height + 60) {
            stars[i] = makeStar(false);
            continue;
          }

          const depthFactor = 1 - s.z / maxDepth;
          const alpha = Math.min(1, 0.22 + depthFactor * 0.92);
          const lineW = Math.max(0.85, (0.65 + depthFactor * 2.5) * (s.size * 0.55));

          ctx.globalAlpha = alpha;
          ctx.strokeStyle = s.color;
          ctx.lineWidth = lineW;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      if (elapsed >= durationMs) {
        triggerFadeOut();
        return;
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    if (ctx) {
      ctx.fillStyle = '#050507';
      ctx.fillRect(0, 0, width, height);
    }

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

  // Emblem gently pulses and zooms forward at peak warp speed
  const logoScale =
    warpProgress < 0.72
      ? 0.94 + warpProgress * 0.14
      : 1.04 + Math.pow((warpProgress - 0.72) / 0.28, 2) * 0.36;

  return (
    <div
      className="fixed inset-0 z-[95] flex flex-col items-center justify-center overflow-hidden bg-[#050507] text-white"
      style={{
        opacity: fadingOut ? 0 : 1,
        transition: `opacity ${FADE_OUT_MS}ms ease-out`,
        pointerEvents: fadingOut ? 'none' : 'auto',
      }}
      role="status"
      aria-live="polite"
      aria-label="AI Pulse"
    >
      {/* 60fps Hyperspace Star-Streak Canvas */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Centered Glowing AI PULSE Emblem (No old status text, no progress bar) */}
      <div
        className="relative z-10 flex flex-col items-center gap-4 px-6 text-center"
        style={{
          transform: `translate3d(0, 0, 0) scale(${logoScale})`,
          willChange: 'transform',
        }}
      >
        <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-[#7C5CFC]/50 bg-[#090a14]/80 shadow-[0_0_70px_-10px_rgba(124,92,252,0.88),0_0_36px_-12px_rgba(0,229,160,0.5)] backdrop-blur-xl">
          <div
            className="pointer-events-none absolute inset-0 rounded-3xl bg-gradient-to-br from-[#7C5CFC]/28 via-transparent to-[#00E5A0]/22"
            aria-hidden="true"
          />
          <svg
            viewBox="0 0 80 44"
            className="relative z-10 h-11 w-16"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="hyperspacePulseGrad" x1="0" y1="0" x2="80" y2="0">
                <stop offset="0%" stopColor="#7C5CFC" />
                <stop offset="50%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#00E5A0" />
              </linearGradient>
            </defs>
            <path
              d="M2 23 H18 L26 8 L36 37 L46 14 L54 27 L60 23 H78"
              stroke="url(#hyperspacePulseGrad)"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="splash-wave-path"
            />
          </svg>
        </div>

        <h1 className="font-hero text-3xl font-extrabold uppercase tracking-[0.22em] text-white drop-shadow-[0_0_26px_rgba(124,92,252,0.7)] sm:text-4xl">
          AI Pulse
        </h1>
      </div>

      {/* Subtle Skip Button */}
      <button
        type="button"
        onClick={triggerFadeOut}
        className="fixed bottom-6 right-6 z-20 rounded-full border border-white/15 bg-black/45 px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300 backdrop-blur-md transition hover:border-[#7C5CFC]/60 hover:bg-white/10 hover:text-white"
      >
        Skip →
      </button>
    </div>
  );
}
