import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Cookie } from 'lucide-react';
import { TermsModal } from './TermsModal';

const COOKIE_PREF_KEY = 'planmate-cookie-consent';

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stored = window.localStorage.getItem(COOKIE_PREF_KEY);
    if (!stored) {
      const timer = window.setTimeout(() => setVisible(true), 450);
      return () => window.clearTimeout(timer);
    }
  }, []);

  const handleChoice = (choice: 'all' | 'essential') => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(COOKIE_PREF_KEY, choice);
    }
    setVisible(false);
  };

  return (
    <>
      <AnimatePresence>
        {visible && (
          <motion.aside
            role="region"
            aria-label="Cookie consent"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-3xl rounded-2xl border border-border bg-card p-4 shadow-xl sm:p-5"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-accent">
                  <Cookie className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <p className="text-xs font-semibold text-ink">
                    Cookies &amp; local preferences
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                    PlanMate uses essential storage for sign-in sessions, theme selection, and
                    activity reminders.{' '}
                    <button
                      type="button"
                      onClick={() => setTermsOpen(true)}
                      className="font-semibold text-primary underline"
                    >
                      Terms &amp; Privacy
                    </button>
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleChoice('essential')}
                  className="rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface"
                >
                  Essential Only
                </button>
                <button
                  type="button"
                  onClick={() => handleChoice('all')}
                  className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90"
                >
                  Accept All Cookies
                </button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <TermsModal
        isOpen={termsOpen}
        onClose={() => setTermsOpen(false)}
        initialTab="privacy"
      />
    </>
  );
}
