import { Link } from 'react-router-dom';
import { Calendar, MapPin, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import { formatAgeCriteriaLabel, type PlanWithMeta } from '../services/plansService';
import type { SamplePlan } from '../types/plan';

interface PlanCardProps {
  plan: SamplePlan | PlanWithMeta;
}

function isLegacySamplePlan(plan: SamplePlan | PlanWithMeta): plan is SamplePlan {
  return 'pricing' in plan;
}

function padTwo(value: number): string {
  return String(Math.max(0, value)).padStart(2, '0');
}

export function PlanCard({ plan }: PlanCardProps) {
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

  const approvalLabel = legacy
    ? plan.approvalMode
    : plan.requires_approval
      ? 'Host approval'
      : 'Open join';

  const isFree = legacy ? plan.pricing.isFree : !plan.is_paid;
  const basePrice = legacy ? plan.pricing.baseTicket : plan.base_price_inr;
  const platformFee = legacy ? plan.pricing.platformFee : plan.platform_fee_inr;
  const total = basePrice + platformFee;

  const formatMoney = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

  const spotsTaken = legacy ? plan.spotsTaken : plan.occupied_seats;
  const capacity = plan.capacity;
  const spotsLeft = Math.max(0, capacity - spotsTaken);

  const hostName = legacy ? plan.host.name : plan.host.full_name || 'PlanMate Host';
  const hostMeta = legacy
    ? plan.host.role
    : `${plan.host.hosted_count} hosted · ${plan.host.attended_count} attended`;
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
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-ink/25">
      <Link to={`/plans/${id}`} className="relative block aspect-[16/10] overflow-hidden bg-surface">
        <img
          src={imageUrl}
          alt={imageAlt}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border bg-card/95 px-2.5 py-1 text-xs font-medium text-ink">
            {category}
          </span>
          {isHosting && (
            <span className="rounded-full bg-primary px-2.5 py-1 font-mono text-[11px] font-semibold text-primary-ink">
              Hosting
            </span>
          )}
          {ageLabel && (
            <span className="rounded-full border border-accent/40 bg-card/95 px-2.5 py-1 font-mono text-[11px] font-semibold text-accent">
              {ageLabel}
            </span>
          )}
          {isSample && (
            <span className="rounded-full border border-border bg-surface/95 px-2.5 py-1 font-mono text-[11px] text-ink-muted">
              Sample Preview
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5 font-mono">
            <Calendar className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
            {dateText}
          </span>
          <span className="inline-flex items-center gap-1 font-mono">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />
            {approvalLabel}
          </span>
        </div>

        <Link to={`/plans/${id}`} className="mt-2.5 block">
          <h3 className="font-serif text-2xl leading-snug tracking-tight text-ink transition-colors group-hover:text-primary">
            {title}
          </h3>
        </Link>

        <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-ink-muted">
          <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <span className="truncate">{locationText}</span>
        </p>

        <div className="mt-4 rounded-xl border border-border bg-surface/65 p-3">
          {isFree ? (
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-muted">Ticket</span>
              <span className="font-mono text-sm font-semibold text-primary">Free</span>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Base ticket</span>
                <span className="font-mono">{formatMoney(basePrice)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Convenience Fee (incl. all taxes)</span>
                <span className="font-mono">{formatMoney(platformFee)}</span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-1.5 text-xs font-semibold text-ink">
                <span>Total per seat</span>
                <span className="font-mono">{formatMoney(total)}</span>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface font-mono text-xs font-semibold text-ink">
              {hostInitials}
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-xs font-semibold text-ink">{hostName}</p>
              <p className="truncate text-[11px] text-ink-muted">{hostMeta}</p>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <p className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-ink">
              <Users className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
              {padTwo(spotsTaken)} / {padTwo(capacity)} SPOTS
            </p>
            <p className="font-mono text-[11px] text-ink-muted">
              {spotsLeft === 0 ? 'Full' : `${spotsLeft} left`}
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}
