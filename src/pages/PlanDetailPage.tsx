import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Flag,
  Loader2,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { FeedbackModal } from '../components/FeedbackModal';
import { PaymentCheckoutModal } from '../components/PaymentCheckoutModal';
import { PlanDiscussion } from '../components/PlanDiscussion';
import { ReportModal } from '../components/ReportModal';
import { TicketModal } from '../components/TicketModal';
import { UserProfileModal } from '../components/UserProfileModal';
import { useAuth } from '../context/AuthContext';
import { buildGoogleMapsEmbedUrl } from '../lib/geocoding';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { completePlan } from '../services/feedbackService';
import { addPreviewNotification } from '../services/notificationsService';
import {
  cancelOrLeavePlan,
  confirmPreviewParticipantSeat,
  decideJoinRequest,
  fetchPlanById,
  formatAgeCriteriaLabel,
  requestToJoinPlan,
  type HostProfileSummary,
  type PlanDetailData,
} from '../services/plansService';
import type { ParticipantStatus } from '../types/planmate';

function getInitials(name: string | null | undefined): string {
  const safe = name?.trim() || 'PM';
  return safe
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function PlanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, profile, isConfigured } = useAuth();

  const [detail, setDetail] = useState<PlanDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<HostProfileSummary | null>(null);
  const [previewGuestStatus, setPreviewGuestStatus] = useState<ParticipantStatus | null>(null);
  const [previewAsHost, setPreviewAsHost] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const data = await fetchPlanById(id, user?.id ?? null);
    setDetail(data);
    setLoading(false);
  }, [id, user?.id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  // Subscribe to Realtime updates on this plan & its participants so last-seat changes sync live
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !id) return;
    const client = supabase;

    const channel = client
      .channel(`plan-live-${id}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'plans', filter: `id=eq.${id}` },
        () => {
          loadDetail();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'plan_participants', filter: `plan_id=eq.${id}` },
        () => {
          loadDetail();
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [id, loadDetail]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-28 text-sm text-ink-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
        Loading plan details...
      </div>
    );
  }

  if (!detail) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <Link
          to="/discover"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          Back to Discover
        </Link>
        <div className="mt-6 rounded-2xl border border-border bg-card p-10 text-center">
          <h1 className="font-serif text-3xl text-ink">Plan not found</h1>
          <p className="mt-2 text-sm text-ink-muted">
            This plan may have been removed or is no longer public.
          </p>
        </div>
      </section>
    );
  }

  const { plan, participants, currentUserParticipant } = detail;
  const effectiveStatus = !isConfigured ? previewGuestStatus : currentUserParticipant?.status ?? null;
  const isHost = Boolean((user && user.id === plan.host_id) || (!isConfigured && previewAsHost));
  const isDiscussionUnlocked = isHost || effectiveStatus === 'confirmed';
  const isAtCapacity = plan.status === 'full' || plan.occupied_seats >= plan.capacity;
  const spotsLeft = Math.max(0, plan.capacity - plan.occupied_seats);
  const totalPrice = plan.base_price_inr + plan.platform_fee_inr;

  const confirmedParticipants = participants.filter((p) => p.status === 'confirmed');
  const pendingRequests = participants.filter(
    (p) => p.role === 'guest' && p.status === 'requested'
  );
  const awaitingPaymentGuests = participants.filter(
    (p) => p.role === 'guest' && p.status === 'approved_pending_payment'
  );
  const confirmedGuests = participants.filter(
    (p) => p.role === 'guest' && p.status === 'confirmed'
  );

  const formattedDate = new Date(plan.starts_at).toLocaleDateString('en-IN', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedStartTime = new Date(plan.starts_at).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
  const formattedEndTime = plan.ends_at
    ? new Date(plan.ends_at).toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
      })
    : null;

  const handleJoinRequest = async () => {
    setActionError(null);
    setActionNotice(null);
    if (plan.requires_risk_waiver && !waiverAccepted) {
      setActionError('Please accept the activity risk acknowledgement waiver before joining.');
      return;
    }

    setActionBusy('join');
    try {
      const res = await requestToJoinPlan(
        plan.id,
        waiverAccepted,
        !isConfigured
          ? { id: 'preview-user', name: profile?.full_name || 'Preview Member' }
          : undefined
      );
      if (res.error) {
        setActionError(res.error);
        await loadDetail();
        return;
      }
      if (!isConfigured && res.participant) {
        setPreviewGuestStatus(res.participant.status);
      }
      await loadDetail();
    } finally {
      setActionBusy(null);
    }
  };

  const handleWithdrawOrLeave = async () => {
    if (!user) return;
    setActionError(null);
    setActionNotice(null);
    setActionBusy('leave');
    try {
      const res = await cancelOrLeavePlan(plan.id, { userId: user.id });
      if (res.error) {
        setActionError(res.error);
        return;
      }
      await loadDetail();
    } finally {
      setActionBusy(null);
    }
  };

  const handleHostDecision = async (participantId: string, decision: 'approved' | 'declined') => {
    setActionError(null);
    setActionNotice(null);
    setActionBusy(participantId);
    try {
      const res = await decideJoinRequest(participantId, decision);
      if (res.error) {
        setActionError(res.error);
        if (res.isPlanFull) {
          await loadDetail();
        }
        return;
      }
      await loadDetail();
    } finally {
      setActionBusy(null);
    }
  };

  const handleHostStatusChange = async (nextStatus: 'open' | 'cancelled' | 'completed') => {
    setActionError(null);
    setActionNotice(null);
    setActionBusy(`status-${nextStatus}`);
    try {
      const res =
        nextStatus === 'completed'
          ? await completePlan(plan.id, plan.title)
          : await cancelOrLeavePlan(plan.id, { asHost: true, nextStatus });
      if (res.error) {
        setActionError(res.error);
        return;
      }
      if (nextStatus === 'completed') {
        setActionNotice('Plan marked completed! Confirmed participants can now leave feedback.');
      }
      await loadDetail();
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14 lg:px-8">
      <Link
        to="/discover"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
        Back to Discover
      </Link>

      <div className="mt-6 grid items-start gap-10 lg:grid-cols-12">
        {/* Left Column: 4:5 Cover, Host Card, Confirmed Attendees */}
        <div className="space-y-6 lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            <img
              src={
                sanitizeHttpUrl(plan.cover_image_url) ??
                'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=900&q=80'
              }
              alt={plan.title}
              className="aspect-[4/5] w-full object-cover"
            />
          </div>

          {/* Host Profile Card */}
          <button
            type="button"
            onClick={() => setSelectedProfile(plan.host)}
            className="w-full rounded-2xl border border-border bg-card p-5 text-left transition-colors hover:border-ink/30"
          >
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                Hosted by
              </p>
              <span className="font-mono text-[11px] font-semibold text-primary">
                View profile
              </span>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface font-mono text-sm font-semibold text-ink">
                {getInitials(plan.host.full_name)}
              </span>
              <div className="min-w-0">
                <p className="truncate font-serif text-2xl leading-tight text-ink">
                  {plan.host.full_name || 'PlanMate Host'}
                </p>
                <p className="font-mono text-xs text-ink-muted">
                  {plan.host.hosted_count} Hosted · {plan.host.attended_count} Attended
                </p>
              </div>
            </div>
          </button>

          {/* Confirmed Attendees */}
          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                Confirmed Attendees
              </p>
              <span className="font-mono text-xs font-semibold text-ink">
                {String(plan.occupied_seats).padStart(2, '0')} /{' '}
                {String(plan.capacity).padStart(2, '0')} SPOTS
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              {confirmedParticipants.map((participant) => (
                <button
                  key={participant.id}
                  type="button"
                  onClick={() => setSelectedProfile(participant.profile)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-surface/70"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface font-mono text-xs font-semibold text-ink">
                      {getInitials(participant.profile.full_name)}
                    </span>
                    <span className="text-sm font-medium text-ink">
                      {participant.profile.full_name || 'Member'}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] uppercase text-ink-muted">
                    {participant.role}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Plan Details, Pricing, Dynamic Action Box, Host Management */}
        <div className="space-y-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-ink">
                {plan.category}
              </span>
              <span
                className={`rounded-full border px-3 py-1 font-mono text-xs font-semibold uppercase ${
                  plan.status === 'open'
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : plan.status === 'full'
                      ? 'border-accent/40 bg-accent/15 text-accent'
                      : 'border-border bg-surface text-ink-muted'
                }`}
              >
                {plan.status}
              </span>
              {plan.is_sample_preview && (
                <span className="rounded-full border border-border bg-surface px-3 py-1 font-mono text-[11px] text-ink-muted">
                  Sample Preview
                </span>
              )}
              {formatAgeCriteriaLabel(plan.min_age, plan.max_age) && (
                <span className="rounded-full border border-accent/40 bg-accent/10 px-3 py-1 font-mono text-xs font-semibold text-accent">
                  {formatAgeCriteriaLabel(plan.min_age, plan.max_age)}
                </span>
              )}
            </div>

            {!isHost && (
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-accent/40 hover:text-accent"
              >
                <Flag className="h-3.5 w-3.5" strokeWidth={1.75} />
                Report / Block
              </button>
            )}
          </div>

          <h1 className="font-serif text-4xl leading-tight tracking-tight text-ink sm:text-5xl">
            {plan.title}
          </h1>

          {/* Date/Time & Location Block */}
          <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-accent">
                  <Calendar className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">{formattedDate}</p>
                  <p className="mt-0.5 font-mono text-xs text-ink-muted">
                    {formattedStartTime}
                    {formattedEndTime ? ` – ${formattedEndTime}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-primary">
                  <MapPin className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{plan.location_name}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {[plan.area, plan.city].filter(Boolean).join(', ')}
                  </p>
                  {sanitizeHttpUrl(plan.map_url) && (
                    <a
                      href={sanitizeHttpUrl(plan.map_url)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-primary hover:underline"
                    >
                      Open in Maps
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            {plan.venue_lat != null && plan.venue_lng != null && (
              <div className="overflow-hidden rounded-xl border border-border bg-surface">
                <iframe
                  title={`${plan.location_name} map`}
                  src={buildGoogleMapsEmbedUrl(plan.venue_lat, plan.venue_lng)}
                  loading="lazy"
                  className="h-48 w-full border-0"
                />
              </div>
            )}
          </div>

          {/* Description */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
              About this plan
            </h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink">
              {plan.description || 'No additional notes provided by the host.'}
            </p>
          </div>

          {/* Transparent Ticket Breakdown */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                Ticket & Capacity Breakdown
              </h2>
              <span className="inline-flex items-center gap-1 font-mono text-xs text-ink-muted">
                <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
                {spotsLeft} of {plan.capacity} guest seats left
              </span>
            </div>

            {!plan.is_paid ? (
              <div className="mt-4 flex items-center justify-between rounded-xl border border-border bg-surface/65 p-4">
                <span className="text-sm font-medium text-ink">Free to attend</span>
                <span className="font-mono text-base font-semibold text-primary">₹0</span>
              </div>
            ) : (
              <div className="mt-4 space-y-2 rounded-xl border border-border bg-surface/65 p-4 font-mono text-xs">
                <div className="flex justify-between text-ink-muted">
                  <span>Host Ticket Price</span>
                  <span>₹{plan.base_price_inr.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>Convenience Fee (incl. all taxes)</span>
                  <span>₹{plan.platform_fee_inr.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 text-sm font-semibold text-ink">
                  <span>Total Participant Price</span>
                  <span>₹{totalPrice.toLocaleString('en-IN')}</span>
                </div>
              </div>
            )}
          </div>

          {/* Action Feedback */}
          {actionError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-accent/40 bg-accent/10 p-4 text-xs text-ink"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
              <span>{actionError}</span>
            </div>
          )}

          {actionNotice && (
            <div className="rounded-xl border border-primary/40 bg-primary/10 p-4 text-xs text-ink">
              {actionNotice}
            </div>
          )}

          {/* Dynamic Action Box (for non-host visitors/guests) */}
          {!isHost && (
            <div className="rounded-2xl border border-border bg-card p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif text-2xl text-ink">Participation</h2>
                <span className="inline-flex items-center gap-1 font-mono text-xs text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {plan.is_paid
                    ? 'Instant booking on payment'
                    : plan.requires_approval
                      ? 'Host approval required'
                      : 'Open RSVP'}
                </span>
              </div>

              {!user && isConfigured ? (
                <div className="mt-4 flex flex-col items-start justify-between gap-4 rounded-xl border border-border bg-surface/60 p-4 sm:flex-row sm:items-center">
                  <p className="text-sm text-ink-muted">
                    Sign in to request a seat or RSVP for this plan.
                  </p>
                  <Link
                    to="/auth"
                    className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-ink transition-opacity hover:opacity-90"
                  >
                    Sign in to Join
                  </Link>
                </div>
              ) : effectiveStatus === 'requested' ? (
                <div className="mt-4 space-y-3 rounded-xl border border-border bg-surface/65 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <Clock className="h-4 w-4 text-accent" strokeWidth={1.75} />
                    Request Pending Host Approval
                  </div>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    A join request is not yet a confirmed seat. You will be notified once the host
                    reviews your request.
                  </p>
                  <button
                    type="button"
                    disabled={actionBusy === 'leave'}
                    onClick={handleWithdrawOrLeave}
                    className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-ink hover:bg-surface disabled:opacity-60"
                  >
                    {actionBusy === 'leave' ? 'Withdrawing…' : 'Withdraw request'}
                  </button>
                </div>
              ) : effectiveStatus === 'approved_pending_payment' ? (
                <div className="mt-4 space-y-3 rounded-xl border border-accent/40 bg-accent/10 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <CreditCard className="h-4 w-4 text-accent" strokeWidth={1.75} />
                    Approved! Complete payment to lock your seat
                  </div>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Seat held for 15 mins — complete payment to lock your spot before the hold
                    expires and releases back to the waitlist.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCheckoutOpen(true)}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-ink transition-opacity hover:opacity-90"
                  >
                    Pay ₹{totalPrice.toLocaleString('en-IN')} & Confirm Seat
                  </button>
                </div>
              ) : effectiveStatus === 'confirmed' ? (
                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/10 p-4">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-5 w-5 text-primary" strokeWidth={1.75} />
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {plan.status === 'completed' ? 'Activity Completed' : 'Confirmed Ticket Pass'}
                        </p>
                        <p className="font-mono text-xs text-ink-muted">
                          {plan.status === 'completed'
                            ? 'Share peer recognition tags with your host and fellow attendees.'
                            : `Your seat is locked for ${formattedDate}.`}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTicketOpen(true)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/40 bg-card px-4 py-2 text-xs font-semibold text-primary hover:bg-surface"
                      >
                        <Ticket className="h-3.5 w-3.5" />
                        View Ticket
                      </button>

                      {plan.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => setFeedbackOpen(true)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-ink"
                        >
                          <Award className="h-3.5 w-3.5" />
                          Leave Feedback
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : effectiveStatus === 'declined' ? (
                <div className="mt-4 rounded-xl border border-border bg-surface/65 p-4 text-xs text-ink-muted">
                  Your join request for this plan was declined by the host.
                </div>
              ) : isAtCapacity ? (
                <div className="mt-4 rounded-xl border border-border bg-surface/65 p-4 text-xs text-ink-muted">
                  This plan has reached full capacity ({plan.capacity}/{plan.capacity} seats).
                  Overbooking is disabled.
                </div>
              ) : plan.status !== 'open' ? (
                <div className="mt-4 rounded-xl border border-border bg-surface/65 p-4 text-xs text-ink-muted">
                  This plan is currently <span className="font-mono uppercase">{plan.status}</span>{' '}
                  and is not accepting new requests.
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  {plan.requires_risk_waiver && (
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-canvas p-3.5 text-xs text-ink-muted">
                      <input
                        type="checkbox"
                        checked={waiverAccepted}
                        onChange={(e) => setWaiverAccepted(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[var(--pm-primary)]"
                      />
                      <span>
                        <strong className="inline-flex items-center gap-1 text-ink">
                          <ShieldAlert className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                          Risk Acknowledgement:
                        </strong>{' '}
                        I understand the physical/outdoor nature of this activity and agree to
                        follow the host&apos;s safety guidelines.
                      </span>
                    </label>
                  )}

                  <button
                    type="button"
                    disabled={actionBusy === 'join'}
                    onClick={handleJoinRequest}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-ink transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {actionBusy === 'join' && <Loader2 className="h-4 w-4 animate-spin" />}
                    {plan.requires_approval ? 'Request to Join' : 'RSVP Now'}
                  </button>
                </div>
              )}

              {!isConfigured && (
                <div className="mt-5 border-t border-border pt-4">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                    Local Preview State Controls
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {plan.is_paid && (
                      <button
                        type="button"
                        onClick={() => setPreviewGuestStatus('approved_pending_payment')}
                        className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:border-ink/30"
                      >
                        Preview: Approved Pending Payment
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPreviewGuestStatus('confirmed')}
                      className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:border-ink/30"
                    >
                      Preview: Confirmed Seat
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewAsHost((prev) => !prev)}
                      className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:border-ink/30"
                    >
                      {previewAsHost ? 'Exit Host View' : 'Preview: Host View'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Host Management Panel (visible only to plan.host_id) */}
          {isHost && (
            <div className="rounded-2xl border border-border bg-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
                    Host Controls
                  </p>
                  <h2 className="font-serif text-2xl text-ink">Manage Requests & Capacity</h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTicketOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-card px-3.5 py-1.5 text-xs font-semibold text-primary hover:bg-surface"
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    View Ticket
                  </button>
                  {plan.status === 'draft' && (
                    <button
                      type="button"
                      disabled={actionBusy === 'status-open'}
                      onClick={() => handleHostStatusChange('open')}
                      className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-ink"
                    >
                      Publish Draft
                    </button>
                  )}
                  {(plan.status === 'open' || plan.status === 'full' || plan.status === 'in_progress') && (
                    <>
                      <button
                        type="button"
                        disabled={actionBusy === 'status-completed'}
                        onClick={() => handleHostStatusChange('completed')}
                        className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-ink disabled:opacity-50"
                      >
                        {actionBusy === 'status-completed' ? 'Completing…' : 'Mark Completed'}
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy === 'status-cancelled'}
                        onClick={() => handleHostStatusChange('cancelled')}
                        className="rounded-full border border-accent/40 bg-accent/10 px-4 py-1.5 text-xs font-semibold text-accent"
                      >
                        Cancel Plan
                      </button>
                    </>
                  )}
                  {plan.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => setFeedbackOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-ink"
                    >
                      <Award className="h-3.5 w-3.5" />
                      Leave Feedback
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-5 space-y-6">
                {/* Pending Join Requests */}
                <div>
                  <h3 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                    Pending Join Requests ({pendingRequests.length})
                  </h3>
                  {pendingRequests.length === 0 ? (
                    <p className="mt-2 text-xs text-ink-muted">No pending requests right now.</p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {pendingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-canvas p-3.5"
                        >
                          <div>
                            <p className="text-sm font-semibold text-ink">
                              {req.profile.full_name || 'Member'}
                            </p>
                            <p className="font-mono text-[11px] text-ink-muted">
                              {req.profile.hosted_count} hosted · {req.profile.attended_count}{' '}
                              attended
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={actionBusy === req.id}
                              onClick={() => handleHostDecision(req.id, 'declined')}
                              className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface"
                            >
                              <X className="h-3.5 w-3.5" />
                              Decline
                            </button>
                            <button
                              type="button"
                              disabled={actionBusy === req.id || isAtCapacity}
                              onClick={() => handleHostDecision(req.id, 'approved')}
                              className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-ink disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Approved Awaiting Payment */}
                <div>
                  <h3 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                    Approved Awaiting Payment ({awaitingPaymentGuests.length})
                  </h3>
                  {awaitingPaymentGuests.length === 0 ? (
                    <p className="mt-2 text-xs text-ink-muted">
                      No guests awaiting payment verification.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {awaitingPaymentGuests.map((guest) => (
                        <div
                          key={guest.id}
                          className="flex items-center justify-between rounded-xl border border-border bg-surface/60 px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-medium text-ink">
                            {guest.profile.full_name || 'Member'}
                          </span>
                          <span className="font-mono text-accent">Awaiting payment</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Confirmed Guests */}
                <div>
                  <h3 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                    Confirmed Guests ({confirmedGuests.length})
                  </h3>
                  {confirmedGuests.length === 0 ? (
                    <p className="mt-2 text-xs text-ink-muted">No confirmed guests yet.</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {confirmedGuests.map((guest) => (
                        <div
                          key={guest.id}
                          className="flex items-center justify-between rounded-xl border border-border bg-surface/60 px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-medium text-ink">
                            {guest.profile.full_name || 'Member'}
                          </span>
                          <span className="font-mono text-primary">Confirmed</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Luma-Style Plan Discussion & Host Announcements */}
      <PlanDiscussion
        planId={plan.id}
        hostId={plan.host_id}
        hostName={plan.host.full_name || 'PlanMate Host'}
        currentUserId={user?.id ?? (!isConfigured ? 'preview-user' : null)}
        currentUserName={profile?.full_name || user?.email?.split('@')[0] || 'Preview Member'}
        isUnlocked={isDiscussionUnlocked}
        isHost={isHost}
      />

      <PaymentCheckoutModal
        isOpen={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        planId={plan.id}
        planTitle={plan.title}
        basePriceInr={plan.base_price_inr}
        platformFeeInr={plan.platform_fee_inr}
        holdExpiresAt={currentUserParticipant?.payment_hold_expires_at}
        userEmail={user?.email}
        userName={profile?.full_name}
        onHoldExpired={async () => {
          if (!isConfigured) setPreviewGuestStatus(null);
          await loadDetail();
        }}
        onPaymentConfirmed={async () => {
          await loadDetail();
        }}
        onSimulatePreviewPayment={async (outcome) => {
          if (outcome === 'success') {
            confirmPreviewParticipantSeat(
              plan.id,
              'preview-user',
              profile?.full_name || 'Preview Member'
            );
            setPreviewGuestStatus('confirmed');
            addPreviewNotification({
              type: 'payment_confirmed',
              title: 'Seat confirmed!',
              body: `Simulated Razorpay Test payment verified for "${plan.title}".`,
              link: `/plans/${plan.id}`,
            });
          }
        }}
      />
      <FeedbackModal
        isOpen={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        planId={plan.id}
        planTitle={plan.title}
        currentUserId={user?.id ?? 'preview-user'}
        participants={participants}
      />

      <ReportModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        reporterId={user?.id ?? 'preview-user'}
        targetUserId={plan.host_id}
        targetUserName={plan.host.full_name}
        targetPlanId={plan.id}
        targetPlanTitle={plan.title}
      />

      <UserProfileModal
        profile={selectedProfile}
        onClose={() => setSelectedProfile(null)}
      />

      <TicketModal
        isOpen={ticketOpen}
        onClose={() => setTicketOpen(false)}
        plan={plan}
        attendeeName={profile?.full_name || user?.email?.split('@')[0] || 'Preview Member'}
        attendeeUsername={profile?.username}
        ticketCode={
          currentUserParticipant?.ticket_code || `PM-${plan.id.slice(0, 6).toUpperCase()}`
        }
      />
    </section>
  );
}
