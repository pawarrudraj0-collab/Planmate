import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type EmailEventStatus =
  | 'host_new_request'
  | 'host_new_attendee'
  | 'request_pending'
  | 'request_approved'
  | 'approved_pending_payment'
  | 'confirmed'
  | 'request_declined'
  | 'plan_cancelled';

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

  const brevoApiKey = Deno.env.get('BREVO_API_KEY');
  const brevoSenderEmail = Deno.env.get('BREVO_SENDER_EMAIL');
  const brevoSenderName = Deno.env.get('BREVO_SENDER_NAME') ?? 'PlanMate';

  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  const resendFromEmail = Deno.env.get('RESEND_FROM_EMAIL') ?? 'PlanMate <onboarding@resend.dev>';
  const appUrl = Deno.env.get('PUBLIC_APP_URL') ?? 'https://planmate-five.vercel.app';

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    return jsonResponse({ error: 'Supabase server configuration incomplete.' }, 500);
  }

  const useBrevo = Boolean(brevoApiKey && brevoSenderEmail);
  const useResend = !useBrevo && Boolean(resendApiKey);

  if (!useBrevo && !useResend) {
    console.warn('[send-plan-email] Neither Brevo nor Resend is configured; skipping email.');
    return jsonResponse({
      sent: false,
      skipped: true,
      reason: 'Email provider secrets (BREVO_API_KEY + BREVO_SENDER_EMAIL or RESEND_API_KEY) not set.',
    });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonResponse({ error: 'Missing Authorization header' }, 401);
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user: caller },
    error: authError,
  } = await userClient.auth.getUser(token);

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
  const isHostAlert =
    body.status === 'host_new_request' || body.status === 'host_new_attendee';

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
        .eq('user_id', isHostAlert ? caller.id : targetUserId)
        .maybeSingle(),
      isHostAlert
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

  const isHostNotifying = caller.id === plan.host_id;
  const isSelfNotifying = caller.id === targetUserId;
  const isGuestNotifyingHost =
    isHostAlert && targetUserId === plan.host_id && Boolean(participant);

  if (!isHostNotifying && !isSelfNotifying && !isGuestNotifyingHost) {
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
  const planStatusLink = `${baseUrl}/plans/${plan.id}?focus=status`;
  const planPaymentLink = `${baseUrl}/plans/${plan.id}?focus=payment`;
  const planAttendeesLink = `${baseUrl}/plans/${plan.id}?focus=attendees`;
  const inboxDeepLink = `${baseUrl}/dashboard?tab=inbox&plan=${plan.id}&focus=request`;
  const discoverLink = `${baseUrl}/discover`;
  const ticketCode = body.ticket_code || participant?.ticket_code || null;

  const actorName = body.applicant_name || callerProfile?.full_name || 'A PlanMate member';
  const actorUsername = body.applicant_username || callerProfile?.username || null;
  const actorLabel = actorUsername ? `${actorName} (@${actorUsername})` : actorName;

  let subject = `PlanMate Update: ${plan.title}`;
  let badgeLabel = 'PLANMATE UPDATE';
  let badgeBg = '#FFE58F';
  let badgeColor = '#111111';
  let headline = plan.title;
  let intro = '';
  let statusText = 'OPEN';
  let ctaLabel = 'View Plan →';
  let ctaHref = planStatusLink;

  switch (body.status) {
    case 'host_new_request':
      subject = `New join request for ${plan.title}`;
      badgeLabel = 'HOST ACTION REQUIRED';
      badgeBg = '#FFE58F';
      badgeColor = '#111111';
      headline = `New request from ${actorName}`;
      intro = `${actorLabel} requested to join "${plan.title}". Review their profile and approve or decline from your Host Inbox.`;
      statusText = 'PENDING YOUR APPROVAL';
      ctaLabel = 'Review Request in Inbox →';
      ctaHref = inboxDeepLink;
      break;
    case 'host_new_attendee':
      subject = `New confirmed guest for ${plan.title}`;
      badgeLabel = 'NEW CONFIRMED ATTENDEE';
      badgeBg = '#153E35';
      badgeColor = '#FAF7EE';
      headline = `${actorName} just joined!`;
      intro = `${actorLabel} grabbed a confirmed seat for "${plan.title}" via instant RSVP.`;
      statusText = 'CONFIRMED ATTENDEE';
      ctaLabel = 'View Who’s Going →';
      ctaHref = planAttendeesLink;
      break;
    case 'request_pending':
      subject = `Request sent: ${plan.title}`;
      badgeLabel = 'REGISTRATION PENDING';
      badgeBg = '#FFE58F';
      badgeColor = '#111111';
      headline = plan.title;
      intro = `Your request for "${plan.title}" has been submitted and is pending host approval. We will email you right away when the host responds.`;
      statusText = 'REQUESTED · AWAITING HOST';
      ctaLabel = 'View Registration Status →';
      ctaHref = planStatusLink;
      break;
    case 'approved_pending_payment':
      subject = `Approved — Complete Payment: ${plan.title}`;
      badgeLabel = '15-MIN SEAT HOLD ACTIVE';
      badgeBg = '#FFE58F';
      badgeColor = '#111111';
      headline = plan.title;
      intro =
        'Your join request was approved! Complete checkout within 15 minutes to lock your seat.';
      statusText = 'APPROVED PENDING PAYMENT';
      ctaLabel = 'Complete Payment →';
      ctaHref = planPaymentLink;
      break;
    case 'request_declined':
      subject = `Update on your request: ${plan.title}`;
      badgeLabel = 'REQUEST UPDATE';
      badgeBg = '#FAF7EE';
      badgeColor = '#111111';
      headline = plan.title;
      intro = `The host wasn't able to accommodate your join request for "${plan.title}" this time. Explore other upcoming plans nearby on PlanMate.`;
      statusText = 'NOT APPROVED';
      ctaLabel = 'Explore Open Plans →';
      ctaHref = discoverLink;
      break;
    case 'plan_cancelled':
      subject = `Cancelled: ${plan.title}`;
      badgeLabel = 'PLAN CANCELLED';
      badgeBg = '#D9452B';
      badgeColor = '#FFFFFF';
      headline = `${plan.title} was cancelled`;
      intro = `The host has cancelled "${plan.title}". Browse upcoming sessions on PlanMate to find another activity.`;
      statusText = 'CANCELLED';
      ctaLabel = 'Browse Discover →';
      ctaHref = discoverLink;
      break;
    case 'request_approved':
    case 'confirmed':
    default:
      subject = `You're approved for ${plan.title}!`;
      badgeLabel = 'YOU’RE IN · CONFIRMED';
      badgeBg = '#153E35';
      badgeColor = '#FAF7EE';
      headline = `You're approved for ${plan.title}!`;
      intro =
        'Your seat is confirmed! Present your QR boarding pass code at check-in and join the plan discussion.';
      statusText = 'CONFIRMED';
      ctaLabel = 'Open QR Pass & Plan →';
      ctaHref = planStatusLink;
      break;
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

  if (useBrevo && brevoApiKey && brevoSenderEmail) {
    const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoApiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: brevoSenderName, email: brevoSenderEmail },
        to: [{ email: recipientEmail }],
        subject,
        htmlContent: html,
      }),
    });

    if (!brevoRes.ok) {
      const errText = await brevoRes.text();
      console.warn('[send-plan-email] Brevo API error:', errText);
      return jsonResponse({ sent: false, provider: 'brevo', error: errText }, 502);
    }

    const brevoData = await brevoRes.json();
    return jsonResponse({ sent: true, provider: 'brevo', messageId: brevoData.messageId ?? null });
  }

  const resendRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: resendFromEmail,
      to: [recipientEmail],
      subject,
      html,
    }),
  });

  if (!resendRes.ok) {
    const errText = await resendRes.text();
    console.warn('[send-plan-email] Resend API error:', errText);
    return jsonResponse({ sent: false, provider: 'resend', error: errText }, 502);
  }

  const resendData = await resendRes.json();
  return jsonResponse({ sent: true, provider: 'resend', id: resendData.id ?? null });
});
