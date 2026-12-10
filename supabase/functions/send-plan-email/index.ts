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

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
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
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') ?? 'PlanMate <onboarding@resend.dev>';
  const appUrl = Deno.env.get('PUBLIC_APP_URL') ?? 'https://planmate-five.vercel.app';

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    return jsonResponse({ error: 'Supabase server configuration incomplete.' }, 500);
  }

  if (!resendApiKey) {
    return jsonResponse({
      sent: false,
      skipped: true,
      reason: 'RESEND_API_KEY is not configured.',
    });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonResponse({ error: 'Missing Authorization header' }, 401);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user: caller },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !caller) {
    return jsonResponse({ error: 'Unauthorized caller' }, 401);
  }

  let body: {
    recipient_user_id?: string;
    plan_id?: string;
    status?: 'approved_pending_payment' | 'confirmed';
    ticket_code?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  if (!body.plan_id || !body.status) {
    return jsonResponse({ error: 'plan_id and status are required' }, 400);
  }

  const adminClient = createClient(supabaseUrl, supabaseServiceKey);
  const targetUserId = body.recipient_user_id || caller.id;

  const [{ data: plan }, { data: targetAuth }, { data: participant }] = await Promise.all([
    adminClient
      .from('plans')
      .select('id, title, starts_at, location_name, area, city, host_id')
      .eq('id', body.plan_id)
      .maybeSingle(),
    adminClient.auth.admin.getUserById(targetUserId),
    adminClient
      .from('plan_participants')
      .select('ticket_code')
      .eq('plan_id', body.plan_id)
      .eq('user_id', targetUserId)
      .maybeSingle(),
  ]);

  if (!plan) {
    return jsonResponse({ error: 'Plan not found' }, 404);
  }

  // Only the plan host or the participant themselves may trigger a plan status email
  if (caller.id !== plan.host_id && caller.id !== targetUserId) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  const recipientEmail = targetAuth?.user?.email;
  if (!recipientEmail) {
    return jsonResponse({ sent: false, skipped: true, reason: 'Recipient has no email address.' });
  }

  const isConfirmed = body.status === 'confirmed';
  const ticketCode = body.ticket_code || participant?.ticket_code || null;
  const formattedDate = new Date(plan.starts_at).toLocaleString('en-IN', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const venue = [plan.location_name, plan.area, plan.city].filter(Boolean).join(', ');
  const planLink = `${appUrl.replace(/\/$/, '')}/plans/${plan.id}`;

  const subject = isConfirmed
    ? `Confirmed: ${plan.title}`
    : `Approved — Complete Payment: ${plan.title}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#F7F5F0; padding:32px; color:#1C1B18;">
      <div style="max-width:560px; margin:0 auto; background:#FFFFFF; border:1px solid #E2DDD3; border-radius:16px; padding:28px;">
        <p style="font-size:12px; text-transform:uppercase; letter-spacing:0.08em; color:#C85A32; margin:0 0 8px;">PlanMate Update</p>
        <h1 style="font-family: Georgia, serif; font-size:28px; margin:0 0 12px; color:#1C1B18;">${escapeHtml(plan.title)}</h1>
        <p style="font-size:14px; color:#66625A; margin:0 0 20px;">
          ${
            isConfirmed
              ? 'Your seat is confirmed! Present your ticket code at check-in.'
              : 'Your join request was approved by the host. Complete checkout within 15 minutes to lock your seat.'
          }
        </p>
        <div style="background:#EFECE6; border:1px solid #E2DDD3; border-radius:12px; padding:16px; font-size:13px; margin-bottom:20px;">
          <p style="margin:0 0 6px;"><strong>When:</strong> ${escapeHtml(formattedDate)}</p>
          <p style="margin:0 0 6px;"><strong>Where:</strong> ${escapeHtml(venue)}</p>
          <p style="margin:0;"><strong>Status:</strong> ${isConfirmed ? 'CONFIRMED' : 'APPROVED PENDING PAYMENT'}</p>
          ${
            isConfirmed && ticketCode
              ? `<p style="margin:8px 0 0;"><strong>Ticket Code:</strong> <span style="font-family:monospace; color:#153E35; font-weight:700;">${escapeHtml(ticketCode)}</span></p>`
              : ''
          }
        </div>
        <a href="${escapeHtml(planLink)}" style="display:inline-block; background:#153E35; color:#FFFFFF; text-decoration:none; padding:12px 22px; border-radius:999px; font-size:13px; font-weight:600;">
          ${isConfirmed ? 'View Plan & Ticket' : 'Complete Payment'}
        </a>
      </div>
    </div>
  `;

  const resendRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [recipientEmail],
      subject,
      html,
    }),
  });

  if (!resendRes.ok) {
    const errText = await resendRes.text();
    return jsonResponse({ sent: false, error: errText }, 502);
  }

  const resendData = await resendRes.json();
  return jsonResponse({ sent: true, id: resendData.id ?? null });
});
