import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Brain,
  CheckCircle2,
  History,
  RotateCcw,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  AI_QUIZ_BANK,
  clearQuizHistory,
  getAwarenessLevel,
  loadQuizHistory,
  pickRandomQuizQuestions,
  saveQuizAttempt,
  type QuizAttemptRecord,
  type QuizQuestion,
} from '../data/aiQuizBank';
import { cn } from '../lib/format';

export function AiIqQuiz() {
  const [history, setHistory] = useState<QuizAttemptRecord[]>(() => loadQuizHistory());
  const [phase, setPhase] = useState<'intro' | 'playing' | 'results'>('intro');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [latestAttempt, setLatestAttempt] = useState<QuizAttemptRecord | null>(null);

  const startFreshQuiz = () => {
    const lastIds = history[0]?.questionIds ?? [];
    const nextSet = pickRandomQuizQuestions(10, lastIds);
    setQuestions(nextSet);
    setCurrentIdx(0);
    setSelectedIdx(null);
    setAnswers([]);
    setLatestAttempt(null);
    setPhase('playing');
  };

  const currentQuestion = questions[currentIdx] ?? null;

  const handleSelectOption = (optionIndex: number) => {
    if (selectedIdx !== null) return; // Lock answer after selection so feedback is honest
    setSelectedIdx(optionIndex);
  };

  const handleNext = () => {
    if (selectedIdx === null) return;
    const updatedAnswers = [...answers, selectedIdx];
    setAnswers(updatedAnswers);

    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((idx) => idx + 1);
      setSelectedIdx(null);
      return;
    }

    // Score & persist attempt
    let correctTotal = 0;
    const byCategory: Record<string, { correct: number; total: number }> = {};

    questions.forEach((q, idx) => {
      if (!byCategory[q.category]) {
        byCategory[q.category] = { correct: 0, total: 0 };
      }
      byCategory[q.category].total += 1;
      if (updatedAnswers[idx] === q.correctIndex) {
        correctTotal += 1;
        byCategory[q.category].correct += 1;
      }
    });

    const percent = Math.round((correctTotal / questions.length) * 100);
    const level = getAwarenessLevel(percent);
    const record: QuizAttemptRecord = {
      id: `quiz-${Date.now().toString(36)}`,
      date: new Date().toISOString(),
      score: correctTotal,
      total: questions.length,
      percent,
      levelLabel: level.label,
      byCategory,
      questionIds: questions.map((q) => q.id),
    };

    const nextHistory = saveQuizAttempt(record);
    setHistory(nextHistory);
    setLatestAttempt(record);
    setPhase('results');
  };

  const missedItems = useMemo(() => {
    if (phase !== 'results') return [];
    return questions
      .map((q, idx) => ({ q, chosen: answers[idx] }))
      .filter((item) => item.chosen !== item.q.correctIndex);
  }, [phase, questions, answers]);

  const bestPercent = useMemo(
    () => (history.length > 0 ? Math.max(...history.map((h) => h.percent)) : null),
    [history]
  );

  // SVG Score Ring math
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const activePercent = latestAttempt?.percent ?? 0;
  const dashOffset = circumference - (activePercent / 100) * circumference;
  const activeLevel = getAwarenessLevel(activePercent);

  return (
    <section className="space-y-6">
      {/* Intro Screen */}
      {phase === 'intro' && (
        <div className="surface-card overflow-hidden rounded-2xl p-6 sm:p-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-center">
            <div className="space-y-3 lg:col-span-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/35 bg-sky-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                <Brain className="h-3.5 w-3.5" />
                AI IQ &amp; Reality Check
              </div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary sm:text-4xl">
                How Updated Are You on Modern AI?
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-secondary">
                Take a fast, visual 10-question reality check drawn randomly from a{' '}
                <strong className="text-primary">{AI_QUIZ_BANK.length}-question bank</strong>{' '}
                spanning Beginner, Intermediate, and Frontier topics. Every retake serves a fresh mix.
              </p>

              <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-medium text-secondary">
                <span className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1">
                  3 Beginner · 4 Intermediate · 3 Frontier
                </span>
                <span className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1">
                  Visual Score Ring &amp; Category Bars
                </span>
                <span className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1">
                  1-Line Explanations &amp; Progress History
                </span>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={startFreshQuiz}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:brightness-110"
                >
                  Start 10-Question Quiz
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Stats Card */}
            <div className="surface-elevated space-y-3 rounded-2xl p-5">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                <Trophy className="h-4 w-4 text-amber-500" />
                Your Local Stats
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-3 text-center">
                  <p className="font-display text-2xl font-extrabold text-primary tabular-nums">
                    {history.length}
                  </p>
                  <p className="text-[10.5px] text-muted">Attempts</p>
                </div>
                <div className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-3 text-center">
                  <p className="font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {bestPercent !== null ? `${bestPercent}%` : '—'}
                  </p>
                  <p className="text-[10.5px] text-muted">Best Score</p>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-muted">
                Saved strictly in your browser&apos;s <code className="font-mono text-primary">localStorage</code> so you can track progress over time.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Playing Screen */}
      {phase === 'playing' && currentQuestion && (
        <div className="surface-card mx-auto max-w-3xl space-y-5 rounded-2xl p-5 sm:p-7">
          {/* Progress Header */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-primary">
                  Question {currentIdx + 1} / {questions.length}
                </span>
                <span
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                    currentQuestion.difficulty === 'Frontier'
                      ? 'border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                      : currentQuestion.difficulty === 'Intermediate'
                      ? 'border-sky-500/40 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                      : 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  )}
                >
                  {currentQuestion.difficulty}
                </span>
              </div>
              <span className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-secondary">
                {currentQuestion.category}
              </span>
            </div>

            <div className="h-2 overflow-hidden rounded-full bg-slate-500/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-300"
                style={{ width: `${((currentIdx + (selectedIdx !== null ? 1 : 0)) / questions.length) * 100}%` }}
              />
            </div>
          </div>

          <h2 className="font-display text-lg font-bold leading-snug text-primary sm:text-xl">
            {currentQuestion.question}
          </h2>

          {/* Answer Options */}
          <div className="grid grid-cols-1 gap-2.5">
            {currentQuestion.options.map((opt, idx) => {
              const answered = selectedIdx !== null;
              const isSelected = selectedIdx === idx;
              const isCorrect = idx === currentQuestion.correctIndex;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={answered}
                  onClick={() => handleSelectOption(idx)}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left text-sm font-medium transition',
                    !answered &&
                      'border-subtle bg-[color:var(--bg-elevated)] text-primary hover:border-sky-500/50 hover:bg-sky-500/10',
                    answered &&
                      isCorrect &&
                      'border-emerald-500/55 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
                    answered &&
                      isSelected &&
                      !isCorrect &&
                      'border-rose-500/55 bg-rose-500/15 text-rose-800 dark:text-rose-200',
                    answered && !isCorrect && !isSelected && 'border-subtle bg-[color:var(--bg-elevated)]/40 text-muted opacity-70'
                  )}
                >
                  <span className="flex items-center gap-3">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-current/25 font-mono text-xs font-bold">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{opt}</span>
                  </span>
                  {answered && isCorrect && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                  )}
                  {answered && isSelected && !isCorrect && (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Instant Feedback Explanation */}
          {selectedIdx !== null && (
            <div
              className={cn(
                'animate-fade-up flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between',
                selectedIdx === currentQuestion.correctIndex
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200'
              )}
            >
              <div className="space-y-0.5 text-xs">
                <p className="font-bold">
                  {selectedIdx === currentQuestion.correctIndex ? 'Correct!' : 'Good catch — remember this:'}
                </p>
                <p className="leading-relaxed opacity-95">{currentQuestion.explanation}</p>
              </div>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-sky-500"
              >
                {currentIdx + 1 < questions.length ? 'Next Question' : 'See My Results'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Results Screen */}
      {phase === 'results' && latestAttempt && (
        <div className="space-y-5">
          <div className="surface-card rounded-2xl p-6 sm:p-7">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              {/* Animated SVG Score Ring */}
              <div className="flex items-center gap-5">
                <div className="relative h-36 w-36 shrink-0">
                  <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="rgba(148,163,184,0.2)"
                      strokeWidth="12"
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke={activeLevel.ringColor}
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      className="transition-all duration-700 ease-out"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-3xl font-extrabold text-primary tabular-nums">
                      {latestAttempt.percent}%
                    </span>
                    <span className="font-mono text-xs text-muted">
                      {latestAttempt.score}/{latestAttempt.total}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold',
                        activeLevel.colorClass
                      )}
                    >
                      <Award className="h-3.5 w-3.5" />
                      {activeLevel.label}
                    </span>
                    <span className="rounded-full border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-secondary">
                      {activeLevel.percentileEstimate}
                    </span>
                  </div>
                  <p className="max-w-md text-sm leading-relaxed text-primary">
                    {activeLevel.summary}
                  </p>
                  <p className="text-[11px] text-muted">
                    *Percentile ranking is an illustrative estimate based on score tier, not a global survey.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={startFreshQuiz}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-md shadow-sky-500/20 transition hover:brightness-110"
              >
                <RotateCcw className="h-4 w-4" />
                Retake with New Questions
              </button>
            </div>
          </div>

          {/* Category Breakdown Bar Chart */}
          <div className="surface-card space-y-3 rounded-2xl p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-primary">
              Category Breakdown
            </h2>
            <div className="space-y-3">
              {Object.entries(latestAttempt.byCategory).map(([cat, stat]) => {
                const pct = Math.round((stat.correct / Math.max(1, stat.total)) * 100);
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-primary">{cat}</span>
                      <span className="font-mono text-secondary tabular-nums">
                        {stat.correct}/{stat.total} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-500/15">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-500',
                          pct >= 80
                            ? 'bg-emerald-500'
                            : pct >= 50
                            ? 'bg-sky-500'
                            : 'bg-rose-500'
                        )}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Review Wrong Answers */}
          {missedItems.length > 0 && (
            <div className="surface-card space-y-3 rounded-2xl p-5 sm:p-6">
              <h2 className="font-display text-base font-bold text-primary">
                Quick Review — Missed Questions ({missedItems.length})
              </h2>
              <div className="space-y-2.5">
                {missedItems.map(({ q, chosen }) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3.5 text-xs"
                  >
                    <p className="font-bold text-primary">{q.question}</p>
                    <p className="mt-1 text-rose-600 dark:text-rose-300">
                      Your answer: {q.options[chosen] ?? '—'}
                    </p>
                    <p className="text-emerald-700 dark:text-emerald-300">
                      Correct: {q.options[q.correctIndex]}
                    </p>
                    <p className="mt-1.5 text-secondary">{q.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Past Attempts History */}
      {history.length > 0 && (
        <div className="surface-card space-y-3 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-sm font-bold text-primary">
              <History className="h-4 w-4 text-sky-500" />
              Past Attempts Progress ({history.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                clearQuizHistory();
                setHistory([]);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-rose-500 hover:underline"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear history
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {history.slice(0, 6).map((rec) => {
              const lvl = getAwarenessLevel(rec.percent);
              return (
                <div
                  key={rec.id}
                  className="surface-elevated flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-primary">
                      {rec.score}/{rec.total} ({rec.percent}%)
                    </p>
                    <p className="text-[10.5px] text-muted">
                      {new Date(rec.date).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                  </div>
                  <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-bold', lvl.colorClass)}>
                    {rec.levelLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
