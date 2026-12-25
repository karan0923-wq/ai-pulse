import { ArrowLeft, Compass } from 'lucide-react';

interface NotFoundViewProps {
  missingPath: string;
  onBackHome: () => void;
}

export function NotFoundView({ missingPath, onBackHome }: NotFoundViewProps) {
  return (
    <div className="obsidian-canvas fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden px-5 text-center text-white">
      <div
        className="animate-orb-slow pointer-events-none absolute -top-24 left-1/3 h-80 w-80 rounded-full bg-[#7C5CFC]/28 blur-[130px]"
        aria-hidden="true"
      />
      <div
        className="animate-orb-slow pointer-events-none absolute -bottom-24 right-1/3 h-72 w-72 rounded-full bg-[#00E5A0]/16 blur-[120px]"
        aria-hidden="true"
      />

      <div className="glass-panel-dark relative z-10 flex w-full max-w-md flex-col items-center gap-5 rounded-3xl p-8 shadow-2xl">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#7C5CFC]/40 bg-[#7C5CFC]/15 text-[#C4B5FD]">
          <Compass className="h-7 w-7" />
        </div>

        <div className="space-y-1.5">
          <p className="font-hero bg-gradient-to-r from-[#A78BFA] via-white to-[#00E5A0] bg-clip-text text-6xl font-extrabold tracking-tight text-transparent">
            404
          </p>
          <h1 className="font-display text-xl font-bold text-white">Page Not Found</h1>
          <p className="text-xs leading-relaxed text-slate-400">
            The route <code className="font-mono text-slate-200">{missingPath}</code> does not exist
            on AI Pulse.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="neon-pill-btn inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-7 py-2.5 text-sm font-extrabold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to AI Pulse
        </button>
      </div>
    </div>
  );
}
