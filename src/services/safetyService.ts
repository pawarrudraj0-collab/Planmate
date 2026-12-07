import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { cancelOrLeavePlan } from './plansService';
import type { Payment, Plan, Report } from '../types/planmate';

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
  if (!isSupabaseConfigured || !supabase || !blockerId) {
    return Array.from(previewBlocksSet);
  }

  const { data, error } = await supabase
    .from('blocks')
    .select('blocked_id')
    .eq('blocker_id', blockerId);

  if (error || !data) return [];
  return (data as Array<{ blocked_id: string }>).map((row) => row.blocked_id);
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

  const { error } = await supabase.from('blocks').insert({
    blocker_id: blockerId,
    blocked_id: blockedId,
  });

  if (error && error.code !== '23505') {
    return { error: error.message };
  }

  return { error: null };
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

    if (input.alsoBlockUser && input.targetUserId) {
      previewBlocksSet.add(input.targetUserId);
    }
    return { error: null };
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

  if (input.alsoBlockUser && input.targetUserId) {
    await blockUser(input.reporterId, input.targetUserId);
  }

  return { error: null };
}

export async function fetchAdminModerationData(): Promise<{
  reports: AdminReportItem[];
  plans: Plan[];
  payments: AdminPaymentOverview[];
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      reports: [...previewReportsStore],
      plans: [
        {
          id: 'preview-plan-2',
          host_id: 'preview-host-2',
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

  const [{ data: reportsData }, { data: plansData }, { data: paymentsData }] = await Promise.all([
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
    supabase.from('plans').select('*').order('created_at', { ascending: false }).limit(25),
    supabase
      .from('payments')
      .select('*, plan:plans!payments_plan_id_fkey(title)')
      .order('created_at', { ascending: false })
      .limit(25),
  ]);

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

  const payments: AdminPaymentOverview[] = (
    (paymentsData as Array<Payment & { plan?: { title?: string | null } }> | null) ?? []
  ).map((p) => ({
    ...p,
    plan_title: p.plan?.title ?? p.plan_id,
  }));

  return {
    reports,
    plans: (plansData as Plan[] | null) ?? [],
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
