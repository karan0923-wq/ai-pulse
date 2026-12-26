import { Moon, Sparkles, Sun } from 'lucide-react';

interface ThemePickerModalProps {
  open: boolean;
  onSelectTheme: (theme: 'light' | 'dark') => void;
}

export function ThemePickerModal({ open, onSelectTheme }: ThemePickerModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-picker-title"
    >
      <div className="glass-modal animate-fade-up relative w-full max-w-xl space-y-5 rounded-3xl p-6 text-center sm:p-7">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-400/35 bg-indigo-500/12 text-indigo-500 dark:text-indigo-300">
          <Sparkles className="h-5 w-5" />
        </div>

        <div className="space-y-1.5">
          <h2 id="theme-picker-title" className="font-hero text-2xl font-extrabold text-primary">
            Choose Your Experience
          </h2>
          <p className="text-xs leading-relaxed text-secondary sm:text-sm">
            Pick your preferred frosted glass finish. You can switch anytime from the header toggle.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
          {/* Porcelain Light Preview Card */}
          <button
            type="button"
            onClick={() => onSelectTheme('light')}
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/90 bg-gradient-to-br from-[#eef4fc] via-[#f6f4ff] to-[#ecfbf6] p-4 text-left shadow-[0_14px_34px_-10px_rgba(15,23,42,0.18),inset_0_1.5px_0_#ffffff] transition duration-200 hover:-translate-y-1 hover:shadow-[0_20px_42px_-10px_rgba(15,23,42,0.24)] active:translate-y-0 active:scale-[0.985]"
          >
            {/* Miniature Light UI Preview */}
            <div className="mb-3 space-y-2 rounded-xl border border-white/90 bg-white/70 p-2.5 shadow-[inset_0_1px_0_#fff]">
              <div className="flex items-center justify-between">
                <span className="h-2 w-12 rounded-full bg-indigo-500/60" />
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div className="h-7 rounded-lg border border-slate-200/80 bg-white/85" />
                <div className="h-7 rounded-lg border border-slate-200/80 bg-white/85" />
                <div className="h-7 rounded-lg border border-slate-200/80 bg-white/85" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/90 bg-white/85 text-amber-500 shadow-sm">
                  <Sun className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-display text-sm font-bold text-slate-900">Porcelain Light</p>
                  <p className="text-[10.5px] text-slate-600">Frosted white crystal glass</p>
                </div>
              </div>
            </div>
          </button>

          {/* Obsidian Dark Preview Card */}
          <button
            type="button"
            onClick={() => onSelectTheme('dark')}
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#07090e] via-[#101526] to-[#0c141c] p-4 text-left shadow-[0_18px_40px_-10px_rgba(0,0,0,0.65),inset_0_1.5px_0_rgba(255,255,255,0.16)] transition duration-200 hover:-translate-y-1 hover:border-indigo-400/50 hover:shadow-[0_22px_48px_-10px_rgba(0,0,0,0.78)] active:translate-y-0 active:scale-[0.985]"
          >
            {/* Miniature Dark UI Preview */}
            <div className="mb-3 space-y-2 rounded-xl border border-white/12 bg-white/[0.06] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
              <div className="flex items-center justify-between">
                <span className="h-2 w-12 rounded-full bg-indigo-400/80" />
                <span className="h-2 w-2 rounded-full bg-teal-400" />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div className="h-7 rounded-lg border border-white/10 bg-white/[0.08]" />
                <div className="h-7 rounded-lg border border-white/10 bg-white/[0.08]" />
                <div className="h-7 rounded-lg border border-white/10 bg-white/[0.08]" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/[0.08] text-indigo-300 shadow-sm">
                  <Moon className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-display text-sm font-bold text-white">Obsidian Dark</p>
                  <p className="text-[10.5px] text-slate-400">Smoked dark frosted glass</p>
                </div>
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
