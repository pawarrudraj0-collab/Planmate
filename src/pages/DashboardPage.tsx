import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Briefcase,
  Calendar,
  Check,
  Clock,
  Inbox,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Ticket,
  X,
} from 'lucide-react';
import { EditProfileModal } from '../components/EditProfileModal';
import { FeedbackModal } from '../components/FeedbackModal';
import { TicketModal } from '../components/TicketModal';
import { useAuth } from '../context/AuthContext';
import { fetchEarnedRecognitionTags } from '../services/feedbackService';
import {
  decideJoinRequest,
  fetchDashboardData,
  fetchPlanById,
  type DashboardData,
  type ParticipantWithProfile,
  type PlanWithMeta,
} from '../services/plansService';
import { APPROVED_CATEGORY_LIST } from '../types/planmate';

type DashboardTab = 'upcoming' | 'requested' | 'inbox' | 'completed';

function computeAge(dob?: string | null): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age >= 13 && age <= 110 ? age : null;
}

export function DashboardPage() {
  const { user, profile, isConfigured } = useAuth();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState<DashboardTab>('upcoming');
  const [highlightedPlanId, setHighlightedPlanId] = useState<string | null>(null);
  const [data, setData] = useState<DashboardData>({
    upcomingAndActive: [],
    hostPendingRequests: [],
    completedPlans: [],
  });
  const [earnedTags, setEarnedTags] = useState<Array<{ tag: string; count: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [decisionBusy, setDecisionBusy] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [feedbackPlan, setFeedbackPlan] = useState<{
    id: string;
    title: string;
    participants: ParticipantWithProfile[];
  } | null>(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [ticketView, setTicketView] = useState<{
    plan: PlanWithMeta;
    ticketCode: string;
  } | null>(null);

  const effectiveUserId = user?.id ?? (!isConfigured ? 'preview-user' : null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const [dash, tags] = await Promise.all([
      fetchDashboardData(user?.id ?? null),
      effectiveUserId ? fetchEarnedRecognitionTags(effectiveUserId) : Promise.resolve([]),
    ]);
    setData(dash);
    setEarnedTags(tags);
    setLoading(false);
  }, [user?.id, effectiveUserId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const tabParam = searchParams.get('tab');
  const focusPlanId = searchParams.get('plan');
  const focusParam = searchParams.get('focus');
  const notifParam = searchParams.get('notif');

  useEffect(() => {
    if (!tabParam) return;
    if (tabParam === 'inbox' || tabParam === 'requested' || tabParam === 'upcoming' || tabParam === 'completed') {
      setTab(tabParam);
    } else if (tabParam === 'hosting' || tabParam === 'attending') {
      setTab('upcoming');
    }
  }, [tabParam, notifParam]);

  useEffect(() => {
    if (loading || tab !== 'inbox' || focusParam !== 'request' || !focusPlanId) {
      return;
    }

    const scrollTimer = window.setTimeout(() => {
      const targetEl =
        document.getElementById(`inbox-plan-${focusPlanId}`) ??
        document.querySelector<HTMLElement>(`[data-plan-id="${focusPlanId}"]`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setHighlightedPlanId(focusPlanId);
    }, 80);

    const clearTimer = window.setTimeout(() => {
      setHighlightedPlanId((prev) => (prev === focusPlanId ? null : prev));
    }, 2280);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [loading, tab, focusParam, focusPlanId, notifParam, data.hostPendingRequests.length]);

  const handleDecision = async (participantId: string, decision: 'approved' | 'declined') => {
    setActionError(null);
    setActionMessage(null);
    setDecisionBusy(participantId);

    try {
      if (!isConfigured) {
        setData((prev) => ({
          ...prev,
          hostPendingRequests: prev.hostPendingRequests.filter(
            (r) => r.participantId !== participantId
          ),
        }));
        setActionMessage(
          `Preview request ${decision === 'approved' ? 'approved' : 'declined'}.`
        );
        return;
      }

      const res = await decideJoinRequest(participantId, decision);
      if (res.error) {
        setActionError(res.error);
        return;
      }
      setActionMessage(`Join request ${decision}.`);
      await loadDashboard();
    } finally {
      setDecisionBusy(null);
    }
  };

  const openFeedbackForPlan = async (planId: string, planTitle: string) => {
    const detail = await fetchPlanById(planId, effectiveUserId);
    const participants: ParticipantWithProfile[] = detail?.participants ?? [
      {
        id: 'pp-fb-host',
        plan_id: planId,
        user_id: 'preview-host-4',
        role: 'host',
        status: 'confirmed',
        waiver_accepted_at: null,
        created_at: new Date().toISOString(),
        profile: {
          id: 'preview-host-4',
          full_name: 'Meera Nair',
          username: 'meera_n',
          avatar_url: null,
          city: 'Mumbai',
          area: 'Vasai-Virar',
          hosted_count: 14,
          attended_count: 19,
        },
      },
    ];
    setFeedbackPlan({ id: planId, title: planTitle, participants });
  };

  const displayName =
    profile?.full_name?.trim() ||
    (user?.email ? user.email.split('@')[0] : null) ||
    'Preview Member';
  const displayArea =
    [profile?.area, profile?.city].filter(Boolean).join(', ') || 'Powai, Mumbai';
  const interests =
    profile?.interests && profile.interests.length > 0
      ? profile.interests
      : [APPROVED_CATEGORY_LIST[0], APPROVED_CATEGORY_LIST[1]];
  const hostedCount = profile?.hosted_count ?? 1;
  const attendedCount = profile?.attended_count ?? 3;
  const age = computeAge(profile?.date_of_birth);

  const jumpToInbox = () => {
    setTab('inbox');
    const el = document.getElementById('host-inbox-panel');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const requestedPlans = data.upcomingAndActive.filter(
    (item) => item.userRole === 'guest' && item.userStatus === 'requested'
  );
  const activeUpcomingPlans = data.upcomingAndActive.filter(
    (item) => !(item.userRole === 'guest' && item.userStatus === 'requested')
  );

  return (
    <section className="mx-auto max-w-[1240px] px-4 py-10 sm:px-8 md:py-14">
      {/* Dayzi "Requests First" High-Visibility Top Alert Strip */}
      {!loading && data.hostPendingRequests.length > 0 && (
        <button
          type="button"
          onClick={jumpToInbox}
          className="mb-6 flex w-full items-center justify-between gap-4 rounded-[8px] border-2 border-[#111111] bg-[#FFE58F] px-5 py-3.5 text-left shadow-[4px_4px_0px_#111111] transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border-2 border-[#111111] bg-[#D9452B] text-[#FFFFFF]">
              <Inbox className="h-4 w-4" strokeWidth={2.25} />
            </span>
            <span className="text-sm font-extrabold text-[#111111] sm:text-base">
              You have {data.hostPendingRequests.length} Join{' '}
              {data.hostPendingRequests.length === 1 ? 'Request' : 'Requests'} →
            </span>
          </div>
          <span className="hidden rounded-[4px] border border-[#111111] bg-[#FFFFFF] px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#111111] sm:inline-block">
            Review Inbox
          </span>
        </button>
      )}

      {/* Dayzi #profile 06 Inspired Profile Summary Header */}
      <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-6 shadow-[6px_6px_0px_#111111] sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-start">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#D9452B]">
              MEMBER &amp; HOST DASHBOARD
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-[clamp(1.9rem,4vw,2.75rem)] font-extrabold leading-tight tracking-[-0.03em] text-[#111111]">
                {displayName}
                {age != null ? `, ${age}` : ''}
              </h1>
              {profile?.username && (
                <span className="rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2 py-0.5 font-mono text-xs font-bold text-[#3F3B37]">
                  @{profile.username}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs font-bold text-[#3F3B37]">
              <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1">
                <MapPin className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                {displayArea}
              </span>
              {profile?.occupation_or_college && (
                <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1">
                  <Briefcase className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
                  {profile.occupation_or_college}
                </span>
              )}
            </div>

            {profile?.bio && (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#3F3B37]">
                {profile.bio}
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {interests.map((interest) => (
                <span
                  key={interest}
                  className="rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-3 py-1 font-mono text-xs font-bold text-[#111111]"
                >
                  {interest}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-start gap-4 md:items-end">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] px-3.5 py-2 font-mono text-xs font-extrabold text-[#111111] shadow-[3px_3px_0px_#111111]">
                {hostedCount} Hosted • {attendedCount} Attended
              </span>
              {earnedTags.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-[6px] border-2 border-[#111111] bg-[#153E35] px-3 py-2 font-mono text-xs font-bold text-[#FAF7EE]">
                  <Award className="h-3.5 w-3.5 text-[#FFE58F]" strokeWidth={2.25} />
                  {earnedTags.map((t) => `${t.tag} (${t.count})`).join(', ')}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setEditProfileOpen(true)}
                className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111]"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={2.25} />
                Edit Profile
              </button>
              <Link
                to="/plans/new"
                className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#D9452B] px-5 py-2 text-xs font-bold text-[#FFFFFF]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                Host a new plan
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div
        id="host-inbox-panel"
        role="tablist"
        aria-label="Dashboard sections"
        className="mt-8 flex flex-wrap gap-2.5 border-b-2 border-[#111111] pb-4"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upcoming'}
          onClick={() => setTab('upcoming')}
          className={`rounded-[6px] border-2 border-[#111111] px-4 py-2 text-xs font-bold transition-all ${
            tab === 'upcoming'
              ? 'bg-[#153E35] text-[#FAF7EE] shadow-[3px_3px_0px_#111111]'
              : 'bg-[#FFFFFF] text-[#111111] hover:bg-[#FFE58F]'
          }`}
        >
          Upcoming &amp; Active Plans ({activeUpcomingPlans.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'requested'}
          onClick={() => setTab('requested')}
          className={`inline-flex items-center gap-1.5 rounded-[6px] border-2 border-[#111111] px-4 py-2 text-xs font-bold transition-all ${
            tab === 'requested'
              ? 'bg-[#153E35] text-[#FAF7EE] shadow-[3px_3px_0px_#111111]'
              : 'bg-[#FFFFFF] text-[#111111] hover:bg-[#FFE58F]'
          }`}
        >
          <Clock className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
          Requested ({requestedPlans.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'inbox'}
          onClick={() => setTab('inbox')}
          className={`inline-flex items-center gap-1.5 rounded-[6px] border-2 border-[#111111] px-4 py-2 text-xs font-bold transition-all ${
            tab === 'inbox'
              ? 'bg-[#153E35] text-[#FAF7EE] shadow-[3px_3px_0px_#111111]'
              : 'bg-[#FFFFFF] text-[#111111] hover:bg-[#FFE58F]'
          }`}
        >
          <Inbox className="h-3.5 w-3.5" strokeWidth={2.25} />
          Host Inbox ({data.hostPendingRequests.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'completed'}
          onClick={() => setTab('completed')}
          className={`rounded-[6px] border-2 border-[#111111] px-4 py-2 text-xs font-bold transition-all ${
            tab === 'completed'
              ? 'bg-[#153E35] text-[#FAF7EE] shadow-[3px_3px_0px_#111111]'
              : 'bg-[#FFFFFF] text-[#111111] hover:bg-[#FFE58F]'
          }`}
        >
          Past &amp; Closed ({data.completedPlans.length})
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2 rounded-[6px] border-2 border-[#111111] bg-[#FFE58F] p-3.5 text-xs font-bold text-[#111111] shadow-[3px_3px_0px_#111111]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9452B]" strokeWidth={2.25} />
          <span>{actionError}</span>
        </div>
      )}

      {actionMessage && (
        <div className="mt-5 rounded-[6px] border-2 border-[#111111] bg-[#153E35] p-3.5 text-xs font-bold text-[#FAF7EE] shadow-[3px_3px_0px_#111111]">
          {actionMessage}
        </div>
      )}

      {/* Tab Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm font-bold text-[#111111]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#D9452B]" />
          Loading your dashboard...
        </div>
      ) : tab === 'upcoming' ? (
        <div className="mt-6 space-y-3.5">
          {activeUpcomingPlans.length === 0 ? (
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-10 text-center shadow-[4px_4px_0px_#111111]">
              <p className="text-2xl font-extrabold text-[#111111]">No upcoming plans yet</p>
              <p className="mt-1 text-sm font-medium text-[#3F3B37]">
                Explore local activities or host your own session.
              </p>
              <Link
                to="/discover"
                className="brutal-btn mt-5 inline-flex rounded-[6px] bg-[#D9452B] px-5 py-2.5 text-xs font-bold text-[#FFFFFF]"
              >
                Explore Discover
              </Link>
            </div>
          ) : (
            activeUpcomingPlans.map(({ plan, userRole, userStatus, ticketCode }) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between gap-4 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[4px_4px_0px_#111111] sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-[4px] border border-[#111111] bg-[#111111] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#FAF7EE]">
                      {plan.category}
                    </span>
                    <span
                      className={`rounded-[4px] border border-[#111111] px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase ${
                        userRole === 'host'
                          ? 'bg-[#FFE58F] text-[#111111]'
                          : userStatus === 'confirmed'
                            ? 'bg-[#153E35] text-[#FAF7EE]'
                            : 'bg-[#FAF7EE] text-[#111111]'
                      }`}
                    >
                      {userRole} · {userStatus.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <h2 className="mt-2.5 text-xl font-extrabold text-[#111111] sm:text-2xl">
                    {plan.title}
                  </h2>
                  <p className="mt-1 flex flex-wrap items-center gap-3 font-mono text-xs font-semibold text-[#3F3B37]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                      {new Date(plan.starts_at).toLocaleDateString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                    <span>{plan.location_name}</span>
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                  {userStatus === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() =>
                        setTicketView({
                          plan,
                          ticketCode: ticketCode || `PM-${plan.id.slice(0, 6).toUpperCase()}`,
                        })
                      }
                      className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFE58F] px-4 py-2 text-xs font-bold text-[#111111]"
                    >
                      <Ticket className="h-3.5 w-3.5" strokeWidth={2.25} />
                      View QR Pass
                    </button>
                  )}
                  <Link
                    to={`/plans/${plan.id}`}
                    className="brutal-btn inline-flex shrink-0 items-center gap-1.5 rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111]"
                  >
                    Open Plan
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} />
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'requested' ? (
        <div className="mt-6 space-y-3.5">
          {requestedPlans.length === 0 ? (
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-10 text-center shadow-[4px_4px_0px_#111111]">
              <p className="text-2xl font-extrabold text-[#111111]">No pending requests</p>
              <p className="mt-1 text-sm font-medium text-[#3F3B37]">
                Plans where you are awaiting host approval will appear here.
              </p>
            </div>
          ) : (
            requestedPlans.map(({ plan }) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between gap-4 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[4px_4px_0px_#111111] sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-[4px] border border-[#111111] bg-[#111111] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#FAF7EE]">
                      {plan.category}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase text-[#111111]">
                      <span className="relative inline-flex h-2.5 w-2.5 items-center justify-center">
                        <span className="brutal-pulse-ring absolute inset-0 rounded-full border border-[#D9452B]" />
                        <span className="h-1.5 w-1.5 rounded-full bg-[#D9452B]" />
                      </span>
                      Pending Host Approval
                    </span>
                  </div>
                  <h2 className="mt-2.5 text-xl font-extrabold text-[#111111] sm:text-2xl">
                    {plan.title}
                  </h2>
                  <p className="mt-1 flex flex-wrap items-center gap-3 font-mono text-xs font-semibold text-[#3F3B37]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                      {new Date(plan.starts_at).toLocaleDateString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                    <span>{plan.location_name}</span>
                  </p>
                  <div className="mt-2.5 inline-flex items-center gap-2 rounded-[4px] border border-[#111111] bg-[#FAF7EE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#111111]">
                    <span className="text-[#153E35]">Request Sent ✓</span>
                    <span aria-hidden="true">→</span>
                    <span>Host Reviewing</span>
                    <span aria-hidden="true" className="inline-flex items-center gap-0.5">
                      <span className="brutal-wait-dot brutal-wait-dot-1 inline-block h-1 w-1 rounded-full bg-[#D9452B]" />
                      <span className="brutal-wait-dot brutal-wait-dot-2 inline-block h-1 w-1 rounded-full bg-[#D9452B]" />
                      <span className="brutal-wait-dot brutal-wait-dot-3 inline-block h-1 w-1 rounded-full bg-[#D9452B]" />
                    </span>
                  </div>
                </div>

                <Link
                  to={`/plans/${plan.id}`}
                  className="brutal-btn inline-flex shrink-0 items-center gap-1.5 rounded-[6px] bg-[#FFE58F] px-4 py-2 text-xs font-bold text-[#111111]"
                >
                  View Status
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} />
                </Link>
              </div>
            ))
          )}
        </div>
      ) : tab === 'inbox' ? (
        <div className="mt-6 space-y-3.5">
          {data.hostPendingRequests.length === 0 ? (
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-10 text-center shadow-[4px_4px_0px_#111111]">
              <p className="text-2xl font-extrabold text-[#111111]">Host inbox is clear</p>
              <p className="mt-1 text-sm font-medium text-[#3F3B37]">
                Pending join requests across all your hosted plans will appear here.
              </p>
            </div>
          ) : (
            data.hostPendingRequests.map((req, index) => {
              const isFirstForPlan =
                data.hostPendingRequests.findIndex((r) => r.planId === req.planId) === index;
              const isHighlighted = highlightedPlanId === req.planId;
              return (
                <div
                  key={req.participantId}
                  id={isFirstForPlan ? `inbox-plan-${req.planId}` : undefined}
                  data-plan-id={req.planId}
                  className={`flex flex-col justify-between gap-4 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[4px_4px_0px_#111111] sm:flex-row sm:items-center ${
                    isHighlighted ? 'brutal-target-highlight' : ''
                  }`}
                >
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#D9452B]">
                    Request for {req.planTitle}
                  </p>
                  <h2 className="mt-1 text-xl font-extrabold text-[#111111] sm:text-2xl">
                    {req.guest.full_name || 'Member'}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-[#3F3B37]">
                    {req.guest.hosted_count} hosted · {req.guest.attended_count} attended
                    {req.guest.area ? ` · ${req.guest.area}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={decisionBusy === req.participantId}
                    onClick={() => handleDecision(req.participantId, 'declined')}
                    className="brutal-btn inline-flex items-center gap-1 rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111] disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={decisionBusy === req.participantId}
                    onClick={() => handleDecision(req.participantId, 'approved')}
                    className="brutal-btn inline-flex items-center gap-1 rounded-[6px] bg-[#153E35] px-4 py-2 text-xs font-bold text-[#FAF7EE] disabled:opacity-50"
                  >
                    {decisionBusy === req.participantId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    )}
                    Approve
                  </button>
                </div>
              </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-3.5">
          {data.completedPlans.length === 0 ? (
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-10 text-center shadow-[4px_4px_0px_#111111]">
              <p className="text-2xl font-extrabold text-[#111111]">No past or closed plans yet</p>
              <p className="mt-1 text-sm font-medium text-[#3F3B37]">
                Closed events and completed activities will appear here.
              </p>
            </div>
          ) : (
            data.completedPlans.map(({ plan, userRole, userStatus, ticketCode }) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between gap-4 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[4px_4px_0px_#111111] sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-[4px] border border-[#111111] bg-[#111111] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#FAF7EE]">
                      {plan.category}
                    </span>
                    <span
                      className={`rounded-[4px] border border-[#111111] px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase ${
                        plan.status === 'completed'
                          ? 'bg-[#FFE58F] text-[#111111]'
                          : 'bg-[#D9452B] text-[#FFFFFF]'
                      }`}
                    >
                      {plan.status === 'completed' ? 'Completed' : 'Closed · Past'} · {userRole}
                    </span>
                  </div>
                  <h2 className="mt-2.5 text-xl font-extrabold text-[#111111] sm:text-2xl">
                    {plan.title}
                  </h2>
                  <p className="mt-1 font-mono text-xs font-semibold text-[#3F3B37]">
                    {plan.location_name}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {userStatus === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() =>
                        setTicketView({
                          plan,
                          ticketCode: ticketCode || `PM-${plan.id.slice(0, 6).toUpperCase()}`,
                        })
                      }
                      className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FAF7EE] px-4 py-2 text-xs font-bold text-[#111111]"
                    >
                      <Ticket className="h-3.5 w-3.5 text-[#153E35]" strokeWidth={2.25} />
                      View QR Pass
                    </button>
                  )}
                  {plan.status === 'completed' ? (
                    <button
                      type="button"
                      onClick={() => openFeedbackForPlan(plan.id, plan.title)}
                      className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#153E35] px-4 py-2 text-xs font-bold text-[#FAF7EE]"
                    >
                      <Award className="h-3.5 w-3.5 text-[#FFE58F]" strokeWidth={2.25} />
                      Leave Feedback
                    </button>
                  ) : userRole === 'host' ? (
                    <Link
                      to={`/plans/${plan.id}`}
                      className="brutal-btn inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFE58F] px-4 py-2 text-xs font-bold text-[#111111]"
                    >
                      Mark Completed →
                    </Link>
                  ) : null}
                  <Link
                    to={`/plans/${plan.id}`}
                    className="brutal-btn rounded-[6px] bg-[#FFFFFF] px-4 py-2 text-xs font-bold text-[#111111]"
                  >
                    View
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {feedbackPlan && effectiveUserId && (
        <FeedbackModal
          isOpen={Boolean(feedbackPlan)}
          onClose={() => setFeedbackPlan(null)}
          planId={feedbackPlan.id}
          planTitle={feedbackPlan.title}
          currentUserId={effectiveUserId}
          participants={feedbackPlan.participants}
          onSubmitted={loadDashboard}
        />
      )}

      <EditProfileModal
        key={profile?.id ?? 'preview'}
        isOpen={editProfileOpen}
        onClose={() => setEditProfileOpen(false)}
        initialProfile={profile}
        fallbackName={displayName}
      />

      {ticketView && (
        <TicketModal
          isOpen={Boolean(ticketView)}
          onClose={() => setTicketView(null)}
          plan={ticketView.plan}
          attendeeName={displayName}
          attendeeUsername={profile?.username}
          ticketCode={ticketView.ticketCode}
        />
      )}
    </section>
  );
}
