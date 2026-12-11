import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, MapPin, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatPostedDate, isPlanClosed } from '../lib/planLifecycle';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import { formatAgeCriteriaLabel, type PlanWithMeta } from '../services/plansService';
import type { SamplePlan } from '../types/plan';

interface PlanCardProps {
  plan: SamplePlan | PlanWithMeta;
  isAttending?: boolean;
}

function isLegacySamplePlan(plan: SamplePlan | PlanWithMeta): plan is SamplePlan {
  return 'pricing' in plan;
}

function padTwo(value: number): string {
  return String(Math.max(0, value)).padStart(2, '0');
}

export function PlanCard({ plan, isAttending = false }: PlanCardProps) {
  const { user } = useAuth();
  const legacy = isLegacySamplePlan(plan);

  const id = plan.id;
  const title = plan.title;
  const category = plan.category;
  const fallbackCover =
    'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=900&q=80';
  const imageUrl =
    sanitizeHttpUrl(legacy ? plan.imageUrl : plan.cover_image_url) ?? fallbackCover;
  const imageAlt = legacy ? plan.imageAlt : `${plan.title} activity cover`;

  const dateText = legacy
    ? `${plan.dateLabel} · ${plan.timeLabel}`
    : new Date(plan.starts_at).toLocaleDateString('en-IN', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }) +
      ' · ' +
      new Date(plan.starts_at).toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
      });

  const locationText = legacy
    ? `${plan.location} · ${plan.neighborhood}`
    : `${plan.location_name}${plan.area ? ` · ${plan.area}` : `, ${plan.city}`}`;

  const areaBadgeText = legacy
    ? plan.neighborhood
    : plan.area?.trim() || plan.city;

  const approvalLabel = legacy
    ? plan.approvalMode
    : plan.requires_approval
      ? 'Host approval'
      : 'Open join';

  const isFree = legacy ? plan.pricing.isFree : !plan.is_paid;
  const basePrice = legacy ? plan.pricing.baseTicket : plan.base_price_inr;
  const platformFee = legacy ? plan.pricing.platformFee : plan.platform_fee_inr;

  const formatMoney = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

  const isClosed = !legacy && isPlanClosed(plan);
  const spotsTaken = legacy ? plan.spotsTaken : plan.occupied_seats;
  const capacity = Math.max(1, plan.capacity);
  const spotsLeft = Math.max(0, capacity - spotsTaken);
  const isFull = !isClosed && (spotsLeft === 0 || (!legacy && plan.status === 'full'));
  const fillPercent = Math.min(100, Math.round((spotsTaken / capacity) * 100));
  const fillColorClass = isClosed || isFull || spotsLeft <= 2 ? 'bg-[#D9452B]' : 'bg-[#153E35]';
  const postedDate = !legacy ? formatPostedDate(plan.created_at) : null;

  const hostName = legacy ? plan.host.name : plan.host.full_name || 'PlanMate Host';
  const hostSecondary = legacy
    ? plan.host.role
    : plan.host.username
      ? `@${plan.host.username}`
      : `${plan.host.hosted_count} hosted`;
  const hostInitials = legacy
    ? plan.host.initials
    : hostName
        .split(/\s+/)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

  const isSample = legacy ? plan.isSamplePreview : Boolean(plan.is_sample_preview);
  const isHosting = !legacy && Boolean(user && user.id === plan.host_id);
  const ageLabel = legacy ? null : formatAgeCriteriaLabel(plan.min_age, plan.max_age);

  return (
    <article
      style={{ transitionTimingFunction: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }}
      className="group flex flex-col overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[4px_4px_0px_#111111] transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_#111111]"
    >
      {/* Media Header */}
      <Link
        to={`/plans/${id}`}
        className="relative block aspect-[16/10] overflow-hidden border-b-2 border-[#111111] bg-[#FFE58F]"
      >
        <img
          src={imageUrl}
          alt={imageAlt}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111111]/60 via-transparent to-transparent"
        />

        {/* Top-Right Status & Age Tags */}
        <div className="absolute right-3 top-3 flex flex-wrap justify-end gap-1.5">
          {isClosed && (
            <span className="rounded-[4px] border-2 border-[#111111] bg-[#D9452B] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFFFFF] shadow-[2px_2px_0px_#111111]">
              CLOSED
            </span>
          )}
          {isHosting && (
            <span className="rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0px_#111111]">
              HOSTING
            </span>
          )}
          {!isHosting && isAttending && (
            <span className="rounded-[4px] border-2 border-[#111111] bg-[#153E35] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FAF7EE] shadow-[2px_2px_0px_#111111]">
              ATTENDING
            </span>
          )}
          {ageLabel && (
            <span className="rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0px_#111111]">
              {ageLabel}
            </span>
          )}
          {isSample && (
            <span className="rounded-[4px] border-2 border-[#111111] bg-[#FAF7EE] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0px_#111111]">
              SAMPLE
            </span>
          )}
        </div>

        {/* Bottom-Left Category Badge */}
        <span className="absolute bottom-3 left-3 rounded-[4px] border border-[#111111] bg-[#111111] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FAF7EE]">
          {category}
        </span>

        {/* Bottom-Right Area / Neighborhood Pill */}
        {areaBadgeText && (
          <span className="absolute bottom-3 right-3 max-w-[140px] truncate rounded-[4px] border-2 border-[#111111] bg-[#FAF7EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#111111] shadow-[2px_2px_0px_#111111]">
            {areaBadgeText}
          </span>
        )}
      </Link>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-bold text-[#3F3B37]">
          <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
            <span className="truncate">{dateText}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-[3px] border border-[#111111] bg-[#FAF7EE] px-1.5 py-0.5 text-[10px] text-[#111111]">
            <ShieldCheck className="h-3 w-3 text-[#153E35]" strokeWidth={2.25} />
            {approvalLabel}
          </span>
        </div>

        <Link to={`/plans/${id}`} className="mt-2.5 block">
          <h3 className="text-xl font-extrabold leading-snug tracking-[-0.025em] text-[#111111] transition-colors group-hover:text-[#D9452B]">
            {title}
          </h3>
        </Link>

        <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F3B37]">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
          <span className="truncate">{locationText}</span>
        </p>

        {/* Visual Neo-Brutalist Spot-Capacity Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold text-[#111111]">
            <span>
              {padTwo(spotsTaken)} / {padTwo(capacity)} SPOTS
            </span>
            <span className={isClosed || isFull || spotsLeft <= 2 ? 'text-[#D9452B]' : 'text-[#153E35]'}>
              {isClosed ? 'CLOSED' : isFull ? 'FULL' : `${spotsLeft} LEFT`}
            </span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-[3px] border-2 border-[#111111] bg-[#FAF7EE]">
            <div
              className={`h-full transition-all duration-300 ${fillColorClass}`}
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        </div>

        {/* Host Strip */}
        <div className="mt-4 flex items-center gap-2.5 border-t-2 border-[#111111] pt-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] font-mono text-xs font-bold text-[#111111]">
            {hostInitials}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-xs font-bold text-[#111111]">{hostName}</p>
            <p className="truncate font-mono text-[11px] font-medium text-[#3F3B37]">
              {hostSecondary}
              {postedDate ? ` · Posted ${postedDate}` : ''}
            </p>
          </div>
        </div>

        {/* Footer Split: Transparent INR Pricing + Tactile CTA */}
        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t-2 border-dashed border-[#111111] pt-3.5">
          <div className="min-w-0">
            {isFree ? (
              <span className="inline-block rounded-[4px] border border-[#111111] bg-[#153E35] px-2.5 py-1 font-mono text-xs font-bold text-[#FAF7EE]">
                FREE
              </span>
            ) : (
              <div>
                <p className="font-mono text-sm font-extrabold text-[#111111]">
                  {formatMoney(basePrice)}
                </p>
                <p className="font-mono text-[10px] font-semibold leading-tight text-[#3F3B37]">
                  + {formatMoney(platformFee)} Convenience Fee (incl. all taxes)
                </p>
              </div>
            )}
          </div>

          <Link
            to={`/plans/${id}`}
            className={`brutal-btn inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[6px] px-3.5 py-2 font-mono text-xs font-bold sm:min-h-0 ${
              isClosed || isFull
                ? 'bg-[#FAF7EE] text-[#3F3B37]'
                : 'bg-[#D9452B] text-[#FFFFFF]'
            }`}
          >
            {isClosed ? (
              'Closed'
            ) : isFull ? (
              'Full'
            ) : (
              <>
                View Plan
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
              </>
            )}
          </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
