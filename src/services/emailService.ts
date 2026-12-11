import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type PlanEmailEventStatus =
  | 'host_new_request'
  | 'host_new_attendee'
  | 'request_pending'
  | 'request_approved'
  | 'approved_pending_payment'
  | 'confirmed'
  | 'request_declined'
  | 'plan_cancelled'
  | 'plan_flagged'
  | 'plan_updated';

export async function sendPlanStatusEmail(input: {
  recipientUserId?: string;
  planId: string;
  status: PlanEmailEventStatus;
  ticketCode?: string | null;
  toEmail?: string | null;
  applicantName?: string | null;
  applicantUsername?: string | null;
  reason?: string | null;
  changes?: string[] | null;
}): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    return;
  }

  try {
    const { data, error } = await supabase.functions.invoke<{
      sent?: boolean;
      skipped?: boolean;
      reason?: string;
    }>('send-plan-email', {
      body: {
        recipient_user_id: input.recipientUserId ?? null,
        to_email: input.toEmail ?? null,
        plan_id: input.planId,
        status: input.status,
        ticket_code: input.ticketCode ?? null,
        applicant_name: input.applicantName ?? null,
        applicant_username: input.applicantUsername ?? null,
        reason: input.reason ?? null,
        changes: input.changes ?? null,
      },
    });

    if (error) {
      console.warn('[PlanMate email] send-plan-email skipped:', error.message);
    } else if (data?.skipped) {
      console.warn('[PlanMate email] skipped:', data.reason);
    }
  } catch (err) {
    console.warn('[PlanMate email] non-blocking error:', err);
  }
}
