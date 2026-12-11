import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID');
  const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
  const razorpayRouteEnabled = Deno.env.get('RAZORPAY_ROUTE_ENABLED') === 'true';

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey || !razorpayKeyId || !razorpayKeySecret) {
    return jsonResponse({ error: 'Server payment configuration is incomplete.' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonResponse({ error: 'Missing Authorization header' }, 401);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ error: 'Unauthorized caller' }, 401);
  }

  let planId: string | undefined;
  try {
    const payload = (await req.json()) as { plan_id?: string };
    planId = payload.plan_id;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  if (!planId) {
    return jsonResponse({ error: 'plan_id is required' }, 400);
  }

  const adminClient = createClient(supabaseUrl, supabaseServiceKey);

  const { data: participant, error: partErr } = await adminClient
    .from('plan_participants')
    .select('id, status, payment_hold_expires_at')
    .eq('plan_id', planId)
    .eq('user_id', user.id)
    .eq('role', 'guest')
    .maybeSingle();

  if (partErr || !participant) {
    return jsonResponse({ error: 'Participant record not found for this plan' }, 404);
  }

  if (participant.status !== 'approved_pending_payment') {
    return jsonResponse(
      { error: `Participant status must be approved_pending_payment (found: ${participant.status})` },
      409
    );
  }

  if (
    participant.payment_hold_expires_at &&
    new Date(participant.payment_hold_expires_at).getTime() < Date.now()
  ) {
    await adminClient.rpc('release_expired_seat_holds', { p_plan_id: planId });
    return jsonResponse(
      { error: 'Your 15-minute seat hold has expired. Please request to join again if seats are available.' },
      409
    );
  }

  const { data: plan, error: planErr } = await adminClient
    .from('plans')
    .select('id, host_id, title, status, is_paid, base_price_inr, platform_fee_inr')
    .eq('id', planId)
    .maybeSingle();

  if (planErr || !plan) {
    return jsonResponse({ error: 'Plan not found' }, 404);
  }

  if (plan.status !== 'open' && plan.status !== 'full') {
    return jsonResponse({ error: `Plan is not payable in status: ${plan.status}` }, 409);
  }

  if (!plan.is_paid || plan.base_price_inr <= 0) {
    return jsonResponse({ error: 'This plan does not require payment' }, 400);
  }

  const baseAmountInr = Number(plan.base_price_inr);
  const convenienceFeeInr =
    Number(plan.platform_fee_inr) > 0
      ? Number(plan.platform_fee_inr)
      : Math.max(15, Math.round(baseAmountInr * 0.1));
  const totalAmountInr = baseAmountInr + convenienceFeeInr;
  const grossPaise = Math.round(totalAmountInr * 100);
  const hostPayoutPaise = Math.round(baseAmountInr * 100);
  const idempotencyKey = crypto.randomUUID();

  // Check if host has a Razorpay Route linked account for automated 100% ticket-price split
  const { data: hostPayoutAccount } = await adminClient
    .from('host_payout_accounts')
    .select('razorpay_account_id')
    .eq('user_id', plan.host_id)
    .maybeSingle();

  const linkedAccountId = hostPayoutAccount?.razorpay_account_id?.trim() ?? '';
  const isRouteSplit =
    razorpayRouteEnabled && linkedAccountId.startsWith('acc_') && hostPayoutPaise > 0;
  const payoutMode = isRouteSplit ? 'razorpay_route_auto' : 'manual_settlement';

  const splitBreakdown = {
    ticket_amount_inr: baseAmountInr,
    convenience_fee_inr: convenienceFeeInr,
    gross_amount_inr: totalAmountInr,
    payout_mode: payoutMode,
  };

  const orderRequestBody: Record<string, unknown> = {
    amount: grossPaise,
    currency: 'INR',
    receipt: `pm_${plan.id.slice(0, 8)}_${participant.id.slice(0, 8)}`,
    notes: {
      plan_id: plan.id,
      host_id: plan.host_id,
      participant_id: participant.id,
      user_id: user.id,
      idempotency_key: idempotencyKey,
      ticket_amount_inr: String(baseAmountInr),
      convenience_fee_inr: String(convenienceFeeInr),
      gross_amount_inr: String(totalAmountInr),
      payout_mode: payoutMode,
    },
  };

  if (isRouteSplit) {
    orderRequestBody.transfers = [
      {
        account: linkedAccountId,
        amount: hostPayoutPaise,
        currency: 'INR',
        notes: {
          plan_id: plan.id,
          host_id: plan.host_id,
          split_type: 'host_ticket_payout',
        },
        on_hold: false,
      },
    ];
  }

  const basicAuth = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);
  const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(orderRequestBody),
  });

  if (!rzpResponse.ok) {
    const errText = await rzpResponse.text();
    return jsonResponse({ error: 'Failed to create Razorpay order', details: errText }, 502);
  }

  const rzpOrder = (await rzpResponse.json()) as { id: string; amount: number; currency: string };

  const { error: insertErr } = await adminClient.from('payments').insert({
    plan_id: plan.id,
    user_id: user.id,
    participant_id: participant.id,
    razorpay_order_id: rzpOrder.id,
    base_amount_inr: baseAmountInr,
    platform_fee_inr: convenienceFeeInr,
    total_amount_inr: totalAmountInr,
    status: 'created',
    payout_mode: payoutMode,
    idempotency_key: idempotencyKey,
  });

  if (insertErr) {
    return jsonResponse({ error: 'Failed to record payment order', details: insertErr.message }, 500);
  }

  return jsonResponse({
    order_id: rzpOrder.id,
    amount_paise: rzpOrder.amount,
    currency: rzpOrder.currency,
    key_id: razorpayKeyId,
    split_breakdown: splitBreakdown,
  });
});
