import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-razorpay-signature',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function computeHmacSha256Hex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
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
  const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
  const razorpayWebhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? razorpayKeySecret;

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey || !razorpayKeySecret) {
    return jsonResponse({ error: 'Server payment verification configuration is incomplete.' }, 500);
  }

  const rawBody = await req.text();
  const webhookSig = req.headers.get('x-razorpay-signature');
  const adminClient = createClient(supabaseUrl, supabaseServiceKey);

  let orderId = '';
  let paymentId = '';

  if (webhookSig && razorpayWebhookSecret) {
    const expectedWebhookSig = await computeHmacSha256Hex(razorpayWebhookSecret, rawBody);
    if (!timingSafeEqualHex(expectedWebhookSig, webhookSig)) {
      return jsonResponse({ error: 'Invalid Razorpay webhook signature' }, 401);
    }

    const webhookBody = JSON.parse(rawBody) as {
      event?: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
    };
    if (webhookBody.event !== 'payment.captured') {
      return jsonResponse({ received: true, ignored_event: webhookBody.event ?? 'unknown' });
    }
    orderId = webhookBody.payload?.payment?.entity?.order_id ?? '';
    paymentId = webhookBody.payload?.payment?.entity?.id ?? '';
  } else {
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

    const parsed = JSON.parse(rawBody) as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    };

    orderId = parsed.razorpay_order_id ?? '';
    paymentId = parsed.razorpay_payment_id ?? '';
    const signature = parsed.razorpay_signature ?? '';

    if (!orderId || !paymentId || !signature) {
      return jsonResponse({ error: 'Missing Razorpay verification fields' }, 400);
    }

    const expectedSignature = await computeHmacSha256Hex(
      razorpayKeySecret,
      `${orderId}|${paymentId}`
    );

    if (!timingSafeEqualHex(expectedSignature, signature)) {
      return jsonResponse({ error: 'Invalid payment signature' }, 400);
    }
  }

  if (!orderId || !paymentId) {
    return jsonResponse({ error: 'Missing order_id or payment_id' }, 400);
  }

  const { data: paymentRow, error: payLookupErr } = await adminClient
    .from('payments')
    .select(
      'id, plan_id, user_id, participant_id, base_amount_inr, platform_fee_inr, total_amount_inr, payout_mode, status'
    )
    .eq('razorpay_order_id', orderId)
    .maybeSingle();

  if (payLookupErr || !paymentRow) {
    return jsonResponse({ error: 'Payment order not found' }, 404);
  }

  if (paymentRow.status === 'captured') {
    return jsonResponse({ verified: true, status: 'captured', already_processed: true });
  }

  const { data: participantRow } = await adminClient
    .from('plan_participants')
    .select('id, status, payment_hold_expires_at, ticket_code')
    .eq('id', paymentRow.participant_id)
    .maybeSingle();

  if (
    !participantRow ||
    participantRow.status !== 'approved_pending_payment' ||
    (participantRow.payment_hold_expires_at &&
      new Date(participantRow.payment_hold_expires_at).getTime() < Date.now())
  ) {
    await adminClient.rpc('release_expired_seat_holds', { p_plan_id: paymentRow.plan_id });
    return jsonResponse(
      { error: 'Seat hold expired before payment verification. Please contact support for a refund.' },
      409
    );
  }

  const nowIso = new Date().toISOString();
  const ticketCode =
    participantRow.ticket_code || `PM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const { error: payUpdateErr } = await adminClient
    .from('payments')
    .update({
      razorpay_payment_id: paymentId,
      status: 'captured',
      verified_at: nowIso,
    })
    .eq('id', paymentRow.id);

  if (payUpdateErr) {
    return jsonResponse({ error: 'Failed to update payment record', details: payUpdateErr.message }, 500);
  }

  const { error: partUpdateErr } = await adminClient
    .from('plan_participants')
    .update({
      status: 'confirmed',
      payment_hold_expires_at: null,
      ticket_code: ticketCode,
    })
    .eq('id', paymentRow.participant_id)
    .eq('status', 'approved_pending_payment');

  if (partUpdateErr) {
    return jsonResponse(
      { error: 'Payment captured but participant transition failed', details: partUpdateErr.message },
      500
    );
  }

  const { data: planRow } = await adminClient
    .from('plans')
    .select('title, host_id')
    .eq('id', paymentRow.plan_id)
    .maybeSingle();

  const payoutMode =
    paymentRow.payout_mode === 'razorpay_route_auto'
      ? 'razorpay_route_auto'
      : 'manual_settlement';
  const isRouteAuto = payoutMode === 'razorpay_route_auto';

  if (planRow?.host_id) {
    await adminClient.from('host_payouts').upsert(
      {
        plan_id: paymentRow.plan_id,
        participant_id: paymentRow.participant_id,
        payment_id: paymentRow.id,
        host_id: planRow.host_id,
        attendee_id: paymentRow.user_id,
        gross_amount_inr: Number(paymentRow.total_amount_inr),
        host_payout_inr: Number(paymentRow.base_amount_inr),
        platform_fee_inr: Number(paymentRow.platform_fee_inr),
        payout_mode: payoutMode,
        settlement_status: isRouteAuto ? 'auto_routed' : 'ready_for_payout',
        settled_at: isRouteAuto ? nowIso : null,
      },
      { onConflict: 'payment_id' }
    );
  }

  await adminClient.from('notifications').insert({
    user_id: paymentRow.user_id,
    type: 'payment_confirmed',
    title: 'Seat confirmed!',
    body: `Your payment was verified for "${planRow?.title ?? 'your plan'}".`,
    link: `/plans/${paymentRow.plan_id}`,
  });

  return jsonResponse({
    verified: true,
    status: 'captured',
    participant_status: 'confirmed',
    ticket_code: ticketCode,
  });
});
