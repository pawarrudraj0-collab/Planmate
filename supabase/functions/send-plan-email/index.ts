import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type EmailEventStatus =
  | 'host_new_request'
  | 'request_pending'
  | 'request_approved'
  | 'approved_pending_payment'
  | 'confirmed';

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
    console.warn('[send-plan-email] RESEND_API_KEY is not configured; skipping email.');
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
    to_email?: string;
    plan_id?: string;
    status?: EmailEventStatus;
    ticket_code?: string | null;
    applicant_name?: string | null;
    applicant_username?: string | null;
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

  const [{ data: plan }, { data: targetAuth }, { data: participant }, { data: callerProfile }] =
    await Promise.all([
      adminClient
        .from('plans')
        .select('id, title, starts_at, location_name, area, city, host_id')
        .eq('id', body.plan_id)
        .maybeSingle(),
      adminClient.auth.admin.getUserById(targetUserId),
      adminClient
        .from('plan_participants')
        .select('ticket_code, status')
        .eq('plan_id', body.plan_id)
        .eq('user_id', body.status === 'host_new_request' ? caller.id : targetUserId)
        .maybeSingle(),
      body.status === 'host_new_request'
        ? adminClient
            .from('profiles')
            .select('full_name, username')
            .eq('id', caller.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  if (!plan) {
    return jsonResponse({ error: 'Plan not found' }, 404);
  }

  // Authorization:
  // - Host can notify any participant on their plan
  // - User can notify themselves
  // - Applicant can trigger host_new_request to plan.host_id if they have a participant record
  const isHostNotifying = caller.id === plan.host_id;
  const isSelfNotifying = caller.id === targetUserId;
  const isApplicantNotifyingHost =
    body.status === 'host_new_request' &&
    targetUserId === plan.host_id &&
    Boolean(participant);

  if (!isHostNotifying && !isSelfNotifying && !isApplicantNotifyingHost) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  const recipientEmail = targetAuth?.user?.email || body.to_email || null;
  if (!recipientEmail) {
    return jsonResponse({ sent: false, skipped: true, reason: 'Recipient has no email address.' });
  }

  const formattedDate = new Date(plan.starts_at).toLocaleString('en-IN', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const venue = [plan.location_name, plan.area, plan.city].filter(Boolean).join(', ');
  const baseUrl = appUrl.replace(/\/$/, '');
  const planLink = `${baseUrl}/plans/${plan.id}`;
  const dashboardLink = `${baseUrl}/dashboard`;
  const ticketCode = body.ticket_code || participant?.ticket_code || null;

  const applicantName =
    body.applicant_name || callerProfile?.full_name || 'A PlanMate member';
  const applicantUsername = body.applicant_username || callerProfile?.username || null;
  const applicantLabel = applicantUsername
    ? `${applicantName} (@${applicantUsername})`
    : applicantName;

  let subject = `PlanMate Update: ${plan.title}`;
  let badgeLabel = 'PLANMATE UPDATE';
  let badgeBg = '#FFE58F';
  let badgeColor = '#111111';
  let headline = plan.title;
  let intro = '';
  let statusText = 'OPEN';
  let ctaLabel = 'View Plan';
  let ctaHref = planLink;

  if (body.status === 'host_new_request') {
    subject = `New join request for ${plan.title}`;
    badgeLabel = 'HOST ACTION REQUIRED';
    badgeBg = '#FFE58F';
    badgeColor = '#111111';
    headline = `New request from ${applicantName}`;
    intro = `${applicantLabel} requested to join "${plan.title}". Review and approve or decline from your Host Inbox.`;
    statusText = 'PENDING YOUR APPROVAL';
    ctaLabel = 'Review in Host Inbox →';
    ctaHref = dashboardLink;
  } else if (body.status === 'request_pending') {
    subject = `Request sent: ${plan.title}`;
    badgeLabel = 'PENDING HOST APPROVAL';
    badgeBg = '#FFE58F';
    badgeColor = '#111111';
    headline = plan.title;
    intro = `Your request for "${plan.title}" has been sent and is pending host approval. You will receive an email and in-app notification the moment the host responds.`;
    statusText = 'REQUESTED · AWAITING HOST';
    ctaLabel = 'View Plan Status →';
    ctaHref = planLink;
  } else if (body.status === 'approved_pending_payment') {
    subject = `Approved — Complete Payment: ${plan.title}`;
    badgeLabel = '15-MIN SEAT HOLD ACTIVE';
    badgeBg = '#FFE58F';
    badgeColor = '#111111';
    headline = plan.title;
    intro =
      'Your join request was approved! Complete checkout within 15 minutes to lock your seat.';
    statusText = 'APPROVED PENDING PAYMENT';
    ctaLabel = 'Complete Payment →';
    ctaHref = planLink;
  } else {
    // 'request_approved' or 'confirmed'
    subject = `You're approved for ${plan.title}!`;
    badgeLabel = 'CONFIRMED PASS';
    badgeBg = '#153E35';
    badgeColor = '#FAF7EE';
    headline = `You're approved for ${plan.title}!`;
    intro =
      'Your seat is confirmed! Present your QR boarding pass code at check-in and join the plan discussion.';
    statusText = 'CONFIRMED';
    ctaLabel = 'Open QR Pass & Plan →';
    ctaHref = planLink;
  }

  const showTicket =
    (body.status === 'request_approved' || body.status === 'confirmed') && Boolean(ticketCode);

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#FAF7EE; padding:32px 16px; color:#111111;">
      <div style="max-width:560px; margin:0 auto; background:#FFFFFF; border:2px solid #111111; border-radius:8px; box-shadow:6px 6px 0px #111111; padding:28px;">
        <span style="display:inline-block; background:${badgeBg}; color:${badgeColor}; border:2px solid #111111; border-radius:4px; padding:4px 10px; font-family:monospace; font-size:11px; font-weight:700; letter-spacing:0.12em;">
          ${escapeHtml(badgeLabel)}
        </span>
        <h1 style="font-size:24px; line-height:1.15; font-weight:800; margin:14px 0 10px; color:#111111;">
          ${escapeHtml(headline)}
        </h1>
        <p style="font-size:14px; line-height:1.55; color:#3F3B37; margin:0 0 20px;">
          ${escapeHtml(intro)}
        </p>
        <div style="background:#FAF7EE; border:2px solid #111111; border-radius:6px; padding:16px; font-size:13px; margin-bottom:22px;">
          <p style="margin:0 0 6px;"><strong>Plan:</strong> ${escapeHtml(plan.title)}</p>
          <p style="margin:0 0 6px;"><strong>When:</strong> ${escapeHtml(formattedDate)}</p>
          <p style="margin:0 0 6px;"><strong>Where:</strong> ${escapeHtml(venue)}</p>
          <p style="margin:0;"><strong>Status:</strong> <span style="font-family:monospace; font-weight:700;">${escapeHtml(statusText)}</span></p>
          ${
            showTicket
              ? `<p style="margin:10px 0 0; padding-top:10px; border-top:2px dashed #111111;"><strong>QR Boarding Pass Code:</strong> <span style="font-family:monospace; background:#FFE58F; border:1px solid #111111; padding:2px 8px; border-radius:4px; color:#111111; font-weight:800;">${escapeHtml(ticketCode!)}</span></p>`
              : ''
          }
        </div>
        <a href="${escapeHtml(ctaHref)}" style="display:inline-block; background:#D9452B; color:#FFFFFF; border:2px solid #111111; box-shadow:3px 3px 0px #111111; text-decoration:none; padding:12px 22px; border-radius:6px; font-size:13px; font-weight:800;">
          ${escapeHtml(ctaLabel)}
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
    console.warn('[send-plan-email] Resend API error:', errText);
    return jsonResponse({ sent: false, error: errText }, 502);
  }

  const resendData = await resendRes.json();
  return jsonResponse({ sent: true, id: resendData.id ?? null });
});
