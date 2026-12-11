import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { blockUserAccount, fetchBlockedUsers } from './blockService';
import { sendPlanStatusEmail } from './emailService';
import { addPreviewNotification } from './notificationsService';
import { cancelOrLeavePlan, type HostProfileSummary } from './plansService';
import type { Payment, Plan, Profile, Report } from '../types/planmate';

export interface AdminUserActivity {
  id: string;
  full_name: string | null;
  username: string | null;
  email: string | null;
  city: string | null;
  area: string | null;
  role: 'member' | 'admin';
  created_at: string;
  events_hosted_count: number;
  events_participated_count: number;
  pending_requests_count: number;
  profile_summary?: HostProfileSummary;
}

export interface AdminPlanOverview extends Plan {
  host_name: string;
  occupied_seats: number;
}

export interface AdminReportItem extends Report {
  reporter_name: string;
  target_user_name: string | null;
  target_plan_title: string | null;
}

export interface AdminPaymentOverview extends Payment {
  plan_title: string;
}

const previewReportsStore: AdminReportItem[] = [
  {
    id: 'rep-preview-1',
    reporter_id: 'preview-host-1',
    reporter_name: 'Nadia Okafor',
    target_user_id: null,
    target_user_name: null,
    target_plan_id: 'preview-plan-5',
    target_plan_title: '16mm Short Film & Director Q&A Night',
    reason: 'Venue details unclear',
    details: 'Entry gate instructions were missing from the venue note.',
    status: 'open',
    created_at: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
  },
];

const previewBlocksSet = new Set<string>();

export async function fetchBlockedUserIds(blockerId: string | null): Promise<string[]> {
  if (!blockerId) return Array.from(previewBlocksSet);
  const rows = await fetchBlockedUsers(blockerId);
  return Array.from(new Set([...Array.from(previewBlocksSet), ...rows.map((r) => r.blocked_id)]));
}

export async function blockUser(
  blockerId: string,
  blockedId: string
): Promise<{ error: string | null }> {
  if (blockerId === blockedId) {
    return { error: 'You cannot block yourself.' };
  }
  if (!isSupabaseConfigured || !supabase) {
    previewBlocksSet.add(blockedId);
    return { error: null };
  }
  return blockUserAccount(blockerId, blockedId);
}

export async function submitReport(input: {
  reporterId: string;
  targetUserId?: string | null;
  targetPlanId?: string | null;
  targetUserName?: string | null;
  targetPlanTitle?: string | null;
  reason: string;
  details: string;
  alsoBlockUser?: boolean;
}): Promise<{ error: string | null }> {
  if (!input.reason.trim()) {
    return { error: 'Please select a reason for this report.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    if (input.targetPlanId) {
      const alreadyReported = previewReportsStore.some(
        (r) =>
          r.reporter_id === input.reporterId && r.target_plan_id === input.targetPlanId
      );
      if (alreadyReported) {
        return { error: 'You have already flagged this plan.' };
      }
    }

    previewReportsStore.unshift({
      id: `rep-preview-${Date.now()}`,
      reporter_id: input.reporterId,
      reporter_name: 'Preview Member',
      target_user_id: input.targetUserId ?? null,
      target_user_name: input.targetUserName ?? null,
      target_plan_id: input.targetPlanId ?? null,
      target_plan_title: input.targetPlanTitle ?? null,
      reason: input.reason,
      details: input.details.trim() || null,
      status: 'open',
      created_at: new Date().toISOString(),
    });

    if (input.targetPlanId) {
      addPreviewNotification({
        type: 'plan_flagged',
        title: 'Your plan was flagged for review',
        body: `Your plan "${input.targetPlanTitle || 'Hosted Plan'}" was flagged (Reason: ${input.reason}).`,
        link: `/plans/${input.targetPlanId}?focus=status`,
      });
    }

    if (input.alsoBlockUser && input.targetUserId) {
      previewBlocksSet.add(input.targetUserId);
    }
    return { error: null };
  }

  if (input.targetPlanId) {
    const { data: existingReport } = await supabase
      .from('reports')
      .select('id')
      .eq('reporter_id', input.reporterId)
      .eq('target_plan_id', input.targetPlanId)
      .maybeSingle();

    if (existingReport) {
      return { error: 'You have already flagged this plan.' };
    }
  }

  const { error } = await supabase.from('reports').insert({
    reporter_id: input.reporterId,
    target_user_id: input.targetUserId ?? null,
    target_plan_id: input.targetPlanId ?? null,
    reason: input.reason,
    details: input.details.trim() || null,
  });

  if (error) {
    return { error: error.message };
  }

  if (input.targetPlanId) {
    try {
      await supabase.rpc('notify_plan_flagged', {
        p_plan_id: input.targetPlanId,
        p_reason: input.reason,
      });
    } catch {
      // Non-blocking if migration 012 is not applied yet
    }

    void sendPlanStatusEmail({
      planId: input.targetPlanId,
      status: 'plan_flagged',
      reason: input.reason,
    });
  }

  if (input.alsoBlockUser && input.targetUserId) {
    await blockUser(input.reporterId, input.targetUserId);
  }

  return { error: null };
}

