import { useState } from 'react';
import { Link } from 'react-router-dom';
import { APPROVED_CATEGORIES } from '../data/samplePlans';
import { isSupabaseConfigured } from '../lib/supabase';
import { TermsModal } from './TermsModal';

export function Footer() {
  const [termsOpen, setTermsOpen] = useState<'terms' | 'privacy' | null>(null);

  return (
    <footer className="border-t border-border bg-surface/60">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link to="/" className="font-serif text-2xl tracking-tight text-ink">
              PlanMate
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-muted">
              Structured activity planning and people-matching for real-world gatherings.
              Intent first, transparent capacity, and zero social-feed noise.
            </p>
            <p className="mt-4 font-mono text-xs text-ink-muted">
              {isSupabaseConfigured
                ? 'Live Supabase backend connected · INR (₹) ticketing'
                : 'Local Preview Mode · Configure .env for live Supabase'}
            </p>
            <div className="mt-4 flex flex-wrap gap-4 text-xs">
              <button
                type="button"
                onClick={() => setTermsOpen('terms')}
                className="font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Terms &amp; Conditions
              </button>
              <button
                type="button"
                onClick={() => setTermsOpen('privacy')}
                className="font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Privacy Policy
              </button>
            </div>
          </div>

          <div className="md:col-span-4">
            <h3 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
              Categories
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {APPROVED_CATEGORIES.map((cat) => (
                <li key={cat.id}>
                  <Link
                    to={`/discover?category=${encodeURIComponent(cat.id)}`}
                    className="text-ink-muted transition-colors hover:text-ink"
                  >
                    {cat.id}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
              Platform
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link to="/discover" className="text-ink-muted transition-colors hover:text-ink">
                  Discover Plans
                </Link>
              </li>
              <li>
                <Link to="/plans/new" className="text-ink-muted transition-colors hover:text-ink">
                  Create a Plan
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="text-ink-muted transition-colors hover:text-ink">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link to="/onboarding" className="text-ink-muted transition-colors hover:text-ink">
                  Onboarding
                </Link>
              </li>
              <li>
                <Link to="/admin" className="text-ink-muted transition-colors hover:text-ink">
                  Admin Console
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <TermsModal
        isOpen={termsOpen !== null}
        onClose={() => setTermsOpen(null)}
        initialTab={termsOpen ?? 'terms'}
      />
    </footer>
  );
}
