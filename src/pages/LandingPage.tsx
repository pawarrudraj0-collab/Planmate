import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Lock,
  MapPin,
  MessageSquare,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { PlanCard } from '../components/PlanCard';
import { useAuth } from '../context/AuthContext';
import { FEATURED_SAMPLE_PLANS } from '../data/samplePlans';
import { fetchPlans, type PlanWithMeta } from '../services/plansService';

interface TickerItem {
  label: string;
  to: string;
}

const TICKER_ITEMS: TickerItem[] = [
  { label: 'Sports & Fitness', to: '/discover?category=Sports%20%26%20Fitness' },
  { label: 'Sunday Turf Football', to: '/discover?category=Sports%20%26%20Fitness' },
  { label: 'Tech & Learning', to: '/discover?category=Tech%20%26%20Learning' },
  { label: 'AI Builders Meetup', to: '/discover?category=Tech%20%26%20Learning' },
  { label: 'Outdoor Activities', to: '/discover?category=Outdoor%20Activities' },
  { label: 'Morning Run Clubs', to: '/discover?category=Sports%20%26%20Fitness' },
  { label: 'Entertainment', to: '/discover?category=Entertainment' },
  { label: 'Board Game Nights', to: '/discover?category=Entertainment' },
  { label: 'Social & Creative', to: '/discover?category=Social%20%26%20Creative' },
  { label: 'Chai & Café Hopping', to: '/discover?category=Social%20%26%20Creative' },
  { label: 'Vasai-Virar', to: '/discover' },
  { label: 'Bandra', to: '/discover' },
  { label: 'Powai', to: '/discover' },
  { label: 'Andheri', to: '/discover' },
];

const SAFETY_PILLARS = [
  {
    number: '01',
    title: 'Atomic Seat Locking',
    description:
      'Database row-locks serialize the final spot so plans never overbook, with 15-min paid checkout holds.',
    delayStyle: undefined,
  },
  {
    number: '02',
    title: 'Host-Curated or Instant',
    description:
      'Free plans support host approval; paid plans book instantly with zero pending limbo.',
    delayStyle: { transitionDelay: '60ms' },
  },
  {
    number: '03',
    title: 'Transparent INR & QR Pass',
    description:
      'Clear ticket + Convenience Fee (incl. all taxes) breakdown and instant scannable QR entry pass.',
    delayStyle: { transitionDelay: '120ms' },
  },
  {
    number: '04',
    title: 'Age Gates & Safety Controls',
    description:
      'Verified 18+/21+ criteria, risk waivers, live plan chat, and one-tap report & block moderation.',
    delayStyle: { transitionDelay: '180ms' },
  },
] as const;

function useRevealOnScroll(containerRef: RefObject<HTMLElement | null>, refreshKey: number) {
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const nodes = Array.from(root.querySelectorAll<HTMLElement>('.reveal:not(.is-visible)'));
    if (nodes.length === 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof window.IntersectionObserver === 'undefined') {
      nodes.forEach((node) => node.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    nodes.forEach((node) => observer.observe(node));

    return () => {
      observer.disconnect();
    };
  }, [containerRef, refreshKey]);
}

function PlanMateCompassStar() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="emblem-spin shrink-0 text-[#111111]"
    >
      <path
        d="M12 1.5L14.6 9.4L22.5 12L14.6 14.6L12 22.5L9.4 14.6L1.5 12L9.4 9.4L12 1.5Z"
        fill="#D9452B"
        stroke="#111111"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.2" fill="#FAF7EE" stroke="#111111" strokeWidth="1.5" />
    </svg>
  );
}