export async function fetchAdminUserDirectory(): Promise<AdminUserActivity[]> {
  if (!isSupabaseConfigured || !supabase) {
    return [
      {
        id: 'preview-host-1',
        full_name: 'Nadia Okafor',
        username: 'nadia_runs',
        email: 'nadia@planmate.local',
        city: 'Mumbai',
        area: 'Bandra',
        role: 'member',
        created_at: '2026-01-15T08:00:00Z',
        events_hosted_count: 14,
        events_participated_count: 22,
        pending_requests_count: 0,
      },
      {
        id: 'preview-host-2',
        full_name: 'Arjun Mehta',
        username: 'arjun_systems',
        email: 'arjun@planmate.local',
        city: 'Mumbai',
        area: 'Powai',
        role: 'admin',
        created_at: '2026-02-02T10:00:00Z',
        events_hosted_count: 9,
        events_participated_count: 17,
        pending_requests_count: 1,
      },
      {
        id: 'preview-host-4',
        full_name: 'Rohan Deshmukh',
        username: 'rohan_treks',
        email: 'rohan@planmate.local',
        city: 'Mumbai',
        area: 'Vasai-Virar',
        role: 'member',
        created_at: '2025-12-10T09:00:00Z',
        events_hosted_count: 18,
        events_participated_count: 29,
        pending_requests_count: 0,
      },
    ];
  }

  // Prefer the authoritative SECURITY DEFINER RPC from 007_admin_users_view.sql
  const { data: rpcRows, error: rpcErr } = await supabase.rpc('get_admin_user_stats');
  if (!rpcErr && Array.isArray(rpcRows)) {
    return (rpcRows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      full_name: (row.full_name as string | null) ?? null,
      username: (row.username as string | null) ?? null,
      email: (row.email as string | null) ?? null,
      city: (row.city as string | null) ?? null,
      area: (row.area as string | null) ?? null,
      role: row.role === 'admin' ? 'admin' : 'member',
      created_at: String(row.created_at),
      events_hosted_count: Number(row.events_hosted_count ?? 0),
      events_participated_count: Number(row.events_participated_count ?? 0),
      pending_requests_count: Number(row.pending_requests_count ?? 0),
    }));
  }

  // Graceful fallback if 007_admin_users_view.sql hasn't been applied yet
  const [{ data: profilesData }, { data: plansData }, { data: partData }] = await Promise.all([
    supabase.from('profiles').select('*').order('created_at', { ascending: false }),
    supabase.from('plans').select('host_id, status'),
    supabase.from('plan_participants').select('user_id, role, status'),
  ]);

  const hostedMap = new Map<string, number>();
  for (const p of (plansData as Array<{ host_id: string; status: string }> | null) ?? []) {
    if (p.status !== 'cancelled') {
      hostedMap.set(p.host_id, (hostedMap.get(p.host_id) ?? 0) + 1);
    }
  }

  const confirmedMap = new Map<string, number>();
  const pendingMap = new Map<string, number>();
  for (const pp of (partData as Array<{ user_id: string; role: string; status: string }> | null) ?? []) {
    if (pp.role === 'guest' && pp.status === 'confirmed') {
      confirmedMap.set(pp.user_id, (confirmedMap.get(pp.user_id) ?? 0) + 1);
    } else if (pp.role === 'guest' && pp.status === 'requested') {
      pendingMap.set(pp.user_id, (pendingMap.get(pp.user_id) ?? 0) + 1);
    }
  }

  return ((profilesData as Profile[] | null) ?? []).map((prof) => ({
    id: prof.id,
    full_name: prof.full_name,
    username: prof.username,
    email: null,
    city: prof.city,
    area: prof.area,
    role: prof.role,
    created_at: prof.created_at,
    events_hosted_count: hostedMap.get(prof.id) ?? prof.hosted_count ?? 0,
    events_participated_count: confirmedMap.get(prof.id) ?? prof.attended_count ?? 0,
    pending_requests_count: pendingMap.get(prof.id) ?? 0,
    profile_summary: prof,
  }));
}

