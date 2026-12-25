import { useEffect } from 'react';
import { FileText, ShieldCheck, X } from 'lucide-react';

interface TermsOfServiceModalProps {
  open: boolean;
  onClose: () => void;
}

export function TermsOfServiceModal({ open, onClose }: TermsOfServiceModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Terms of Service"
    >
      <div
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="animate-fade-up relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-subtle bg-[color:var(--bg-surface)] shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-subtle px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-500 ring-1 ring-inset ring-violet-500/30 dark:text-violet-300">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-primary">Terms of Service</h2>
              <p className="text-xs text-muted">Last updated: December 2026 · AI Pulse</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Terms of Service"
            className="rounded-xl border border-subtle p-2 text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs leading-relaxed text-secondary">
          <section className="space-y-1.5">
            <h3 className="font-display text-sm font-bold text-primary">1. Informational Purpose</h3>
            <p>
              AI Pulse tracks public AI model releases, benchmarks, pricing tiers, tools, and
              heuristic safety signals for informational use only. Benchmarks, prices, and tool
              statuses may change without notice—always verify directly on each vendor&apos;s official
              site.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-sm font-bold text-primary">2. Bring Your Own Key (BYOK)</h3>
            <p>
              Prompt Studio and optional Threat Intelligence lookups run directly from your browser
              using your own API keys stored strictly in local browser storage. You are responsible
              for complying with your chosen API provider&apos;s terms and usage quotas.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-sm font-bold text-primary">3. Safety &amp; Risk Checks</h3>
            <p>
              The Safety Radar provides heuristic and database-assisted guidance—not an antivirus or
              legal guarantee. Never download executables or submit credentials on unverified links.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-sm font-bold text-primary">4. Plans, Accounts &amp; Payments</h3>
            <p>
              AI Pulse offers three transparent tiers: <strong>Free (₹0/month)</strong> for basic
              rankings and standard link checks, <strong>Pro (₹49/month)</strong> for 120+ audited
              tools, unlimited Prompt Studio, full Safety Radar, and Ideas Vault, and{' '}
              <strong>Ultra (₹99/month)</strong> adding the hybrid Voice Assistant and Screen-Share
              Scam Guard (Desktop Web • Android App Soon). UPI QR submissions are manually verified
              within 24 hours and grant +30 days (monthly) or +365 days (yearly) access.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-sm font-bold text-primary">5. Trademarks, Takedowns &amp; Contact</h3>
            <p>
              All AI model names, logos, and product trademarks belong to their respective owners.
              For attribution, correction, billing, or takedown requests, contact{' '}
              <a
                href="mailto:contact@aipulseweb.com"
                className="font-semibold text-sky-500 hover:underline"
              >
                contact@aipulseweb.com
              </a>
              .
            </p>
          </section>

          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-3 text-[11px]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <span>
              By continuing to use AI Pulse, you acknowledge these terms. Review our Privacy Policy
              anytime from the Logo Menu.
            </span>
          </div>
        </div>

        <div className="flex justify-end border-t border-subtle bg-[color:var(--bg-elevated)]/45 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-violet-600 px-5 py-2 text-xs font-semibold text-white transition hover:bg-violet-500"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
