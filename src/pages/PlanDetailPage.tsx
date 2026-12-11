import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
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
  Pencil,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { EditPlanModal } from '../components/EditPlanModal';
import { FeedbackModal } from '../components/FeedbackModal';
import { PaymentCheckoutModal } from '../components/PaymentCheckoutModal';
import { PendingApprovalCard } from '../components/PendingApprovalCard';
import { PlanDiscussion } from '../components/PlanDiscussion';
import { RegistrationStatusOverlay } from '../components/RegistrationStatusOverlay';
import { ReportModal } from '../components/ReportModal';
import { TicketModal } from '../components/TicketModal';
import { UserProfileModal } from '../components/UserProfileModal';
import { useAuth } from '../context/AuthContext';
import { buildGoogleMapsEmbedUrl } from '../lib/geocoding';
import { formatPostedDate, isPlanClosed } from '../lib/planLifecycle';
import { sanitizeHttpUrl } from '../lib/sanitizeUrl';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { completePlan } from '../services/feedbackService';
import { addPreviewNotification } from '../services/notificationsService';
import { recordPreviewPayout } from '../services/payoutService';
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

function padTwo(value: number): string {
  return String(Math.max(0, value)).padStart(2, '0');
}

function formatHoldRemaining(targetIso: string | null | undefined, previewTargetMs: number | null): string | null {
  const targetMs = targetIso ? new Date(targetIso).getTime() : previewTargetMs;
  if (!targetMs) return null;
  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) return '00:00';
  const totalSec = Math.floor(diffMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PlanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const {
    user,
    profile,
    isConfigured,
    isUserBlocked,
    blockHost,
    unblockHost,
    refreshBlockedUsers,
  } = useAuth();

  const [detail, setDetail] = useState<PlanDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [editPlanOpen, setEditPlanOpen] = useState(false);
  const [unblockingHost, setUnblockingHost] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<{
    profile: HostProfileSummary;
    participantId?: string;
  } | null>(null);
  const [previewGuestStatus, setPreviewGuestStatus] = useState<ParticipantStatus | null>(null);
  const [previewAsHost, setPreviewAsHost] = useState(false);
  const [previewHoldUntilMs, setPreviewHoldUntilMs] = useState<number | null>(null);
  const [holdCountdown, setHoldCountdown] = useState<string | null>(null);
  const [highlightedSection, setHighlightedSection] = useState<
    'status' | 'attendees' | 'discussion' | null
  >(null);
  const [registrationOverlay, setRegistrationOverlay] = useState<{
    open: boolean;
    variant: 'pending' | 'confirmed';
    planTitle: string;
  }>({ open: false, variant: 'pending', planTitle: '' });
  const prevEffectiveStatusRef = useRef<ParticipantStatus | null>(null);

  const loadDetail = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!id) return;
      if (!options.silent) {
        setLoading(true);
      }
      const data = await fetchPlanById(id, user?.id ?? null);
      setDetail(data);
      setLoading(false);
    },
    [id, user?.id]
  );

  useEffect(() => {
    loadDetail({ silent: false });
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
          loadDetail({ silent: true });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'plan_participants', filter: `plan_id=eq.${id}` },
        () => {
          loadDetail({ silent: true });
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [id, loadDetail]);

  const activeHoldIso = detail?.currentUserParticipant?.payment_hold_expires_at ?? null;
  const currentEffectiveStatus = !isConfigured
    ? previewGuestStatus
    : detail?.currentUserParticipant?.status ?? null;

  // Celebrate when Realtime transitions current user's participation from 'requested' -> 'confirmed'
  useEffect(() => {
    const planTitle = detail?.plan.title;
    const planId = detail?.plan.id;
    const prevStatus = prevEffectiveStatusRef.current;
    prevEffectiveStatusRef.current = currentEffectiveStatus;

    if (prevStatus === 'requested' && currentEffectiveStatus === 'confirmed' && planId && planTitle) {
      const guardKey = `pm_celebrated_${planId}`;
      try {
        if (!sessionStorage.getItem(guardKey)) {
          sessionStorage.setItem(guardKey, '1');
          setRegistrationOverlay({ open: true, variant: 'confirmed', planTitle });
        }
      } catch {
        setRegistrationOverlay({ open: true, variant: 'confirmed', planTitle });
      }
    }
  }, [currentEffectiveStatus, detail?.plan.id, detail?.plan.title]);

  useEffect(() => {
    if (currentEffectiveStatus !== 'approved_pending_payment') {
      setHoldCountdown(null);
      return;
    }

    if (!activeHoldIso && !previewHoldUntilMs) {
      setPreviewHoldUntilMs(Date.now() + 15 * 60 * 1000);
      return;
    }

    const updateTimer = () => {
      setHoldCountdown(formatHoldRemaining(activeHoldIso, previewHoldUntilMs));
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timer);
  }, [currentEffectiveStatus, activeHoldIso, previewHoldUntilMs]);

  const focusParam = searchParams.get('focus');
  const notifParam = searchParams.get('notif');

  useEffect(() => {
    if (loading || !detail || !focusParam) return;
    const section: 'status' | 'attendees' | 'discussion' | null =
      focusParam === 'status' || focusParam === 'payment'
        ? 'status'
        : focusParam === 'attendees'
          ? 'attendees'
          : focusParam === 'discussion'
            ? 'discussion'
            : null;
    if (!section) return;

    const scrollTimer = window.setTimeout(() => {
      const targetId =
        section === 'status'
          ? 'plan-status-section'
          : section === 'attendees'
            ? 'plan-attendees-section'
            : 'plan-discussion-section';
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setHighlightedSection(section);
    }, 90);

    const clearTimer = window.setTimeout(() => {
      setHighlightedSection((prev) => (prev === section ? null : prev));
    }, 2290);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [loading, detail, focusParam, notifParam]);

  if (loading && !detail) {
    return (
      <div className="flex items-center justify-center py-28 text-sm font-bold text-[#111111]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#D9452B]" />
        Loading plan details...
      </div>
    );
  }

  if (!detail) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <Link
          to="/discover"
          className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.25} />
          Back to Discover
        </Link>
        <div className="mt-6 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-10 text-center shadow-[6px_6px_0px_#111111]">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#111111]">Plan not found</h1>
          <p className="mt-2 text-sm font-medium text-[#3F3B37]">
            This plan may have been removed or is no longer public.
          </p>
        </div>
      </section>
    );
  }

  const { plan, participants, currentUserParticipant } = detail;
  const effectiveStatus = currentEffectiveStatus;
  const isHost = Boolean((user && user.id === plan.host_id) || (!isConfigured && previewAsHost));

  if (!isHost && isUserBlocked(plan.host_id)) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-8 text-center shadow-[6px_6px_0px_#111111] sm:p-10">
          <span className="inline-flex items-center gap-1.5 rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-3 py-1 font-mono text-xs font-bold uppercase text-[#111111]">
            <ShieldOff className="h-4 w-4 text-[#D9452B]" strokeWidth={2.25} />
            Host Blocked
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#111111]">
            Host Blocked
          </h1>
          <p className="mt-2.5 text-sm font-medium leading-relaxed text-[#3F3B37]">
            You have blocked this host, so their events and profile are hidden from you.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/discover"
              className="brutal-btn inline-flex min-h-[44px] items-center rounded-[6px] bg-[#FFFFFF] px-5 py-2.5 text-xs font-bold text-[#111111]"
            >
              Back to Explore
            </Link>
            <button
              type="button"
              disabled={unblockingHost}
              onClick={async () => {
                setUnblockingHost(true);
                await unblockHost(plan.host_id);
                await loadDetail({ silent: true });
                setUnblockingHost(false);
              }}
              className="brutal-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#153E35] px-5 py-2.5 text-xs font-bold text-[#FAF7EE] disabled:opacity-50"
            >
              {unblockingHost && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Unblock Host
            </button>
          </div>
        </div>
      </section>
    );
  }

  const isDiscussionUnlocked = isHost || effectiveStatus === 'confirmed';
  const isClosed = isPlanClosed(plan);
  const effectivePlanStatus =
    isClosed && plan.status !== 'completed' && plan.status !== 'cancelled'
      ? 'closed'
      : plan.status;
  const postedDateLabel = formatPostedDate(plan.created_at);
  const isAtCapacity = plan.status === 'full' || plan.occupied_seats >= plan.capacity;
  const spotsLeft = Math.max(0, plan.capacity - plan.occupied_seats);
  const fillPercent = Math.min(100, Math.round((plan.occupied_seats / Math.max(1, plan.capacity)) * 100));
  const totalPrice = plan.base_price_inr + plan.platform_fee_inr;
  const ageCriteriaLabel = formatAgeCriteriaLabel(plan.min_age, plan.max_age);

  const confirmedParticipants = participants.filter(
    (p) => p.status === 'confirmed' && !isUserBlocked(p.user_id)
  );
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
        await loadDetail({ silent: true });
        return;
      }
      if (!isConfigured && res.participant) {
        setPreviewGuestStatus(res.participant.status);
        if (res.participant.status === 'approved_pending_payment') {
          setPreviewHoldUntilMs(Date.now() + 15 * 60 * 1000);
        }
      }
      if (res.participant?.status === 'requested') {
        setRegistrationOverlay({ open: true, variant: 'pending', planTitle: plan.title });
      } else if (res.participant?.status === 'confirmed') {
        try {
          sessionStorage.setItem(`pm_celebrated_${plan.id}`, '1');
        } catch {
          // ignore storage quota errors
        }
        setRegistrationOverlay({ open: true, variant: 'confirmed', planTitle: plan.title });
      }
      await loadDetail({ silent: true });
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
      await loadDetail({ silent: true });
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
          await loadDetail({ silent: true });
        }
        return;
      }
      await loadDetail({ silent: true });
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
      await loadDetail({ silent: true });
    } finally {
      setActionBusy(null);
    }
  };

  const statusBadgeClass =
    effectivePlanStatus === 'open'
      ? 'bg-[#153E35] text-[#FAF7EE]'
      : effectivePlanStatus === 'full' || effectivePlanStatus === 'closed'
        ? 'bg-[#D9452B] text-[#FFFFFF]'
        : 'bg-[#FFE58F] text-[#111111]';

  return (
    <section className="mx-auto max-w-[1240px] px-4 pb-24 pt-8 sm:px-8 md:py-14">
      <Link
        to="/discover"
        className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111]"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.25} />
        Back to Discover
      </Link>

      <div className="mt-7 grid items-start gap-8 lg:grid-cols-12">
        {/* Left Column: Sharp Hero Cover, Host Card, Who's Going Stack */}
        <div className="space-y-6 lg:col-span-5">
          {/* Sharp Neo-Brutalist Hero Cover Media */}
          <div className="relative overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFE58F] shadow-[6px_6px_0px_#111111]">
            <img
              src={
                sanitizeHttpUrl(plan.cover_image_url) ??
                'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=900&q=80'
              }
              alt={plan.title}
              className="aspect-[4/3] max-h-[380px] w-full object-cover sm:aspect-[4/5] sm:max-h-none"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111111]/65 via-transparent to-transparent"
            />

            {/* Floating Top Status & Age Pills */}
            <div className="absolute left-3.5 top-3.5 flex flex-wrap items-center gap-2">
              <span
                className={`rounded-[4px] border-2 border-[#111111] px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider shadow-[2px_2px_0px_#111111] ${statusBadgeClass}`}
              >
                {plan.status}
              </span>
              {ageCriteriaLabel && (
                <span className="rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0px_#111111]">
                  {ageCriteriaLabel}
                </span>
              )}
              {plan.is_sample_preview && (
                <span className="rounded-[4px] border-2 border-[#111111] bg-[#FAF7EE] px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0px_#111111]">
                  SAMPLE
                </span>
              )}
            </div>

            {/* Bottom-Left Category Pill */}
            <span className="absolute bottom-3.5 left-3.5 rounded-[4px] border border-[#111111] bg-[#111111] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#FAF7EE]">
              {plan.category}
            </span>
          </div>

          {/* Host Profile Card */}
          <button
            type="button"
            onClick={() => setSelectedProfile({ profile: plan.host })}
            className="w-full rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 text-left shadow-[4px_4px_0px_#111111] transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_#111111]"
          >
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#3F3B37]">
                Hosted by
              </p>
              <span className="rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2 py-0.5 font-mono text-[11px] font-bold text-[#111111]">
                View profile →
              </span>
            </div>
            <div className="mt-3 flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] font-mono text-sm font-bold text-[#111111] shadow-[2px_2px_0px_#111111]">
                {getInitials(plan.host.full_name)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xl font-extrabold leading-tight text-[#111111]">
                  {plan.host.full_name || 'PlanMate Host'}
                </p>
                <p className="mt-0.5 font-mono text-xs font-semibold text-[#3F3B37]">
                  {plan.host.hosted_count} Hosted · {plan.host.attended_count} Attended
                </p>
              </div>
            </div>
          </button>

          {/* Dayzi "Who's Going" Overlapping Avatar Stack + Capacity Meter */}
          <div
            id="plan-attendees-section"
            className={`rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[4px_4px_0px_#111111] ${
              highlightedSection === 'attendees' ? 'brutal-target-highlight' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#111111]">
                Who&apos;s going
              </p>
              <span className="font-mono text-xs font-extrabold text-[#111111]">
                {padTwo(plan.occupied_seats)} / {padTwo(plan.capacity)} SPOTS
              </span>
            </div>

            {/* Overlapping Clickable Avatar Stack */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center">
                <div className="flex -space-x-2.5">
                  {confirmedParticipants.slice(0, 5).map((participant) => (
                    <button
                      key={`stack-${participant.id}`}
                      type="button"
                      onClick={() => setSelectedProfile({ profile: participant.profile })}
                      title={participant.profile.full_name || 'Member'}
                      className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#111111] bg-[#FFE58F] font-mono text-xs font-bold text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:z-10 hover:-translate-y-0.5"
                    >
                      {getInitials(participant.profile.full_name)}
                    </button>
                  ))}
                </div>
                <span className="ml-3 rounded-[4px] border border-[#111111] bg-[#153E35] px-2.5 py-1 font-mono text-[11px] font-bold text-[#FAF7EE]">
                  +{confirmedParticipants.length} going
                </span>
              </div>

              <span
                className={`font-mono text-[11px] font-bold ${
                  isAtCapacity || spotsLeft <= 2 ? 'text-[#D9452B]' : 'text-[#153E35]'
                }`}
              >
                {isAtCapacity ? 'FULL' : `${spotsLeft} spots left`}
              </span>
            </div>

            {/* Brutalist Capacity Progress Bar */}
            <div className="mt-3 h-3 w-full overflow-hidden rounded-[3px] border-2 border-[#111111] bg-[#FAF7EE]">
              <div
                className={`h-full transition-all duration-300 ${
                  isAtCapacity || spotsLeft <= 2 ? 'bg-[#D9452B]' : 'bg-[#153E35]'
                }`}
                style={{ width: `${fillPercent}%` }}
              />
            </div>

            <div className="mt-4 space-y-2 border-t-2 border-[#111111] pt-4">
              {confirmedParticipants.map((participant) => (
                <button
                  key={participant.id}
                  type="button"
                  onClick={() => setSelectedProfile({ profile: participant.profile })}
                  className="flex w-full items-center justify-between gap-3 rounded-[6px] border border-transparent px-2 py-1.5 text-left transition-colors hover:border-[#111111] hover:bg-[#FAF7EE]"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#111111] bg-[#FFE58F] font-mono text-[11px] font-bold text-[#111111]">
                      {getInitials(participant.profile.full_name)}
                    </span>
                    <span className="text-sm font-bold text-[#111111]">
                      {participant.profile.full_name || 'Member'}
                    </span>
                  </div>
                  <span className="rounded-[3px] border border-[#111111] bg-[#FAF7EE] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#111111]">
                    {participant.role}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Plan Details, Pricing, Age/Waiver Callout, Action Box, Host Management */}
        <div className="space-y-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[4px] border-2 border-[#111111] bg-[#FFFFFF] px-3 py-1 font-mono text-xs font-bold text-[#111111]">
                {plan.category}
              </span>
              <span
                className={`rounded-[4px] border-2 border-[#111111] px-3 py-1 font-mono text-xs font-bold uppercase ${statusBadgeClass}`}
              >
                {effectivePlanStatus}
              </span>
              {postedDateLabel && (
                <span className="rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#3F3B37]">
                  Posted {postedDateLabel}
                </span>
              )}
            </div>

            {!isHost && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await blockHost(plan.host_id);
                    if (res.error) {
                      setActionError(res.error);
                      return;
                    }
                    setActionNotice(
                      'Host blocked. You can unblock anytime from Blocked Accounts.'
                    );
                  }}
                  className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FAF7EE] px-3 py-1.5 text-xs font-bold text-[#111111]"
                >
                  <ShieldOff className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                  Block Host
                </button>
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#111111]"
                >
                  <Flag className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                  Report / Block
                </button>
              </div>
            )}
          </div>

          <h1 className="text-[clamp(2rem,4.5vw,3.25rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#111111]">
            {plan.title}
          </h1>

          {/* Date/Time & Location Block */}
          <div className="space-y-4 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[4px_4px_0px_#111111]">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] text-[#111111]">
                  <Calendar className="h-4 w-4" strokeWidth={2.25} />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-[#111111]">{formattedDate}</p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-[#3F3B37]">
                    {formattedStartTime}
                    {formattedEndTime ? ` – ${formattedEndTime}` : ''}
                  </p>
                  {plan.registration_deadline && (
                    <p className="mt-1 font-mono text-[11px] font-bold text-[#D9452B]">
                      Closes{' '}
                      {new Date(plan.registration_deadline).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#153E35] text-[#FAF7EE]">
                  <MapPin className="h-4 w-4" strokeWidth={2.25} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-[#111111]">{plan.location_name}</p>
                  <p className="mt-0.5 text-xs font-medium text-[#3F3B37]">
                    {[plan.area, plan.city].filter(Boolean).join(', ')}
                  </p>
                  {sanitizeHttpUrl(plan.map_url) && (
                    <a
                      href={sanitizeHttpUrl(plan.map_url)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#D9452B] hover:underline"
                    >
                      Open in Maps
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            {plan.venue_lat != null && plan.venue_lng != null && (
              <div className="overflow-hidden rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE]">
                <iframe
                  title={`${plan.location_name} map`}
                  src={buildGoogleMapsEmbedUrl(plan.venue_lat, plan.venue_lng)}
                  loading="lazy"
                  className="h-48 w-full border-0"
                />
              </div>
            )}
          </div>

          {/* Explicit #FFE58F Age Criteria & Risk Waiver Callout Box */}
          {(ageCriteriaLabel || plan.requires_risk_waiver) && (
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFE58F] p-4 shadow-[4px_4px_0px_#111111]">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#D9452B]" strokeWidth={2.25} />
                <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#111111]">
                  Entry Criteria &amp; Safety Notice
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold text-[#111111]">
                {ageCriteriaLabel && (
                  <span className="rounded-[4px] border border-[#111111] bg-[#FFFFFF] px-2.5 py-1 font-mono">
                    Age Gate: {ageCriteriaLabel}
                  </span>
                )}
                {plan.requires_risk_waiver && (
                  <span className="rounded-[4px] border border-[#111111] bg-[#FFFFFF] px-2.5 py-1 font-mono">
                    Activity Risk Waiver Required
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Description */}
          <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[4px_4px_0px_#111111]">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#3F3B37]">
              About this plan
            </h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#111111]">
              {plan.description || 'No additional notes provided by the host.'}
            </p>
          </div>

          {/* Transparent Ticket Breakdown */}
          <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[4px_4px_0px_#111111]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#3F3B37]">
                Ticket &amp; Capacity Breakdown
              </h2>
              <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#111111]">
                <Users className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                {spotsLeft} of {plan.capacity} guest seats left
              </span>
            </div>

            {!plan.is_paid ? (
              <div className="mt-4 flex items-center justify-between rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4">
                <span className="text-sm font-bold text-[#111111]">Free to attend</span>
                <span className="rounded-[4px] border border-[#111111] bg-[#153E35] px-2.5 py-0.5 font-mono text-sm font-extrabold text-[#FAF7EE]">
                  ₹0
                </span>
              </div>
            ) : (
              <div className="mt-4 space-y-2 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4 font-mono text-xs">
                <div className="flex justify-between text-[#3F3B37]">
                  <span>Host Ticket Price</span>
                  <span className="font-bold text-[#111111]">
                    ₹{plan.base_price_inr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-[#3F3B37]">
                  <span>Convenience Fee (incl. all taxes)</span>
                  <span className="font-bold text-[#111111]">
                    ₹{plan.platform_fee_inr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between border-t-2 border-[#111111] pt-2 text-sm font-extrabold text-[#111111]">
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
              className="flex items-start gap-2.5 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-4 text-xs font-bold text-[#111111] shadow-[3px_3px_0px_#111111]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
              <span>{actionError}</span>
            </div>
          )}

          {actionNotice && (
            <div className="rounded-[6px] border-2 border-[#111111] bg-[#153E35] p-4 text-xs font-bold text-[#FAF7EE] shadow-[3px_3px_0px_#111111]">
              {actionNotice}
            </div>
          )}

          {/* Dynamic Action Box (for non-host visitors/guests) */}
          {!isHost && (
            <div
              id="plan-status-section"
              className={`rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[5px_5px_0px_#111111] ${
                highlightedSection === 'status' ? 'brutal-target-highlight' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#111111] pb-4">
                <h2 className="text-2xl font-extrabold tracking-tight text-[#111111]">
                  Participation
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1 font-mono text-xs font-bold text-[#153E35]">
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2.25} />
                  {plan.is_paid
                    ? 'Instant booking on payment'
                    : plan.requires_approval
                      ? 'Host approval required'
                      : 'Instant Book'}
                </span>
              </div>

              {isClosed && effectiveStatus !== 'confirmed' ? (
                <div className="mt-4 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-4 text-xs font-bold text-[#111111]">
                  Registrations Closed — Event Date Passed
                </div>
              ) : !user && isConfigured ? (
                <div className="mt-4 flex flex-col items-start justify-between gap-4 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4 sm:flex-row sm:items-center">
                  <p className="text-sm font-medium text-[#3F3B37]">
                    Sign in to request a seat or RSVP for this plan.
                  </p>
                  <Link
                    to="/auth"
                    className="brutal-btn shrink-0 rounded-[6px] bg-[#D9452B] px-5 py-2.5 text-sm font-bold text-[#FFFFFF]"
                  >
                    Sign in to Join
                  </Link>
                </div>
              ) : effectiveStatus === 'requested' ? (
                <PendingApprovalCard
                  onCancel={handleWithdrawOrLeave}
                  cancelling={actionBusy === 'leave'}
                />
              ) : effectiveStatus === 'approved_pending_payment' ? (
                <div className="mt-4 space-y-3 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-4 shadow-[3px_3px_0px_#111111]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-[#111111]">
                      <CreditCard className="h-4 w-4 text-[#D9452B]" strokeWidth={2.25} />
                      Approved! Complete payment to lock your seat
                    </div>
                    {holdCountdown && (
                      <span className="inline-flex items-center gap-1 rounded-[4px] border-2 border-[#111111] bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#D9452B]">
                        <Clock className="h-3.5 w-3.5" strokeWidth={2.25} />
                        {holdCountdown} left
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium leading-relaxed text-[#111111]">
                    15:00 paid seat hold active — complete payment before the timer hits zero or the
                    spot releases back to open capacity.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCheckoutOpen(true)}
                    className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#D9452B] px-5 py-2.5 text-sm font-bold text-[#FFFFFF]"
                  >
                    Complete Payment · ₹{totalPrice.toLocaleString('en-IN')}
                  </button>
                </div>
              ) : effectiveStatus === 'confirmed' ? (
                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border-2 border-[#111111] bg-[#153E35] p-4 text-[#FAF7EE] shadow-[3px_3px_0px_#111111]">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-5 w-5 text-[#FFE58F]" strokeWidth={2.25} />
                      <div>
                        <p className="text-sm font-extrabold">
                          {plan.status === 'completed'
                            ? 'Activity Completed'
                            : 'Confirmed Ticket Pass'}
                        </p>
                        <p className="font-mono text-xs text-[#FAF7EE]/85">
                          {plan.status === 'completed'
                            ? 'Share peer recognition tags with your host and fellow attendees.'
                            : `Your seat is locked for ${formattedDate}.`}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setTicketOpen(true)}
                        className="brutal-btn inline-flex shrink-0 items-center gap-1.5 rounded-[6px] bg-[#FFE58F] px-4 py-2 text-xs font-bold text-[#111111]"
                      >
                        <Ticket className="h-3.5 w-3.5" strokeWidth={2.25} />
                        View QR Pass
                      </button>

                      {plan.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => setFeedbackOpen(true)}
                          className="brutal-btn inline-flex shrink-0 items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111]"
                        >
                          <Award className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                          Leave Feedback
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : effectiveStatus === 'declined' ? (
                <div className="mt-4 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4 text-xs font-semibold text-[#3F3B37]">
                  Your join request for this plan was declined by the host.
                </div>
              ) : isAtCapacity ? (
                <div className="mt-4 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4 text-xs font-semibold text-[#3F3B37]">
                  This plan has reached full capacity.
                </div>
              ) : plan.status !== 'open' ? (
                <div className="mt-4 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-4 text-xs font-semibold text-[#3F3B37]">
                  This plan is currently <span className="font-mono uppercase">{plan.status}</span>{' '}
                  and is not accepting new requests.
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  {plan.requires_risk_waiver && (
                    <label className="flex cursor-pointer items-start gap-3 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3.5 text-xs font-medium text-[#111111]">
                      <input
                        type="checkbox"
                        checked={waiverAccepted}
                        onChange={(e) => setWaiverAccepted(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[#153E35]"
                      />
                      <span>
                        <strong className="inline-flex items-center gap-1 text-[#111111]">
                          <ShieldAlert className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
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
                    className="brutal-btn inline-flex items-center gap-2 rounded-[6px] bg-[#D9452B] px-6 py-3 text-sm font-bold text-[#FFFFFF] disabled:opacity-60"
                  >
                    {actionBusy === 'join' && <Loader2 className="h-4 w-4 animate-spin" />}
                    {plan.requires_approval
                      ? 'Request to Join'
                      : plan.is_paid
                        ? 'Instant Book & Pay'
                        : 'Instant Book'}
                  </button>
                </div>
              )}

              {!isConfigured && (
                <div className="mt-5 border-t-2 border-[#111111] pt-4">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F3B37]">
                    Local Preview State Controls
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {plan.is_paid && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewHoldUntilMs(Date.now() + 15 * 60 * 1000);
                          setPreviewGuestStatus('approved_pending_payment');
                        }}
                        className="rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-3 py-1 text-xs font-bold text-[#111111]"
                      >
                        Preview: Approved Pending Payment
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPreviewGuestStatus('confirmed')}
                      className="rounded-[4px] border-2 border-[#111111] bg-[#FAF7EE] px-3 py-1 text-xs font-bold text-[#111111]"
                    >
                      Preview: Confirmed Seat
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewAsHost((prev) => !prev)}
                      className="rounded-[4px] border-2 border-[#111111] bg-[#FAF7EE] px-3 py-1 text-xs font-bold text-[#111111]"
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
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[5px_5px_0px_#111111]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#111111] pb-4">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#D9452B]">
                    Host Controls
                  </p>
                  <h2 className="text-2xl font-extrabold tracking-tight text-[#111111]">
                    Manage Requests &amp; Capacity
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditPlanOpen(true)}
                    className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#111111]"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Edit Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => setTicketOpen(true)}
                    className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFE58F] px-3.5 py-1.5 text-xs font-bold text-[#111111]"
                  >
                    <Ticket className="h-3.5 w-3.5" strokeWidth={2.25} />
                    View QR Pass
                  </button>
                  {plan.status === 'draft' && (
                    <button
                      type="button"
                      disabled={actionBusy === 'status-open'}
                      onClick={() => handleHostStatusChange('open')}
                      className="brutal-btn rounded-[6px] bg-[#153E35] px-4 py-1.5 text-xs font-bold text-[#FAF7EE]"
                    >
                      Publish Draft
                    </button>
                  )}
                  {(plan.status === 'open' ||
                    plan.status === 'full' ||
                    plan.status === 'in_progress' ||
                    effectivePlanStatus === 'closed') && (
                    <>
                      <button
                        type="button"
                        disabled={actionBusy === 'status-completed'}
                        onClick={() => handleHostStatusChange('completed')}
                        className="brutal-btn rounded-[6px] bg-[#153E35] px-4 py-1.5 text-xs font-bold text-[#FAF7EE] disabled:opacity-50"
                      >
                        {actionBusy === 'status-completed' ? 'Completing…' : 'Mark Completed'}
                      </button>
                      {effectivePlanStatus !== 'closed' && (
                        <button
                          type="button"
                          disabled={actionBusy === 'status-cancelled'}
                          onClick={() => handleHostStatusChange('cancelled')}
                          className="brutal-btn rounded-[6px] bg-[#FFFFFF] px-4 py-1.5 text-xs font-bold text-[#D9452B]"
                        >
                          Cancel Plan
                        </button>
                      )}
                    </>
                  )}
                  {plan.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => setFeedbackOpen(true)}
                      className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#153E35] px-4 py-1.5 text-xs font-bold text-[#FAF7EE]"
                    >
                      <Award className="h-3.5 w-3.5" strokeWidth={2.25} />
                      Leave Feedback
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-5 space-y-6">
                {/* Pending Join Requests */}
                <div>
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#3F3B37]">
                    Pending Join Requests ({pendingRequests.length})
                  </h3>
                  {pendingRequests.length === 0 ? (
                    <p className="mt-2 text-xs font-medium text-[#3F3B37]">
                      No pending requests right now.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {pendingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] p-3.5"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedProfile({ profile: req.profile, participantId: req.id })
                            }
                            className="flex items-center gap-3 text-left transition-opacity hover:opacity-80"
                          >
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] font-mono text-xs font-bold text-[#111111]">
                              {req.profile.avatar_url ? (
                                <img
                                  src={req.profile.avatar_url}
                                  alt={req.profile.full_name || 'Member'}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                getInitials(req.profile.full_name)
                              )}
                            </span>
                            <div>
                              <p className="text-sm font-extrabold text-[#111111] underline-offset-2 hover:underline">
                                {req.profile.full_name || 'Member'}
                              </p>
                              <p className="font-mono text-[11px] font-semibold text-[#3F3B37]">
                                {req.profile.hosted_count} hosted · {req.profile.attended_count}{' '}
                                attended
                              </p>
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedProfile({ profile: req.profile, participantId: req.id })
                              }
                              className="brutal-btn rounded-[6px] bg-[#FFE58F] px-3 py-1.5 text-xs font-bold text-[#111111]"
                            >
                              View Profile
                            </button>
                            <button
                              type="button"
                              disabled={actionBusy === req.id}
                              onClick={() => handleHostDecision(req.id, 'declined')}
                              className="brutal-btn inline-flex items-center gap-1 rounded-[6px] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#111111]"
                            >
                              <X className="h-3.5 w-3.5" strokeWidth={2.25} />
                              Decline
                            </button>
                            <button
                              type="button"
                              disabled={actionBusy === req.id || isAtCapacity}
                              onClick={() => handleHostDecision(req.id, 'approved')}
                              className="brutal-btn inline-flex items-center gap-1 rounded-[6px] bg-[#153E35] px-3.5 py-1.5 text-xs font-bold text-[#FAF7EE] disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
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
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#3F3B37]">
                    Approved Awaiting Payment ({awaitingPaymentGuests.length})
                  </h3>
                  {awaitingPaymentGuests.length === 0 ? (
                    <p className="mt-2 text-xs font-medium text-[#3F3B37]">
                      No guests awaiting payment verification.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {awaitingPaymentGuests.map((guest) => (
                        <div
                          key={guest.id}
                          className="flex items-center justify-between rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-bold text-[#111111]">
                            {guest.profile.full_name || 'Member'}
                          </span>
                          <span className="font-mono font-bold text-[#D9452B]">
                            Awaiting payment
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Confirmed Guests */}
                <div>
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#3F3B37]">
                    Confirmed Guests ({confirmedGuests.length})
                  </h3>
                  {confirmedGuests.length === 0 ? (
                    <p className="mt-2 text-xs font-medium text-[#3F3B37]">
                      No confirmed guests yet.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {confirmedGuests.map((guest) => (
                        <div
                          key={guest.id}
                          className="flex items-center justify-between rounded-[6px] border-2 border-[#111111] bg-[#FAF7EE] px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-bold text-[#111111]">
                            {guest.profile.full_name || 'Member'}
                          </span>
                          <span className="rounded-[3px] border border-[#111111] bg-[#153E35] px-2 py-0.5 font-mono text-[10px] font-bold text-[#FAF7EE]">
                            CONFIRMED
                          </span>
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
      <div
        id="plan-discussion-section"
        className={
          highlightedSection === 'discussion'
            ? 'rounded-[8px] border-2 border-[#111111] brutal-target-highlight'
            : undefined
        }
      >
        <PlanDiscussion
          planId={plan.id}
          hostId={plan.host_id}
          hostName={plan.host.full_name || 'PlanMate Host'}
          currentUserId={user?.id ?? (!isConfigured ? 'preview-user' : null)}
          currentUserName={profile?.full_name || user?.email?.split('@')[0] || 'Preview Member'}
          isUnlocked={isDiscussionUnlocked}
          isHost={isHost}
        />
      </div>

      <RegistrationStatusOverlay
        open={registrationOverlay.open}
        variant={registrationOverlay.variant}
        planTitle={registrationOverlay.planTitle || plan.title}
        onClose={() => setRegistrationOverlay((prev) => ({ ...prev, open: false }))}
        onPrimaryAction={
          registrationOverlay.variant === 'confirmed'
            ? () => {
                setRegistrationOverlay((prev) => ({ ...prev, open: false }));
                setTicketOpen(true);
              }
            : undefined
        }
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
          await loadDetail({ silent: true });
        }}
        onPaymentConfirmed={async () => {
          try {
            sessionStorage.setItem(`pm_celebrated_${plan.id}`, '1');
          } catch {
            // ignore
          }
          setRegistrationOverlay({ open: true, variant: 'confirmed', planTitle: plan.title });
          await loadDetail({ silent: true });
        }}
        onSimulatePreviewPayment={async (outcome) => {
          if (outcome === 'success') {
            confirmPreviewParticipantSeat(
              plan.id,
              'preview-user',
              profile?.full_name || 'Preview Member'
            );
            recordPreviewPayout({
              planId: plan.id,
              planTitle: plan.title,
              hostId: plan.host_id,
              attendeeId: 'preview-user',
              attendeeName: profile?.full_name || 'Preview Member',
              basePriceInr: plan.base_price_inr,
              convenienceFeeInr: plan.platform_fee_inr,
            });
            setPreviewGuestStatus('confirmed');
            setRegistrationOverlay({ open: true, variant: 'confirmed', planTitle: plan.title });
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
        onBlockedOrReported={() => {
          void refreshBlockedUsers();
        }}
      />

      <EditPlanModal
        isOpen={editPlanOpen}
        onClose={() => setEditPlanOpen(false)}
        plan={plan}
        confirmedCount={confirmedGuests.length}
        onUpdated={async (msg) => {
          setActionNotice(msg);
          await loadDetail({ silent: true });
        }}
      />

      <UserProfileModal
        profile={selectedProfile?.profile ?? null}
        userId={selectedProfile?.profile.id ?? null}
        onClose={() => setSelectedProfile(null)}
        onBlocked={() => {
          setSelectedProfile(null);
          setActionNotice('Host blocked. You can unblock anytime from Blocked Accounts.');
        }}
        pendingDecision={
          selectedProfile?.participantId
            ? {
                planTitle: plan.title,
                participantId: selectedProfile.participantId,
                deciding: actionBusy === selectedProfile.participantId,
                onApprove: () => handleHostDecision(selectedProfile.participantId!, 'approved'),
                onDecline: () => handleHostDecision(selectedProfile.participantId!, 'declined'),
              }
            : null
        }
      />

      {/* Sticky Mobile Bottom Action Bar */}
      {!isHost && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t-2 border-[#111111] bg-[#FAF7EE] px-4 py-2.5 md:hidden">
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-extrabold text-[#111111]">
                {plan.is_paid ? `₹${totalPrice.toLocaleString('en-IN')}` : 'FREE'}
              </p>
              <p className="truncate font-mono text-[10px] font-bold text-[#3F3B37]">
                {isClosed
                  ? 'Registrations Closed'
                  : isAtCapacity
                    ? 'Plan Full'
                    : `${spotsLeft} spots left`}
              </p>
            </div>

            {isClosed && effectiveStatus !== 'confirmed' ? (
              <span className="inline-flex min-h-[44px] shrink-0 items-center rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] px-3.5 font-mono text-xs font-bold text-[#111111]">
                Closed
              </span>
            ) : !user && isConfigured ? (
              <Link
                to="/auth"
                className="brutal-btn inline-flex min-h-[44px] shrink-0 items-center rounded-[6px] bg-[#D9452B] px-4 text-xs font-bold text-[#FFFFFF]"
              >
                Sign in to Join
              </Link>
            ) : effectiveStatus === 'requested' ? (
              <a
                href="#plan-status-section"
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] px-3.5 font-mono text-xs font-extrabold text-[#111111]"
              >
                Pending Approval
              </a>
            ) : effectiveStatus === 'approved_pending_payment' ? (
              <button
                type="button"
                onClick={() => setCheckoutOpen(true)}
                className="brutal-btn inline-flex min-h-[44px] shrink-0 items-center rounded-[6px] bg-[#D9452B] px-4 text-xs font-bold text-[#FFFFFF]"
              >
                Pay ₹{totalPrice.toLocaleString('en-IN')}
              </button>
            ) : effectiveStatus === 'confirmed' ? (
              <button
                type="button"
                onClick={() => setTicketOpen(true)}
                className="brutal-btn inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[6px] bg-[#FFE58F] px-4 text-xs font-bold text-[#111111]"
              >
                <Ticket className="h-3.5 w-3.5" strokeWidth={2.25} />
                View QR Pass
              </button>
            ) : isAtCapacity || plan.status !== 'open' ? (
              <span className="inline-flex min-h-[44px] shrink-0 items-center rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] px-3.5 font-mono text-xs font-bold text-[#3F3B37]">
                {isAtCapacity ? 'Full Capacity' : plan.status}
              </span>
            ) : (
              <button
                type="button"
                disabled={actionBusy === 'join'}
                onClick={handleJoinRequest}
                className="brutal-btn inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[6px] bg-[#D9452B] px-4 text-xs font-bold text-[#FFFFFF] disabled:opacity-60"
              >
                {actionBusy === 'join' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {plan.requires_approval
                  ? 'Request to Join'
                  : plan.is_paid
                    ? 'Instant Book & Pay'
                    : 'Instant Book'}
              </button>
            )}
          </div>
        </div>
      )}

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
