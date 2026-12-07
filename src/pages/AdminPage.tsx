import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Check, Flag, Loader2, ShieldAlert, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  adminCancelFlaggedPlan,
  fetchAdminModerationData,
  updateReportStatus,
  type AdminPaymentOverview,
  type AdminReportItem,
} from '../services/safetyService';
import type { Plan } from '../types/planmate';

export function AdminPage() {
  const { user, profile, loading: authLoading, isConfigured } = useAuth();
  const isAdmin = !isConfigured || profile?.role === 'admin';

  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [payments, setPayments] = useState<AdminPaymentOverview[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminModerationData();
    setReports(res.reports);
    setPlans(res.plans);
    setPayments(res.payments);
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

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-14 lg:px-8">
      <div className="border-b border-border pb-6">
        <p className="font-mono text-xs uppercase tracking-wider text-accent">
          Admin Moderation Queue
        </p>
        <h1 className="mt-2 font-serif text-4xl tracking-tight text-ink sm:text-5xl">
          Safety reports & operational overview
        </h1>
        {!isConfigured && (
          <p className="mt-2 font-mono text-xs text-ink-muted">
            Local Preview Mode: showing sample moderation queue and payment records.
          </p>
        )}
      </div>

      {notice && (
        <div className="mt-6 rounded-xl border border-primary/40 bg-primary/10 p-3.5 text-xs text-ink">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-ink-muted">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
          Loading moderation queue...
        </div>
      ) : (
        <div className="mt-8 space-y-10">
          {/* Reports Queue */}
          <div>
            <h2 className="flex items-center gap-2 font-serif text-2xl text-ink">
              <Flag className="h-5 w-5 text-accent" strokeWidth={1.75} />
              Submitted Reports ({reports.length})
            </h2>

            <div className="mt-4 space-y-3">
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
          </div>

          {/* Plans & Transactions Overview */}
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-serif text-2xl text-ink">Recent Plans Overview</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border font-mono uppercase text-ink-muted">
                    <tr>
                      <th className="pb-2 pr-3">Plan</th>
                      <th className="pb-2 pr-3">Area</th>
                      <th className="pb-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {plans.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3 font-medium text-ink">
                          <Link to={`/plans/${p.id}`} className="hover:underline">
                            {p.title}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3 text-ink-muted">{p.area || p.city}</td>
                        <td className="py-2.5 font-mono uppercase text-ink">{p.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-serif text-2xl text-ink">Recent Transactions Overview</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border font-mono uppercase text-ink-muted">
                    <tr>
                      <th className="pb-2 pr-3">Plan</th>
                      <th className="pb-2 pr-3">Total (INR)</th>
                      <th className="pb-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {payments.map((pay) => (
                      <tr key={pay.id}>
                        <td className="py-2.5 pr-3 font-medium text-ink">{pay.plan_title}</td>
                        <td className="py-2.5 pr-3 font-mono text-ink">
                          ₹{pay.total_amount_inr.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 font-mono uppercase text-primary">{pay.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
