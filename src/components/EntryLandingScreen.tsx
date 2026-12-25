import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  Crown,
  Mic,
  MonitorCheck,
  ShieldAlert,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';

interface EntryLandingScreenProps {
  modelCount: number;
  updateCount: number;
  onEnter: () => void;
  onSignIn: () => void;
  onExplorePricing: () => void;
}

const PREVIEW_CARDS = [
  {
    icon: Trophy,
    title: 'Live Frontier Rankings',
    tag: 'Realtime',
    accent: 'text-[#00E5A0] bg-[#00E5A0]/12 border-[#00E5A0]/30',
    desc: 'Track AA Intelligence Index, Arena Elo, coding, vision, latency, and pricing across global AI labs.',
  },
  {
    icon: Sparkles,
    title: 'Master Prompt Studio',
    tag: 'BYOK AI',
    accent: 'text-[#A78BFA] bg-[#7C5CFC]/15 border-[#7C5CFC]/35',
    desc: 'Turn rough Hinglish or English ideas into structured, production-grade prompts directly in your browser.',
  },
  {
    icon: ShieldAlert,
    title: 'Safety Threat Radar',
    tag: 'Pro',
    accent: 'text-rose-300 bg-rose-500/15 border-rose-400/35',
    desc: 'Catch fake AI lookalikes, malicious GitHub repos, phishing URLs, and risky downloads before you click.',
  },
  {
    icon: MonitorCheck,
    title: 'Voice + Screen Scam Guard',
    tag: 'Ultra ₹99',
    accent: 'text-sky-300 bg-sky-500/15 border-sky-400/35',
    desc: 'Hinglish voice navigation plus opt-in transient screen scanning that speaks scam alerts immediately.',
  },
];

const LANDING_MATRIX: Array<{
  feature: string;
  free: boolean | string;
  pro: boolean | string;
  ultra: boolean | string;
}> = [
  { feature: 'AI Model Rankings & Live Sync', free: 'Basic', pro: 'Full', ultra: 'Full' },
  { feature: '120+ Audited AI Directory', free: false, pro: true, ultra: true },
  { feature: 'Master Prompt Studio (BYOK)', free: 'Limited', pro: 'Unlimited', ultra: 'Unlimited' },
  { feature: 'Safety Radar & GitHub Repo Checker', free: 'Standard', pro: 'Full', ultra: 'Full' },
  { feature: 'Ideas Vault & Priority Updates', free: false, pro: true, ultra: true },
  { feature: 'Voice Assistant (Basic + Smart BYOK AI)', free: false, pro: false, ultra: true },
  { feature: 'Screen-Share Scam Guard (Desktop Web • Android App Soon)', free: false, pro: false, ultra: true },
];

const NAV_MENUS = {
  features: [
    { label: 'Model Rankings & Elo', desc: 'Compare frontier models side by side' },
    { label: 'Master Prompt Studio', desc: 'BYOK Hinglish-to-English prompt engine' },
    { label: 'Ideas Vault & AI IQ Quiz', desc: 'Practical workflows & live awareness test' },
  ],
  pricing: [
    { label: 'Free — ₹0 / month', desc: 'Basic rankings & standard link checks' },
    { label: 'Pro — ₹49 / month', desc: '120+ audited tools & full Safety Radar' },
    { label: 'Ultra — ₹99 / month', desc: 'Voice Assistant + Screen-Share Scam Guard' },
  ],
  safety: [
    { label: 'URL & Lookalike Scanner', desc: 'Heuristic + VirusTotal / GSB / URLScan' },
    { label: 'GitHub Repo Safety Check', desc: 'Flags suspicious repos & releases' },
    { label: 'Zero Backend Key Storage', desc: 'BYOK keys stay strictly in your browser' },
  ],
} as const;

type OpenMenuKey = keyof typeof NAV_MENUS | null;

function MatrixValue({ value }: { value: boolean | string }) {
  if (typeof value === 'string') {
    return <span className="font-mono text-[11px] font-semibold text-slate-200">{value}</span>;
  }
  return value ? (
    <Check className="mx-auto h-4 w-4 text-[#00E5A0]" />
  ) : (
    <X className="mx-auto h-4 w-4 text-slate-600" />
  );
}