export async function fetchAdminModerationData(): Promise<{
  reports: AdminReportItem[];
  plans: AdminPlanOverview[];
  payments: AdminPaymentOverview[];
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      reports: [...previewReportsStore],
      plans: [
        {
          id: 'preview-plan-2',
          host_id: 'preview-host-2',
          host_name: 'Arjun Mehta',
          occupied_seats: 5,
          title: 'Distributed Systems Paper & Espresso Table',
          category: 'Tech & Learning',
          cover_image_url: null,
          description: null,
          starts_at: new Date().toISOString(),
          ends_at: null,
          location_name: 'Blue Tokai Roasters, Hiranandani',
          city: 'Mumbai',
          area: 'Powai',
          map_url: null,
          capacity: 8,
          requires_approval: true,
          requires_risk_waiver: false,
          is_paid: true,
          base_price_inr: 350,
          platform_fee_inr: 35,
          status: 'open',
          created_at: new Date().toISOString(),
        },
        {
          id: 'preview-plan-5',
          host_id: 'preview-host-2',
          host_name: 'Arjun Mehta',
          occupied_seats: 14,
          title: '16mm Short Film & Director Q&A Night',
          category: 'Entertainment',
          cover_image_url: null,
          description: null,
          starts_at: new Date().toISOString(),
          ends_at: null,
          location_name: 'Studio Yard Screening Room',
          city: 'Mumbai',
          area: 'Bandra',
          map_url: null,
          capacity: 20,
          requires_approval: false,
          requires_risk_waiver: false,
          is_paid: true,
          base_price_inr: 450,
          platform_fee_inr: 45,
          status: 'open',
          created_at: new Date().toISOString(),
        },
      ],
      payments: [
        {
          id: 'pay-preview-1',
          plan_id: 'preview-plan-2',
          plan_title: 'Distributed Systems Paper & Espresso Table',
          user_id: 'preview-host-1',
          participant_id: 'pp-sim-1',
          razorpay_order_id: 'order_test_918273',
          razorpay_payment_id: 'pay_test_445566',
          base_amount_inr: 350,
          platform_fee_inr: 35,
          total_amount_inr: 385,
          status: 'captured',
          idempotency_key: 'idem-preview-1',
          verified_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        },
      ],
    };
  }

  const [{ data: reportsData }, { data: plansData }, { data: paymentsData }, { data: partData }] =
    await Promise.all([
      supabase
        .from('reports')
        .select(
          `
          *,
          reporter:profiles!reports_reporter_id_fkey(full_name),
          target_user:profiles!reports_target_user_id_fkey(full_name),
          target_plan:plans!reports_target_plan_id_fkey(title)
        `
        )
        .order('created_at', { ascending: false }),
      supabase
        .from('plans')
        .select('*, host:profiles!plans_host_id_fkey(full_name)')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('payments')
        .select('*, plan:plans!payments_plan_id_fkey(title)')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase.from('plan_participants').select('plan_id, role, status'),
    ]);

  const seatCounts = new Map<string, number>();
  for (const pp of (partData as Array<{ plan_id: string; role: string; status: string }> | null) ?? []) {
    if (
      pp.role === 'guest' &&
      (pp.status === 'confirmed' || pp.status === 'approved_pending_payment')
    ) {
      seatCounts.set(pp.plan_id, (seatCounts.get(pp.plan_id) ?? 0) + 1);
    }
  }

  const reports: AdminReportItem[] = (
    (reportsData as Array<
      Report & {
        reporter?: { full_name?: string | null };
        target_user?: { full_name?: string | null } | null;
        target_plan?: { title?: string | null } | null;
      }
    > | null) ?? []
  ).map((r) => ({
    ...r,
    reporter_name: r.reporter?.full_name || 'Member',
    target_user_name: r.target_user?.full_name ?? null,
    target_plan_title: r.target_plan?.title ?? null,
  }));

  const plans: AdminPlanOverview[] = (
    (plansData as Array<Plan & { host?: { full_name?: string | null } | null }> | null) ?? []
  ).map((p) => ({
    ...p,
    host_name: p.host?.full_name || 'PlanMate Host',
    occupied_seats: seatCounts.get(p.id) ?? 0,
  }));

  const payments: AdminPaymentOverview[] = (
    (paymentsData as Array<Payment & { plan?: { title?: string | null } }> | null) ?? []
  ).map((p) => ({
    ...p,
    plan_title: p.plan?.title ?? p.plan_id,
  }));

  return {
    reports,
    plans,
    payments,
  };
}

export async function updateReportStatus(
  reportId: string,
  status: 'resolved' | 'dismissed'
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured || !supabase) {
    const target = previewReportsStore.find((r) => r.id === reportId);
    if (target) target.status = status;
    return { error: null };
  }

  const { error } = await supabase
    .from('reports')
    .update({ status })
    .eq('id', reportId);

  return { error: error?.message ?? null };
}

export async function adminCancelFlaggedPlan(
  planId: string,
  reportId?: string
): Promise<{ error: string | null }> {
  const cancelRes = await cancelOrLeavePlan(planId, {
    asHost: true,
    nextStatus: 'cancelled',
  });
  if (cancelRes.error) return cancelRes;

  if (reportId) {
    await updateReportStatus(reportId, 'resolved');
  }
  return { error: null };
}
