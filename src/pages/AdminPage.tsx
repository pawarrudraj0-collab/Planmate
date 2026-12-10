import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpDown,
  Ban,
  Check,
  CreditCard,
  Flag,
  Layers,
  Loader2,
  Search,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { UserProfileModal } from '../components/UserProfileModal';
import { useAuth } from '../context/AuthContext';
import type { HostProfileSummary } from '../services/plansService';
import {
  adminCancelFlaggedPlan,
  fetchAdminModerationData,
  fetchAdminUserDirectory,
  updateReportStatus,
  type AdminPaymentOverview,
  type AdminPlanOverview,
  type AdminReportItem,
  type AdminUserActivity,
} from '../services/safetyService';

type AdminTab = 'users' | 'plans' | 'moderation' | 'transactions';
type UserSortKey = 'created_at' | 'events_hosted_count' | 'events_participated_count' | 'pending_requests_count';

export function AdminPage() {
  const { user, profile, loading: authLoading, isConfigured } = useAuth();
  const isAdmin = !isConfigured || profile?.role === 'admin';

  const [tab, setTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<AdminUserActivity[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userSort, setUserSort] = useState<UserSortKey>('created_at');
  const [sortDesc, setSortDesc] = useState(true);
  const [previewUser, setPreviewUser] = useState<HostProfileSummary | null>(null);

  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [plans, setPlans] = useState<AdminPlanOverview[]>([]);
  const [payments, setPayments] = useState<AdminPaymentOverview[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [modRes, userRes] = await Promise.all([
      fetchAdminModerationData(),
      fetchAdminUserDirectory(),
    ]);
    setReports(modRes.reports);
    setPlans(modRes.plans);
    setPayments(modRes.payments);
    setUsers(userRes);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (isAdmin) {
      loadData();
    } else {
      setLoading(false);
    }
  }, [authLoading, isAdmin, loadData]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const filtered = users.filter((u) => {
      if (!q) return true;
      const hay = `${u.full_name ?? ''} ${u.username ?? ''} ${u.email ?? ''} ${u.city ?? ''} ${u.area ?? ''}`.toLowerCase();
      return hay.includes(q);
    });

    return [...filtered].sort((a, b) => {
      const diff =
        userSort === 'created_at'
          ? new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          : a[userSort] - b[userSort];
      return sortDesc ? -diff : diff;
    });
  }, [users, userSearch, userSort, sortDesc]);

  const toggleSort = (key: UserSortKey) => {
    if (userSort === key) {
      setSortDesc((prev) => !prev);
    } else {
      setUserSort(key);
      setSortDesc(true);
    }
  };

  if (authLoading) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6 lg:px-8">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-border bg-card px-5 py-3 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Verifying admin permissions…</span>
        </div>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-accent" strokeWidth={1.75} />
          <h1 className="mt-3 font-serif text-3xl text-ink">
            Access Restricted — Admin role required
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            {user?.email ? (
              <>
                Signed in as <strong className="text-ink">{user.email}</strong>. This moderation
                console is restricted to accounts with{' '}
                <code className="font-mono text-ink">role = &apos;admin&apos;</code>.
              </>
            ) : (
              <>
                This moderation console is restricted to accounts with{' '}
                <code className="font-mono text-ink">role = &apos;admin&apos;</code>.
              </>
            )}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            {!user && (
              <Link
                to="/auth"
                className="inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-ink"
              >
                Sign in
              </Link>
            )}
            <Link
              to="/discover"
              className="inline-flex rounded-full border border-border bg-canvas px-6 py-2.5 text-sm font-semibold text-ink hover:bg-surface"
            >
              Return to Discover
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const handleReportAction = async (
    reportId: string,
    status: 'resolved' | 'dismissed'
  ) => {
    if (!isAdmin) return;
    setBusyId(reportId);
    setNotice(null);
    const res = await updateReportStatus(reportId, status);
    if (res.error) {
      setNotice(res.error);
      setBusyId(null);
      return;
    }
    await loadData();
    setNotice(`Report marked as ${status}.`);
    setBusyId(null);
  };

  const handleCancelPlan = async (planId: string, reportId: string) => {
    if (!isAdmin) return;
    setBusyId(reportId);
    setNotice(null);
    const res = await adminCancelFlaggedPlan(planId, reportId);
    if (res.error) {
      setNotice(res.error);
      setBusyId(null);
      return;
    }
    await loadData();
    setNotice('Flagged plan cancelled and report marked resolved.');
    setBusyId(null);
  };

  const totalCapturedRevenue = payments
    .filter((p) => p.status === 'captured')
    .reduce((acc, p) => acc + p.total_amount_inr, 0);
  const totalConvenienceFees = payments
    .filter((p) => p.status === 'captured')
    .reduce((acc, p) => acc + p.platform_fee_inr, 0);

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-14 lg:px-8">
      <div className="border-b border-border pb-6">
        <p className="font-mono text-xs uppercase tracking-wider text-accent">
          Admin Console · Directory & Moderation
        </p>
        <h1 className="mt-2 font-serif text-4xl tracking-tight text-ink sm:text-5xl">
          Users, plans, safety &amp; transactions
        </h1>
        {!isConfigured && (
          <p className="mt-2 font-mono text-xs text-ink-muted">
            Local Preview Mode: showing sample user directory, moderation queue, and payment records.
          </p>
        )}
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="mt-6 flex flex-wrap gap-2 border-b border-border pb-4"
      >
        {(
          [
            { id: 'users', label: `Users & Activity (${users.length})`, icon: Users },
            { id: 'plans', label: `Plans & Revenue (${plans.length})`, icon: Layers },
            { id: 'moderation', label: `Moderation Queue (${reports.length})`, icon: Flag },
            { id: 'transactions', label: `Transactions (${payments.length})`, icon: CreditCard },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? 'border-primary bg-primary text-primary-ink'
                  : 'border-border bg-card text-ink hover:bg-surface'
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
              {item.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="mt-6 rounded-xl border border-primary/40 bg-primary/10 p-3.5 text-xs text-ink">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-ink-muted">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
          Loading admin console...
        </div>
      ) : tab === 'users' ? (
        <div className="mt-6 space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="relative max-w-md flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users by name, @username, email, or locality..."
                aria-label="Search users"
                className="w-full rounded-xl border border-border bg-card py-2 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none"
              />
            </div>
            <p className="font-mono text-xs text-ink-muted">
              Showing {filteredUsers.length} of {users.length} users
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-border bg-surface/60 font-mono uppercase text-ink-muted">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('events_hosted_count')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      Hosted
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('events_participated_count')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      Participated
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('pending_requests_count')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      Pending
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-surface/35">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{u.full_name || 'Unnamed Member'}</p>
                      <p className="font-mono text-[11px] text-ink-muted">
                        {u.username ? `@${u.username}` : 'no-username'}
                        {u.email ? ` · ${u.email}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">
                      {[u.area, u.city].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase ${
                          u.role === 'admin'
                            ? 'border-accent/40 bg-accent/10 text-accent'
                            : 'border-border bg-surface text-ink-muted'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-ink">
                      {u.events_hosted_count}
                    </td>
                    <td className="px-4 py-3 font-mono text-ink">
                      {u.events_participated_count}
                    </td>
                    <td className="px-4 py-3 font-mono text-ink-muted">
                      {u.pending_requests_count}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewUser(
                            u.profile_summary ?? {
                              id: u.id,
                              full_name: u.full_name,
                              username: u.username,
                              avatar_url: null,
                              bio: u.email ? `Registered account (${u.email})` : null,
                              city: u.city,
                              area: u.area,
                              hosted_count: u.events_hosted_count,
                              attended_count: u.events_participated_count,
                            }
                          )
                        }
                        className="font-semibold text-primary hover:underline"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'plans' ? (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                Captured Ticket Volume
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-ink">
                ₹{totalCapturedRevenue.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                Convenience Fee (incl. all taxes)
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-primary">
                ₹{totalConvenienceFees.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-border bg-surface/60 font-mono uppercase text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Host</th>
                  <th className="px-4 py-3">Capacity</th>
                  <th className="px-4 py-3">Ticket + Convenience Fee (incl. all taxes)</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {plans.map((p) => (
                  <tr key={p.id} className="hover:bg-surface/35">
                    <td className="px-4 py-3 font-medium text-ink">
                      <Link to={`/plans/${p.id}`} className="hover:underline">
                        {p.title}
                      </Link>
                      <p className="text-[11px] text-ink-muted">{p.area || p.city}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{p.host_name}</td>
                    <td className="px-4 py-3 font-mono text-ink">
                      {p.occupied_seats}/{p.capacity}
                    </td>
                    <td className="px-4 py-3 font-mono text-ink">
                      {p.is_paid
                        ? `₹${p.base_price_inr.toLocaleString('en-IN')} + ₹${p.platform_fee_inr.toLocaleString('en-IN')}`
                        : 'Free'}
                    </td>
                    <td className="px-4 py-3 font-mono uppercase text-ink">{p.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'moderation' ? (
        <div className="mt-6 space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-ink-muted">
              No reports submitted.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 lg:flex-row lg:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase ${
                        rep.status === 'open'
                          ? 'border-accent/40 bg-accent/10 text-accent'
                          : 'border-border bg-surface text-ink-muted'
                      }`}
                    >
                      {rep.status}
                    </span>
                    <span className="text-sm font-semibold text-ink">{rep.reason}</span>
                  </div>

                  <p className="text-xs text-ink-muted">
                    Target:{' '}
                    <strong className="text-ink">
                      {rep.target_plan_title || rep.target_user_name || 'General'}
                    </strong>{' '}
                    · Reported by {rep.reporter_name}
                  </p>

                  {rep.details && (
                    <p className="text-xs leading-relaxed text-ink-muted">{rep.details}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === rep.id || rep.status === 'dismissed'}
                    onClick={() => handleReportAction(rep.id, 'dismissed')}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-canvas px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    Dismiss Report
                  </button>

                  {rep.target_plan_id && (
                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={() => handleCancelPlan(rep.target_plan_id!, rep.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-3.5 py-1.5 text-xs font-semibold text-accent disabled:opacity-50"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Cancel Flagged Plan
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyId === rep.id || rep.status === 'resolved'}
                    onClick={() => handleReportAction(rep.id, 'resolved')}
                    className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-ink disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Mark Resolved
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-border bg-surface/60 font-mono uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Ticket</th>
                <th className="px-4 py-3">Convenience Fee (incl. all taxes)</th>
                <th className="px-4 py-3">Total (INR)</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-ink-muted">
                    No payment records yet.
                  </td>
                </tr>
              ) : (
                payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-surface/35">
                    <td className="px-4 py-3 font-medium text-ink">{pay.plan_title}</td>
                    <td className="px-4 py-3 font-mono text-ink-muted">
                      {pay.razorpay_order_id || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-ink">
                      ₹{pay.base_amount_inr.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono text-ink-muted">
                      ₹{pay.platform_fee_inr.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-ink">
                      ₹{pay.total_amount_inr.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono uppercase text-primary">{pay.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <UserProfileModal profile={previewUser} onClose={() => setPreviewUser(null)} />
    </section>
  );
}
