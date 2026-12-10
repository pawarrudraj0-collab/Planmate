import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Compass,
  Cpu,
  Dumbbell,
  Film,
  Info,
  Mountain,
  Palette,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PlanCard } from '../components/PlanCard';
import { useAuth } from '../context/AuthContext';
import {
  APPROVED_CATEGORIES,
  CORE_LOOP_STEPS,
  FEATURED_SAMPLE_PLANS,
} from '../data/samplePlans';
import { fetchPlans, type PlanWithMeta } from '../services/plansService';
import type { ApprovedCategory } from '../types/plan';

const CATEGORY_ICONS: Record<ApprovedCategory, LucideIcon> = {
  'Sports & Fitness': Dumbbell,
  'Tech & Learning': Cpu,
  Entertainment: Film,
  'Outdoor Activities': Mountain,
  'Social & Creative': Palette,
};

export function LandingPage() {
  const { user, isConfigured } = useAuth();
  const [livePlans, setLivePlans] = useState<PlanWithMeta[]>([]);

  useEffect(() => {
    if (!isConfigured) return;
    let active = true;
    fetchPlans().then((rows) => {
      if (active && rows.length > 0) {
        setLivePlans(rows.slice(0, 4));
      }
    });
    return () => {
      active = false;
    };
  }, [isConfigured]);

  return (
    <div>
      {/* Asymmetric Split Hero */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 md:py-20 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left Editorial Column */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="lg:col-span-7"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-ink-muted">
                <Compass className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                <span>Activity-first discovery · People-first optional</span>
              </div>

              <h1 className="mt-6 font-serif text-5xl leading-[1.04] tracking-tight text-ink sm:text-6xl lg:text-[4.25rem]">
                Find your people.
                <br />
                Make a plan.
                <br />
                <span className="italic text-accent">Make it happen.</span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
                PlanMate is a structured activity planning and people-matching platform.
                Join small-group sessions with clear host approvals, exact capacity limits,
                and transparent ticket pricing—without social-feed noise.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to="/discover"
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-ink transition-opacity hover:opacity-90"
                >
                  Explore plans
                  <ArrowRight className="h-4 w-4" strokeWidth={2} />
                </Link>
                <Link
                  to={user ? '/dashboard' : '/auth'}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-ink transition-colors hover:bg-surface"
                >
                  {user ? 'Open dashboard' : 'Sign in / Get started'}
                </Link>
                <Link
                  to="/discover?mode=people-first"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
                >
                  <Users className="h-4 w-4" strokeWidth={1.75} />
                  Browse People-first
                </Link>
              </div>

              {/* Five Approved Category Jump Links */}
              <div className="mt-10 border-t border-border pt-6">
                <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                  Jump to a category
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {APPROVED_CATEGORIES.map((category) => {
                    const Icon = CATEGORY_ICONS[category.id];
                    return (
                      <Link
                        key={category.id}
                        to={`/discover?category=${encodeURIComponent(category.id)}`}
                        className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-ink/30 hover:bg-surface"
                      >
                        <Icon className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                        <span>{category.id}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </motion.div>

            {/* Right Real-World Media Showcase */}
            <div className="lg:col-span-5">
              <div className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.08, ease: 'easeOut' }}
                  className="overflow-hidden rounded-2xl border border-border bg-card"
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-surface">
                    <img
                      src="https://images.unsplash.com/photo-1501555088652-021faa106b9b?auto=format&fit=crop&w=1000&q=80"
                      alt="Hikers walking along a mountain ridge trail in morning light"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-3 top-3 rounded-full border border-border bg-card/95 px-2.5 py-1 font-mono text-[11px] text-ink">
                      Outdoor Activities · Sample
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 p-4">
                    <div>
                      <p className="font-serif text-xl text-ink">
                        Point Reyes Ridge Scramble
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Sun, 7:30 AM · Bear Valley Trailhead
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <p className="text-xs font-semibold text-ink">8/10</p>
                      <p className="text-[11px] text-ink-muted">2 left</p>
                    </div>
                  </div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.18, ease: 'easeOut' }}
                  whileHover={{ y: -2 }}
                  className="grid grid-cols-12 overflow-hidden rounded-2xl border border-border bg-card"
                >
                  <div className="col-span-5 bg-surface">
                    <img
                      src="https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=600&q=80"
                      alt="Small group sharing dinner and conversation around a wooden table"
                      className="h-full min-h-[120px] w-full object-cover"
                    />
                  </div>
                  <div className="col-span-7 flex flex-col justify-between p-4">
                    <div>
                      <span className="font-mono text-[11px] text-accent">
                        Social & Creative · Sample
                      </span>
                      <p className="mt-1 font-serif text-lg leading-snug text-ink">
                        Long-Table Ramen & Sketchbook Swap
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-border pt-2 font-mono text-[11px] text-ink-muted">
                      <span>₹650 + ₹65 fee</span>
                      <span className="font-semibold text-ink">6/8 seats</span>
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How PlanMate Works: Intent -> People -> Plan -> Activity -> Feedback */}
      <section className="border-b border-border bg-surface/50">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 md:py-20 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-accent">
                How PlanMate works
              </p>
              <h2 className="mt-2 font-serif text-3xl tracking-tight text-ink sm:text-4xl">
                Five clear steps from intent to real-world follow-through
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-ink-muted">
              Join requests, accepted participants, and paid bookings are tracked as
              separate states—so capacity is respected and expectations stay clear.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {CORE_LOOP_STEPS.map((step, index) => (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.35, delay: index * 0.05 }}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-accent">
                      {step.number}
                    </span>
                    {index < CORE_LOOP_STEPS.length - 1 && (
                      <ArrowRight
                        className="hidden h-3.5 w-3.5 text-ink-muted/60 lg:block"
                        strokeWidth={1.75}
                      />
                    )}
                  </div>
                  <h3 className="mt-3 font-serif text-2xl text-ink">{step.title}</h3>
                  <p className="mt-1.5 text-sm font-medium text-ink">{step.summary}</p>
                </div>
                <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-ink-muted">
                  {step.detail}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Sample Plans Strip */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 md:py-20 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 font-mono text-[11px] text-ink-muted">
              <Info className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
              <span>
                {livePlans.length > 0
                  ? 'Live Plans · Currently open on PlanMate'
                  : 'Sample Preview Plans · Static preview until live plans are published'}
              </span>
            </div>
            <h2 className="mt-3 font-serif text-3xl tracking-tight text-ink sm:text-4xl">
              {livePlans.length > 0 ? 'Curated live plans' : 'Featured sample plans'}
            </h2>
          </div>

          <Link
            to="/discover"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition-opacity hover:opacity-80"
          >
            View all in Discover
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {livePlans.length > 0
            ? livePlans.map((plan) => <PlanCard key={plan.id} plan={plan} />)
            : FEATURED_SAMPLE_PLANS.map((plan) => <PlanCard key={plan.id} plan={plan} />)}
        </div>
      </section>
    </div>
  );
}
