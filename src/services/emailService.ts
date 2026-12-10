import { isSupabaseConfigured, supabase } from '../lib/supabase';

export async function sendPlanStatusEmail(input: {
  recipientUserId: string;
  planId: string;
  status: 'approved_pending_payment' | 'confirmed';
  ticketCode?: string | null;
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
        recipient_user_id: input.recipientUserId,
        plan_id: input.planId,
        status: input.status,
        ticket_code: input.ticketCode ?? null,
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
