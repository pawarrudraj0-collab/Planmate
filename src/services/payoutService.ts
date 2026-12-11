import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type PayoutMethod = 'upi' | 'bank' | 'razorpay_route';
export type PayoutMode = 'razorpay_route_auto' | 'manual_settlement';
export type SettlementStatus =
  | 'pending_event'
  | 'ready_for_payout'
  | 'auto_routed'
  | 'settled'
  | 'refunded';

export interface HostPayoutAccount {
  user_id: string;
  payout_method: PayoutMethod;
  account_holder_name: string;
  upi_id: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  razorpay_account_id: string | null;
  verified: boolean;
  updated_at: string;
}

export interface HostPayoutRecord {
  id: string;
  plan_id: string;
  plan_title?: string;
  participant_id: string | null;
  payment_id: string | null;
  host_id: string;
  host_name?: string | null;
  attendee_id: string | null;
  attendee_name?: string | null;
  gross_amount_inr: number;
  host_payout_inr: number;
  platform_fee_inr: number;
  payout_mode: PayoutMode;
  razorpay_transfer_id: string | null;
  settlement_status: SettlementStatus;
  settlement_reference: string | null;
  settled_at: string | null;
  created_at: string;
}

const previewAccountsStore = new Map<string, HostPayoutAccount>();
const previewPayoutsStore: HostPayoutRecord[] = [
  {
    id: 'payout-preview-1',
    plan_id: 'preview-plan-2',
    plan_title: 'Distributed Systems Paper & Espresso Table',
    participant_id: 'pp-sim-1',
    payment_id: 'pay-preview-1',
    host_id: 'preview-user',
    host_name: 'You (Preview Host)',
    attendee_id: 'preview-host-1',
    attendee_name: 'Nadia Okafor',
    gross_amount_inr: 385,
    host_payout_inr: 350,
    platform_fee_inr: 35,
    payout_mode: 'manual_settlement',
    razorpay_transfer_id: null,
    settlement_status: 'ready_for_payout',
    settlement_reference: null,
    settled_at: null,
    created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
];

export function isPayoutAccountComplete(account: HostPayoutAccount | null): boolean {
  if (!account || !account.account_holder_name?.trim()) return false;
  if (account.payout_method === 'upi') return Boolean(account.upi_id?.trim());
  if (account.payout_method === 'bank') {
    return Boolean(account.bank_account_number?.trim() && account.bank_ifsc?.trim());
  }
  return Boolean(account.razorpay_account_id?.trim());
}

export function recordPreviewPayout(input: {
  planId: string;
  planTitle: string;
  hostId: string;
  attendeeId: string;
  attendeeName: string;
  basePriceInr: number;
  convenienceFeeInr: number;
}): void {
  const hostAcc = previewAccountsStore.get(input.hostId);
  const isRoute = Boolean(hostAcc?.razorpay_account_id?.trim().startsWith('acc_'));
  previewPayoutsStore.unshift({
    id: `payout-preview-${Date.now()}`,
    plan_id: input.planId,
    plan_title: input.planTitle,
    participant_id: null,
    payment_id: null,
    host_id: input.hostId,
    host_name: hostAcc?.account_holder_name ?? 'PlanMate Host',
    attendee_id: input.attendeeId,
    attendee_name: input.attendeeName,
    gross_amount_inr: input.basePriceInr + input.convenienceFeeInr,
    host_payout_inr: input.basePriceInr,
    platform_fee_inr: input.convenienceFeeInr,
    payout_mode: isRoute ? 'razorpay_route_auto' : 'manual_settlement',
    razorpay_transfer_id: isRoute ? `trf_test_${Date.now().toString().slice(-6)}` : null,
    settlement_status: isRoute ? 'auto_routed' : 'ready_for_payout',
    settlement_reference: null,
    settled_at: isRoute ? new Date().toISOString() : null,
    created_at: new Date().toISOString(),
  });
}

export async function fetchHostPayoutAccount(
  userId: string | null
): Promise<HostPayoutAccount | null> {
  if (!userId) return null;
  if (!isSupabaseConfigured || !supabase) {
    return previewAccountsStore.get(userId) ?? null;
  }

  const { data, error } = await supabase
    .from('host_payout_accounts')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return data as HostPayoutAccount;
}

export async function upsertHostPayoutAccount(input: {
  userId: string;
  payoutMethod: PayoutMethod;
  accountHolderName: string;
  upiId?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  razorpayAccountId?: string;
}): Promise<{ account: HostPayoutAccount | null; error: string | null }> {
  const holder = input.accountHolderName.trim();
  if (!holder) {
    return { account: null, error: 'Account holder name is required.' };
  }

  if (input.payoutMethod === 'upi' && !input.upiId?.trim()) {
    return { account: null, error: 'Enter a valid UPI ID (e.g. name@okaxis).' };
  }
  if (
    input.payoutMethod === 'bank' &&
    (!input.bankAccountNumber?.trim() || !input.bankIfsc?.trim())
  ) {
    return { account: null, error: 'Enter both Bank Account Number and IFSC code.' };
  }
  if (
    input.payoutMethod === 'razorpay_route' &&
    !input.razorpayAccountId?.trim().startsWith('acc_')
  ) {
    return {
      account: null,
      error: 'Razorpay Linked Account ID must start with "acc_".',
    };
  }

  const record: HostPayoutAccount = {
    user_id: input.userId,
    payout_method: input.payoutMethod,
    account_holder_name: holder,
    upi_id: input.upiId?.trim() || null,
    bank_account_number: input.bankAccountNumber?.trim() || null,
    bank_ifsc: input.bankIfsc?.trim().toUpperCase() || null,
    razorpay_account_id: input.razorpayAccountId?.trim() || null,
    verified: Boolean(input.razorpayAccountId?.trim().startsWith('acc_')),
    updated_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured || !supabase) {
    previewAccountsStore.set(input.userId, record);
    return { account: record, error: null };
  }

  const { data, error } = await supabase
    .from('host_payout_accounts')
    .upsert(record, { onConflict: 'user_id' })
    .select()
    .single();

  if (error || !data) {
    return { account: null, error: error?.message ?? 'Failed to save payout details.' };
  }

  return { account: data as HostPayoutAccount, error: null };
}

export async function fetchHostPayoutLedger(
  hostId: string | null
): Promise<HostPayoutRecord[]> {
  if (!isSupabaseConfigured || !supabase || !hostId) {
    return [...previewPayoutsStore];
  }

  const { data, error } = await supabase
    .from('host_payouts')
    .select(
      `
      *,
      plan:plans!host_payouts_plan_id_fkey(title),
      attendee:profiles!host_payouts_attendee_id_fkey(full_name)
    `
    )
    .eq('host_id', hostId)
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  return (
    data as Array<
      HostPayoutRecord & {
        plan?: { title?: string | null } | null;
        attendee?: { full_name?: string | null } | null;
      }
    >
  ).map((row) => ({
    ...row,
    gross_amount_inr: Number(row.gross_amount_inr),
    host_payout_inr: Number(row.host_payout_inr),
    platform_fee_inr: Number(row.platform_fee_inr),
    plan_title: row.plan?.title ?? 'Plan',
    attendee_name: row.attendee?.full_name ?? 'Attendee',
  }));
}

export async function fetchAllAdminHostPayouts(): Promise<HostPayoutRecord[]> {
  if (!isSupabaseConfigured || !supabase) {
    return [...previewPayoutsStore];
  }

  const { data, error } = await supabase
    .from('host_payouts')
    .select(
      `
      *,
      plan:plans!host_payouts_plan_id_fkey(title),
      host:profiles!host_payouts_host_id_fkey(full_name),
      attendee:profiles!host_payouts_attendee_id_fkey(full_name)
    `
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (error || !data) return [];

  return (
    data as Array<
      HostPayoutRecord & {
        plan?: { title?: string | null } | null;
        host?: { full_name?: string | null } | null;
        attendee?: { full_name?: string | null } | null;
      }
    >
  ).map((row) => ({
    ...row,
    gross_amount_inr: Number(row.gross_amount_inr),
    host_payout_inr: Number(row.host_payout_inr),
    platform_fee_inr: Number(row.platform_fee_inr),
    plan_title: row.plan?.title ?? 'Plan',
    host_name: row.host?.full_name ?? 'Host',
    attendee_name: row.attendee?.full_name ?? 'Attendee',
  }));
}

export async function adminMarkPayoutSettled(
  payoutId: string,
  utrReference: string
): Promise<{ error: string | null }> {
  const ref = utrReference.trim();
  if (!ref) {
    return { error: 'Enter a UTR or bank transfer reference.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    const target = previewPayoutsStore.find((p) => p.id === payoutId);
    if (target) {
      target.settlement_status = 'settled';
      target.settlement_reference = ref;
      target.settled_at = new Date().toISOString();
    }
    return { error: null };
  }

  const { error } = await supabase
    .from('host_payouts')
    .update({
      settlement_status: 'settled',
      settlement_reference: ref,
      settled_at: new Date().toISOString(),
    })
    .eq('id', payoutId);

  return { error: error?.message ?? null };
}
