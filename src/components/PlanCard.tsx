import { Link } from 'react-router-dom';
import { Calendar, MapPin, ShieldCheck, Users } from 'lucide-react';
import type { SamplePlan } from '../types/plan';

interface PlanCardProps {
  plan: SamplePlan;
}

export function PlanCard({ plan }: PlanCardProps) {
  const spotsLeft = Math.max(0, plan.capacity - plan.spotsTaken);
  const total = plan.pricing.baseTicket + plan.pricing.platformFee;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-ink/25">
      <Link to={`/plans/${plan.id}`} className="relative block aspect-[16/10] overflow-hidden bg-surface">
        <img
          src={plan.imageUrl}
          alt={plan.imageAlt}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="rounded-full border border-border bg-card/95 px-2.5 py-1 text-xs font-medium text-ink">
            {plan.category}
          </span>
          <span className="rounded-full border border-border bg-surface/95 px-2.5 py-1 font-mono text-[11px] text-ink-muted">
            Sample Preview
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5 font-mono">
            <Calendar className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
            {plan.dateLabel} · {plan.timeLabel}
          </span>
          <span className="inline-flex items-center gap-1 font-mono">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />
            {plan.approvalMode}
          </span>
        </div>

        <Link to={`/plans/${plan.id}`} className="mt-2.5 block">
          <h3 className="font-serif text-2xl leading-snug tracking-tight text-ink transition-colors group-hover:text-primary">
            {plan.title}
          </h3>
        </Link>

        <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-ink-muted">
          <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <span className="truncate">
            {plan.location} · {plan.neighborhood}
          </span>
        </p>

        <div className="mt-4 rounded-xl border border-border bg-surface/65 p-3">
          {plan.pricing.isFree ? (
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-muted">Ticket</span>
              <span className="font-mono text-sm font-semibold text-primary">Free</span>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Base ticket</span>
                <span className="font-mono">${plan.pricing.baseTicket.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Platform fee</span>
                <span className="font-mono">${plan.pricing.platformFee.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-1.5 text-xs font-semibold text-ink">
                <span>Total per seat</span>
                <span className="font-mono">${total.toFixed(2)}</span>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface font-mono text-xs font-semibold text-ink">
              {plan.host.initials}
            </span>
            <div className="leading-tight">
              <p className="text-xs font-semibold text-ink">{plan.host.name}</p>
              <p className="text-[11px] text-ink-muted">{plan.host.role}</p>
            </div>
          </div>

          <div className="text-right">
            <p className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-ink">
              <Users className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
              {plan.spotsTaken}/{plan.capacity}
            </p>
            <p className="font-mono text-[11px] text-ink-muted">{spotsLeft} left</p>
          </div>
        </div>
      </div>
    </article>
  );
}