export function LandingPage() {
  const { user, isConfigured, isUserBlocked } = useAuth();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const [livePlans, setLivePlans] = useState<PlanWithMeta[]>([]);
  const [revealTick, setRevealTick] = useState(0);

  useEffect(() => {
    if (!isConfigured) return;
    let active = true;
    fetchPlans().then((rows) => {
      if (active && rows.length > 0) {
        setLivePlans(rows.slice(0, 3));
        setRevealTick((tick) => tick + 1);
      }
    });
    return () => {
      active = false;
    };
  }, [isConfigured]);

  useRevealOnScroll(pageRef, revealTick);

  const visibleLivePlans = livePlans.filter((p) => !isUserBlocked(p.host_id));
  const displayedPlans =
    visibleLivePlans.length > 0 ? visibleLivePlans : FEATURED_SAMPLE_PLANS.slice(0, 3);

  return (
    <div ref={pageRef} className="bg-[#FAF7EE] text-[#111111]">
      {/* ===================================================================
          SECTION 1: Asymmetric Split Hero
         =================================================================== */}
      <section className="overflow-x-clip bg-[#FAF7EE]">
        <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
            {/* Left Copy Column */}
            <div className="reveal is-visible lg:pb-12">
              <div className="inline-flex items-center gap-2 rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#111111] shadow-[3px_3px_0px_#111111]">
                <Sparkles className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.5} />
                <span>PLANMATE · INDIA&apos;S SOCIAL PLAN ENGINE</span>
              </div>

              <h1 className="mt-6 text-[2.35rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-[#111111] sm:text-6xl lg:text-7xl">
                Stop waiting on the group chat.{' '}
                <span className="mt-1 inline-block border-2 border-[#111111] bg-[#FFE58F] px-3 pb-1 pt-0.5 shadow-[5px_5px_0px_#111111]">
                  Show up.
                </span>
              </h1>

              <p className="mt-6 max-w-[560px] text-[clamp(1.02rem,1.4vw,1.15rem)] font-medium leading-[1.55] text-[#3F3B37]">
                Find curated local plans across Mumbai &amp; beyond, lock your seat without
                overbooking, and walk in with a scannable QR pass.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/discover"
                  className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#D9452B] px-6 py-3.5 text-sm font-bold text-[#FFFFFF] sm:text-base"
                >
                  Explore Live Plans
                  <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
                </Link>

                <Link
                  to={user ? '/plans/new' : '/auth?mode=signup'}
                  className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#FFFFFF] px-6 py-3.5 text-sm font-bold text-[#111111] sm:text-base"
                >
                  {user ? 'Host a Plan' : 'Join Free'}
                </Link>
              </div>

              <p className="mt-5 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#3F3B37]">
                FREE TO JOIN · INR TICKETING · ATOMIC SEAT LOCKS
              </p>
            </div>

            {/* Right Tall Showcase Frame + Tilted Polaroid Overlap */}
            <div
              className="reveal relative mx-auto w-full max-w-[370px] pb-5 lg:mr-0"
              style={{ transitionDelay: '140ms' }}
            >
              <Link
                to="/discover"
                className="block overflow-hidden rounded-[8px] border-[3px] border-[#111111] bg-[#FFFFFF] shadow-[8px_8px_0px_#111111] transition-transform duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-[4px] border-2 border-[#111111] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
                        Sports &amp; Fitness
                      </span>
                      <span className="rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-2 py-0.5 font-mono text-[10px] font-bold text-[#111111]">
                        18+
                      </span>
                    </div>
                    <span className="rounded-[3px] border border-[#111111] bg-[#153E35] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FFFFFF]">
                      INSTANT BOOKING
                    </span>
                  </div>

                  <h2 className="mt-3 text-xl font-extrabold leading-tight tracking-[-0.02em] text-[#111111]">
                    Sunday 7v7 Turf Football &amp; Post-Match Chai
                  </h2>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#3F3B37]">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold">
                      <Calendar className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                      Sun · 7:30 PM
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
                      Bandra West · Turf Park
                    </span>
                  </div>

                  {/* Live 8/10 Progress Bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between font-mono text-[11px] font-bold text-[#111111]">
                      <span>8 / 10 SPOTS LOCKED</span>
                      <span className="text-[#D9452B]">2 LEFT</span>
                    </div>
                    <div className="mt-1.5 h-3 w-full overflow-hidden rounded-[3px] border-2 border-[#111111] bg-[#FAF7EE]">
                      <div className="h-full w-[80%] bg-[#153E35]" />
                    </div>
                  </div>

                  {/* Host Strip */}
                  <div className="mt-4 flex items-center justify-between border-t-2 border-[#111111] pt-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] font-mono text-[11px] font-bold text-[#111111]">
                        AM
                      </span>
                      <div className="leading-tight">
                        <p className="text-xs font-bold text-[#111111]">Arjun Mehta</p>
                        <p className="font-mono text-[10px] text-[#3F3B37]">12 hosted · Verified</p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#111111]">₹249</span>
                  </div>

                  {/* Transparent Pricing Box */}
                  <div className="mt-3 rounded-[4px] border-2 border-[#111111] bg-[#FAF7EE] px-3 py-2 font-mono text-[11px] font-bold text-[#111111]">
                    ₹249 + Convenience Fee (incl. all taxes)
                  </div>

                  {/* Mini QR Ticket Strip */}
                  <div className="mt-3 flex items-center justify-between border-t-2 border-dashed border-[#111111] pt-3">
                    <div>
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#153E35]">
                        CONFIRMED · PM-84F2A1
                      </p>
                      <p className="text-[11px] font-semibold text-[#3F3B37]">
                        Scannable gate entry pass
                      </p>
                    </div>
                    <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border-2 border-[#111111] bg-[#FFE58F]">
                      <QrCode className="h-5 w-5 text-[#111111]" strokeWidth={2.25} />
                    </div>
                  </div>
                </div>

                {/* Bottom Visual Frame (Overlapped cleanly by Polaroid without covering text) */}
                <div className="relative h-44 overflow-hidden border-t-2 border-[#111111] bg-[#FFE58F]">
                  <img
                    src="https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=900&q=80"
                    alt="Friends playing evening turf football under floodlights"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute right-3 top-3 rounded-[4px] border-2 border-[#111111] bg-[#FAF7EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#111111] shadow-[2px_2px_0px_#111111]">
                    MUMBAI · LIVE
                  </span>
                </div>
              </Link>

              {/* Tilted Polaroid Overlap */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 left-2 w-[120px] rotate-[-7deg] rounded-none border-2 border-[#111111] bg-[#FAF7EE] p-2 pb-2.5 shadow-[5px_5px_0px_#111111] sm:-left-6 sm:bottom-[6%] sm:w-[140px]"
              >
                <div className="aspect-square overflow-hidden border border-[#111111] bg-[#FFE58F]">
                  <img
                    src="https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=500&q=80"
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="mt-1.5 text-center font-mono text-[10px] font-bold tracking-tight text-[#111111]">
                  sunday turf &amp; chai.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 2: Full-Bleed Activity & Vibe Marquee
         =================================================================== */}
      <div className="ticker border-y-2 border-[#111111] bg-[#FFE58F] py-4 overflow-hidden">
        <div className="ticker-track">
          {[0, 1].map((dupIndex) => (
            <div
              key={dupIndex}
              aria-hidden={dupIndex === 1}
              className="flex shrink-0 items-center"
            >
              {TICKER_ITEMS.map((item) => (
                <div key={`${dupIndex}-${item.label}`} className="flex items-center">
                  <Link
                    to={item.to}
                    tabIndex={dupIndex === 1 ? -1 : undefined}
                    className="whitespace-nowrap px-5 text-[clamp(1.15rem,2.2vw,1.5rem)] font-bold tracking-[-0.02em] text-[#111111] transition-colors hover:text-[#D9452B]"
                  >
                    {item.label}
                  </Link>
                  <PlanMateCompassStar />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ===================================================================
          SECTION 3: "How It Works." 3-Step Section (Dayzi Responsive Flip)
         =================================================================== */}
      <section id="how-it-works" className="bg-[#FAF7EE] py-16 md:py-[88px]">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-8">
          <h2 className="reveal text-center text-[clamp(2.1rem,5vw,3.8rem)] font-extrabold leading-none tracking-[-0.035em] text-[#111111]">
            How it works.
          </h2>

          <ol className="mx-auto mt-11 grid max-w-[1020px] grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-7">
            {/* Step 01 */}
            <li className="reveal grid grid-cols-[108px_1fr] items-center gap-4 sm:flex sm:flex-col sm:items-stretch sm:gap-5">
              <div className="brutal-card flex aspect-[5/6] flex-col justify-between overflow-hidden rounded-[8px] bg-[#FFFFFF] p-2.5 sm:aspect-[600/740] sm:p-4">
                <div className="flex items-center justify-between border-b-2 border-[#111111] pb-1.5 sm:pb-2.5">
                  <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#111111] sm:text-[11px]">
                    DISCOVER
                  </span>
                  <span className="rounded-[3px] border border-[#111111] bg-[#FFE58F] px-1.5 py-0.5 font-mono text-[8px] font-bold text-[#111111] sm:text-[10px]">
                    LIVE
                  </span>
                </div>

                <div className="my-auto space-y-2 py-1 sm:space-y-3">
                  <div className="flex flex-wrap gap-1 sm:gap-1.5">
                    <span className="rounded-[4px] border border-[#111111] bg-[#153E35] px-1.5 py-0.5 font-mono text-[8px] font-bold text-[#FFFFFF] sm:px-2 sm:py-1 sm:text-[10px]">
                      Sports &amp; Fitness
                    </span>
                    <span className="hidden rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2 py-1 font-mono text-[10px] font-bold text-[#111111] sm:inline-block">
                      Powai
                    </span>
                  </div>

                  <div className="rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-2 sm:p-3">
                    <p className="text-[10px] font-extrabold leading-tight text-[#111111] sm:text-sm">
                      Sunrise Trail Loop &amp; Filter Coffee
                    </p>
                    <p className="mt-1 hidden font-mono text-[10px] text-[#3F3B37] sm:block">
                      Sat, 6:30 AM · Powai Lake
                    </p>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[9px] font-bold sm:mt-2.5 sm:text-[11px]">
                      <span className="text-[#153E35]">04 / 10 SPOTS</span>
                      <span className="text-[#111111]">FREE</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t-2 border-[#111111] pt-1.5 font-mono text-[8px] font-bold text-[#3F3B37] sm:pt-2.5 sm:text-[10px]">
                  <span>ACTIVITY-FIRST</span>
                  <span>→</span>
                </div>
              </div>

              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#D9452B]">
                  01
                </p>
                <h3 className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-[#111111] sm:text-2xl">
                  Find a plan
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#3F3B37]">
                  Filter by category, Mumbai area, age criteria, and exact remaining spots—never
                  guess who is actually showing up.
                </p>
              </div>
            </li>

            {/* Step 02 */}
            <li className="reveal delay-1 grid grid-cols-[108px_1fr] items-center gap-4 sm:flex sm:flex-col sm:items-stretch sm:gap-5">
              <div className="brutal-card flex aspect-[5/6] flex-col justify-between overflow-hidden rounded-[8px] bg-[#FFFFFF] p-2.5 sm:aspect-[600/740] sm:p-4">
                <div className="flex items-center justify-between border-b-2 border-[#111111] pb-1.5 sm:pb-2.5">
                  <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#111111] sm:text-[11px]">
                    SEAT LOCK
                  </span>
                  <Lock className="h-3 w-3 text-[#153E35] sm:h-4 sm:w-4" strokeWidth={2.5} />
                </div>

                <div className="my-auto space-y-2 py-1 sm:space-y-3">
                  <div className="rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-2 sm:p-3">
                    <div className="flex items-center justify-between font-mono text-[9px] font-bold text-[#111111] sm:text-[11px]">
                      <span>9/10 → 10/10</span>
                      <span className="text-[#D9452B]">LOCKED</span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full border border-[#111111] bg-[#FFFFFF] sm:h-3">
                      <div className="h-full w-full bg-[#153E35]" />
                    </div>
                  </div>

                  <div className="rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-2 font-mono text-[8px] text-[#111111] sm:p-3 sm:text-[11px]">
                    <div className="flex justify-between">
                      <span>Base Ticket</span>
                      <span className="font-bold">₹350</span>
                    </div>
                    <div className="mt-1 hidden justify-between text-[#3F3B37] sm:flex">
                      <span>Convenience Fee (incl. all taxes)</span>
                      <span>₹35</span>
                    </div>
                    <div className="mt-1.5 flex justify-between border-t border-[#111111] pt-1 font-bold">
                      <span>Total</span>
                      <span>₹385</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-[4px] border border-[#111111] bg-[#153E35] py-1 text-center font-mono text-[8px] font-bold uppercase text-[#FFFFFF] sm:py-1.5 sm:text-[10px]">
                  15-MIN HOLD ACTIVE
                </div>
              </div>

              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#D9452B]">
                  02
                </p>
                <h3 className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-[#111111] sm:text-2xl">
                  Lock your seat
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#3F3B37]">
                  Atomic database locking prevents overbooking. Request free host approval or pay
                  transparently in INR to confirm instantly.
                </p>
              </div>
            </li>

            {/* Step 03 */}
            <li className="reveal delay-2 grid grid-cols-[108px_1fr] items-center gap-4 sm:flex sm:flex-col sm:items-stretch sm:gap-5">
              <div className="brutal-card flex aspect-[5/6] flex-col justify-between overflow-hidden rounded-[8px] bg-[#FFFFFF] p-2.5 sm:aspect-[600/740] sm:p-4">
                <div className="flex items-center justify-between border-b-2 border-[#111111] pb-1.5 sm:pb-2.5">
                  <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#153E35] sm:text-[11px]">
                    PASS
                  </span>
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-[#153E35] sm:h-4 sm:w-4"
                    strokeWidth={2.5}
                  />
                </div>

                <div className="my-auto rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-2 sm:p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-[8px] font-bold text-[#153E35] sm:text-[10px]">
                        CONFIRMED
                      </p>
                      <p className="font-mono text-[10px] font-extrabold text-[#111111] sm:text-sm">
                        PM-84F2A1
                      </p>
                    </div>
                    <div className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#111111] bg-[#FFE58F] sm:h-10 sm:w-10">
                      <QrCode className="h-5 w-5 text-[#111111] sm:h-7 sm:w-7" strokeWidth={2} />
                    </div>
                  </div>
                  <div className="mt-2 hidden items-center gap-1.5 border-t border-dashed border-[#111111] pt-2 text-[10px] font-semibold text-[#3F3B37] sm:flex">
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#D9452B]" />
                    <span>&ldquo;Meet by Gate 2 at 7:15 AM&rdquo;</span>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t-2 border-[#111111] pt-1.5 font-mono text-[8px] font-bold text-[#111111] sm:pt-2.5 sm:text-[10px]">
                  <span>PLAN CHAT UNLOCKED</span>
                  <span>OK</span>
                </div>
              </div>

              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#D9452B]">
                  03
                </p>
                <h3 className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-[#111111] sm:text-2xl">
                  Show up with your pass
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#3F3B37]">
                  Unlock live group chat, exact map pin coordinates, and your scannable QR entry
                  pass—then share peer recognition afterward.
                </p>
              </div>
            </li>
          </ol>

          <div className="mt-12 text-center">
            <Link
              to="/discover"
              className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#FFFFFF] px-6 py-3 text-sm font-bold text-[#111111]"
            >
              Explore all live plans
              <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
            </Link>
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 4: Live Plans Happening Now (Compact Editorial Strip)
         =================================================================== */}
      <section className="border-y-2 border-[#111111] bg-[#FFFFFF] py-[72px]">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-8">
          <div className="reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-block rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#111111] shadow-[3px_3px_0px_#111111]">
                {livePlans.length > 0
                  ? 'LIVE ON PLANMATE · OPEN SEATS'
                  : 'SAMPLE PREVIEW PLANS'}
              </span>
              <h2 className="mt-4 text-[clamp(1.9rem,4vw,3rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#111111]">
                {livePlans.length > 0 ? 'Plans happening now.' : 'Featured sample plans.'}
              </h2>
            </div>

            <Link
              to="/discover?mode=people-first"
              className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#FAF7EE] px-4 py-2.5 text-sm font-bold text-[#111111]"
            >
              <Users className="h-4 w-4 text-[#D9452B]" strokeWidth={2.25} />
              Browse People &amp; Hosts
              <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
            </Link>
          </div>

          <div className="mt-9 grid gap-6 md:grid-cols-3">
            {displayedPlans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 5: Trust & Safety 4-Column Grid (Botanical Emerald Band)
         =================================================================== */}
      <section id="safety" className="bg-[#153E35] py-16 text-[#FAF7EE] md:py-[88px]">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-8">
          <div className="reveal mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#FFE58F]">
                BUILT FOR REAL-WORLD TRUST
              </p>
              <h2 className="mt-2 max-w-2xl text-[clamp(2rem,4.5vw,3.4rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-[#FAF7EE]">
                Know who&apos;s going. Before you go.
              </h2>
            </div>

            <Link
              to="/discover"
              className="inline-flex items-center gap-1.5 border-b-2 border-[#FFE58F] pb-1 font-mono text-xs font-bold uppercase tracking-wider text-[#FFE58F] transition-opacity hover:opacity-85"
            >
              See how plans stay safe
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
            </Link>
          </div>

          <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {SAFETY_PILLARS.map((pillar) => (
              <li
                key={pillar.number}
                style={pillar.delayStyle}
                className="reveal flex flex-col justify-between rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4 text-[#111111] shadow-[5px_5px_0px_#111111] sm:p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-block rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2 py-0.5 font-mono text-[11px] font-bold text-[#111111]">
                      {pillar.number}
                    </span>
                    <ShieldCheck
                      className="h-4 w-4 shrink-0 text-[#153E35]"
                      strokeWidth={2.25}
                    />
                  </div>

                  <h3 className="mt-3.5 text-base font-extrabold leading-snug tracking-[-0.02em] text-[#111111] sm:text-lg">
                    {pillar.title}
                  </h3>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-[#3F3B37] sm:text-sm">
                  {pillar.description}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ===================================================================
          SECTION 6: Bold Neo-Brutalist Final CTA Band
         =================================================================== */}
      <section className="border-t-2 border-[#111111] bg-[#FFE58F] py-16 md:py-24">
        <div className="reveal mx-auto max-w-[900px] px-4 text-center sm:px-8">
          <span className="inline-block rounded-[4px] border-2 border-[#111111] bg-[#FFFFFF] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#111111] shadow-[3px_3px_0px_#111111]">
            READY TO SHOW UP?
          </span>

          <h2 className="mt-6 text-[clamp(2.2rem,5.5vw,4.2rem)] font-extrabold leading-[0.98] tracking-[-0.035em] text-[#111111]">
            Next time the group chat bails, show up anyway.
          </h2>

          <p className="mx-auto mt-4 max-w-xl text-base font-medium leading-relaxed text-[#3F3B37] sm:text-lg">
            Pick an activity near you, grab a confirmed seat in seconds, and meet people who
            actually turn up.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/discover"
              className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#D9452B] px-7 py-3.5 text-sm font-bold text-[#FFFFFF] sm:text-base"
            >
              Explore Live Plans
              <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
            </Link>

            <Link
              to="/plans/new"
              className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#FFFFFF] px-7 py-3.5 text-sm font-bold text-[#111111] sm:text-base"
            >
              Host a Plan
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