export function EntryLandingScreen({
  modelCount,
  updateCount,
  onEnter,
  onSignIn,
  onExplorePricing,
}: EntryLandingScreenProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const featuresSectionRef = useRef<HTMLElement>(null);
  const pricingSectionRef = useRef<HTMLElement>(null);

  const [heroProgress, setHeroProgress] = useState(0);
  const [featuresVisible, setFeaturesVisible] = useState(false);
  const [pricingVisible, setPricingVisible] = useState(false);
  const [openMenu, setOpenMenu] = useState<OpenMenuKey>(null);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    let rafId = 0;
    const updateScroll = () => {
      rafId = 0;
      const vh = Math.max(1, el.clientHeight);
      // Tightened 135vh runway -> sticky travel is ~35vh so zero excess dark gap
      const maxTravel = Math.max(180, vh * 0.42);
      const p = Math.min(1, Math.max(0, el.scrollTop / maxTravel));
      setHeroProgress(p);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScroll);
      }
    };

    updateScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Reveal animations for feature cards and pricing section
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') {
      setFeaturesVisible(true);
      setPricingVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (entry.target === featuresSectionRef.current) setFeaturesVisible(true);
            if (entry.target === pricingSectionRef.current) setPricingVisible(true);
          }
        }
      },
      { root, threshold: 0.14 }
    );

    if (featuresSectionRef.current) observer.observe(featuresSectionRef.current);
    if (pricingSectionRef.current) observer.observe(pricingSectionRef.current);

    return () => observer.disconnect();
  }, []);

  // Smooth eased transforms for the sticky Hero runway
  const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
  const eased = easeOutCubic(heroProgress);

  const heroFgScale = 1 + heroProgress * 0.36; // 1 -> 1.36
  const heroFgOpacity = Math.max(0, 1 - Math.pow(heroProgress, 1.35) * 1.18); // 1 -> 0
  const heroFgY = heroProgress * -28;

  const bgTextScale = 1 + eased * 1.18; // pulls outward aggressively with depth
  const bgTextOpacity = Math.max(0, 1 - heroProgress * 1.12);
  const gridOpacity = Math.max(0.15, 0.85 - heroProgress * 0.7);
  const ringScale = 0.75 + eased * 1.65;
  const ringOpacity = Math.max(0, (1 - heroProgress) * 0.42);

  const scrollToSection = (id: string) => {
    setOpenMenu(null);
    const target = scrollContainerRef.current?.querySelector(`#${id}`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      ref={scrollContainerRef}
      className="obsidian-canvas fixed inset-0 z-[70] overflow-y-auto overflow-x-hidden text-white"
    >
      {/* Frosted Glass Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#050507]/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <button
            type="button"
            onClick={() => scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 focus:outline-none"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#7C5CFC] via-[#6E56CF] to-[#00E5A0] p-1.5 text-[#050507] shadow-lg shadow-[#7C5CFC]/30">
              <Activity className="h-5 w-5" strokeWidth={2.6} />
            </div>
            <span className="font-hero text-base font-extrabold uppercase tracking-wider text-white">
              AI Pulse
            </span>
          </button>

          {/* Center Dropdowns */}
          <nav className="relative hidden items-center gap-1 md:flex">
            {(
              [
                { key: 'features', label: 'Features', target: 'landing-features' },
                { key: 'pricing', label: 'Pricing', target: 'landing-pricing' },
                { key: 'safety', label: 'Safety', target: 'landing-features' },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className="relative"
                onMouseEnter={() => setOpenMenu(item.key)}
                onMouseLeave={() => setOpenMenu(null)}
              >
                <button
                  type="button"
                  onClick={() => scrollToSection(item.target)}
                  className="inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
                >
                  <span>{item.label}</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                </button>
                {openMenu === item.key && (
                  <div className="animate-fade-up absolute left-0 top-full pt-2">
                    <div className="glass-panel-dark w-64 space-y-1 rounded-2xl p-2 shadow-2xl shadow-black/60">
                      {NAV_MENUS[item.key].map((entry) => (
                        <button
                          key={entry.label}
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            if (item.key === 'pricing') onExplorePricing();
                            else scrollToSection(item.target);
                          }}
                          className="block w-full rounded-xl px-3 py-2 text-left transition hover:bg-white/[0.07]"
                        >
                          <p className="text-xs font-bold text-white">{entry.label}</p>
                          <p className="text-[11px] text-slate-400">{entry.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </nav>

          {/* Right Log in pill */}
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-4 py-2 text-xs font-bold text-white backdrop-blur-md transition hover:border-white/35 hover:bg-white/[0.15]"
          >
            Log in
          </button>
        </div>
      </header>

      {/* Tightened 135vh Sticky Scroll Runway for Buttery-Smooth 3D Parallax (zero empty gap) */}
      <section className="relative -mt-16 min-h-[135vh]">
        <div className="entry-perspective-stage sticky top-0 flex h-screen w-full flex-col items-center justify-center overflow-hidden px-5 pt-16 text-center">
          {/* Ambient Electric Violet & Emerald Glows */}
          <div
            className="animate-orb-slow pointer-events-none absolute -top-24 left-1/2 h-[30rem] w-[56rem] -translate-x-1/2 rounded-full bg-[#7C5CFC]/26 blur-[140px]"
            aria-hidden="true"
          />
          <div
            className="animate-orb-slow pointer-events-none absolute -bottom-24 right-1/4 h-80 w-96 rounded-full bg-[#00E5A0]/14 blur-[130px]"
            style={{ animationDelay: '-4s' }}
            aria-hidden="true"
          />

          {/* 3D Perspective Tunnel Grids */}
          <div
            className="entry-grid-ceiling pointer-events-none"
            style={{ opacity: gridOpacity * 0.72 }}
            aria-hidden="true"
          />
          <div
            className="entry-grid-floor pointer-events-none"
            style={{ opacity: gridOpacity }}
            aria-hidden="true"
          />

          {/* Expanding Depth Portal Ring */}
          <div
            className="pointer-events-none absolute h-[34rem] w-[34rem] rounded-full border border-[#7C5CFC]/45 shadow-[0_0_90px_-20px_rgba(124,92,252,0.5)]"
            style={{
              transform: `scale(${ringScale})`,
              opacity: ringOpacity,
              willChange: 'transform, opacity',
            }}
            aria-hidden="true"
          />

          {/* Giant Background Typography Tunnel (very low opacity + subtle blur, zero clash) */}
          <div
            className="pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-center gap-4 overflow-hidden blur-[1.5px]"
            style={{
              transform: `scale(${bgTextScale})`,
              opacity: bgTextOpacity,
              willChange: 'transform, opacity',
            }}
            aria-hidden="true"
          >
            <span className="font-hero text-[16vw] font-extrabold uppercase leading-[0.82] tracking-[-0.04em] text-[#7C5CFC]/[0.08] sm:text-[13.5vw]">
              AI PULSE
            </span>
            <span className="font-hero text-[12vw] font-extrabold uppercase leading-[0.82] tracking-[-0.04em] text-[#6E56CF]/[0.06] sm:text-[10vw]">
              INTELLIGENCE
            </span>
          </div>

          {/* Clean Dark Radial Vignette protecting Foreground Readability */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 58% 50% at 50% 50%, rgba(5,5,7,0.92) 0%, rgba(5,5,7,0.72) 48%, rgba(5,5,7,0) 100%)',
            }}
            aria-hidden="true"
          />

          {/* Foreground Hero Content (scales up & fades smoothly on scroll) */}
          <div
            className="relative z-10 mx-auto max-w-4xl px-4"
            style={{
              transform: `translate3d(0, ${heroFgY}px, 0) scale(${heroFgScale})`,
              opacity: heroFgOpacity,
              pointerEvents: heroFgOpacity < 0.08 ? 'none' : 'auto',
              willChange: 'transform, opacity',
            }}
          >
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#7C5CFC]/40 bg-[#0d0c1a]/80 px-4 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#C4B5FD] backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-[#00E5A0] shadow-[0_0_10px_#00E5A0]" />
              {modelCount} Frontier Models · {updateCount} Live Updates
            </div>

            <h1 className="entry-3d-title font-hero text-4xl font-extrabold uppercase leading-[0.98] tracking-[-0.03em] text-white sm:text-6xl lg:text-[4.65rem]">
              <span className="block">AI Pulse —</span>
              <span className="block bg-gradient-to-r from-[#A78BFA] via-white to-[#00E5A0] bg-clip-text text-transparent">
                The Next-Gen AI Hub
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Every frontier model ranked live, master prompt engineering, scam &amp; link threat
              scanning, and Hinglish voice intelligence in one obsidian command center.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={onEnter}
                className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-3.5 text-sm font-extrabold text-[#050507] shadow-[0_12px_36px_-8px_rgba(255,255,255,0.5)] transition hover:-translate-y-0.5 hover:bg-[#00E5A0]"
              >
                Start now
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onExplorePricing}
                className="inline-flex items-center gap-2 rounded-full border border-white/22 bg-[#0a0b14]/75 px-7 py-3.5 text-sm font-bold text-white backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-[#7C5CFC]/75 hover:bg-[#7C5CFC]/20"
              >
                <Crown className="h-4 w-4 text-[#A78BFA]" />
                Explore Pro
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => scrollToSection('landing-features')}
            style={{ opacity: Math.max(0, 1 - heroProgress * 3) }}
            className="absolute bottom-8 left-1/2 z-10 inline-flex -translate-x-1/2 flex-col items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400 transition hover:text-white"
          >
            <span>Scroll to explore</span>
            <ChevronDown className="h-4 w-4 animate-bounce" />
          </button>
        </div>
      </section>

      {/* Scroll-Revealed Floating Glass Preview Cards */}
      <section
        ref={featuresSectionRef}
        id="landing-features"
        className="relative z-10 mx-auto -mt-8 max-w-6xl scroll-mt-20 px-5 pb-16 pt-10 sm:px-8 sm:pt-12"
      >
        <div
          className="mb-10 text-center"
          style={{
            opacity: featuresVisible ? 1 : 0,
            transform: featuresVisible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 26px, 0)',
            transition: 'opacity 680ms cubic-bezier(0.22, 1, 0.36, 1), transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: 'transform, opacity',
          }}
        >
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#00E5A0]">
            Built for speed &amp; clarity
          </p>
          <h2 className="font-hero mt-2 text-3xl font-extrabold uppercase tracking-tight text-white sm:text-5xl">
            One Workspace. Total Edge.
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PREVIEW_CARDS.map((card, idx) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="glass-panel-dark card-3d-tilt flex flex-col justify-between gap-4 rounded-3xl p-6"
                style={{
                  opacity: featuresVisible ? 1 : 0,
                  transform: featuresVisible
                    ? 'translate3d(0, 0, 0) scale(1)'
                    : 'translate3d(0, 38px, 0) scale(0.93)',
                  transition: `opacity 680ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 85}ms, transform 680ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 85}ms`,
                  willChange: 'transform, opacity',
                }}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border ${card.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-300">
                      {card.tag}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">{card.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-400">{card.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Landing 3-Tier Pricing Preview + Compare Matrix */}
      <section
        ref={pricingSectionRef}
        id="landing-pricing"
        className="relative z-10 mx-auto max-w-6xl scroll-mt-20 px-5 pb-28 pt-10 sm:px-8"
      >
        <div
          className="mb-10 text-center"
          style={{
            opacity: pricingVisible ? 1 : 0,
            transform: pricingVisible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 24px, 0)',
            transition: 'opacity 680ms cubic-bezier(0.22, 1, 0.36, 1), transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: 'transform, opacity',
          }}
        >
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#A78BFA]">
            Simple transparent plans
          </p>
          <h2 className="font-hero mt-2 text-3xl font-extrabold uppercase tracking-tight text-white sm:text-5xl">
            Unlock the Power of AI Pulse
          </h2>
        </div>

        <div
          className="grid grid-cols-1 gap-5 transition-all duration-700 ease-out md:grid-cols-3"
          style={{
            opacity: pricingVisible ? 1 : 0,
            transform: pricingVisible ? 'translateY(0) scale(1)' : 'translateY(36px) scale(0.95)',
          }}
        >
          {/* FREE */}
          <div className="glass-panel-dark flex flex-col justify-between rounded-3xl p-6">
            <div className="space-y-4">
              <p className="font-mono text-xs font-bold uppercase tracking-wider text-slate-400">
                Free
              </p>
              <p className="font-hero text-4xl font-extrabold text-white">
                ₹0<span className="ml-1 font-display text-xs font-medium text-slate-400">/ month</span>
              </p>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#00E5A0]" /> Basic AI model rankings
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#00E5A0]" /> Limited Prompt Studio access
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#00E5A0]" /> Standard Safety Radar link scan
                </li>
                <li className="flex items-center gap-2 text-slate-500">
                  <X className="h-4 w-4" /> Voice &amp; Screen-Share Scam Guard
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={onEnter}
              className="mt-7 w-full rounded-full border border-white/15 bg-white/[0.06] py-3 text-xs font-bold text-white transition hover:bg-white/[0.14]"
            >
              Start Free
            </button>
          </div>

          {/* PRO ₹49 */}
          <div className="glass-panel-dark flex flex-col justify-between rounded-3xl p-6">
            <div className="space-y-4">
              <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#00E5A0]">
                Pro
              </p>
              <p className="font-hero text-4xl font-extrabold text-white">
                ₹49<span className="ml-1 font-display text-xs font-medium text-slate-400">/ month</span>
              </p>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#00E5A0]" /> Full rankings &amp; 120+ AI tools
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#00E5A0]" /> Unlimited Prompt Studio &amp; Ideas Vault
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#00E5A0]" /> Full Safety Radar &amp; Repo Checker
                </li>
                <li className="flex items-center gap-2 text-slate-500">
                  <X className="h-4 w-4" /> Voice &amp; Screen-Share Scam Guard
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={onExplorePricing}
              className="mt-7 w-full rounded-full border border-[#00E5A0]/45 bg-[#00E5A0]/12 py-3 text-xs font-bold text-[#00E5A0] transition hover:bg-[#00E5A0]/22"
            >
              Choose Pro (₹49)
            </button>
          </div>

          {/* ULTRA ₹99 */}
          <div className="ultra-glow-border relative flex flex-col justify-between rounded-3xl p-6">
            <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#7C5CFC] to-sky-400 px-3.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-white shadow-lg shadow-[#7C5CFC]/45">
              Best Offer
            </span>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#C4B5FD]">
                  Ultra
                </p>
                <Mic className="h-4 w-4 text-[#00E5A0]" />
              </div>
              <p className="font-hero text-4xl font-extrabold text-white">
                ₹99<span className="ml-1 font-display text-xs font-medium text-slate-400">/ month</span>
              </p>
              <ul className="space-y-2.5 text-xs text-slate-200">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#00E5A0]" /> Everything included in Pro
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#00E5A0]" /> Voice Assistant (Basic + BYOK AI)
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#00E5A0]" /> Hinglish commands &amp; spoken alerts
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#00E5A0]" /> Screen-Share Scam Guard (Desktop Web • Android App Soon)
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={onExplorePricing}
              className="neon-pill-btn mt-7 w-full rounded-full py-3 text-xs font-extrabold text-white"
            >
              Choose Ultra (₹99)
            </button>
          </div>
        </div>

        {/* Compare All Benefits Matrix on Landing Page */}
        <div
          className="glass-panel-dark mt-10 overflow-hidden rounded-3xl transition-all duration-700 ease-out"
          style={{
            transitionDelay: '140ms',
            opacity: pricingVisible ? 1 : 0,
            transform: pricingVisible ? 'translateY(0)' : 'translateY(30px)',
          }}
        >
          <div className="border-b border-white/[0.08] px-6 py-4">
            <h3 className="font-display text-sm font-bold text-white">Compare all benefits</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] font-mono text-[10.5px] uppercase tracking-wider text-slate-400">
                  <th className="px-6 py-3 font-semibold">Feature</th>
                  <th className="px-4 py-3 text-center font-semibold">Free</th>
                  <th className="px-4 py-3 text-center font-semibold text-[#00E5A0]">Pro (₹49)</th>
                  <th className="px-4 py-3 text-center font-semibold text-[#C4B5FD]">Ultra (₹99)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {LANDING_MATRIX.map((row) => (
                  <tr key={row.feature} className="hover:bg-white/[0.02]">
                    <td className="px-6 py-3 text-slate-200">{row.feature}</td>
                    <td className="px-4 py-3 text-center">
                      <MatrixValue value={row.free} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <MatrixValue value={row.pro} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <MatrixValue value={row.ultra} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
