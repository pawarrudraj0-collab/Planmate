import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { APPROVED_CATEGORIES } from '../data/samplePlans';
import { isSupabaseConfigured } from '../lib/supabase';
import { TermsModal } from './TermsModal';

export function Footer() {
  const [termsOpen, setTermsOpen] = useState<'terms' | 'privacy' | null>(null);

  return (
    <footer className="border-t-2 border-[#111111] bg-[#FAF7EE]">
      <div className="mx-auto max-w-[1240px] px-4 py-14 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[1fr_auto] lg:items-start">
          {/* Brand Column */}
          <div>
            <Link to="/" className="inline-flex items-center gap-3 text-[#111111]">
              <span className="flex h-11 w-11 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] shadow-[4px_4px_0px_#111111]">
                <Compass className="h-5 w-5 text-[#111111]" strokeWidth={2.25} />
              </span>
              <span className="font-sans text-2xl font-extrabold tracking-[-0.03em] text-[#111111]">
                PlanMate
              </span>
            </Link>

            <p className="mt-4 max-w-sm text-base font-bold leading-snug text-[#111111]">
              Stop waiting on the group chat. Show up.
            </p>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#3F3B37]">
              Structured activity planning and people-matching for real-world gatherings.
              Atomic capacity, host accountability, and transparent INR ticketing.
            </p>

            <div className="mt-5 inline-flex items-center gap-2 rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] px-3 py-1.5 font-mono text-[11px] font-bold text-[#111111] shadow-[3px_3px_0px_#111111]">
              <span
                className={`h-2 w-2 rounded-full border border-[#111111] ${
                  isSupabaseConfigured ? 'bg-[#153E35]' : 'bg-[#D9452B]'
                }`}
              />
              <span>
                {isSupabaseConfigured
                  ? 'Live Supabase backend connected · INR (₹)'
                  : 'Local Preview Mode · Configure .env for live Supabase'}
              </span>
            </div>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:gap-12">
            <div>
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#3F3B37]">
                Categories
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm font-semibold">
                {APPROVED_CATEGORIES.map((cat) => (
                  <li key={cat.id}>
                    <Link
                      to={`/discover?category=${encodeURIComponent(cat.id)}`}
                      className="text-[#111111] underline-offset-4 hover:text-[#D9452B] hover:underline"
                    >
                      {cat.id}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#3F3B37]">
                Explore
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm font-semibold">
                <li>
                  <Link
                    to="/discover"
                    className="text-[#111111] underline-offset-4 hover:text-[#D9452B] hover:underline"
                  >
                    Discover Plans
                  </Link>
                </li>
                <li>
                  <Link
                    to="/discover?mode=people-first"
                    className="text-[#111111] underline-offset-4 hover:text-[#D9452B] hover:underline"
                  >
                    People &amp; Hosts
                  </Link>
                </li>
                <li>
                  <Link
                    to="/plans/new"
                    className="text-[#111111] underline-offset-4 hover:text-[#D9452B] hover:underline"
                  >
                    Host a Plan
                  </Link>
                </li>
                <li>
                  <Link
                    to="/dashboard"
                    className="text-[#111111] underline-offset-4 hover:text-[#D9452B] hover:underline"
                  >
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin"
                    className="text-[#111111] underline-offset-4 hover:text-[#D9452B] hover:underline"
                  >
                    Admin Console
                  </Link>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#3F3B37]">
                Legal &amp; Access
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm font-semibold">
                <li>
                  <button
                    type="button"
                    onClick={() => setTermsOpen('terms')}
                    className="text-left text-[#111111] underline-offset-4 hover:text-[#D9452B] hover:underline"
                  >
                    Terms &amp; Conditions
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setTermsOpen('privacy')}
                    className="text-left text-[#111111] underline-offset-4 hover:text-[#D9452B] hover:underline"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <Link
                    to="/auth"
                    className="text-[#111111] underline-offset-4 hover:text-[#D9452B] hover:underline"
                  >
                    Sign In / Join
                  </Link>
                </li>
                <li>
                  <Link
                    to="/onboarding"
                    className="text-[#111111] underline-offset-4 hover:text-[#D9452B] hover:underline"
                  >
                    Onboarding
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Masthead Footer Rule */}
        <div className="mt-12 flex flex-col gap-2 border-t-2 border-[#111111] pt-5 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#3F3B37] sm:flex-row sm:items-center sm:justify-between">
          <span>PLANMATE · INDIA&apos;S SOCIAL PLAN ENGINE</span>
          <span>INR (₹) TICKETING · ATOMIC SEAT LOCKS</span>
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
