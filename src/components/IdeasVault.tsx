import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Compass,
  Library,
  Lightbulb,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  IDEA_BUDGETS,
  IDEA_CATEGORIES,
  IDEA_DAILY_TIMES,
  IDEA_GOALS,
  IDEA_SKILLS,
  IDEAS_VAULT,
  type IdeaCategory,
  type IdeaDailyTime,
  type IdeaGoal,
  type IdeaItem,
  type IdeaSkill,
  type IdeaStartupCost,
} from '../data/ideasVault';
import {
  generateCustomIdeasWithByok,
  loadByokConfig,
  type CustomAiIdea,
} from '../lib/byokClient';
import { cn } from '../lib/format';
import { matchesStrictAndQuery } from '../lib/globalSearch';

interface IdeasVaultProps {
  globalQuery: string;
}

const DIFFICULTY_STYLE: Record<IdeaItem['difficulty'], string> = {
  Easy: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  Medium: 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300',
  Advanced: 'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
};

const COST_RANK: Record<IdeaStartupCost, number> = {
  '₹0 / Free': 0,
  Low: 1,
  Medium: 2,
};

const TIME_RANK: Record<IdeaDailyTime, number> = {
  '30–60 min': 0,
  '1–2 hrs': 1,
  '3+ hrs': 2,
};

