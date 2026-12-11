import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpDown,
  Ban,
  Check,
  CreditCard,
  Flag,
  Landmark,
  Layers,
  Loader2,
  Search,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { UserProfileModal } from '../components/UserProfileModal';
import { useAuth } from '../context/AuthContext';
import {
  adminMarkPayoutSettled,
  fetchAllAdminHostPayouts,
  type HostPayoutRecord,
} from '../services/payoutService';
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

type AdminTab = 'users' | 'plans' | 'payouts' | 'moderation' | 'transactions';
type UserSortKey =
  | 'created_at'
  | 'events_hosted_count'
  | 'events_participated_count'
  | 'pending_requests_count';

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
  const [payouts, setPayouts] = useState<HostPayoutRecord[]>([]);
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [modRes, userRes, payoutsRes] = await Promise.all([
      fetchAdminModerationData(),
      fetchAdminUserDirectory(),
      fetchAllAdminHostPayouts(),
    ]);
    setReports(modRes.reports);
    setPlans(modRes.plans);
    setPayments(modRes.payments);
    setUsers(userRes);
    setPayouts(payoutsRes);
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
        <div className="inline-flex items-center gap-2.5 rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] px-5 py-3 text-sm font-bold text-[#111111] shadow-[4px_4px_0px_#111111]">
          <Loader2 className="h-4 w-4 animate-spin text-[#D9452B]" />
          <span>Verifying admin permissions…</span>
        </div>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-10 text-center shadow-[6px_6px_0px_#111111]">
          <ShieldAlert className="mx-auto h-8 w-8 text-[#D9452B]" strokeWidth={2.25} />
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#111111]">
            Access Restricted — Admin role required
          </h1>
          <p className="mt-2 text-sm font-medium text-[#3F3B37]">
            {user?.email ? (
              <>
                Signed in as <span className="font-mono font-bold text-[#111111]">{user.email}</span>
                . Only accounts with <code className="font-mono font-bold">role = admin</code> can
                access the moderation console.
              </>
            ) : (
              'Sign in with an administrator account to view the moderation console.'
            )}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {!user && (
              <Link
                to="/auth"
                className="brutal-btn inline-flex rounded-[6px] bg-[#D9452B] px-6 py-2.5 text-sm font-bold text-[#FFFFFF]"
              >
                Sign in
              </Link>
            )}
            <Link
              to="/discover"
              className="brutal-btn inline-flex rounded-[6px] bg-[#FFFFFF] px-6 py-2.5 text-sm font-bold text-[#111111]"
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
  const totalHostTicketShare = payments
    .filter((p) => p.status === 'captured')
    .reduce((acc, p) => acc + p.base_amount_inr, 0);
  const totalConvenienceFees = payments
    .filter((p) => p.status === 'captured')
    .reduce((acc, p) => acc + p.platform_fee_inr, 0);
  const pendingHostEscrow = payouts
    .filter((p) => p.settlement_status === 'ready_for_payout' || p.settlement_status === 'pending_event')
    .reduce((acc, p) => acc + p.host_payout_inr, 0);

  const handleMarkPayoutSettled = async (payoutId: string) => {
    if (!isAdmin) return;
    const utr = utrInputs[payoutId]?.trim() || '';
    if (!utr) {
      setNotice('Enter a UTR or bank transfer reference before marking settled.');
      return;
    }
    setBusyId(payoutId);
    setNotice(null);
    const res = await adminMarkPayoutSettled(payoutId, utr);
    if (res.error) {
      setNotice(res.error);
      setBusyId(null);
      return;
    }
    await loadData();
    setNotice(`Payout marked settled (${utr}).`);
    setBusyId(null);
  };

  return (
    <section className="mx-auto max-w-[1240px] px-4 py-10 sm:px-8 md:py-14">
      <div className="border-b-2 border-[#111111] pb-6">
        <span className="inline-block rounded-[4px] border-2 border-[#111111] bg-[#FFE58F] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#111111] shadow-[3px_3px_0px_#111111]">
          ADMIN CONSOLE · DIRECTORY &amp; MODERATION
        </span>
        <h1 className="mt-4 text-[clamp(2rem,4.5vw,3.25rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#111111]">
          Users, plans, safety &amp; transactions.
        </h1>
        {!isConfigured && (
          <p className="mt-2 font-mono text-xs font-semibold text-[#3F3B37]">
            Local Preview Mode: showing sample user directory, moderation queue, and payment
            records.
          </p>
        )}
      </div>

      {/* Tabs (Horizontal Snap-Scroll on Mobile) */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="mt-6 flex flex-nowrap snap-x snap-mandatory gap-2.5 overflow-x-auto border-b-2 border-[#111111] pb-4 [-webkit-overflow-scrolling:touch] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible"
      >
        {(
          [
            { id: 'users', label: `Users & Activity (${users.length})`, icon: Users },
            { id: 'plans', label: `Plans & Revenue (${plans.length})`, icon: Layers },
            { id: 'payouts', label: `Host Payouts (${payouts.length})`, icon: Landmark },
            { id: 'moderation', label: `Moderation Queue (${reports.length})`, icon: Flag },
            { id: 'transactions', label: `Transactions (${payments.length})`, icon: CreditCard },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`snap-start inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] border-2 border-[#111111] px-4 py-2 text-xs font-bold transition-all sm:min-h-0 ${
                active
                  ? 'bg-[#153E35] text-[#FAF7EE] shadow-[3px_3px_0px_#111111]'
                  : 'bg-[#FFFFFF] text-[#111111] hover:bg-[#FFE58F]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
              {item.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="mt-6 rounded-[6px] border-2 border-[#111111] bg-[#153E35] p-3.5 text-xs font-bold text-[#FAF7EE] shadow-[3px_3px_0px_#111111]">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm font-bold text-[#111111]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#D9452B]" />
          Loading admin console...
        </div>
      ) : tab === 'users' ? (
        <div className="mt-6 space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="relative max-w-md flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3F3B37]"
                strokeWidth={2.25}
              />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users by name, @username, email, or locality..."
                aria-label="Search users"
                className="w-full rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] py-2 pl-10 pr-3.5 text-sm font-medium text-[#111111] placeholder:text-[#3F3B37]/65 focus:border-[#D9452B] focus:outline-none"
              />
            </div>
            <p className="font-mono text-xs font-bold text-[#3F3B37]">
              Showing {filteredUsers.length} of {users.length} users
            </p>
          </div>

          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <div className="overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[5px_5px_0px_#111111]">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b-2 border-[#111111] bg-[#FFE58F] font-mono uppercase whitespace-nowrap text-[#111111]">
                <tr>
                  <th className="px-4 py-3 font-extrabold">User</th>
                  <th className="px-4 py-3 font-extrabold">Location</th>
                  <th className="px-4 py-3 font-extrabold">Role</th>
                  <th className="px-4 py-3 font-extrabold">
                    <button
                      type="button"
                      onClick={() => toggleSort('events_hosted_count')}
                      className="inline-flex items-center gap-1 hover:text-[#D9452B]"
                    >
                      Hosted
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-extrabold">
                    <button
                      type="button"
                      onClick={() => toggleSort('events_participated_count')}
                      className="inline-flex items-center gap-1 hover:text-[#D9452B]"
                    >
                      Participated
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-extrabold">
                    <button
                      type="button"
                      onClick={() => toggleSort('pending_requests_count')}
                      className="inline-flex items-center gap-1 hover:text-[#D9452B]"
                    >
                      Pending
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-extrabold">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#111111]">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAF7EE]">
                    <td className="px-4 py-3">
                      <p className="font-extrabold text-[#111111]">
                        {u.full_name || 'Unnamed Member'}
                      </p>
                      <p className="font-mono text-[11px] font-medium text-[#3F3B37]">
                        {u.username ? `@${u.username}` : 'no-username'}
                        {u.email ? ` · ${u.email}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#3F3B37]">
                      {[u.area, u.city].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-[4px] border border-[#111111] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          u.role === 'admin'
                            ? 'bg-[#D9452B] text-[#FFFFFF]'
                            : 'bg-[#FAF7EE] text-[#111111]'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono font-extrabold text-[#111111]">
                      {u.events_hosted_count}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#111111]">
                      {u.events_participated_count}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#3F3B37]">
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
                        className="rounded-[4px] border border-[#111111] bg-[#FFE58F] px-2.5 py-1 font-mono text-[11px] font-bold text-[#111111] hover:bg-[#153E35] hover:text-[#FAF7EE]"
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
        </div>
      ) : tab === 'plans' ? (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[4px_4px_0px_#111111]">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F3B37]">
                Gross Booking Volume (GMV)
              </p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#111111]">
                ₹{totalCapturedRevenue.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFE58F] p-5 shadow-[4px_4px_0px_#111111]">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#111111]">
                Host Share (100% Owed to Hosts — NOT Revenue)
              </p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#111111]">
                ₹{totalHostTicketShare.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 font-mono text-[11px] font-bold text-[#D9452B]">
                Pending settlement: ₹{pendingHostEscrow.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#153E35] p-5 text-[#FAF7EE] shadow-[4px_4px_0px_#111111]">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FFE58F]">
                Net PlanMate Revenue (Convenience Fees Only)
              </p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#FAF7EE]">
                ₹{totalConvenienceFees.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <div className="overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[5px_5px_0px_#111111]">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b-2 border-[#111111] bg-[#FFE58F] font-mono uppercase whitespace-nowrap text-[#111111]">
                <tr>
                  <th className="px-4 py-3 font-extrabold">Plan</th>
                  <th className="px-4 py-3 font-extrabold">Host</th>
                  <th className="px-4 py-3 font-extrabold">Capacity</th>
                  <th className="px-4 py-3 font-extrabold">
                    Ticket + Convenience Fee (incl. all taxes)
                  </th>
                  <th className="px-4 py-3 font-extrabold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#111111]">
                {plans.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF7EE]">
                    <td className="px-4 py-3 font-bold text-[#111111]">
                      <Link to={`/plans/${p.id}`} className="hover:text-[#D9452B] hover:underline">
                        {p.title}
                      </Link>
                      <p className="text-[11px] font-medium text-[#3F3B37]">
                        {p.area || p.city}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#3F3B37]">{p.host_name}</td>
                    <td className="px-4 py-3 font-mono font-bold text-[#111111]">
                      {p.occupied_seats}/{p.capacity}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#111111]">
                      {p.is_paid
                        ? `₹${p.base_price_inr.toLocaleString('en-IN')} + ₹${p.platform_fee_inr.toLocaleString('en-IN')}`
                        : 'Free'}
                    </td>
                    <td className="px-4 py-3 font-mono font-extrabold uppercase text-[#153E35]">
                      {p.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      ) : tab === 'payouts' ? (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[4px_4px_0px_#111111]">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F3B37]">
                Gross Booking Volume (GMV)
              </p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#111111]">
                ₹{totalCapturedRevenue.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFE58F] p-5 shadow-[4px_4px_0px_#111111]">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#111111]">
                Host Escrow / Pending Settlement
              </p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#D9452B]">
                ₹{pendingHostEscrow.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#153E35] p-5 text-[#FAF7EE] shadow-[4px_4px_0px_#111111]">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FFE58F]">
                Net PlanMate Revenue (Convenience Fees Only)
              </p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#FAF7EE]">
                ₹{totalConvenienceFees.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[5px_5px_0px_#111111]">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b-2 border-[#111111] bg-[#FFE58F] font-mono uppercase text-[#111111]">
                <tr>
                  <th className="px-4 py-3 font-extrabold">Plan &amp; Attendee</th>
                  <th className="px-4 py-3 font-extrabold">Host</th>
                  <th className="px-4 py-3 font-extrabold">Host Payout (100%)</th>
                  <th className="px-4 py-3 font-extrabold">Convenience Fee (incl. all taxes)</th>
                  <th className="px-4 py-3 font-extrabold">Mode &amp; Status</th>
                  <th className="px-4 py-3 font-extrabold">Settlement Action</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#111111]">
                {payouts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center font-medium text-[#3F3B37]">
                      No host payout ledger entries yet.
                    </td>
                  </tr>
                ) : (
                  payouts.map((po) => {
                    const needsManualSettlement =
                      po.settlement_status === 'ready_for_payout' ||
                      po.settlement_status === 'pending_event';
                    return (
                      <tr key={po.id} className="hover:bg-[#FAF7EE]">
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#111111]">{po.plan_title}</p>
                          <p className="text-[11px] font-medium text-[#3F3B37]">
                            Attendee: {po.attendee_name}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-bold text-[#111111]">{po.host_name}</td>
                        <td className="px-4 py-3 font-mono font-extrabold text-[#153E35]">
                          ₹{po.host_payout_inr.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-[#3F3B37]">
                          ₹{po.platform_fee_inr.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] font-bold uppercase text-[#111111]">
                          <p>{po.payout_mode === 'razorpay_route_auto' ? 'Route Auto' : 'Manual'}</p>
                          <p className="text-[#D9452B]">{po.settlement_status.replace(/_/g, ' ')}</p>
                        </td>
                        <td className="px-4 py-3">
                          {needsManualSettlement ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={utrInputs[po.id] ?? ''}
                                onChange={(e) =>
                                  setUtrInputs((prev) => ({ ...prev, [po.id]: e.target.value }))
                                }
                                placeholder="UTR / Ref #"
                                className="w-28 rounded-[4px] border-2 border-[#111111] bg-[#FAF7EE] px-2 py-1 font-mono text-[11px] text-[#111111]"
                              />
                              <button
                                type="button"
                                disabled={busyId === po.id}
                                onClick={() => handleMarkPayoutSettled(po.id)}
                                className="brutal-btn rounded-[4px] bg-[#153E35] px-2.5 py-1 text-[11px] font-bold text-[#FAF7EE] disabled:opacity-50"
                              >
                                Mark Settled (UTR)
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono text-[11px] font-bold text-[#153E35]">
                              {po.settlement_reference || po.razorpay_transfer_id || 'Auto-Routed'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'moderation' ? (
        <div className="mt-6 space-y-3.5">
          {reports.length === 0 ? (
            <div className="rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-8 text-center text-sm font-bold text-[#3F3B37] shadow-[4px_4px_0px_#111111]">
              No reports submitted.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="flex flex-col justify-between gap-4 rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] p-5 shadow-[4px_4px_0px_#111111] lg:flex-row lg:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-[4px] border border-[#111111] px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase ${
                        rep.status === 'open'
                          ? 'bg-[#D9452B] text-[#FFFFFF]'
                          : 'bg-[#FFE58F] text-[#111111]'
                      }`}
                    >
                      {rep.status}
                    </span>
                    <span className="text-sm font-extrabold text-[#111111]">{rep.reason}</span>
                  </div>

                  <p className="text-xs font-medium text-[#3F3B37]">
                    Target:{' '}
                    <strong className="text-[#111111]">
                      {rep.target_plan_title || rep.target_user_name || 'General'}
                    </strong>{' '}
                    · Reported by {rep.reporter_name}
                  </p>

                  {rep.details && (
                    <p className="text-xs leading-relaxed text-[#3F3B37]">{rep.details}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === rep.id || rep.status === 'dismissed'}
                    onClick={() => handleReportAction(rep.id, 'dismissed')}
                    className="brutal-btn inline-flex items-center gap-1 rounded-[6px] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#111111] disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Dismiss Report
                  </button>

                  {rep.target_plan_id && (
                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={() => handleCancelPlan(rep.target_plan_id!, rep.id)}
                      className="brutal-btn inline-flex items-center gap-1 rounded-[6px] bg-[#FFE58F] px-3.5 py-1.5 text-xs font-bold text-[#111111] disabled:opacity-50"
                    >
                      <Ban className="h-3.5 w-3.5 text-[#D9452B]" strokeWidth={2.25} />
                      Cancel Flagged Plan
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyId === rep.id || rep.status === 'resolved'}
                    onClick={() => handleReportAction(rep.id, 'resolved')}
                    className="brutal-btn inline-flex items-center gap-1 rounded-[6px] bg-[#153E35] px-3.5 py-1.5 text-xs font-bold text-[#FAF7EE] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    Mark Resolved
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="-mx-4 mt-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[5px_5px_0px_#111111]">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b-2 border-[#111111] bg-[#FFE58F] font-mono uppercase whitespace-nowrap text-[#111111]">
              <tr>
                <th className="px-4 py-3 font-extrabold">Plan</th>
                <th className="px-4 py-3 font-extrabold">Order ID</th>
                <th className="px-4 py-3 font-extrabold">Ticket</th>
                <th className="px-4 py-3 font-extrabold">Convenience Fee (incl. all taxes)</th>
                <th className="px-4 py-3 font-extrabold">Total (INR)</th>
                <th className="px-4 py-3 font-extrabold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-[#111111]">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center font-medium text-[#3F3B37]">
                    No payment records yet.
                  </td>
                </tr>
              ) : (
                payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-[#FAF7EE]">
                    <td className="px-4 py-3 font-bold text-[#111111]">{pay.plan_title}</td>
                    <td className="px-4 py-3 font-mono font-medium text-[#3F3B37]">
                      {pay.razorpay_order_id || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#111111]">
                      ₹{pay.base_amount_inr.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono font-medium text-[#3F3B37]">
                      ₹{pay.platform_fee_inr.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono font-extrabold text-[#111111]">
                      ₹{pay.total_amount_inr.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono font-extrabold uppercase text-[#153E35]">
                      {pay.status}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      <UserProfileModal
        profile={previewUser}
        userId={previewUser?.id ?? null}
        onClose={() => setPreviewUser(null)}
      />
    </section>
  );
}
