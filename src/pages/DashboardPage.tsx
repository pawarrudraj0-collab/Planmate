import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Calendar,
  Check,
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

type DashboardTab = 'upcoming' | 'inbox' | 'completed';

export function DashboardPage() {
  const { user, profile, isConfigured } = useAuth();

  const [tab, setTab] = useState<DashboardTab>('upcoming');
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
          full_name: 'Rohan Deshmukh',
          username: 'rohan_treks',
          avatar_url: null,
          city: 'Mumbai',
          area: 'Vasai-Virar',
          hosted_count: 18,
          attended_count: 29,
        },
      },
    ];
    setFeedbackPlan({ id: planId, title: planTitle, participants });
  };

  if (isConfigured && !user) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <h1 className="font-serif text-3xl text-ink">Sign in to view your Dashboard</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Manage your hosted plans, pending join requests, and completed activity feedback.
          </p>
          <Link
            to="/auth"
            className="mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-ink"
          >
            Sign in
          </Link>
        </div>
      </section>
    );
  }

  const displayName =
    profile?.full_name?.trim() ||
    user?.email?.split('@')[0] ||
    'Preview Member';
  const displayArea = [profile?.area || 'Bandra', profile?.city || 'Mumbai']
    .filter(Boolean)
    .join(', ');
  const interests =
    profile?.interests && profile.interests.length > 0
      ? profile.interests
      : [APPROVED_CATEGORY_LIST[0], APPROVED_CATEGORY_LIST[1]];
  const hostedCount = profile?.hosted_count ?? 1;
  const attendedCount = profile?.attended_count ?? 3;

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14 lg:px-8">
      {/* Editorial Profile Summary Header */}
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-accent">
              Member & Host Dashboard
            </p>
            <h1 className="mt-1 font-serif text-4xl tracking-tight text-ink">
              {displayName}
            </h1>
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-ink-muted">
              <MapPin className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
              {displayArea}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {interests.map((interest) => (
                <span
                  key={interest}
                  className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink"
                >
                  {interest}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-start gap-4 md:items-end">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface/65 px-4 py-3 font-mono text-xs">
              <span className="font-semibold text-ink">{hostedCount} Hosted</span>
              <span className="text-ink-muted">•</span>
              <span className="font-semibold text-ink">{attendedCount} Attended</span>
              {earnedTags.length > 0 && (
                <>
                  <span className="text-ink-muted">•</span>
                  <span className="inline-flex items-center gap-1 text-primary">
                    <Award className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {earnedTags.map((t) => `${t.tag} (${t.count})`).join(', ')}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setEditProfileOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                Edit Profile
              </button>
              <Link
                to="/plans/new"
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Host a new plan
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Dashboard sections"
        className="mt-8 flex flex-wrap gap-2 border-b border-border pb-4"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upcoming'}
          onClick={() => setTab('upcoming')}
          className={`rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
            tab === 'upcoming'
              ? 'border-primary bg-primary text-primary-ink'
              : 'border-border bg-card text-ink hover:bg-surface'
          }`}
        >
          Upcoming & Active Plans ({data.upcomingAndActive.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'inbox'}
          onClick={() => setTab('inbox')}
          className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
            tab === 'inbox'
              ? 'border-primary bg-primary text-primary-ink'
              : 'border-border bg-card text-ink hover:bg-surface'
          }`}
        >
          <Inbox className="h-3.5 w-3.5" strokeWidth={1.75} />
          Host Inbox ({data.hostPendingRequests.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'completed'}
          onClick={() => setTab('completed')}
          className={`rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
            tab === 'completed'
              ? 'border-primary bg-primary text-primary-ink'
              : 'border-border bg-card text-ink hover:bg-surface'
          }`}
        >
          Past & Completed Plans ({data.completedPlans.length})
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2 rounded-xl border border-accent/40 bg-accent/10 p-3.5 text-xs text-ink"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <span>{actionError}</span>
        </div>
      )}

      {actionMessage && (
        <div className="mt-5 rounded-xl border border-primary/40 bg-primary/10 p-3.5 text-xs text-ink">
          {actionMessage}
        </div>
      )}

      {/* Tab Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-ink-muted">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
          Loading your dashboard...
        </div>
      ) : tab === 'upcoming' ? (
        <div className="mt-6 space-y-3">
          {data.upcomingAndActive.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center">
              <p className="font-serif text-2xl text-ink">No upcoming plans yet</p>
              <p className="mt-1 text-sm text-ink-muted">
                Explore local activities or host your own session.
              </p>
              <Link
                to="/discover"
                className="mt-4 inline-flex rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-ink"
              >
                Explore Discover
              </Link>
            </div>
          ) : (
            data.upcomingAndActive.map(({ plan, userRole, userStatus, ticketCode }) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink">
                      {plan.category}
                    </span>
                    <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-mono text-[11px] uppercase text-primary">
                      {userRole} · {userStatus.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <h2 className="mt-2 font-serif text-2xl text-ink">{plan.title}</h2>
                  <p className="mt-1 flex flex-wrap items-center gap-3 font-mono text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-accent" />
                      {new Date(plan.starts_at).toLocaleDateString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                    <span>{plan.location_name}</span>
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {userStatus === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() =>
                        setTicketView({
                          plan,
                          ticketCode: ticketCode || `PM-${plan.id.slice(0, 6).toUpperCase()}`,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90"
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      View Ticket
                    </button>
                  )}
                  <Link
                    to={`/plans/${plan.id}`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface"
                  >
                    Open Plan
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'inbox' ? (
        <div className="mt-6 space-y-3">
          {data.hostPendingRequests.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center">
              <p className="font-serif text-2xl text-ink">Host inbox is clear</p>
              <p className="mt-1 text-sm text-ink-muted">
                Pending join requests across all your hosted plans will appear here.
              </p>
            </div>
          ) : (
            data.hostPendingRequests.map((req) => (
              <div
                key={req.participantId}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
                    Request for {req.planTitle}
                  </p>
                  <h2 className="mt-1 font-serif text-2xl text-ink">
                    {req.guest.full_name || 'Member'}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-ink-muted">
                    {req.guest.hosted_count} hosted · {req.guest.attended_count} attended
                    {req.guest.area ? ` · ${req.guest.area}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={decisionBusy === req.participantId}
                    onClick={() => handleDecision(req.participantId, 'declined')}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={decisionBusy === req.participantId}
                    onClick={() => handleDecision(req.participantId, 'approved')}
                    className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {decisionBusy === req.participantId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Approve
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {data.completedPlans.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center">
              <p className="font-serif text-2xl text-ink">No completed plans yet</p>
              <p className="mt-1 text-sm text-ink-muted">
                Once an activity is marked completed, you can leave peer recognition feedback here.
              </p>
            </div>
          ) : (
            data.completedPlans.map(({ plan, userRole, userStatus, ticketCode }) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink">
                      {plan.category}
                    </span>
                    <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 font-mono text-[11px] uppercase text-ink-muted">
                      Completed · {userRole}
                    </span>
                  </div>
                  <h2 className="mt-2 font-serif text-2xl text-ink">{plan.title}</h2>
                  <p className="mt-1 font-mono text-xs text-ink-muted">{plan.location_name}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {userStatus === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() =>
                        setTicketView({
                          plan,
                          ticketCode: ticketCode || `PM-${plan.id.slice(0, 6).toUpperCase()}`,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface"
                    >
                      <Ticket className="h-3.5 w-3.5 text-primary" />
                      View Ticket
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openFeedbackForPlan(plan.id, plan.title)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-ink transition-opacity hover:opacity-90"
                  >
                    <Award className="h-3.5 w-3.5" />
                    Leave Feedback
                  </button>
                  <Link
                    to={`/plans/${plan.id}`}
                    className="rounded-full border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface"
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