function IdeaCard({
  idea,
  whyFits,
}: {
  idea: IdeaItem;
  whyFits?: string;
}) {
  return (
    <article className="surface-card flex h-full flex-col justify-between gap-4 rounded-2xl p-5 transition hover:border-sky-500/45">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-md border border-subtle bg-[color:var(--bg-elevated)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-secondary">
            {idea.category}
          </span>
          {idea.isBestPick && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              <Sparkles className="h-3 w-3" />
              Best Pick
            </span>
          )}
        </div>

        <div>
          <h3 className="font-display text-base font-bold leading-snug text-primary">
            {idea.title}
          </h3>
          <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-muted">
            What You Actually Do
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-secondary">{idea.summary}</p>
        </div>

        {whyFits && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] px-3 py-2 text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-200">
            <strong>Why This Fits You:</strong> {whyFits}
          </div>
        )}

        {/* Meta Pills */}
        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
          <span className={cn('rounded-full border px-2 py-0.5', DIFFICULTY_STYLE[idea.difficulty])}>
            {idea.difficulty}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-subtle bg-[color:var(--bg-elevated)] px-2 py-0.5 text-primary">
            <Wallet className="h-3 w-3 text-emerald-500" />
            {idea.startupCost}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-subtle bg-[color:var(--bg-elevated)] px-2 py-0.5 text-secondary">
            <Clock className="h-3 w-3 text-sky-500" />
            {idea.timeToFirstResult}
          </span>
        </div>

        {/* Highlighted Expected Income Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.10] px-3 py-2 shadow-sm dark:border-emerald-400/30 dark:bg-emerald-500/[0.12]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            Expected Income
          </span>
          <span className="font-mono text-xs font-extrabold tracking-tight text-emerald-900 dark:text-emerald-200">
            💰 {idea.incomeRange}
          </span>
        </div>

        {/* Who Pays */}
        <div className="rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/65 px-3 py-2 text-xs">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
            <Users className="h-3 w-3 text-sky-500" />
            Who Pays for It
          </p>
          <p className="mt-0.5 font-medium text-primary">{idea.whoPaysForIt}</p>
        </div>

        {/* 3-Step Quick Start */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
            3-Step Quick Start
          </p>
          <ol className="space-y-1.5 text-xs leading-relaxed text-secondary">
            {idea.quickStart.map((step, idx) => (
              <li key={step} className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sky-500/15 font-mono text-[10px] font-bold text-sky-700 dark:text-sky-300">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </article>
  );
}

export function IdeasVault({ globalQuery }: IdeasVaultProps) {
  const [mode, setMode] = useState<'library' | 'finder'>('library');

  // Mode A: Library state
  const [localQuery, setLocalQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | IdeaCategory>('All');
  const [bestOnly, setBestOnly] = useState(true);

  // Mode B: Personalized Interest Finder wizard state
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedSkills, setSelectedSkills] = useState<IdeaSkill[]>([]);
  const [selectedGoal, setSelectedGoal] = useState<IdeaGoal>('Extra Income');
  const [dailyTime, setDailyTime] = useState<IdeaDailyTime>('1–2 hrs');
  const [budget, setBudget] = useState<IdeaStartupCost>('₹0 / Free');

  // Optional BYOK custom AI idea generation
  const [aiIdeas, setAiIdeas] = useState<CustomAiIdea[] | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const combinedQuery = [globalQuery.trim(), localQuery.trim()].filter(Boolean).join(' ');
  const bestTotalCount = useMemo(() => IDEAS_VAULT.filter((i) => i.isBestPick).length, []);

  const libraryResults = useMemo(() => {
    return IDEAS_VAULT.filter((idea) => {
      if (bestOnly && !idea.isBestPick) return false;
      if (selectedCategory !== 'All' && idea.category !== selectedCategory) return false;
      const haystack = `${idea.title} ${idea.category} ${idea.summary} ${idea.incomeRange} ${idea.whoPaysForIt} ${idea.skills.join(' ')} ${idea.goals.join(' ')} ${idea.quickStart.join(' ')}`;
      return matchesStrictAndQuery(haystack, combinedQuery);
    });
  }, [bestOnly, selectedCategory, combinedQuery]);

  const wizardMatches = useMemo(() => {
    const scored = IDEAS_VAULT.map((idea) => {
      let score = 0;
      const matchedSkills = idea.skills.filter((s) => selectedSkills.includes(s));
      score += matchedSkills.length * 30;
      if (idea.goals.includes(selectedGoal)) score += 25;
      if (COST_RANK[idea.startupCost] <= COST_RANK[budget]) score += 18;
      if (TIME_RANK[idea.minDailyTime] <= TIME_RANK[dailyTime]) score += 15;
      if (idea.isBestPick) score += 8;

      const reasons: string[] = [];
      if (matchedSkills.length > 0) {
        reasons.push(`matches your ${matchedSkills.join(' & ')} skills`);
      }
      if (idea.goals.includes(selectedGoal)) {
        reasons.push(`aligned with ${selectedGoal}`);
      }
      if (COST_RANK[idea.startupCost] <= COST_RANK[budget]) {
        reasons.push(`fits your ${budget} budget`);
      }
      const whyFits =
        reasons.length > 0
          ? `Strong pick because it ${reasons.join(', ')}.`
          : `Practical high-value starting option within ${dailyTime}/day.`;

      return { idea, score, whyFits };
    });

    return scored.sort((a, b) => b.score - a.score).slice(0, 6);
  }, [selectedSkills, selectedGoal, dailyTime, budget]);

  const toggleSkill = (skill: IdeaSkill) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((item) => item !== skill) : [...prev, skill]
    );
  };

  const handleGenerateAiIdeas = async () => {
    const cfg = loadByokConfig();
    if (!cfg.apiKey.trim()) {
      setAiError(
        'Add a free Gemini or Groq API key in Prompt Studio → API Settings to generate custom AI ideas.'
      );
      return;
    }
    setAiError(null);
    setAiBusy(true);
    try {
      const generated = await generateCustomIdeasWithByok(cfg, {
        skills: selectedSkills.length > 0 ? selectedSkills : ['AI Tools'],
        goal: selectedGoal,
        dailyTime,
        budget,
      });
      setAiIdeas(generated);
    } catch (err) {
      setAiError((err as Error).message || 'Could not generate custom ideas.');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* Hero Header + Mode Switcher */}
      <div className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              <Lightbulb className="h-3.5 w-3.5" />
              Ideas Vault
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">
              Real-World Money &amp; Skill Ideas
            </h1>
            <p className="max-w-2xl text-sm text-secondary">
              Practical, zero-fluff ideas across business, content, editing, freelancing, and AI
              automation — structured cleanly to grow up to 100 ideas per category.
            </p>
          </div>

          <div className="flex shrink-0 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode('library')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-semibold transition',
                mode === 'library'
                  ? 'bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/35 dark:text-sky-300'
                  : 'text-secondary hover:text-primary'
              )}
            >
              <Library className="h-3.5 w-3.5" />
              Curated Library
            </button>
            <button
              type="button"
              onClick={() => setMode('finder')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-semibold transition',
                mode === 'finder'
                  ? 'bg-emerald-500/15 text-emerald-700 ring-1 ring-inset ring-emerald-500/35 dark:text-emerald-300'
                  : 'text-secondary hover:text-primary'
              )}
            >
              <Compass className="h-3.5 w-3.5" />
              Interest Finder
            </button>
          </div>
        </div>
      </div>

      {/* MODE A: CURATED REAL-WORLD LIBRARY */}
      {mode === 'library' && (
        <div className="space-y-5">
          {/* Controls Card */}
          <div className="surface-card space-y-4 rounded-2xl p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  value={localQuery}
                  onChange={(e) => setLocalQuery(e.target.value)}
                  placeholder="Search ideas by skill, buyer, or topic (e.g., podcast, notion, dentist, n8n)..."
                  aria-label="Search Ideas Vault"
                  className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] py-2.5 pl-10 pr-9 text-sm text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none"
                />
                {localQuery && (
                  <button
                    type="button"
                    onClick={() => setLocalQuery('')}
                    aria-label="Clear idea search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-primary"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Top 30 Best vs Show All toggle */}
              <div className="flex shrink-0 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setBestOnly(true)}
                  className={cn(
                    'rounded-lg px-3 py-2 font-semibold transition',
                    bestOnly
                      ? 'bg-amber-500/20 text-amber-700 ring-1 ring-inset ring-amber-500/35 dark:text-amber-300'
                      : 'text-secondary hover:text-primary'
                  )}
                >
                  Top {bestTotalCount} Best
                </button>
                <button
                  type="button"
                  onClick={() => setBestOnly(false)}
                  className={cn(
                    'rounded-lg px-3 py-2 font-semibold transition',
                    !bestOnly
                      ? 'bg-sky-500/20 text-sky-700 ring-1 ring-inset ring-sky-500/35 dark:text-sky-300'
                      : 'text-secondary hover:text-primary'
                  )}
                >
                  Show All ({IDEAS_VAULT.length})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {IDEA_CATEGORIES.map((category) => {
                  const active = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setSelectedCategory(category)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium transition',
                        active
                          ? 'border-sky-500/45 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                      )}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-muted">
                Showing <strong className="text-primary">{libraryResults.length}</strong> ideas
              </span>
            </div>
          </div>

          {/* Ideas Grid */}
          {libraryResults.length === 0 ? (
            <div className="surface-card rounded-2xl p-10 text-center text-sm text-muted">
              No ideas match your active filters. Try switching to <strong>Show All</strong> or
              clearing the search.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {libraryResults.map((idea) => (
                <IdeaCard key={idea.id} idea={idea} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODE B: PERSONALIZED INTEREST FINDER WIZARD */}
      {mode === 'finder' && (
        <div className="space-y-5">
          {wizardStep < 4 ? (
            <div className="surface-card mx-auto max-w-3xl space-y-6 rounded-2xl p-6 sm:p-7">
              {/* Step Indicator */}
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  Step {wizardStep} of 3
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={cn(
                        'h-2 w-8 rounded-full transition',
                        step <= wizardStep ? 'bg-emerald-500' : 'bg-slate-500/20'
                      )}
                    />
                  ))}
                </div>
              </div>

              {wizardStep === 1 && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-primary">
                      What are your interests or strongest skills?
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                      Select one or more so we can rank the closest matching real-world ideas.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {IDEA_SKILLS.map((skill) => {
                      const active = selectedSkills.includes(skill);
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => toggleSkill(skill)}
                          className={cn(
                            'flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition',
                            active
                              ? 'border-emerald-500/55 bg-emerald-500/15 text-emerald-700 ring-1 ring-inset ring-emerald-500/30 dark:text-emerald-300'
                              : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                          )}
                        >
                          {active && <Check className="h-4 w-4" />}
                          {skill}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-primary">
                      What is your main goal right now?
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                      We&apos;ll prioritize ideas built for that exact outcome.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {IDEA_GOALS.map((goal) => {
                      const active = selectedGoal === goal;
                      return (
                        <button
                          key={goal}
                          type="button"
                          onClick={() => setSelectedGoal(goal)}
                          className={cn(
                            'rounded-xl border px-4 py-3.5 text-left text-sm font-semibold transition',
                            active
                              ? 'border-sky-500/55 bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300'
                              : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                          )}
                        >
                          {goal}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="font-display text-xl font-bold text-primary">
                      Daily time &amp; starting budget?
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                      Be honest — we&apos;ll surface options you can realistically launch this week.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Daily Time Available
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {IDEA_DAILY_TIMES.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setDailyTime(t)}
                          className={cn(
                            'rounded-xl border px-3 py-2.5 text-xs font-semibold transition',
                            dailyTime === t
                              ? 'border-sky-500/55 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                          )}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Starting Budget
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {IDEA_BUDGETS.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setBudget(b)}
                          className={cn(
                            'rounded-xl border px-3 py-2.5 text-xs font-semibold transition',
                            budget === b
                              ? 'border-emerald-500/55 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                          )}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Wizard Nav */}
              <div className="flex items-center justify-between border-t border-subtle pt-4">
                <button
                  type="button"
                  disabled={wizardStep === 1}
                  onClick={() => setWizardStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-secondary disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setWizardStep((s) => (s + 1) as 1 | 2 | 3 | 4)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:brightness-110"
                >
                  {wizardStep === 3 ? 'Show My Best Ideas' : 'Next Step'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Matched Header Banner */}
              <div className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-primary">
                    Top Recommended Ideas For You
                  </h2>
                  <p className="text-xs text-secondary">
                    Skills:{' '}
                    <strong className="text-primary">
                      {selectedSkills.length > 0 ? selectedSkills.join(', ') : 'Any'}
                    </strong>{' '}
                    · Goal: <strong className="text-primary">{selectedGoal}</strong> · Time:{' '}
                    <strong className="text-primary">{dailyTime}/day</strong> · Budget:{' '}
                    <strong className="text-primary">{budget}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleGenerateAiIdeas()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/45 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-500/25 disabled:opacity-50 dark:text-violet-300"
                  >
                    {aiBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {aiBusy ? 'Generating…' : 'Generate Custom Ideas with AI'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWizardStep(1);
                      setAiError(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-secondary hover:text-primary"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Change Answers
                  </button>
                </div>
              </div>

              {aiError && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
                  {aiError}
                </div>
              )}

              {/* Custom AI Generated Ideas (when BYOK key is saved & triggered) */}
              {aiIdeas && aiIdeas.length > 0 && (
                <div className="space-y-3">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-violet-600 dark:text-violet-300">
                    <Sparkles className="h-4 w-4" />
                    Custom AI-Generated Ideas (Live BYOK)
                  </h3>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {aiIdeas.map((idea) => (
                      <div
                        key={idea.title}
                        className="surface-card space-y-2.5 rounded-2xl border border-violet-500/30 p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-300">
                            {idea.category}
                          </span>
                          <span className="font-mono text-[10.5px] text-muted">
                            {idea.difficulty} · {idea.startupCost} · {idea.timeToFirstResult}
                          </span>
                        </div>
                        <h4 className="font-display text-base font-bold text-primary">
                          {idea.title}
                        </h4>
                        <p className="rounded-lg border border-violet-500/20 bg-violet-500/[0.06] px-2.5 py-1.5 text-xs text-primary">
                          <strong>Why This Fits You:</strong> {idea.whyItFits}
                        </p>
                        <p className="text-xs text-secondary">
                          <strong className="text-primary">Who pays:</strong> {idea.whoPaysForIt}
                        </p>
                        <ol className="space-y-1 text-xs text-secondary">
                          {idea.quickStart.map((step, idx) => (
                            <li key={step}>
                              {idx + 1}. {step}
                            </li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Matched Curated Vault Ideas */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {wizardMatches.map(({ idea, whyFits }) => (
                  <IdeaCard key={idea.id} idea={idea} whyFits={whyFits} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
