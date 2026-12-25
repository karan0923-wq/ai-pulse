import { useState } from 'react';
import { CheckCircle2, ChevronDown, ExternalLink, KeyRound, Sparkles } from 'lucide-react';
import { cn } from '../lib/format';

interface ApiKeyGuideAccordionProps {
  defaultOpen?: boolean;
  compact?: boolean;
}

export function ApiKeyGuideAccordion({
  defaultOpen = false,
  compact = false,
}: ApiKeyGuideAccordionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="overflow-hidden rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/65">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          'flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-primary transition hover:bg-[color:var(--bg-hover)]',
          compact && 'px-3 py-2 text-[11.5px]'
        )}
      >
        <span className="inline-flex items-center gap-2">
          <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#A78BFA]" />
          <span>How to get a free API key (Step-by-step)</span>
        </span>
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div className="space-y-3 border-t border-subtle px-3.5 py-3 text-[11px] leading-relaxed text-secondary">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Gemini */}
            <div className="space-y-1.5 rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-primary">Google Gemini (Recommended)</p>
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-sky-500 hover:underline"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <ol className="list-decimal space-y-0.5 pl-4 text-secondary">
                <li>Sign in at Google AI Studio with your Google account.</li>
                <li>Click <strong>Create API key</strong>.</li>
                <li>Copy the key (starts with <code className="font-mono text-primary">AIza</code>).</li>
                <li>Paste it here &amp; save (stored only in your browser).</li>
              </ol>
            </div>

            {/* Groq */}
            <div className="space-y-1.5 rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-primary">Groq (Fast Free Backup)</p>
                <a
                  href="https://console.groq.com/keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-sky-500 hover:underline"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <ol className="list-decimal space-y-0.5 pl-4 text-secondary">
                <li>Sign in at GroqCloud Console.</li>
                <li>Click <strong>Create API Key</strong> and name it.</li>
                <li>Copy the key (starts with <code className="font-mono text-primary">gsk_</code>).</li>
                <li>Select Groq above, paste &amp; save.</li>
              </ol>
            </div>
          </div>

          {/* What Unlocks */}
          <div className="rounded-xl border border-[#00E5A0]/30 bg-[#00E5A0]/[0.07] p-3">
            <p className="mb-1.5 flex items-center gap-1.5 font-bold text-primary">
              <Sparkles className="h-3.5 w-3.5 text-[#00E5A0]" />
              What unlocks after connecting API?
            </p>
            <ul className="space-y-1 text-secondary">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                <span>Unlimited Gemini-like Voice Q&amp;A in Hindi, Hinglish &amp; English</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                <span>Live Screen-Share Scam Guard visual phishing analysis</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                <span>Deeper AI Prompt Studio generation &amp; custom Idea Finder</span>
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
